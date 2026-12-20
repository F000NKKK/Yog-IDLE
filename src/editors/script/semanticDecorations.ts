import { highlightingFor } from "@codemirror/language";
import { highlightTree } from "@lezer/highlight";
import { StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, hoverTooltip, keymap, ViewPlugin, type DecorationSet } from "@codemirror/view";
import { getEditorView, hoverDocumentation, hslToCss, openFile, type EditorColorScheme } from "substrate-platform-ui";
import type { IdentifierColors } from "./identifierStyles";
import { yogScriptLanguage } from "./yogScriptLanguage";
import { semanticRanges, type SemanticKind, type SemanticToken } from "./semanticSymbols";

type ResolvedRange = ReturnType<typeof semanticRanges>[number];
type Navigation = readonly ResolvedRange[];
interface Symbols {
  marks: DecorationSet;
  navigation: Navigation;
  docs: readonly ResolvedRange[];
}

const emptySymbols: Symbols = { marks: Decoration.none, navigation: [], docs: [] };
const setMarks = StateEffect.define<Symbols>();

export const semanticMarks = StateField.define<Symbols>({
  create: () => emptySymbols,
  update: (previous, tr) => {
    for (const effect of tr.effects) if (effect.is(setMarks)) return effect.value;
    return tr.docChanged ? emptySymbols : previous;
  },
  provide: (field) => EditorView.decorations.from(field, ({ marks }) => marks),
});

function navigate(view: EditorView, pos: number, keyboard = false): boolean {
  const ranges = view.state.field(semanticMarks).navigation;
  const target = ranges.find(({ from, to }) => from <= pos && pos < to)
    ?? (keyboard ? ranges.find(({ to }) => to === pos) : undefined);
  if (target?.projectDefinition) {
    const { path, line, column, line_text } = target.projectDefinition;
    const open = getEditorView(path);
    // The analyzer read the sibling on disk. A dirty tab might not contain
    // that declaration at the old location, so open it without a false jump.
    const current = open?.state.doc;
    const matches = !current || (line <= current.lines && current.line(line).text === line_text);
    openFile(matches ? { path, line, column } : { path });
    return true;
  }
  if (!target?.definition) return false;
  const { from, to } = target.definition;
  view.dispatch({
    selection: { anchor: from, head: to },
    effects: EditorView.scrollIntoView(from, { y: "center" }),
  });
  return true;
}

const linking = ViewPlugin.fromClass(class {
  constructor(readonly view: EditorView) {}
  show(active: boolean) { this.view.dom.classList.toggle("cm-yog-linking", active); }
  destroy() { this.show(false); }
});

export const scriptNavigation = [
  linking,
  keymap.of([{ key: "F12", run: (view) => navigate(view, view.state.selection.main.head, true) }]),
  EditorView.domEventHandlers({
    keydown: (event, view) => { if (event.key === "Shift") view.plugin(linking)?.show(true); },
    keyup: (event, view) => { if (event.key === "Shift") view.plugin(linking)?.show(false); },
    blur: (_event, view) => { view.plugin(linking)?.show(false); },
    mousemove: (event, view) => { view.plugin(linking)?.show(event.shiftKey); },
    mousedown: (event, view) => {
      if (!event.shiftKey || event.altKey || event.metaKey || event.ctrlKey || event.button !== 0) return false;
      const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
      if (pos === null || !navigate(view, pos)) return false;
      event.preventDefault();
      return true;
    },
  }),
  EditorView.theme({ "&.cm-yog-linking .cm-yog-definition:hover": { cursor: "pointer", textDecoration: "underline" } }),
];

/** Looks up only compiler-provided facts for this revision of the document. */
export function scriptDocumentationAt(view: EditorView, position: number) {
  const { docs, navigation } = view.state.field(semanticMarks);
  const own = docs.find(({ from, to }) => from <= position && position < to);
  if (own) return own;
  const reference = navigation.find(({ from, to }) => from <= position && position < to);
  if (!reference?.definition) return undefined;
  const { definition, from, to } = reference;
  const target = docs.find((doc) => doc.from === definition.from && doc.to === definition.to);
  return target ? {
    from, to,
    ...(target.documentation !== undefined ? { documentation: target.documentation } : {}),
    ...(target.signature !== undefined ? { signature: target.signature } : {}),
  } : undefined;
}

function colorSignature(code: HTMLElement, signature: string, view: EditorView) {
  const fragment = document.createDocumentFragment();
  let end = 0;
  highlightTree(yogScriptLanguage.parser.parse(signature), {
    style: (tags) => highlightingFor(view.state, tags),
  }, (from, to, style) => {
    fragment.append(signature.slice(end, from));
    const token = fragment.appendChild(document.createElement("span"));
    token.className = style;
    token.textContent = signature.slice(from, to);
    end = to;
  });
  fragment.append(signature.slice(end));
  code.replaceChildren(fragment);
}

export const scriptHover = hoverTooltip((view, pos, side) => {
  const hit = scriptDocumentationAt(view, side < 0 && pos > 0 ? pos - 1 : pos);
  if (!hit?.signature && !hit?.documentation) return null;
  const destination = "projectDefinition" in hit ? hit.projectDefinition : undefined;
  const content = [
    ...(hit.signature ? [{ language: "yog-script", value: hit.signature }] : []),
    ...(hit.documentation ? [{ kind: "markdown" as const, value: hit.documentation }] : []),
  ];
  return {
    pos: hit.from, end: hit.to, above: true,
    create: () => {
      const dom = hoverDocumentation(content);
      const code = dom.querySelector<HTMLElement>("pre > code");
      if (code && hit.signature) colorSignature(code, hit.signature, view);
      if (destination) {
        const location = dom.appendChild(document.createElement("small"));
        location.className = "cm-yog-hover-location";
        location.textContent = `${destination.path.split(/[\\/]/).at(-1)}:${destination.line}`;
      }
      return { dom };
    },
  };
});

function kindClass(kind: SemanticKind): string {
  return "cm-yog-semantic-" + kind;
}

/** Never paint ranges from a stale document or a previous tab. */
export function showSemanticMarks(view: EditorView, text: string, tokens: readonly SemanticToken[]) {
  if (text !== view.state.doc.toString()) return;
  const ranges = semanticRanges(text, tokens);
  const marks = ranges.map(({ from, to, kind, definition, projectDefinition }) =>
    Decoration.mark({ class: kindClass(kind) + (definition || projectDefinition ? " cm-yog-definition" : "") }).range(from, to));
  view.dispatch({ effects: setMarks.of({
    marks: Decoration.set(marks, true),
    navigation: ranges.filter(({ definition, projectDefinition }) => definition !== undefined || projectDefinition !== undefined),
    docs: ranges.filter(({ documentation, signature }) => documentation !== undefined || signature !== undefined),
  }) });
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
    [...Object.entries(roles).map(([role, color]) => [".cm-yog-semantic-" + role, { color }]),
      [".cm-yog-hover-location", { display: "block", opacity: "0.75", marginTop: "0.5em" }]],
  ));
}
