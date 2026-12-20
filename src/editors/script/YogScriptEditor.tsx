import { useEffect, useMemo, useState } from "react";
import { languageIntelligence, languageSymbolTheme, showLanguageSymbols, utf8SymbolRanges, TextEditor, useTheme, type EditorProps, type EditorView } from "substrate-platform-ui";
import { darkIdentifiers, lightIdentifiers, type IdentifierColors } from "./identifierStyles";
import { scriptLanguageProvider } from "./scriptLanguageProvider";
import { scriptEditorText, useSemanticSymbols } from "./semanticSymbols";
import { yogScriptLanguage } from "./yogScriptLanguage";

function scriptPalette(type: string, variant: string, identifiers: IdentifierColors) {
  return { type, variant, identifiers };
}

// Violet marks the enum's type, amber its values. Both palettes retain
// contrast instead of using the dark palette unchanged on light editor paper.
const dark = scriptPalette("#cfa8f0", "#eebd78", darkIdentifiers);
const light = scriptPalette("#753697", "#8b4800", lightIdentifiers);
const darkWarm = scriptPalette("#f0a7d8", "#8ddbc4", darkIdentifiers);
const lightWarm = scriptPalette("#892861", "#156654", lightIdentifiers);

export function YogScriptEditor(props: EditorProps) {
  const { editorColors } = useTheme();
  const [view, setView] = useState<EditorView | null>(null);
  const snapshot = useSemanticSymbols(props.path);
  const warmTypes = editorColors.type.s > 25 && editorColors.type.h >= 15 && editorColors.type.h <= 80;
  const palette = editorColors.background.l < 55
    ? (warmTypes ? darkWarm : dark)
    : (warmTypes ? lightWarm : light);
  const current = snapshot?.text === scriptEditorText(props.content) ? snapshot : undefined;
  const intelligence = useMemo(() => languageIntelligence(scriptLanguageProvider(props.path), { shiftClick: true }), [props.path]);
  const extensions = useMemo(() => [
    intelligence,
    languageSymbolTheme(editorColors, {
      enum: palette.type, enum_variant: palette.variant, property: palette.identifiers.property,
      parameter: palette.identifiers.variable, variable: palette.identifiers.variable,
    }),
  ], [intelligence, editorColors, palette]);
  useEffect(() => {
    if (view && current) showLanguageSymbols(view, current.text, utf8SymbolRanges(current.text, current.tokens));
  }, [current, view]);

  return <TextEditor
    {...props}
    language={yogScriptLanguage}
    extensions={extensions}
    diagnostics={current?.diagnostics}
    onViewReady={setView}
  />;
}
