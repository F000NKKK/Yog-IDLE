import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { useEffect, useMemo, useState } from "react";
import { TextEditor, useTheme, type EditorProps, type EditorView } from "substrate-platform-ui";
import { ENUM_TYPE, ENUM_VARIANT, enumTags } from "./enumStyles";
import { semanticMarks, semanticTheme, showSemanticMarks } from "./semanticDecorations";
import { useSemanticSymbols } from "./semanticSymbols";
import { yogScriptLanguage, yogScriptLexicalLanguage } from "./yogScriptLanguage";

function enumPalette(type: string, variant: string) {
  const fallback = syntaxHighlighting(HighlightStyle.define([
    { tag: enumTags[ENUM_TYPE], color: type },
    { tag: enumTags[ENUM_VARIANT], color: variant },
  ]));
  return { type, variant, fallback };
}

// Violet marks the enum's type, amber its values. Both palettes retain
// contrast instead of using the dark palette unchanged on light editor paper.
const dark = enumPalette("#cfa8f0", "#eebd78");
const light = enumPalette("#753697", "#8b4800");
const darkWarm = enumPalette("#f0a7d8", "#8ddbc4");
const lightWarm = enumPalette("#892861", "#156654");

export function YogScriptEditor(props: EditorProps) {
  const { editorColors } = useTheme();
  const [view, setView] = useState<EditorView | null>(null);
  const snapshot = useSemanticSymbols(props.path);
  const warmTypes = editorColors.type.s > 25 && editorColors.type.h >= 15 && editorColors.type.h <= 80;
  const palette = editorColors.background.l < 55
    ? (warmTypes ? darkWarm : dark)
    : (warmTypes ? lightWarm : light);
  const analyzed = snapshot !== undefined;
  const extensions = useMemo(() => [
    semanticMarks,
    semanticTheme(editorColors, palette.type, palette.variant),
    palette.fallback,
  ], [editorColors, palette]);
  useEffect(() => {
    if (view && snapshot) showSemanticMarks(view, snapshot.text, snapshot.tokens);
  }, [snapshot, view]);

  return <TextEditor
    {...props}
    language={analyzed ? yogScriptLexicalLanguage : yogScriptLanguage}
    extensions={extensions}
    onViewReady={setView}
  />;
}
