import type { Diagnostic } from "substrate-platform-ui";

/** Yog Script counts Unicode scalars, while the editor counts UTF-16 units. */
export function scriptDiagnosticColumns(
  text: string, diagnostics: readonly Diagnostic[],
): readonly Diagnostic[] {
  if (diagnostics.length === 0) return diagnostics;
  const lines = text.split("\n");
  const column = (line: number | undefined, at: number | undefined) => {
    const source = line === undefined ? undefined : lines[line - 1];
    if (source === undefined || at === undefined || at < 1) return at;
    let units = 1;
    let scalars = 1;
    for (const char of source) {
      if (scalars++ >= at) break;
      units += char.length;
    }
    return units;
  };
  return diagnostics.map((d) => ({
    ...d,
    column: column(d.line, d.column),
    endColumn: column(d.endLine ?? d.line, d.endColumn),
  }));
}
