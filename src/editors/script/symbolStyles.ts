import type { StringStream } from "@codemirror/language";
import { declaredTypeEnd, typeEnd, typeListEnd } from "./typeSyntax";
import { ENUM_TYPE, ENUM_VARIANT } from "./enumStyles";
import { SCRIPT_PROPERTY, SCRIPT_VARIABLE } from "./identifierStyles";
import { enumPunctuation, enumVariant, markEnumAccess, startEnum, startEnums, type EnumState } from "./enumSyntax";
import { scriptKeywords, scriptTypes } from "./words.generated";

/** Names introduced by grammar forms (not inferred from capitalization). */
const declarations = new Map([
  ["class", "className"], ["struct", "className"], ["record", "className"],
  ["interface", "className"], ["enum", ENUM_TYPE], ["component", "className"],
  ["mod", "namespace"], ["namespace", "namespace"],
  ["system", "className"], ["screen", "className"], ["event", "className"], ["unit", "typeName"],
]);

const typeIntroducers = new Set(["new", "as", "is"]);
const callTail = /^(?:<[\p{Alphabetic}\p{Number}_.,?[\]<>\s]+>)?\s*\(/u;

export type SymbolState = EnumState & {
  nextName?: string;
  typeThrough: number;
  typeHeader: boolean;
};

export function startSymbols(): SymbolState {
  return { ...startEnums(), typeThrough: -1, typeHeader: false };
}

export function symbolPunctuation(stream: StringStream, state: SymbolState, char: string | undefined) {
  state.nextName = undefined;
  enumPunctuation(state, char);
  if (char === "{" || char === ";") state.typeHeader = false;
  if (char === ":" && state.typeHeader) {
    const end = typeListEnd(stream.string, stream.pos);
    if (end !== undefined) state.typeThrough = end;
  }
}

function insideType(stream: StringStream, state: SymbolState, name: string) {
  const end = declaredTypeEnd(stream.string, stream.start);
  if (end !== undefined) state.typeThrough = end;
  return state.enumNames.has(name) ? ENUM_TYPE : "typeName";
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
  if (expecting === ENUM_TYPE) {
    startEnum(state, name);
    return expecting;
  }
  if (enumVariant(stream, state, name)) return ENUM_VARIANT;
  if (expecting === "typeName") {
    state.typeThrough = typeEnd(stream.string, stream.start) ?? stream.pos;
    return insideType(stream, state, name);
  }
  if (expecting) {
    if (expecting === "className" && /^\s*</.test(tail)) state.typeThrough = typeEnd(stream.string, stream.start) ?? stream.pos;
    return expecting;
  }
  if (stream.start < state.typeThrough) return state.enumNames.has(name) ? ENUM_TYPE : "typeName";
  if (markEnumAccess(stream, state, name)) return ENUM_TYPE;

  const end = declaredTypeEnd(stream.string, stream.start);
  if (end !== undefined) {
    state.typeThrough = end;
    return state.enumNames.has(name) ? ENUM_TYPE : "typeName";
  }
  if (/^!\s*[({\[]/.test(tail)) return "macroName";

  if (callTail.test(tail)) {
    if (/^\s*\[\s*$/.test(stream.string.slice(0, stream.start))) return "annotation";
    if (state.typeThrough >= 0 && /^\s+$/.test(stream.string.slice(state.typeThrough, stream.start))) {
      return "variableName.function.definition";
    }
    return "variableName.function";
  }

  if (/(?<!\.)\.\s*$/.test(stream.string.slice(0, stream.start))) return SCRIPT_PROPERTY;
  return SCRIPT_VARIABLE;
}
