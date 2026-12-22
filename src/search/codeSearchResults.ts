import { documentSymbolIcon, isWorkspaceType, type WorkspaceSymbolHit } from "substrate-platform-ui";

export interface CodeSearchResult {
  kind: string;
  name: string;
  container: string | null;
  path: string;
  relPath: string;
  line: number | null;
  column: number | null;
  highlights: number[];
}

/** Presentation only: a server decides which declaration matches. */
function highlights(name: string, query: string): number[] {
  const wanted = [...query.toLowerCase()];
  const positions: number[] = [];
  let offset = 0;
  let next = 0;
  for (const ch of name) {
    if (ch.toLowerCase() === wanted[next]) {
      for (let i = 0; i < ch.length; i++) positions.push(offset + i);
      next++;
    }
    offset += ch.length;
  }
  return next === wanted.length ? positions : [];
}

export function codeSymbolResults(hits: readonly WorkspaceSymbolHit[], mode: string, query: string): CodeSearchResult[] {
  return hits.filter(hit => (mode !== "types" && mode !== "members") || isWorkspaceType(hit.kind) === (mode === "types"))
    .map(hit => ({
      kind: documentSymbolIcon(hit.kind), name: hit.name, container: hit.container ?? null,
      path: hit.path, relPath: hit.relativePath, line: hit.line, column: hit.column,
      highlights: highlights(hit.name, query.trim()),
    }));
}

/** Interleave the ranked file and declaration lists; neither can starve the other. */
export function mergeCodeSearchResults(files: readonly CodeSearchResult[], symbols: readonly CodeSearchResult[], limit: number): CodeSearchResult[] {
  const out: CodeSearchResult[] = [];
  for (let i = 0; i < Math.max(files.length, symbols.length) && out.length < limit; i++) {
    if (symbols[i]) out.push(symbols[i]);
    if (files[i] && out.length < limit) out.push(files[i]);
  }
  return out;
}
