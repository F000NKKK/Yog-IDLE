import { StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";
import { hslToCss, type EditorColorScheme } from "substrate-platform-ui";
import type { IdentifierColors } from "./identifierStyles";
import { semanticRanges, type SemanticKind, type SemanticToken } from "./semanticSymbols";

const setMarks = StateEffect.define<DecorationSet>();

export const semanticMarks = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update: (previous, tr) => {
    for (const effect of tr.effects) if (effect.is(setMarks)) return effect.value;
    return tr.docChanged ? Decoration.none : previous;
  },
  provide: (field) => EditorView.decorations.from(field),
});

function kindClass(kind: SemanticKind): string {
  return "cm-yog-semantic-" + kind;
}

/** Never paint ranges from a stale document or a previous tab. */
export function showSemanticMarks(view: EditorView, text: string, tokens: readonly SemanticToken[]) {
  if (text !== view.state.doc.toString()) return;
  const ranges = semanticRanges(text, tokens).map(({ from, to, kind }) =>
    Decoration.mark({ class: kindClass(kind) }).range(from, to));
  view.dispatch({ effects: setMarks.of(Decoration.set(ranges, true)) });
}

export function semanticTheme(
  colors: EditorColorScheme, enumType: string, enumVariant: string, identifiers: IdentifierColors,
) {
  const roles: Record<SemanticKind, string> = {
    type: hslToCss(colors.type), enum: enumType, enum_variant: enumVariant,
    method: hslToCss(colors.function), property: identifiers.property, parameter: identifiers.variable,
    variable: identifiers.variable, constant: hslToCss(colors.number), lifetime: hslToCss(colors.function),
  };
  return EditorView.theme(Object.fromEntries(
    Object.entries(roles).map(([role, color]) => [".cm-yog-semantic-" + role, { color }]),
  ));
}
