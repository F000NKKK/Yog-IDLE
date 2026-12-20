import { ensureSyntaxTree } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { yogScriptLanguage } from "./yogScriptLanguage";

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
      ["keyword", "server"], ["keyword", "component"], ["className", "Quote"], ["keyword", "saved"], ["keyword", "synced"],
      ["typeName", "f64"], ["scriptVariable", "@if"], ["operator", "="], ["number", "2.5e-2f64"],
    ]);
  });

  it("distinguishes declarations, calls, annotations and ordinary values", () => {
    const source = `mod Probe {
  class /* note */ Vessel {
    [Provide("yog:test")]
    static f64[] Calculate(Vessel input) {
      let vessel = new Vessel();
      assert!(vessel.Volume > 0);
      return Math.Ceiling(input.Volume);
    }
    T Cast<T>(Vessel input) { return input.Cast<T>(); }
  }
}`;
    const result = tokens(source);
    expect(result).toContainEqual(["namespace", "Probe"]);
    expect(result).toContainEqual(["className", "Vessel"]);
    expect(result).toContainEqual(["typeName", "Vessel"]);
    expect(result).toContainEqual(["annotation", "Provide"]);
    expect(result).toContainEqual(["variableName.function.definition", "Calculate"]);
    expect(result).toContainEqual(["variableName.function.definition", "Cast"]);
    expect(result).toContainEqual(["variableName.function", "Cast"]);
    expect(result).toContainEqual(["variableName.function", "Ceiling"]);
    expect(result).toContainEqual(["macroName", "assert"]);
    expect(result).toContainEqual(["scriptProperty", "Volume"]);
    expect(result).toContainEqual(["scriptVariable", "vessel"]);
  });

  it("preserves nested multiline comments and returns to code on the same line", () => {
    expect(tokens("1+/* outer\n  /* nested */\n  component */return 0xA_F")).toEqual([
      ["number", "1"], ["operator", "+"], ["blockComment", "/* outer"], ["blockComment", "  /* nested */"],
      ["blockComment", "  component */"], ["keyword", "return"], ["number", "0xA_F"],
    ]);
  });

  it("highlights interpolation expressions without interpreting verbatim or raw escapes", () => {
    const source = 'return @"C:\\mods\\{{cache}} {Measure(12, 3):F2} ""ok""";\n"""line\nreturn {5}"""; null';
    const result = tokens(source);
    expect(result.filter(([kind]) => kind === "keyword")).toEqual([["keyword", "return"], ["keyword", "null"]]);
    expect(result.filter(([kind]) => kind === "number")).toEqual([["number", "12"], ["number", "3"]]);
    expect(result).toContainEqual(["string", ":F2"]);
    expect(result).toContainEqual(["string", 'return {5}"""']);
  });

  it("separates characters and lifetimes, and versions from following operators", () => {
    expect(tokens("mc 1.20.1..26.2; '界' 'scope 0b10_11 20t")).toEqual([
      ["scriptVariable", "mc"], ["number", "1.20.1"], ["operator", ".."],
      ["number", "26.2"], ["character", "'界'"], ["labelName", "'scope"],
      ["number", "0b10_11"], ["number", "20t"],
    ]);
  });
});

it("colors nested return types and declared enums separately from classes", () => {
  const parsed = tokens(
    "enum Mode { Idle }\n" +
    "class Battery<TUnit> : Machine, Power<Mode> {\n" +
    "  System.Result<List<Mode?[]>, Model.Error> Parse(Mode mode) { return x < 4 ? mode : Mode.Idle; }\n" +
    "  Battery Current() { return new Battery(); }\n" +
    "}"
  );
  for (const [kind, name] of [
    ["enumType", "Mode"], ["className", "Battery"], ["typeName", "Machine"], ["typeName", "TUnit"],
    ["typeName", "Power"], ["typeName", "System"], ["typeName", "Result"], ["typeName", "List"],
    ["typeName", "Model"], ["typeName", "Error"], ["typeName", "Battery"],
    ["variableName.function.definition", "Parse"], ["variableName.function.definition", "Current"],
  ]) expect(parsed).toContainEqual([kind, name]);
  expect(parsed.filter(([, name]) => name === "Mode")).toEqual(Array(5).fill(["enumType", "Mode"]));
  expect(parsed).toContainEqual(["scriptVariable", "x"]);
});

it("distinguishes enum variants in declarations and qualified uses", () => {
  const parsed = tokens(
    "enum Mode { Idle, Charging(i32 Rate),\n Full }\n" +
    "class Battery { Mode Current() => Mode.Charging(2); }\n" +
    "let values = (Mode.Idle, Mode.Full, object.Full, Mode.Parse());"
  );
  expect(parsed.filter(([kind]) => kind === "enumVariant")).toEqual([
    ["enumVariant", "Idle"], ["enumVariant", "Charging"], ["enumVariant", "Full"],
    ["enumVariant", "Charging"], ["enumVariant", "Idle"], ["enumVariant", "Full"],
  ]);
  expect(parsed).toContainEqual(["scriptProperty", "Full"]);
  expect(parsed).toContainEqual(["variableName.function", "Parse"]);
  expect(parsed).toContainEqual(["typeName", "i32"]);
  expect(parsed).toContainEqual(["scriptVariable", "Rate"]);
});
