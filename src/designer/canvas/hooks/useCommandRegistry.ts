// The Edit menu's and Toolbox's commands, registered for this document.

import { useEffect, useRef } from "react";
import { registerDocumentCommands, type ContextMenuItem } from "substrate-platform-ui";
import { findNode, findParent } from "../../model/yui";
import type { ScreenDesignerProps } from "../../view/ScreenDesigner";
import { clipboard } from "../designerModel";
import type { DesignerDocument } from "../useDesignerDocument";
import type { DesignerEdits } from "../useDesignerEdits";

/** The Edit menu's and Toolbox's commands, registered for this document. */
export function useCommandRegistry(props: ScreenDesignerProps, designerDocument: DesignerDocument, designerEdits: DesignerEdits) {
  const { path, readOnly, link } = props;
  const { sessionRef, select, t } = designerDocument;
  const { addWidget, movable, deleteSelection, copySelection, paste, duplicate, reorder, nudge } = designerEdits;
  // ── Commands (Edit menu, Toolbox, keys) ───────────────────────────────────

  const commands = useRef({ deleteSelection, copySelection, paste, duplicate, addWidget, select, reorder, nudge });
  commands.current = { deleteSelection, copySelection, paste, duplicate, addWidget, select, reorder, nudge };

  useEffect(
    () =>
      registerDocumentCommands(path, {
        hasSelection: () => {
          const s = sessionRef.current;
          return !!s && movable(s.doc, s.selection).length > 0;
        },
        cut: () => commands.current.copySelection() && commands.current.deleteSelection(),
        copy: () => void commands.current.copySelection(),
        canPaste: () => !readOnly && !!clipboard,
        paste: () => commands.current.paste(),
        selectAll: () => {
          const s = sessionRef.current;
          if (s) commands.current.select(s.doc.root.children.map((c) => c.uid));
        },
        delete: () => commands.current.deleteSelection(),
        preferred: link?.preferred,
      }),
    [path, readOnly, link]
  );

  // Canvas and outline expose the same actions, against the same selection.
  // Right-clicking an unselected node targets that node, not an earlier selection.
  function menuItems(uid?: string): (ContextMenuItem & { label: string })[] {
    const s = sessionRef.current;
    if (!s) return [];
    const selected = uid && !s.selection.includes(uid) ? [uid] : s.selection;
    const canEdit = !readOnly;
    const hasMovable = movable(s.doc, selected).length > 0;
    const run = (action: () => void) => () => {
      const current = sessionRef.current;
      if (!current || (uid && !findNode(current.doc.root, uid))) return;
      if (uid && !current.selection.includes(uid)) commands.current.select([uid]);
      action();
    };
    return [
      { label: t("Cut"), shortcut: "Ctrl+X", disabled: !canEdit || !hasMovable, onSelect: run(() => { if (commands.current.copySelection()) commands.current.deleteSelection(); }) },
      { label: t("Copy"), shortcut: "Ctrl+C", disabled: !hasMovable, onSelect: run(() => void commands.current.copySelection()) },
      { label: t("Paste"), shortcut: "Ctrl+V", disabled: !canEdit || !clipboard, onSelect: run(() => void commands.current.paste()) },
      { label: t("Duplicate"), shortcut: "Ctrl+D", disabled: !canEdit || !hasMovable, onSelect: run(() => void commands.current.duplicate()) },
      { label: t("Delete"), shortcut: "Delete", disabled: !canEdit || !hasMovable, destructive: true, onSelect: run(() => void commands.current.deleteSelection()) },
      { label: t("Bring to Front"), disabled: !canEdit || !hasMovable, onSelect: run(() => commands.current.reorder(true)), separatorBefore: true },
      { label: t("Send to Back"), disabled: !canEdit || !hasMovable, onSelect: run(() => commands.current.reorder(false)) },
      { label: t("Select Parent"), shortcut: "Escape", disabled: selected.length === 0 || selected[0] === s.doc.root.uid, separatorBefore: true,
        onSelect: run(() => { const current = sessionRef.current; if (!current) return; const parent = findParent(current.doc.root, current.selection[0]); commands.current.select(parent ? [parent.uid] : []); }) },
    ];
  }
  return { commands, menuItems };
}

/** What `useCommandRegistry` gives. */
export type CommandRegistry = ReturnType<typeof useCommandRegistry>;
