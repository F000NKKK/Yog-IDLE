import type { StringStream } from "@codemirror/language";
import { scriptKeywords, scriptTypes } from "./words.generated";

/** Names introduced by grammar forms (not inferred from capitalization). */
const declarations = new Map([
  ["class", "className"], ["struct", "className"], ["record", "className"],
  ["interface", "className"], ["enum", "className"], ["component", "className"],
  ["mod", "namespace"], ["namespace", "namespace"],
  ["system", "className"], ["screen", "className"], ["event", "className"], ["unit", "typeName"],
]);

const typeIntroducers = new Set(["new", "as", "is"]);
const callTail = /^(?:<[\p{Alphabetic}\p{Number}_.,?[\]<>\s]+>)?\s*\(/u;
const typeBeforeName = /([\p{Alphabetic}_][\p{Alphabetic}\p{Number}_]*)(?:\s*(?:\[\s*\]|\?|<[\p{Alphabetic}\p{Number}_.,?[\]<>\s]+>))*\s+$/u;
const nameAfterType = /^(?:\s*(?:\[\s*\]|\?|<[\p{Alphabetic}\p{Number}_.,?[\]<>\s]+>))*\s+(@?[\p{Alphabetic}_][\p{Alphabetic}\p{Number}_]*)/u;

export type SymbolState = { nextName?: string };

export function symbolStyle(stream: StringStream, state: SymbolState, name: string, escaped: boolean): string {
  const expecting = state.nextName;
  state.nextName = undefined;
  if (!escaped && scriptTypes.has(name)) return "typeName";
  if (!escaped && scriptKeywords.has(name)) {
    state.nextName = declarations.get(name) ?? (typeIntroducers.has(name) ? "typeName" : undefined);
    return "keyword";
  }
  if (expecting) return expecting;

  const tail = stream.string.slice(stream.pos);
  if (/^!\s*[({\[]/.test(tail)) return "macroName";
  if (callTail.test(tail)) {
    const prefix = stream.string.slice(0, stream.start);
    if (/^\s*\[\s*$/.test(prefix)) return "annotation";
    // A type before a bare call-shaped name marks ordinary C#-style
    // Yog Script method declarations (member calls after "." don't match).
    const result = prefix.match(typeBeforeName)?.[1];
    return result && (!scriptKeywords.has(result) || scriptTypes.has(result))
      ? "variableName.function.definition"
      : "variableName.function";
  }

  const following = tail.match(nameAfterType)?.[1];
  if (following && !scriptKeywords.has(following)) return "typeName";
  if (/(?<!\.)\.\s*$/.test(stream.string.slice(0, stream.start))) return "propertyName";
  return "variableName";
}
