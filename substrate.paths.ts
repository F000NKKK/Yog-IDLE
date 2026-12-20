import path from "node:path";

/**
 * Substrate Data's TypeScript port, from its sibling checkout (as
 * `substrate-platform-ui` is): `~/Projects/Substrate-Data` beside
 * `~/Projects/yog`. Imported as `substrate-data` until it's on npm
 * (tsconfig.json's `paths` says the same for the type checker).
 */
export const substrateData = path.resolve(import.meta.dirname, "../../Substrate-Data/ports/typescript/src/index.ts");

/** The app and Substrate must share CodeMirror extension identities and highlight tags. */
export const editorDedupe = [
  "react", "react-dom", "@codemirror/autocomplete", "@codemirror/state", "@codemirror/language", "@codemirror/view", "@lezer/highlight",
];
