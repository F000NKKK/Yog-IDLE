import { useCallback, useSyncExternalStore } from "react";

/** UTF-8 byte ranges from Yog's source.check service. */
export type SemanticKind =
  | "type" | "enum" | "enum_variant" | "method" | "property"
  | "parameter" | "variable" | "constant" | "lifetime";

export interface SemanticToken {
  start: number;
  end: number;
  kind: SemanticKind;
  definition?: { start: number; end: number } | null;
  documentation?: string | null;
}

interface Snapshot {
  text: string;
  tokens: readonly SemanticToken[];
}

const files = new Map<string, Snapshot>();
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSemanticSymbols(path: string) {
  return useSyncExternalStore(subscribe, useCallback(() => files.get(path), [path]));
}

export function setSemanticSymbols(path: string, text: string, tokens: readonly SemanticToken[]) {
  files.set(path, { text, tokens });
  notify();
}

export function clearSemanticSymbols(path: string) {
  if (files.delete(path)) notify();
}

/** CodeMirror stores LF internally even when the file on disk uses CRLF. */
export function scriptEditorText(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

/** Serve positions are UTF-8; CodeMirror positions are UTF-16. */
export function semanticRanges(text: string, tokens: readonly SemanticToken[]) {
  const endpoints = new Set(tokens.flatMap(({ start, end, definition }) =>
    definition ? [start, end, definition.start, definition.end] : [start, end]));
  const offsets = new Map<number, number>();
  let bytes = 0;
  let units = 0;
  if (endpoints.has(0)) offsets.set(0, 0);
  for (const character of text) {
    const point = character.codePointAt(0) ?? 0;
    bytes += point < 0x80 ? 1 : point < 0x800 ? 2 : point < 0x10000 ? 3 : 4;
    units += character.length;
    if (endpoints.has(bytes)) offsets.set(bytes, units);
    if (offsets.size === endpoints.size) break;
  }
  return tokens.flatMap(({ start, end, kind, definition, documentation }) => {
    const from = offsets.get(start);
    const to = offsets.get(end);
    if (from === undefined || to === undefined || from >= to) return [];
    const startOfDefinition = definition && offsets.get(definition.start);
    const endOfDefinition = definition && offsets.get(definition.end);
    return [{
      from, to, kind,
      ...(documentation ? { documentation } : {}),
      ...(typeof startOfDefinition === "number" && typeof endOfDefinition === "number" && startOfDefinition < endOfDefinition
        ? { definition: { from: startOfDefinition, to: endOfDefinition } }
        : {}),
    }];
  });
}
