// Switching a file between its code and its designer.

import { EDITOR_KIND, editorProvidersFor, fileNameOf, type FileTreeNode, generalEditorProviders, openFile } from "substrate-platform-ui";
import { codeBehindPair } from "../explorerModel";
import { findNode } from "../projectTree";
import { files } from "../../../project/files";
import { yuiLanguage } from "../../../designer/model/yui";
import type { ExplorerTreeView } from "../useExplorerTreeView";

/** Switching a file between its code and its designer. */
export function useViewSwitch(explorerTreeView: ExplorerTreeView) {
  const { projectItems, shownNodes, tabs } = explorerTreeView;
  /** What each command does to the node it's invoked on (the focused one, from the toolbar and the keyboard). */
  async function pairOf(node: FileTreeNode) {
    const pair = codeBehindPair(node.id);
    if (!pair) return null;
    const exists = (path: string) => !!findNode(shownNodes, path) || !!projectItems?.has(path);
    if (!exists(pair.screen)) return null;
    // The root selector, not whichever sibling happens to exist, decides the language.
    const content = tabs.find((tab) => tab.path === pair.screen && tab.textLoaded)?.content
      ?? await files.read(pair.screen).catch(() => null);
    const language = content !== null ? yuiLanguage(content) : null;
    if (!language) return null;
    const selected = codeBehindPair(node.id, language);
    return selected && exists(selected.code) ? selected : null;
  }

  /** The file's designer view (`.yui`, `.yblock`…), if it has one. */
  function designerView(path: string) {
    return editorProvidersFor(path).find((p) => p.kind === EDITOR_KIND.designer);
  }

  /** F7, as in Visual Studio: a screen's code-behind, else the file in a code editor. */
  async function viewCode(node: FileTreeNode) {
    if (node.kind !== "file") return;
    const pair = await pairOf(node);
    if (pair && node.id === pair.screen) {
      openFile({ path: pair.code, name: fileNameOf(pair.code) });
      return;
    }
    const code = editorProvidersFor(node.id).find((p) => p.kind === EDITOR_KIND.text) ?? generalEditorProviders().find((p) => p.kind === EDITOR_KIND.text);
    openFile({ path: node.id, name: node.name, view: code?.id });
  }

  /** Shift+F7: a code-behind's screen, else the file's designer. */
  async function viewDesigner(node: FileTreeNode) {
    if (node.kind !== "file") return;
    const pair = await pairOf(node);
    if (pair && node.id === pair.code) {
      openFile({ path: pair.screen, name: fileNameOf(pair.screen) });
      return;
    }
    const designer = designerView(node.id);
    if (designer) openFile({ path: node.id, name: node.name, view: designer.id });
  }

  return { pairOf, designerView, viewCode, viewDesigner };
}

/** What `useViewSwitch` gives. */
export type ViewSwitch = ReturnType<typeof useViewSwitch>;
