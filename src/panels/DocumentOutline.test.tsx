import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { CodeEditor, LspSession, lspExtension, type LspHost, ThemeProvider, StateStoreProvider, localStorageStore } from "substrate-platform-ui";
import { DocumentOutline } from "./DocumentOutline";
import { setActiveDesigner } from "../designer/view/activeDesigner";
import { parseYui } from "../designer/model/yui";

const state = vi.hoisted(() => ({ activePath: "/w/code.ys" }));
vi.mock("../openFiles/OpenFilesContext", () => ({
  useActiveFileTab: () => state.activePath ? { path: state.activePath } : null,
}));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}), emit: vi.fn(async () => {}) }));

it("routes active text and designer tabs to their own outlines, ignoring an inactive designer", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const source = "i32 Compute(i32 value) => value;";
  const wire = {
    name: "Compute", kind: 12, detail: "i32 Compute(i32 value)",
    range: { start: { line: 0, character: 0 }, end: { line: 0, character: source.length } },
    selectionRange: { start: { line: 0, character: 4 }, end: { line: 0, character: 11 } },
  };
  const host: LspHost = {
    languages: async () => [], start: async () => ({ documentSymbolProvider: true }),
    request: async <T,>(_root: string, _language: string, method: string) =>
      (method === "textDocument/documentSymbol" ? [wire] : null) as T,
    notify: async () => {}, didOpen: async () => {}, didClose: async () => {}, didChange: async () => {},
    didSave: async () => {}, stop: async () => {}, onNotification: async () => () => {}, onOutput: async () => () => {},
  };
  const session = new LspSession(host, "/w", "generic");
  const path = "/w/code.ys", designerPath = "/w/screen.yui";
  const extensions = [lspExtension(session, path)];
  const doc = parseYui('<Screen><Button id="action" /></Screen>');
  const select = vi.fn(), focus = vi.fn();
  const designer = { path: designerPath, doc, selection: [doc.root.children[0].uid], select, focus,
    addWidget: vi.fn(), menuItems: () => [] };
  const parent = document.body.appendChild(document.createElement("div")), mount = createRoot(parent);
  const render = () => mount.render(<ThemeProvider><StateStoreProvider store={localStorageStore}>
    <CodeEditor path={path} content={source} onChange={() => {}} extensions={extensions} />
    <div id="outline"><DocumentOutline /></div>
  </StateStoreProvider></ThemeProvider>);
  try {
    await act(async () => { setActiveDesigner(designer); render(); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 250)); });
    const panel = parent.querySelector("#outline")!;
    expect(panel.textContent).toContain("i32 Compute(i32 value)");
    expect(panel.textContent).not.toContain("action (Button)");
    expect(panel.querySelector(".sp-document-symbol-outline")).not.toBeNull();
    await act(async () => { state.activePath = designerPath; render(); });
    expect(panel.querySelector(".sp-document-symbol-outline")).toBeNull();
    const row = panel.querySelector<HTMLElement>(".sp-tree-row[data-selected]")!;
    expect(row.textContent).toBe("action (Button)");
    await act(async () => row.click());
    expect(select).toHaveBeenCalledWith([doc.root.children[0].uid]);
    await act(async () => { state.activePath = path; render(); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 250)); });
    expect(panel.textContent).toContain("i32 Compute(i32 value)");
    expect(panel.textContent).not.toContain("action (Button)");
  } finally {
    await act(async () => { mount.unmount(); setActiveDesigner(null); });
    state.activePath = path; parent.remove(); await session.stop(); vi.unstubAllGlobals();
  }
});
