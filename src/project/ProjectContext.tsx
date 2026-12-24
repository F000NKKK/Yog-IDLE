import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { yog } from "../host.generated";
import { invokeCommand, reportError, stopLspSessions, tauriLspHost, type LanguageInfo } from "substrate-platform-ui";
import { useToolsStatus } from "../tools/toolsStore";
import { useProjectSdkRevision, type ManifestSdk } from "./useProjectSdkRevision";

export interface ProjectInfo {
  name: string;
  root: string;
  kind: string | null;
  sdkSelection?: ManifestSdk | null;
}

/** How something was opened — Open Project and Open Folder keep separate recent lists. */
export type OpenKind = "project" | "folder";

export interface RecentEntry {
  root: string;
  /** Shown in the menu instead of the path: the project's name for projects, the folder's name for folders. */
  name: string;
}

interface ProjectContextValue {
  project: ProjectInfo | null;
  languageServersEnabled: boolean;
  toggleLanguageServers: () => void;
  languages: readonly LanguageInfo[];
  error: string | null;
  /** Opens a folder as the current project — used by the File menu's Open Folder/Open Project/recent entries and the startup reopen. Yog-IDLE has no "solution" grouping concept, just a single project identified by `yog.toml`. `kind` picks which recent list it goes to. */
  openPath: (path: string, kind: OpenKind) => Promise<void>;
  /** Recently opened entries per kind, most recent first. */
  recent: Record<OpenKind, RecentEntry[]>;
  clearRecent: (kind: OpenKind) => void;
  /** File > Close Folder: back to no project, and none reopened on the next start. Unsaved tabs are the caller's to settle first. */
  closeProject: () => void;
}

const RECENT_KEYS: Record<OpenKind, string> = {
  project: "yog-idle.recentProjects",
  folder: "yog-idle.recentFolders",
};
/** Whatever was opened last, of either kind — reopened on startup. */
const LAST_KEY = "yog-idle.lastOpened";
const MAX_RECENT = 8;

function baseName(path: string): string {
  return path.split(/[/\\]/).filter(Boolean).pop() ?? path;
}

function loadRecent(kind: OpenKind): RecentEntry[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(RECENT_KEYS[kind]) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((e): RecentEntry[] => {
      if (e && typeof e.root === "string" && typeof e.name === "string") return [{ root: e.root, name: e.name }];
      return [];
    });
  } catch {
    return [];
  }
}

function loadLast(): { root: string; kind: OpenKind } | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(LAST_KEY) ?? "null");
    if (parsed && typeof parsed === "object" && "root" in parsed && "kind" in parsed) {
      const { root, kind } = parsed as { root: unknown; kind: unknown };
      if (typeof root === "string" && (kind === "project" || kind === "folder")) return { root, kind };
    }
  } catch {
    // fall through
  }
  return null;
}

const ProjectContext = createContext<ProjectContextValue | null>(null);
/** One host for all workspace language servers, shared by every file tab. */
export const workspaceLspHost = tauriLspHost();
const NO_LANGUAGES: readonly LanguageInfo[] = [];

/**
 * The single source of truth for "what project is currently open" — Project
 * Explorer, the Build menu, and the Run toolbar all read from here, and the
 * File menu writes to it. Every successfully opened project/folder goes
 * to the front of its own small recent list (persisted in `localStorage`);
 * on startup whatever was opened last is reopened, if it still exists.
 */
export function ProjectProvider({ children }: { children: ReactNode }) {
  const [project, setProject] = useState<ProjectInfo | null>(null);
  const [disabledLanguageRoot,setDisabledLanguageRoot]=useState<string|null>(null);
  const pendingStops=useRef(new Map<string,ReturnType<typeof setTimeout>>());
  const openEpoch=useRef(0);
  const [catalog, setCatalog] = useState<{ root: string; languages: LanguageInfo[] } | null>(null);
  const root = project?.root ?? null;
  const languageServersEnabled = root !== null && disabledLanguageRoot !== root;
  useEffect(() => {
    if (!root || !languageServersEnabled) return;
    // StrictMode's setup/cleanup/setup for the same workspace is not an
    // actual close. Cancel the pending stop before attaching its views.
    clearTimeout(pendingStops.current.get(root));
    pendingStops.current.delete(root);
    let active = true;
    void workspaceLspHost.languages().then((languages) => {
      if (active) setCatalog({ root, languages });
    }).catch((failure) => {
      if (active) reportError(String(failure));
    });
    return () => {
      active = false;
      const timer=setTimeout(()=>{
        pendingStops.current.delete(root);
        void stopLspSessions(root);
      },0);
      pendingStops.current.set(root,timer);
    };
  }, [root, languageServersEnabled]);

  // Reopen in-memory documents on fresh servers when either the installed
  // profile or the saved SDK declaration changes. Initial baselines and
  // transient failed reads are not changes.
  const toolsStatus = useToolsStatus();
  const profileRevision = toolsStatus ? toolsStatus.profileRevision ?? "unavailable" : null;
  const sdkRevision = useProjectSdkRevision(root, project?.sdkSelection);
  const previousBindings = useRef<{ root: string; profile: string | null; sdk: string | null } | null>(null);
  const [restartRequest, setRestartRequest] = useState<{ root: string; revision: string } | null>(null);
  useEffect(() => {
    if (!root) { previousBindings.current = null; return; }
    const previous = previousBindings.current?.root === root ? previousBindings.current : null;
    const profile = profileRevision ?? previous?.profile ?? null;
    const sdk = sdkRevision ?? previous?.sdk ?? null;
    previousBindings.current = { root, profile, sdk };
    const changed = previous && (
      (previous.profile !== null && profile !== previous.profile) ||
      (previous.sdk !== null && sdk !== previous.sdk)
    );
    if (languageServersEnabled && changed) setRestartRequest({ root, revision: JSON.stringify([profile, sdk]) });
  }, [root, languageServersEnabled, profileRevision, sdkRevision]);

  // A separate effect runs only after a render without the old language
  // catalog; every editor has detached its old LSP extension before restart.
  const restartChain = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    if (!restartRequest) return;
    if (!root || !languageServersEnabled || restartRequest.root !== root) {
      setRestartRequest(null);
      return;
    }
    let active = true;
    // A second SDK save can arrive while the first server is shutting down.
    // Wait for that stop before starting a replacement; never let a stale
    // restart attach a catalog or re-open documents.
    restartChain.current = restartChain.current.then(async () => {
      if (!active) return;
      await stopLspSessions(root);
      if (!active) return;
      const languages = await workspaceLspHost.languages();
      if (active) {
        setCatalog({ root, languages });
        setRestartRequest(null);
      }
    }).catch((failure) => {
      if (active) {
        setCatalog(null);
        setRestartRequest(null);
        reportError(String(failure));
      }
    });
    return () => { active = false; };
  }, [root, languageServersEnabled, restartRequest]);

  function toggleLanguageServers() {
    if (!root) return;
    setCatalog(null);
    setDisabledLanguageRoot(disabled=>disabled===root?null:root);
  }
  const languages = languageServersEnabled && restartRequest?.root !== root && catalog?.root === root ? catalog.languages : NO_LANGUAGES;
  const [error, setError] = useState<string | null>(null);
  const [recent, setRecent] = useState<Record<OpenKind, RecentEntry[]>>(() => ({
    project: loadRecent("project"),
    folder: loadRecent("folder"),
  }));

  function updateRecent(kind: OpenKind, update: (prev: RecentEntry[]) => RecentEntry[]) {
    setRecent((prev) => {
      const next = update(prev[kind]);
      localStorage.setItem(RECENT_KEYS[kind], JSON.stringify(next));
      return { ...prev, [kind]: next };
    });
  }

  async function openPath(path: string, kind: OpenKind) {
    const epoch=++openEpoch.current;
    try {
      const opened = await invokeCommand<ProjectInfo>(yog.project.projectOpen, { path });
      if(epoch!==openEpoch.current)return;
      if (opened.root !== root) setDisabledLanguageRoot(null);
      setProject(opened);
      setError(null);
      const entry: RecentEntry = { root: opened.root, name: kind === "project" ? opened.name : baseName(opened.root) };
      updateRecent(kind, (prev) => [entry, ...prev.filter((e) => e.root !== opened.root && e.root !== path)].slice(0, MAX_RECENT));
      localStorage.setItem(LAST_KEY, JSON.stringify({ root: opened.root, kind }));
    } catch (err) {
      if(epoch!==openEpoch.current)return;
      setError(String(err));
      // Moved or deleted since — no point offering it again.
      updateRecent(kind, (prev) => prev.filter((e) => e.root !== path));
    }
  }

  function closeProject() {
    openEpoch.current++;
    setDisabledLanguageRoot(null);
    setProject(null);
    setError(null);
    localStorage.removeItem(LAST_KEY);
  }

  useEffect(() => {
    const last = loadLast();
    if (last) openPath(last.root, last.kind);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <ProjectContext.Provider value={{ project, languageServersEnabled, toggleLanguageServers, languages, error, openPath, recent, clearRecent: (kind) => updateRecent(kind, () => []), closeProject }}>
      {children}
    </ProjectContext.Provider>
  );
}

export function useProject(): ProjectContextValue {
  const ctx = useContext(ProjectContext);
  if (!ctx) throw new Error("useProject must be used within a ProjectProvider");
  return ctx;
}
