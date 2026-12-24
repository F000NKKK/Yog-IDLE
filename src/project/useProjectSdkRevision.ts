import { useEffect, useRef, useState } from "react";
import { invokeCommand, useFilesChanged, useWatchedFolders } from "substrate-platform-ui";
import { yog } from "../host.generated";
import { file } from "../data/yogIds.generated";

export type ManifestSdk =
  | { kind: "default" }
  | { kind: "selected"; version: string }
  | { kind: "invalid" };

function key(selection: ManifestSdk | null | undefined): string | null {
  if (selection === null) return "unreadable";
  if (!selection || !["default", "selected", "invalid"].includes(selection.kind)) return null;
  return selection.kind === "selected"
    ? typeof selection.version === "string" ? JSON.stringify(["selected", selection.version]) : null
    : selection.kind;
}

/** Match only this absolute manifest, including Windows extended paths. */
function watchedPath(path: string) {
  const normalized = path.replace(/\\/g, "/")
    .replace(/^\/\/\?\/UNC\//i, "//")
    .replace(/^\/\/\?\//, "")
    .replace(/\/+$/, "");
  return /^[a-z]:\//i.test(normalized) || normalized.startsWith("//")
    ? normalized.toLowerCase()
    : normalized;
}

function manifestPath(root: string) {
  return watchedPath(`${root.replace(/[/\\]+$/, "")}/${file.MANIFEST}`);
}

/** Re-read only the saved declaration. Coalesce bursts and fence old roots. */
export function useProjectSdkRevision(root: string | null, initial?: ManifestSdk | null): string | null {
  const initialKey = key(initial);
  const [snapshot, setSnapshot] = useState<{ root: string; key: string } | null>(null);
  const refresh = useRef<() => void>(() => {});
  useWatchedFolders("project-sdk", root ? [root] : []);
  useFilesChanged((paths) => {
    if (root && paths.some(path => watchedPath(path) === manifestPath(root))) refresh.current();
  });

  useEffect(() => {
    if (!root) return;
    let disposed = false;
    let running = false;
    let pending = false;
    setSnapshot(initialKey === null ? null : { root, key: initialKey });
    const read = () => {
      if (disposed) return;
      if (running) { pending = true; return; }
      running = true;
      const done = (selection: ManifestSdk | undefined) => {
        running = false;
        if (disposed) return;
        if (pending) {
          pending = false;
          read();
          return;
        }
        // A malformed partial save or a failed read must not replace the
        // last valid declaration with the default profile.
        const revision = key(selection);
        if (revision !== null && revision !== "unreadable") {
          setSnapshot(previous => previous?.root === root && previous.key === revision ? previous : { root, key: revision });
        }
      };
      void invokeCommand<ManifestSdk>(yog.project.projectSdkSelection, { projectRoot: root })
        .then(done, () => done(undefined));
    };
    refresh.current = read;
    window.addEventListener("focus", read);
    read();
    return () => {
      disposed = true;
      refresh.current = () => {};
      window.removeEventListener("focus", read);
    };
  }, [root, initialKey]);
  return snapshot?.root === root ? snapshot.key : initialKey;
}
