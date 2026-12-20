import { utf8SymbolRanges as semanticRanges } from "substrate-platform-ui";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { serveMethod } from "../../data/yogIds.generated";
import { cli, problemDiagnostics, type ServiceProblem } from "../../toolchain/cli";
import { scriptDiagnosticColumns } from "../../diagnostics/scriptDiagnosticColumns";
import { scriptEditorText, type SemanticToken } from "./semanticSymbols";

it("paints compiler-resolved unsaved .ys against a sibling source over the real service", async () => {
  const root = await mkdtemp(join(tmpdir(), "yog-highlight-"));
  try {
    const src = join(root, "src");
    const path = join(src, "Usage.ys");
    await mkdir(src);
    await writeFile(join(root, "yog.toml"), '[mod]\nid = "semantics-test"\nname = "Semantics test"\nversion = "0.1.0"\n');
    await writeFile(join(src, "Modes.ys"), "enum Mode { Idle, Charging(i32 Rate) }\nclass Battery { public i32 Charging = 0; }\n");
    await writeFile(path, "i32 Previous() => 0;");
    const text = scriptEditorText(
      "// 🧪 тест\r\nMode Current() => Mode.Charging(2);\r\ni32 Power(Battery battery) => battery.Charging;"
    );
    const result = await cli<{ problems: unknown[]; semantic_tokens: SemanticToken[] }>(serveMethod.SOURCE_CHECK, { path, text });
    expect(result.problems).toEqual([]);
    const names = semanticRanges(text, result.semantic_tokens).map(({ from, to, kind }) => [text.slice(from, to), kind]);
    expect(names).toContainEqual(["Charging", "enum_variant"]);
    expect(names).toContainEqual(["Charging", "property"]);
    expect(names.filter(([name, kind]) => name === "Mode" && kind === "enum")).toHaveLength(2);
    expect(names.some(([name]) => name === "Previous")).toBe(false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it("gets separate navigation targets for homonyms from unsaved Yog Script over the real service", async () => {
  const root = await mkdtemp(join(tmpdir(), "yog-definitions-"));
  try {
    const path = join(root, "Names.ys");
    await writeFile(path, "i32 Previous(i32 value) => 0;");
    const text = scriptEditorText("// 🧪 тест\r\ni32 First(i32 value) => value;\r\ni32 Second(i32 value) => value;");
    const { problems, semantic_tokens } = await cli<{
      problems: unknown[];
      semantic_tokens: SemanticToken[];
    }>(serveMethod.SOURCE_CHECK, { path, text });
    expect(problems).toEqual([]);
    const names = semanticRanges(text, semantic_tokens).filter(({ definition }) => definition);
    expect(names.map(({ from, definition }) => [from, definition?.from])).toEqual([
      [text.indexOf("=> value") + 3, text.indexOf("i32 value") + 4],
      [text.lastIndexOf("=> value") + 3, text.lastIndexOf("i32 value") + 4],
    ]);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});


it("gets parsed Markdown and exact overload targets over the real Yog service", async () => {
  const root = await mkdtemp(join(tmpdir(), "yog-docs-"));
  try {
    const path = join(root, "Names.ys");
    await writeFile(path, "i32 Previous() => 0;");
    const text = scriptEditorText("// 🧪 тест\r\n/// **One** argument.\r\ni32 Add(i32 n) => n;\r\n/// Two arguments.\r\ni32 Add(i32 n, i32 m) => n + m;\r\ni32 First() => Add(1);\r\ni32 Second() => Add(1, 2);");
    const { semantic_tokens } = await cli<{
      semantic_tokens: SemanticToken[];
    }>(serveMethod.SOURCE_CHECK, { path, text });
    const ranges = semanticRanges(text, semantic_tokens);
    const docs = ranges.filter(({ documentation }) => documentation);
    expect(docs.map(({ from, to, documentation }) => [text.slice(from, to), documentation])).toEqual([
      ["Add", "**One** argument."],
      ["Add", "Two arguments."],
    ]);
    const calls = ranges.filter(({ kind, definition }) => kind === "method" && definition);
    expect(calls.map(({ from, definition }) => [
      from, docs.find((doc) => doc.from === definition?.from && doc.to === definition?.to)?.documentation,
    ])).toEqual([
      [text.indexOf("Add(1)"), "**One** argument."],
      [text.indexOf("Add(1, 2)"), "Two arguments."],
    ]);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

it("gets the sibling's checked overload, documentation and UTF-16 column over Yog serve", async () => {
  const root = await mkdtemp(join(tmpdir(), "yog-sibling-"));
  try {
    const src = join(root, "src");
    const path = join(src, "Usage.ys");
    const destination = join(src, "Reader.ys");
    await mkdir(src);
    await writeFile(join(root, "yog.toml"), '[mod]\nid = "sibling-test"\nname = "Sibling test"\nversion = "0.1.0"\n');
    const line = "  /* 🧪 */ public static i32 Read(i32 first, i32 second) => first + second;";
    await writeFile(destination, [
      "class Reader {",
      "  /// One argument.",
      "  public static i32 Read(i32 value) => value;",
      "  /// **Два** аргумента.",
      "  ///",
      "  /// Returns their sum.",
      line,
      "}",
    ].join("\r\n"));
    await writeFile(path, "i32 Previous() => 0;");
    const text = "// 🧪\ni32 First() => Reader.Read(3);\ni32 Use() => Reader.Read(3, 4);";
    const { problems, semantic_tokens } = await cli<{
      problems: unknown[];
      semantic_tokens: SemanticToken[];
    }>(serveMethod.SOURCE_CHECK, { path, text });
    expect(problems).toEqual([]);
    const ranges = semanticRanges(text, semantic_tokens);
    expect(ranges.find(({ from }) => from === text.indexOf("Reader.Read"))?.kind).toBe("type");
    const single = ranges.find(({ from }) => from === text.indexOf("Read("));
    expect(single?.documentation).toBe("One argument.");
    expect(single?.signature).toBe("public static i32 Read(i32 value)");
    const call = ranges.find(({ from }) => from === text.lastIndexOf("Read("));
    expect(call?.documentation).toBe("**Два** аргумента.\n\nReturns their sum.");
    expect(call?.signature).toBe("public static i32 Read(i32 first, i32 second)");
    expect(call?.definition).toBeUndefined();
    expect(call?.projectDefinition).toEqual({
      path: destination, line: 7, column: line.indexOf("Read(") + 1, line_text: line,
    });
    const broken = text + "\n/* 🐉 */ i32 Broken() => Reader.Read(3, 4, 5);";
    const invalid = await cli<{ problems: ServiceProblem[]; semantic_tokens: SemanticToken[] }>(
      serveMethod.SOURCE_CHECK, { path, text: broken },
    );
    const placed = scriptDiagnosticColumns(broken, problemDiagnostics(invalid.problems, "Yog Script", path));
    expect(placed).toHaveLength(1);
    const [error] = placed;
    expect(error).toMatchObject({ severity: "error", line: 4, endLine: 4 });
    expect(broken.split("\n")[3]?.slice(error.column! - 1, error.endColumn! - 1)).toBe("Reader.Read");
    const brokenCall = semanticRanges(broken, invalid.semantic_tokens)
      .find(({ from }) => from === broken.lastIndexOf("Read("));
    expect(brokenCall?.projectDefinition).toBeUndefined();

  } finally {
    await rm(root, { force: true, recursive: true });
  }
});
