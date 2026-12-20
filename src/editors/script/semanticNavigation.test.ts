import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { getEditorView, openFile } from "substrate-platform-ui";
import { expect, it, vi } from "vitest";
import { scriptDocumentationAt, scriptNavigation, semanticMarks, showSemanticMarks } from "./semanticDecorations";

vi.mock("substrate-platform-ui", async (original) => {
  const actual = await original<typeof import("substrate-platform-ui")>();
  return { ...actual, getEditorView: vi.fn(), openFile: vi.fn() };
});

it("jumps by F12 and Shift-click only for a current compiler-resolved token", () => {
  const source = "// 🧪\ni32 Use(i32 value) => value;";
  const bytes = (at: number) => new TextEncoder().encode(source.slice(0, at)).length;
  const declaration = source.indexOf("value");
  const reference = source.lastIndexOf("value");
  const referenceToken = {
    start: bytes(reference), end: bytes(reference + 5), kind: "parameter" as const,
    definition: { start: bytes(declaration), end: bytes(declaration + 5) },
  };
  const editor = new EditorView({
    state: EditorState.create({ doc: source, extensions: [semanticMarks, scriptNavigation] }),
    parent: document.body,
  });
  try {
    showSemanticMarks(editor, source, [referenceToken]);
    editor.dispatch({ selection: { anchor: reference + 5 } });
    const f12 = () => editor.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key: "F12", bubbles: true, cancelable: true }));
    expect(f12()).toBe(false);
    expect(editor.state.selection.main.from).toBe(declaration);
    expect(editor.state.selection.main.to).toBe(declaration + 5);
    vi.spyOn(editor, "posAtCoords").mockReturnValue(reference + 2);
    const click = new MouseEvent("mousedown", { button: 0, shiftKey: true, bubbles: true, cancelable: true });
    editor.contentDOM.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(editor.state.selection.main.from).toBe(declaration);
    editor.dispatch({ changes: { from: 0, insert: "// changed\n" }, selection: { anchor: reference + 11 } });
    showSemanticMarks(editor, source, [referenceToken]);
    expect(f12()).toBe(true);
    expect(editor.state.selection.main.from).toBe(reference + 11);
  } finally { editor.destroy(); }
});

it("shows docs by declaration span and follows only compiler-resolved references", () => {
  const source = "// 🧪\nconst i32 Limit = 2;\ni32 Use() => Limit;";
  const declaration = source.indexOf("Limit");
  const reference = source.lastIndexOf("Limit");
  const bytes = (at: number) => new TextEncoder().encode(source.slice(0, at)).length;
  const start = bytes(declaration);
  const end = bytes(declaration + 5);
  const editor = new EditorView({
    state: EditorState.create({ doc: source, extensions: [semanticMarks] }),
    parent: document.body,
  });
  try {
    showSemanticMarks(editor, source, [
      { start, end, kind: "constant", documentation: "The **limit**." },
      { start: bytes(reference), end: bytes(reference + 5), kind: "constant", definition: { start, end } },
    ]);
    expect(scriptDocumentationAt(editor, declaration)?.documentation).toBe("The **limit**.");
    expect(scriptDocumentationAt(editor, reference)).toEqual({ from: reference, to: reference + 5, documentation: "The **limit**." });
    expect(scriptDocumentationAt(editor, reference + 5)).toBeUndefined();
    editor.dispatch({ changes: { from: 0, insert: "// changed\n" } });
    expect(scriptDocumentationAt(editor, declaration + 11)).toBeUndefined();
  } finally { editor.destroy(); }
});

it("opens a sibling at its declared position and avoids a stale jump in an edited tab", () => {
  const path = "/project/src/Reader.ys";
  const line = "  static i32 Read() => 3;";
  const source = "Read()";
  const initial = new EditorView({
    state: EditorState.create({ doc: source, extensions: [semanticMarks, scriptNavigation] }),
    parent: document.body,
  });
  const destination = new EditorView({ state: EditorState.create({ doc: "\n" + line }) });
  vi.mocked(getEditorView).mockReturnValue(destination);
  const f12 = () => initial.contentDOM.dispatchEvent(new KeyboardEvent("keydown", {
    key: "F12", bubbles: true, cancelable: true,
  }));
  try {
    showSemanticMarks(initial, source, [{
      start: 0, end: 4, kind: "method",
      project_definition: { path, line: 2, column: 14, line_text: line },
      documentation: "Returns **three**.",
      signature: "static i32 Read()",
    }]);
    expect(f12()).toBe(false);
    expect(openFile).toHaveBeenLastCalledWith({ path, line: 2, column: 14 });
    expect(scriptDocumentationAt(initial, 1)?.documentation).toBe("Returns **three**.");
    expect(scriptDocumentationAt(initial, 1)?.signature).toBe("static i32 Read()");
    destination.dispatch({ changes: { from: 0, insert: "// changed\n" } });
    expect(f12()).toBe(false);
    expect(openFile).toHaveBeenLastCalledWith({ path });
  } finally {
    vi.mocked(getEditorView).mockReset();
    vi.mocked(openFile).mockReset();
    destination.destroy();
    initial.destroy();
  }
});
