import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { expect, it, vi } from "vitest";
import { scriptNavigation, semanticMarks, showSemanticMarks } from "./semanticDecorations";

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
