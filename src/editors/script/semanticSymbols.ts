import type { Diagnostic, ByteSemanticToken } from "substrate-platform-ui";
import { useCallback, useSyncExternalStore } from "react";

export type SemanticToken = ByteSemanticToken;

interface Snapshot {
  text: string;
  tokens: readonly SemanticToken[];
  diagnostics: readonly Diagnostic[];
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

export function setSemanticSymbols(
  path: string, text: string, tokens: readonly SemanticToken[], diagnostics: readonly Diagnostic[] = [],
) {
  files.set(path, { text, tokens, diagnostics });
  notify();
}

export function clearSemanticSymbols(path: string) {
  if (files.delete(path)) notify();
}

/** CodeMirror stores LF internally even when the file on disk uses CRLF. */
export function scriptEditorText(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}
