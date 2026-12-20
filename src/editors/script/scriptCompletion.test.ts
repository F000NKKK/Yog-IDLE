import { CompletionContext } from "@codemirror/autocomplete";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { expect, it } from "vitest";
import { languageCompletionSource } from "substrate-platform-ui";
import { scriptLanguageProvider } from "./scriptLanguageProvider";

it("uses the CLI's in-scope bindings and whole-word UTF-16 replacement range", async () => {
  const text = "i32 Use(i32 value) { /* 🧪 */ let valNext = 3; return valTypo; }";
  const from = text.lastIndexOf("valTypo");
  const view = new EditorView({ state: EditorState.create({doc: text}) });
  try {
    const complete = languageCompletionSource(scriptLanguageProvider("Usage.ys"));
    const result = await complete(new CompletionContext(view.state, from + 3, true, view));
    expect(result).toEqual({
      from,
      filter: false,
      to: from + "valTypo".length,
      options: [{ label: "valNext", type: "variable" }, { label: "value", type: "variable" }],
    });

    const stale = complete(new CompletionContext(view.state, from + 3, true, view));
    view.dispatch({ changes: { from: 0, insert: "// new buffer\n" } });
    expect(await stale).toBeNull();
  } finally { view.destroy(); }
});
