import { scriptKeywords, scriptTypes } from "./words.generated";

const identifierAt = /@?[\p{Alphabetic}_][\p{Alphabetic}\p{Number}_]*/uy;
const spacingAt = /\s*/y;

function skipSpace(text: string, start: number): number {
  spacingAt.lastIndex = start;
  spacingAt.exec(text);
  return spacingAt.lastIndex;
}

export function nameAt(text: string, start: number): string | undefined {
  identifierAt.lastIndex = start;
  return identifierAt.exec(text)?.[0];
}

function isTypeName(name: string | undefined): name is string {
  return !!name && (!scriptKeywords.has(name) || scriptTypes.has(name));
}

/** The end of a qualified, generic, nullable or array type in a line. */
export function typeEnd(text: string, start: number): number | undefined {
  let index = skipSpace(text, start);
  let depth = 0;
  let needsName = true;
  while (true) {
    if (needsName) {
      const name = nameAt(text, index);
      if (!isTypeName(name)) return undefined;
      index += name.length;
      needsName = false;
    }
    const next = skipSpace(text, index);
    switch (text[next]) {
      case ".":
        if (text[next + 1] === ".") return depth === 0 ? index : undefined;
        needsName = true;
        index = skipSpace(text, next + 1);
        break;
      case "<":
        depth++;
        needsName = true;
        index = skipSpace(text, next + 1);
        break;
      case ">":
        if (depth === 0) return index;
        depth--;
        index = next + 1;
        break;
      case ",":
        if (depth === 0) return index;
        needsName = true;
        index = skipSpace(text, next + 1);
        break;
      case "[": {
        const close = skipSpace(text, next + 1);
        if (text[close] !== "]") return depth === 0 ? index : undefined;
        index = close + 1;
        break;
      }
      case "?":
        if (text[next + 1] === "?") return depth === 0 ? index : undefined;
        index = next + 1;
        break;
      default:
        return depth === 0 ? index : undefined;
    }
  }
}

/** Type followed by a member or parameter name, not a call argument or operand. */
export function declaredTypeEnd(text: string, start: number): number | undefined {
  const end = typeEnd(text, start);
  if (end === undefined) return undefined;
  const next = skipSpace(text, end);
  if (next === end) return undefined;
  const name = nameAt(text, next);
  if (!name || scriptKeywords.has(name) || scriptTypes.has(name)) return undefined;
  return /^[\s]*[(<),;={\[]/.test(text.slice(next + name.length)) || next + name.length === text.length
    ? end
    : undefined;
}

/** End of the last base/constraint type in a comma-separated clause. */
export function typeListEnd(text: string, start: number): number | undefined {
  let last = typeEnd(text, start);
  while (last !== undefined) {
    const next = skipSpace(text, last);
    if (text[next] !== ",") break;
    const following = typeEnd(text, next + 1);
    if (following === undefined) break;
    last = following;
  }
  return last;
}
