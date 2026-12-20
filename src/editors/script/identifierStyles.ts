import { Tag } from "@lezer/highlight";

export const SCRIPT_PROPERTY = "scriptProperty";
export const SCRIPT_VARIABLE = "scriptVariable";

// Dedicated fallback tags avoid recoloring functions or other languages.
export const identifierTags = {
  [SCRIPT_PROPERTY]: Tag.define(),
  [SCRIPT_VARIABLE]: Tag.define(),
};

export const darkIdentifiers = { property: "#ffffff", variable: "#9cdcfe" };
export const lightIdentifiers = { property: "#24292f", variable: "#005e91" };
export type IdentifierColors = typeof darkIdentifiers;
