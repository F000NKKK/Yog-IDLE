import type { StringStream } from "@codemirror/language";
import { nameAt } from "./typeSyntax";

type EnumBody = { name: string; depth: number; expectsVariant: boolean };

export type EnumState = {
  enumNames: ReadonlyMap<string, ReadonlySet<string>>;
  enumHeader?: string;
  enumBody?: EnumBody;
  variantAt: number;
};

export function startEnums(): EnumState {
  return { enumNames: new Map(), variantAt: -1 };
}

export function startEnum(state: EnumState, name: string) {
  state.enumNames = new Map(state.enumNames).set(name, new Set());
  state.enumHeader = name;
}

export function enumPunctuation(state: EnumState, char: string | undefined) {
  const body = state.enumBody;
  if (body) {
    if (char === "}" && body.depth === 0) state.enumBody = undefined;
    else if (char && "({[".includes(char)) body.depth++;
    else if (char && ")}]".includes(char)) body.depth = Math.max(0, body.depth - 1);
    else if (char === "," && body.depth === 0) body.expectsVariant = true;
    return;
  }
  if (char === "{" && state.enumHeader) {
    state.enumBody = { name: state.enumHeader, depth: 0, expectsVariant: true };
    state.enumHeader = undefined;
  } else if (char === ";") state.enumHeader = undefined;
}

export function enumVariant(stream: StringStream, state: EnumState, name: string): boolean {
  const body = state.enumBody;
  if (body?.expectsVariant && body.depth === 0) {
    const known = state.enumNames.get(body.name);
    state.enumNames = new Map(state.enumNames).set(body.name, new Set([...(known ?? []), name]));
    body.expectsVariant = false;
    return true;
  }
  return stream.start === state.variantAt;
}

export function markEnumAccess(stream: StringStream, state: EnumState, name: string): boolean {
  const variants = state.enumNames.get(name);
  if (!variants) return false;
  const dot = stream.string.slice(stream.pos).match(/^\s*\.(?!\.)\s*/)?.[0];
  if (!dot) return false;
  const offset = stream.pos + dot.length;
  const member = nameAt(stream.string, offset)?.replace(/^@/, "");
  if (member && variants.has(member)) state.variantAt = offset;
  return true;
}
