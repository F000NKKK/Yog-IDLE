import { utf8SymbolRanges as semanticRanges } from "substrate-platform-ui";
import { describe, expect, it } from "vitest";
import { scriptEditorText } from "./semanticSymbols";

describe("semantic token coordinates", () => {
  it("uses the same line endings as CodeMirror and converts emoji and Cyrillic correctly", () => {
    const source = scriptEditorText("// 🧪 тест\r\nMode.Idle;\r\n");
    const from = source.indexOf("Mode");
    const bytes = new TextEncoder().encode(source.slice(0, from)).length;
    expect(semanticRanges(source, [
      { start: bytes, end: bytes + 4, kind: "enum" },
      { start: bytes + 5, end: bytes + 9, kind: "enum_variant" },
    ])).toEqual([
      { from, to: from + 4, kind: "enum" },
      { from: from + 5, to: from + 9, kind: "enum_variant" },
    ]);
  });

  it("rejects ranges ending inside Unicode scalars or beyond the document", () => {
    expect(semanticRanges("🧪x", [
      { start: 0, end: 1, kind: "type" },
      { start: 4, end: 20, kind: "enum" },
      { start: 4, end: 5, kind: "constant" },
    ])).toEqual([{ from: 2, to: 3, kind: "constant" }]);
  });
});
