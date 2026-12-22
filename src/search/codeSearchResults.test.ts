import { describe, expect, it } from "vitest";
import type { WorkspaceSymbolHit } from "substrate-platform-ui";
import { codeSymbolResults, mergeCodeSearchResults } from "./codeSearchResults";
const hit = (name: string, kind: number): WorkspaceSymbolHit => ({
  name, kind, path: "/project/src/a.ys", relativePath: "src/a.ys", line: 4, column: 8,
  language: "script", deprecated: false, container: "Demo",
});
describe("LSP-backed Code Search presentation", () => {
  it("uses standard kinds and exact server navigation coordinates", () => {
    const rows = codeSymbolResults([hit("Reader", 5), hit("Read", 6)], "types", "rd");
    expect(rows).toEqual([{ name: "Reader", kind: "class", container: "Demo", path: "/project/src/a.ys", relPath: "src/a.ys", line: 4, column: 8, highlights: [0, 3] }]);
    expect(codeSymbolResults([hit("Reader", 5), hit("Read", 6)], "members", "rd").map(row => row.name)).toEqual(["Read"]);
  });
  it("does not lose symbols when the file results fill the limit", () => {
    const rows = codeSymbolResults([hit("Reader", 5), hit("Read", 6)], "all", "r");
    const files = Array.from({length: 200}, (_, i) => ({ ...rows[0], kind: "file", name: `file ${i}` }));
    expect(mergeCodeSearchResults(files, rows, 4).map(row => row.name)).toEqual(["Reader", "file 0", "Read", "file 1"]);
  });
});
