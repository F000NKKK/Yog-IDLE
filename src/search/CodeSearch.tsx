import { useEffect, useId, useMemo, useRef, useState } from "react";
import { bufferText, formatShortcut, getEditorView, Icon, IconButton, invokeCommand, languageFor, lspSession, openFile, QuickPick, type QuickPickFilter, type QuickPickItem, revealLine, searchWorkspaceSymbols, SymbolIcon, useFilesChanged, useWatchedFolders, useT } from "substrate-platform-ui";
import { useActiveFileTab, useOpenFiles } from "../openFiles/OpenFilesContext";
import { useProject, workspaceLspHost } from "../project/ProjectContext";
import { files } from "../project/files";
import { isWithin, samePath } from "../project/paths";
import { codeSymbolResults, mergeCodeSearchResults, type CodeSearchResult } from "./codeSearchResults";
import { searchDrafts, useSearchUi } from "./searchUi";
import "./search.css";
import { yog } from "../host.generated";

type Mode = "all" | "files" | "types" | "members" | "text";

/** Visual Studio's Code Search prefixes: the box's text starting with one is what selects the mode. */
const PREFIXES: Record<string, Mode> = { "f:": "files", "t:": "types", "m:": "members", "x:": "text" };

/** The mode a query's prefix selects (none: All) and the text searched for. */
function splitQuery(text: string): { mode: Mode; query: string } {
  const prefix = Object.keys(PREFIXES).find((p) => text.toLowerCase().startsWith(p));
  return prefix ? { mode: PREFIXES[prefix], query: text.slice(prefix.length).trimStart() } : { mode: "all", query: text };
}

/** `text` with its prefix swapped for `mode`'s — what clicking a tab does to the box. */
function withMode(text: string, mode: Mode): string {
  const rest = splitQuery(text).mode === "all" ? text : text.replace(/^\s*[a-z]:\s*/i, "");
  const prefix = Object.keys(PREFIXES).find((p) => PREFIXES[p] === mode);
  return prefix ? `${prefix} ${rest}` : rest;
}

interface Item extends QuickPickItem {
  result: CodeSearchResult;
}

/** `:42` or `:42,7` — go to that line (and column) in the current document. */
function parseLineQuery(query: string): { line: number; column?: number } | null {
  const m = /^:\s*(\d+)(?:\s*[,:]\s*(\d+))?\s*$/.exec(query);
  return m ? { line: Number(m[1]), column: m[2] ? Number(m[2]) : undefined } : null;
}

/**
 * Code Search (Ctrl+T / Ctrl+,): one box for files, types, members and
 * text across the project, as in Visual Studio 2022+. `f:`, `t:`, `m:`,
 * `x:` switch the mode (or the tabs, or Tab), `:42` goes to a line in the
 * current document.
 *
 * A popup that closes once a result is opened — or, docked (`onDock`, the
 * button in its field), a tool window that stays open across navigations.
 */
export function CodeSearch({ onClose, onDock, embedded, focusKey }: { onClose?: () => void; onDock?: () => void; embedded?: boolean; focusKey?: unknown }) {
  const t = useT();
  const { project, languages, languageServersEnabled } = useProject();
  const { tabs } = useOpenFiles();
  const activeTab = useActiveFileTab();
  // The box's whole text, prefix included — editing `x:` into `f:` switches the tab.
  const [text, setTextState] = useState(searchDrafts.codeQuery);
  const { mode, query } = splitQuery(text);
  const [results, setResults] = useState<CodeSearchResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The first query of a session re-checks the index against disk.
  const refreshed = useRef<string | null>(null);
  const [inventory, setInventory] = useState<{ root: string; paths: string[] } | null>(null);
  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  const requestSeq = useRef(0);

  const lineQuery = parseLineQuery(query);
  const root = project?.root ?? null;
  const watcher = useId();
  const [diskRevision, setDiskRevision] = useState(0);
  useWatchedFolders("code-search:" + watcher, root ? [root] : []);
  useFilesChanged(paths => {
    if (root && paths.some(path => samePath(path, root) || isWithin(path, root))) {
      refreshed.current = null;
      setDiskRevision(value => value + 1);
    }
  });
  // The tabs collection also changes for selection and other UI state.
  // Compare exact loaded source snapshots rather than an edit counter/hash.
  const overlays = useMemo(() => tabs.filter(tab => tab.textLoaded && root && isWithin(tab.path, root))
    .map(tab => ({path:tab.path,text:bufferText(tab)})).sort((a,b)=>a.path.localeCompare(b.path)), [tabs,root]);
  const stableOverlays = useRef(overlays);
  if (stableOverlays.current.length !== overlays.length || overlays.some((item,index) =>
      item.path !== stableOverlays.current[index].path || item.text !== stableOverlays.current[index].text)) stableOverlays.current=overlays;
  const documents = mode === "files" ? null : stableOverlays.current;
  const input = useMemo(()=>({root,query,mode,documents,diskRevision,inventory,languageServersEnabled,languages}),[root,query,mode,documents,diskRevision,inventory,languageServersEnabled,languages]);
  const liveInput = useRef(input);
  liveInput.current = input;
  const [publishedInput, setPublishedInput] = useState<typeof input | null>(null);


  const filters: QuickPickFilter[] = [
    { id: "all", label: t("All") },
    { id: "files", label: t("Files"), prefix: "f:" },
    { id: "types", label: t("Types"), prefix: "t:" },
    { id: "members", label: t("Members"), prefix: "m:" },
    { id: "text", label: t("Text"), prefix: "x:" },
  ];

  function setText(next: string) {
    searchDrafts.codeQuery = next;
    setTextState(next);
  }

  useEffect(() => { refreshed.current = null; }, [root]);

  useEffect(() => {
    if (!root || !languageServersEnabled) return;
    let active = true;
    void files.projectItems(root).then(entries => {
      if (active) setInventory({ root, paths: entries.filter(entry => entry.kind === "file").map(entry => entry.path) });
    }).catch(() => {
      if (active) setInventory({ root, paths: [] });
    });
    return () => { active = false; };
  }, [root, languageServersEnabled, diskRevision]);

  useEffect(() => {
    const seq = ++requestSeq.current;
    const cancellation = new AbortController();
    const current = () => seq === requestSeq.current && !cancellation.signal.aborted && liveInput.current === input;
    setResults([]);
    setError(null);
    if (!root || lineQuery || query.trim() === "") {
      setBusy(false);
      return;
    }
    const symbols = mode === "all" || mode === "types" || mode === "members";
    const fileSearch = mode === "all" || mode === "files" || mode === "text";
    const limit = mode === "text" ? 100 : 200;
    setBusy(true);
    const timer = setTimeout(() => {
      let fileRows: CodeSearchResult[] = [];
      let symbolRows: CodeSearchResult[] = [];
      const publish = () => {
        if (current()) { setResults(mergeCodeSearchResults(fileRows, symbolRows, limit)); setPublishedInput(input); }
      };
      const disk = fileSearch ? (async () => {
        try {
          const refresh = mode !== "text" && refreshed.current !== root;
          if (mode !== "text") refreshed.current = root;
          const documents = mode === "text" ? input.documents ?? [] : [];
          fileRows = await invokeCommand<CodeSearchResult[]>(yog.code.codeSearch, {
            request: { root, query, mode: mode === "text" ? "text" : "files", refresh, limit, documents },
          });
          publish();
        } catch (failure) {
          if (current()) setError(String(failure));
        }
      })() : Promise.resolve();
      const semantic = symbols ? (async () => {
        if (!languageServersEnabled) {
          if (current() && !fileSearch) setError(t("Enable language servers to search declarations."));
          return;
        }
        // Discover languages from the product catalog, never from hand-coded
        // Rust/Yog syntax. A closed file's language can start on search.
        const paths = [...(inventory?.root === root ? inventory.paths : []), ...tabsRef.current.map(tab => tab.path).filter(path => isWithin(path, root))];
        const ids = new Set(paths.flatMap(path => {
          const language = languageFor(languages, path);
          return language?.hasServer ? [language.id] : [];
        }));
        if (!current()) return;
        const sessions = [...ids].map(id => lspSession(workspaceLspHost, root, id));
        const publishSymbols = (found: { hits: Parameters<typeof codeSymbolResults>[0] }) => {
          if (!current()) return;
          symbolRows = codeSymbolResults(found.hits, mode, query);
          publish();
        };
        const found = await searchWorkspaceSymbols(root, query, sessions, cancellation.signal, publishSymbols);
        if (!found || !current()) return;
        if (!fileSearch && !found.providers && (inventory?.root === root || !languages.length)) {
          setError(found.failed ? t("Language server search failed.") : t("No language server provides declaration search."));
        }
      })() : Promise.resolve();
      void Promise.allSettled([disk, semantic]).then(() => { if (current()) setBusy(false); });
    }, mode === "text" ? 200 : 120);
    return () => { clearTimeout(timer); cancellation.abort(); };
  }, [input, root, query, mode, lineQuery !== null, inventory, languageServersEnabled, languages, t]);

  const items = useMemo<Item[]>(
    () =>
      (publishedInput === input ? results : []).map(r => ({
        key: JSON.stringify([r.path, r.line, r.column, r.kind, r.name, r.container]),
        icon: <SymbolIcon kind={r.kind} size={16} />,
        label: r.name,
        highlights: r.highlights,
        description: r.container ?? undefined,
        detail: r.kind === "file" && r.line === null ? undefined : `${r.relPath}${r.line ? `:${r.line}` : ""}`,
        result: r,
      })),
    [results, publishedInput, input],
  );

  function accept(item: Item) {
    if(publishedInput !== liveInput.current) return;
    const r = item.result;
    onClose?.();
    openFile({ path: r.path, line: r.line ?? undefined, column: r.column ?? undefined });
  }

  function acceptQuery(): boolean {
    if (!lineQuery || !activeTab) return false;
    const view = getEditorView(activeTab.path);
    if (!view) return false;
    onClose?.();
    revealLine(view, lineQuery.line, lineQuery.column);
    return true;
  }

  let emptyText: string;
  if (lineQuery) {
    emptyText = activeTab
      ? t("Press Enter to go to line {line} in {file}", { line: lineQuery.line, file: activeTab.name })
      : t("Open a document to go to a line in it.");
  } else if (!root) emptyText = t("Open a project or folder to search its code. Type :line to go to a line.");
  else if (error) emptyText = error;
  else if (query.trim() === "") emptyText = t("Type to search files, types, members and text.");
  else if (busy) emptyText = t("Searching…");
  else emptyText = t("No results found.");

  return (
    <QuickPick<Item>
      query={text}
      onQueryChange={setText}
      placeholder={t("Search code ({keys}) — f: files, t: types, m: members, x: text, :line", { keys: formatShortcut("ctrl+t") })}
      filters={filters}
      activeFilter={mode}
      onFilterChange={(id) => setText(withMode(text, id as Mode))}
      items={lineQuery ? [] : items}
      busy={busy}
      emptyText={emptyText}
      onAccept={(item) => accept(item)}
      onAcceptQuery={acceptQuery}
      onClose={onClose}
      embedded={embedded}
      focusKey={focusKey}
      fieldActions={
        onDock && (
          <IconButton title={t("Keep open as a tool window")} onClick={onDock}>
            <Icon name="float" />
          </IconButton>
        )
      }
      footer={
        <>
          <span>
            <span className="idle-code-search-footer-key">↑↓</span> {t("navigate")}
          </span>
          <span>
            <span className="idle-code-search-footer-key">Enter</span> {t("open")}
          </span>
          <span>
            <span className="idle-code-search-footer-key">Tab</span> {t("next filter")}
          </span>
          <span>
            <span className="idle-code-search-footer-key">:</span>
            {t("line")}
          </span>
        </>
      }
    />
  );
}

/** Code Search docked as a tool window: opening a result leaves it open. */
export function CodeSearchPanel() {
  const request = useSearchUi().codeSearch;
  return (
    <div className="idle-code-search-panel">
      <CodeSearch embedded focusKey={request?.seq} />
    </div>
  );
}
