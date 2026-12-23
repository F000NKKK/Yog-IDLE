import { ensureSyntaxTree } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { yogScriptLanguage } from "@yog/script-language";

function tokens(doc: string): Array<[string, string]> {
  const state = EditorState.create({ doc, extensions: [yogScriptLanguage] });
  const tree = ensureSyntaxTree(state, doc.length, 1000);
  if (!tree) throw new Error("Yog Script did not finish highlighting the sample");
  const spans: Array<[string, string]> = [];
  tree.iterate({
    enter: (node) => {
      if (node.type !== tree.type) spans.push([node.name, doc.slice(node.from, node.to)]);
    },
  });
  return spans;
}

describe("Yog Script highlighting", () => {
  it("uses compiler vocabulary and does not highlight escaped keywords", () => {
    expect(tokens("server component Quote { saved synced f64 @if = 2.5e-2f64; }")).toEqual([
      ["keyword", "server"], ["keyword", "component"], ["keyword", "saved"], ["keyword", "synced"],
      ["typeName", "f64"], ["operator", "="], ["number", "2.5e-2f64"],
    ]);
  });

  it("keeps statements distinct from declaration and type keywords", () => {
    const source = "class Probe { static i32 Run() { if (true) { for (;;) { break; } } else while (false) { continue; } return 0; } }";
    expect(tokens(source).filter(([kind]) => kind === "controlKeyword").map(([, word]) => word))
      .toEqual(["if", "for", "break", "else", "while", "continue", "return"]);
    expect(tokens(source)).toContainEqual(["keyword", "class"]);
    expect(tokens(source)).toContainEqual(["typeName", "i32"]);
  });

  it("does not guess the role of user identifiers before the analyzer replies", () => {
    const names = new Set(["Mode", "Idle", "Reader", "reader", "Read", "value"]);
    const code = [
      "enum Mode { Idle }",
      "class Reader { i32 Read() => 0; }",
      "i32 Use(Reader reader) { let value = reader.Read(); return Reader.; }",
    ].join("\n");
    expect(tokens(code).filter(([, word]) => names.has(word))).toEqual([]);
  });

  it("preserves nested multiline comments and returns to code on the same line", () => {
    expect(tokens("1+/* outer\n  /* nested */\n  component */return 0xA_F")).toEqual([
      ["number", "1"], ["operator", "+"], ["blockComment", "/* outer"], ["blockComment", "  /* nested */"],
      ["blockComment", "  component */"], ["controlKeyword", "return"], ["number", "0xA_F"],
    ]);
  });

  it("highlights interpolation expressions without interpreting verbatim or raw escapes", () => {
    const source = 'return @"C:\\mods\\{{cache}} {Measure(12, 3):F2} ""ok""";\n"""line\nreturn {5}"""; null';
    const result = tokens(source);
    expect(result.filter(([kind]) => kind === "keyword" || kind === "controlKeyword")).toEqual([["controlKeyword", "return"], ["keyword", "null"]]);
    expect(result.filter(([kind]) => kind === "number")).toEqual([["number", "12"], ["number", "3"]]);
    expect(result).toContainEqual(["string", ":F2"]);
    expect(result).toContainEqual(["string", 'return {5}"""']);
  });

  it("separates characters and lifetimes, and versions from following operators", () => {
    expect(tokens("mc 1.20.1..26.2; '界' 'scope 0b10_11 20t")).toEqual([
      ["number", "1.20.1"], ["operator", ".."],
      ["number", "26.2"], ["character", "'界'"], ["labelName", "'scope"],
      ["number", "0b10_11"], ["number", "20t"],
    ]);
  });
});
