import { useMemo } from "react";
import { languageIntelligence, utf8SymbolRanges, TextEditor, type EditorProps } from "substrate-platform-ui";
import { scriptLanguageProvider } from "./scriptLanguageProvider";
import { scriptEditorText, useSemanticSymbols } from "./semanticSymbols";
import { yogScriptLanguage } from "./yogScriptLanguage";

export function YogScriptEditor(props: EditorProps) {
  const snapshot = useSemanticSymbols(props.path);
  const current = snapshot?.text === scriptEditorText(props.content) ? snapshot : undefined;
  const extensions = useMemo(() => [
    languageIntelligence(scriptLanguageProvider(props.path), { shiftClick: true }),
  ], [props.path]);
  const semanticSnapshot = useMemo(() => current && ({
    text: current.text, ranges: utf8SymbolRanges(current.text, current.tokens),
  }), [current]);

  return <TextEditor
    {...props}
    language={yogScriptLanguage}
    extensions={extensions}
    diagnostics={current?.diagnostics}
    semanticSnapshot={semanticSnapshot}
  />;
}
