import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { useEffect, useMemo, useState } from "react";
import { TextEditor, useTheme, type EditorProps, type EditorView } from "substrate-platform-ui";
import { ENUM_TYPE, ENUM_VARIANT, enumTags } from "./enumStyles";
import { SCRIPT_PROPERTY, SCRIPT_VARIABLE, darkIdentifiers, identifierTags, lightIdentifiers, type IdentifierColors } from "./identifierStyles";
import { scriptHover, scriptNavigation, semanticMarks, semanticTheme, showSemanticMarks } from "./semanticDecorations";
import { scriptCompletion } from "./scriptCompletion";
import { scriptEditorText, useSemanticSymbols } from "./semanticSymbols";
import { yogScriptLanguage, yogScriptLexicalLanguage } from "./yogScriptLanguage";

function scriptPalette(type: string, variant: string, identifiers: IdentifierColors) {
  const fallback = syntaxHighlighting(HighlightStyle.define([
    { tag: enumTags[ENUM_TYPE], color: type },
    { tag: enumTags[ENUM_VARIANT], color: variant },
    { tag: identifierTags[SCRIPT_PROPERTY], color: identifiers.property },
    { tag: identifierTags[SCRIPT_VARIABLE], color: identifiers.variable },
  ]));
  return { type, variant, identifiers, fallback };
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
  const analyzed = current !== undefined;
  const completion = useMemo(() => scriptCompletion(props.path), [props.path]);
  const extensions = useMemo(() => [
    semanticMarks,
    completion,
    scriptNavigation,
    scriptHover,
    semanticTheme(editorColors, palette.type, palette.variant, palette.identifiers),
    palette.fallback,
  ], [completion, editorColors, palette]);
  useEffect(() => {
    if (view && current) showSemanticMarks(view, current.text, current.tokens);
  }, [current, view]);

  return <TextEditor
    {...props}
    language={analyzed ? yogScriptLexicalLanguage : yogScriptLanguage}
    extensions={extensions}
    diagnostics={current?.diagnostics}
    onViewReady={setView}
  />;
}
