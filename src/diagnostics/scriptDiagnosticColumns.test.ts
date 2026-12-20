import { expect, it } from "vitest";
import { scriptDiagnosticColumns } from "./scriptDiagnosticColumns";

it("keeps both ends of a Yog Script error on the right token after surrogate pairs", () => {
  const text = "// 🧪\n/* 🐉 */ Reader.Missing()";
  const [diagnostic] = scriptDiagnosticColumns(text, [{
    severity: "error", origin: "live", message: "no member",
    line: 2, column: 16, endLine: 2, endColumn: 23,
  }]);
  expect(text.split("\n")[1]?.slice(diagnostic.column! - 1, diagnostic.endColumn! - 1)).toBe("Missing");
});
