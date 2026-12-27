// What Yog-IDLE publishes into substrate-platform-ui's global selection
// (`setSelection`), and the glue that keeps it — and Project Explorer —
// right when a selected file is renamed or deleted, whichever panel did it.
// The Properties window reads it back through `useSelection`.

import { activatePropertyContext, getCurrentSelection, renameProjectEntry, reportError, setSelection, t } from "substrate-platform-ui";
import { isWithin, renamedPath } from "../project/paths";
import { files } from "../project/files";
import { assertTargetPathChange } from "../projectProperties/scriptTargets";

export interface IdeSelectionData {
  path: string;
}

export type SelectionSource = "explorer" | "editor";

export function selectPath(path: string, kind: "file" | "folder", source: SelectionSource): void {
  setSelection({ id: path, kind, data: { path }, source });
}

/**
 * What focusing a document window shows in Properties, as in Visual
 * Studio: the window's own context (a designer's selected element) when it
 * has one, else its file.
 */
export function selectDocument(path: string): void {
  if (!activatePropertyContext(path)) selectPath(path, "file", "editor");
}

export function selectMultiple(count: number, source: SelectionSource): void {
  setSelection({ id: `multiple:${count}`, kind: "multiple", data: { path: "" }, source });
}

/** A rename (from Explorer or Properties) — a selection at or under `from` follows it to `to`. */
export function selectionPathRenamed(from: string, to: string): void {
  const current = getCurrentSelection<IdeSelectionData>();
  if (!current || current.kind === "multiple" || !isWithin(current.data.path, from)) return;
  const path = to + current.data.path.slice(from.length);
  setSelection({ ...current, id: path, data: { path } });
}

/** A delete — a selection at or under `path` is gone with it. */
export function selectionPathRemoved(path: string): void {
  const current = getCurrentSelection<IdeSelectionData>();
  if (current && current.kind !== "multiple" && isWithin(current.data.path, path)) setSelection(null);
}

/** Refresh an explorer after a file move has committed. */
type ExplorerRenamed = (from: string, to: string) => Promise<void>;
let explorerRenamed: ExplorerRenamed | null = null;

export function registerExplorerRenamed(refresh: ExplorerRenamed): () => void {
  explorerRenamed = refresh;
  return () => {
    if (explorerRenamed === refresh) explorerRenamed = null;
  };
}

/** One file/folder rename route for the explorer and Properties.
 * Substrate coordinates LSP edits with the native exclusive move. The
 * product only supplies the path and refreshes its tabs and selection. */
export async function renamePath(root: string, path: string, newName: string, kind: "file" | "folder", pathRenamed: (from: string, to: string) => void, currentTabs: () => readonly { path: string; dirty: boolean }[] = () => []): Promise<boolean> {
  const to = renamedPath(path, newName);
  if (to === path) return false;
  if (to.toLowerCase() !== path.toLowerCase()) {
    const taken = await files.info(to).then(() => true, () => false);
    if (taken) throw new Error(t('"{name}" already exists.', { name: newName }));
  }
  if (!await renameProjectEntry(root, { from: path, to, kind }, () => { assertTargetPathChange([path, to], currentTabs(), kind === "folder"); return files.rename(path, to); })) return false;
  pathRenamed(path, to);
  selectionPathRenamed(path, to);
  // A tree refresh failure is not a filesystem failure: the move has committed.
  try { await explorerRenamed?.(path, to); }
  catch (error) { reportError(String(error)); }
  return true;
}
