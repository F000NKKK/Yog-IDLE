import type { StringStream } from "@codemirror/language";
import { declaredTypeEnd, typeEnd, typeListEnd } from "./typeSyntax";
import { scriptKeywords, scriptTypes } from "./words.generated";

/** Names introduced by grammar forms (not inferred from capitalization). */
const declarations = new Map([
  ["class", "className"], ["struct", "className"], ["record", "className"],
  ["interface", "className"], ["enum", "atom"], ["component", "className"],
  ["mod", "namespace"], ["namespace", "namespace"],
  ["system", "className"], ["screen", "className"], ["event", "className"], ["unit", "typeName"],
]);

const typeIntroducers = new Set(["new", "as", "is"]);
const callTail = /^(?:<[\p{Alphabetic}\p{Number}_.,?[\]<>\s]+>)?\s*\(/u;

export type SymbolState = {
  nextName?: string;
  typeThrough: number;
  typeHeader: boolean;
  enumNames: ReadonlySet<string>;
};

export function startSymbols(): SymbolState {
  return { typeThrough: -1, typeHeader: false, enumNames: new Set() };
}

export function symbolPunctuation(stream: StringStream, state: SymbolState, char: string | undefined) {
  state.nextName = undefined;
  if (char === "{" || char === ";") state.typeHeader = false;
  if (char === ":" && state.typeHeader) {
    const end = typeListEnd(stream.string, stream.pos);
    if (end !== undefined) state.typeThrough = end;
  }
}

function insideType(stream: StringStream, state: SymbolState, name: string) {
  const end = declaredTypeEnd(stream.string, stream.start);
  if (end !== undefined) state.typeThrough = end;
  return state.enumNames.has(name) ? "atom" : "typeName";
}

export function symbolStyle(stream: StringStream, state: SymbolState, name: string, escaped: boolean): string {
  const expecting = state.nextName;
  state.nextName = undefined;
  const tail = stream.string.slice(stream.pos);

  if (!escaped && scriptTypes.has(name)) return insideType(stream, state, name);
  if (!escaped && scriptKeywords.has(name)) {
    const declaration = declarations.get(name);
    state.nextName = declaration ?? (typeIntroducers.has(name) ? "typeName" : undefined);
    if (declaration) state.typeHeader = declaration !== "namespace";
    return "keyword";
  }
  if (expecting === "atom") {
    state.enumNames = new Set([...state.enumNames, name]);
    return expecting;
  }
  if (expecting === "typeName") {
    state.typeThrough = typeEnd(stream.string, stream.start) ?? stream.pos;
    return insideType(stream, state, name);
  }
  if (expecting) {
    if (expecting === "className" && /^\s*</.test(tail)) state.typeThrough = typeEnd(stream.string, stream.start) ?? stream.pos;
    return expecting;
  }
  if (stream.start < state.typeThrough) return state.enumNames.has(name) ? "atom" : "typeName";
  if (state.enumNames.has(name) && /^\s*\.(?!\.)/.test(tail)) return "atom";

  const end = declaredTypeEnd(stream.string, stream.start);
  if (end !== undefined) {
    state.typeThrough = end;
    return state.enumNames.has(name) ? "atom" : "typeName";
  }
  if (/^!\s*[({\[]/.test(tail)) return "macroName";

  if (callTail.test(tail)) {
    if (/^\s*\[\s*$/.test(stream.string.slice(0, stream.start))) return "annotation";
    if (state.typeThrough >= 0 && /^\s+$/.test(stream.string.slice(state.typeThrough, stream.start))) {
      return "variableName.function.definition";
    }
    return "variableName.function";
  }

  if (/(?<!\.)\.\s*$/.test(stream.string.slice(0, stream.start))) return "propertyName";
  return "variableName";
}
