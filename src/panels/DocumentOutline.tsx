import { useMemo } from "react";
import { yui } from "../data/yogIds.generated";
import { DocumentSymbolOutline, Tree, type TreeNode } from "substrate-platform-ui";
import { useActiveDesigner, type ActiveDesigner } from "../designer/view/activeDesigner";
import { useActiveFileTab } from "../openFiles/OpenFilesContext";
import { isComponentDoc } from "../designer/model/components";
import { isContainer, isPropertyElement, type YuiNode } from "../designer/model/yui";

/** Has children in the outline: containers, and a component document's root (declarations + body). */
const branches = (n: YuiNode) => isContainer(n) || isComponentDoc(n);

function toTree(node: YuiNode): TreeNode<YuiNode> {
  const named = node.attrs.id ?? (node.kind === yui.COMPONENT || node.kind === yui.PROPERTY || node.kind === yui.EVENT ? node.attrs.name : undefined);
  return {
    id: node.uid,
    label: named ? `${named} (${node.kind})` : node.kind,
    children: branches(node) ? node.children.filter((c) => !isPropertyElement(c)).map(toTree) : undefined,
    data: node,
  };
}

/** The designer owns its widget tree; all text documents use the shared language-neutral outline. */
export function DocumentOutline() {
  const active = useActiveFileTab();
  const designer = useActiveDesigner();
  return designer && designer.path === active?.path
    ? <DesignerOutline designer={designer} />
    : <DocumentSymbolOutline path={active?.path} />;
}

/** Visual Studio's visual outline keeps selection in sync with the canvas. */
function DesignerOutline({ designer }: { designer: ActiveDesigner }) {
  const nodes = useMemo(() => [toTree(designer.doc.root)], [designer]);
  const expanded = useMemo(() => {
    const ids = new Set<string>();
    const visit = (n: YuiNode) => {
      if (branches(n)) ids.add(n.uid);
      n.children.forEach(visit);
    };
    visit(designer.doc.root);
    return ids;
  }, [designer]);
  return (
    <Tree
      key={designer.path}
      nodes={nodes}
      defaultExpandedIds={expanded}
      selectedIds={new Set(designer.selection)}
      onSelectionChange={(ids) => designer.select([...ids])}
      onActivate={() => designer.focus()}
      getMenuItems={(node) => designer.menuItems(node.id).map(({ label, onSelect, shortcut, disabled, destructive, separatorBefore }) => ({
        label, onSelect, shortcut, disabled, destructive, separatorBefore,
      }))}
    />
  );
}
