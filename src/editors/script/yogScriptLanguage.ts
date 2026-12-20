import { StreamLanguage, type StringStream } from "@codemirror/language";
import { enumTags } from "./enumStyles";
import { identifierTags } from "./identifierStyles";
import { scriptKeywords, scriptTypes } from "./words.generated";
import { startSymbols, symbolPunctuation, symbolStyle, type SymbolState } from "./symbolStyles";

/** A lexical editor mode, not a second compiler. Open constructs survive incomplete edits. */
type Frame =
  | { kind: "comment"; depth: number }
  | { kind: "quoted" | "verbatim" | "raw" }
  | { kind: "interpolation"; depth: number; format: boolean };

type State = SymbolState & { stack: Frame[]; contextual: boolean };

const identifier = /^[\p{Alphabetic}_][\p{Alphabetic}\p{Number}_]*/u;
const verbatimName = /^@[\p{Alphabetic}_][\p{Alphabetic}\p{Number}_]*/u;
const lifetime = /^'[\p{Alphabetic}_][\p{Alphabetic}\p{Number}_]*/u;
const character = /^'(?:\\(?:u\{[\da-f]+\}|.)|[^\\'])'/iu;
const number = /^(?:0x[\da-fA-F_]*|0b[01_]*|[0-9][0-9_]*(?:\.[0-9][0-9_]*){2,}|[0-9][0-9_]*(?:\.[0-9][0-9_]*(?:[eE][+-]?[0-9][0-9_]*)?)?(?:[\p{Alphabetic}_][\p{Alphabetic}\p{Number}_]*)?)/u;

function comment(stream: StringStream, state: State, frame: Extract<Frame, { kind: "comment" }>): string {
  while (!stream.eol()) {
    if (stream.match("/*")) frame.depth++;
    else if (stream.match("*/")) {
      frame.depth--;
      if (frame.depth === 0) {
        state.stack.pop();
        break;
      }
    } else stream.next();
  }
  return "blockComment";
}

function quoted(stream: StringStream, state: State, kind: "quoted" | "verbatim" | "raw"): string {
  if (kind === "raw") {
    while (!stream.eol()) {
      if (stream.match('"""')) {
        state.stack.pop();
        break;
      }
      stream.next();
    }
    return "string";
  }
  if (stream.match("{{") || stream.match("}}") || (kind === "verbatim" && stream.match('""'))) return "string";
  if (kind === "quoted" && stream.match(/^\\(?:u\{[\da-fA-F]+\}|.)?/)) return "escape";
  if (stream.eat('"')) {
    state.stack.pop();
    return "string";
  }
  if (stream.eat("{")) {
    state.stack.push({ kind: "interpolation", depth: 0, format: false });
    return "operator";
  }
  stream.next();
  stream.eatWhile((ch) => !'"{}\\'.includes(ch));
  return "string";
}

function code(stream: StringStream, state: State): string | null {
  if (stream.eatSpace()) return null;
  if (stream.match("//")) {
    stream.skipToEnd();
    return "lineComment";
  }
  if (stream.match("/*")) {
    const frame: Frame = { kind: "comment", depth: 1 };
    state.stack.push(frame);
    return comment(stream, state, frame);
  }
  if (stream.match('"""')) state.stack.push({ kind: "raw" });
  else if (stream.match('@"')) state.stack.push({ kind: "verbatim" });
  else if (stream.eat('"')) state.stack.push({ kind: "quoted" });
  else {
    if (stream.match(character)) return "character";
    if (stream.match(lifetime)) return "labelName";
    if (stream.match(number)) return "number";
    const match = stream.match(verbatimName) || stream.match(identifier);
    if (Array.isArray(match)) {
      const [word] = match;
      const escaped = word.startsWith("@");
      if (!state.contextual) {
        if (scriptTypes.has(word)) return "typeName";
        return scriptKeywords.has(word) ? "keyword" : null;
      }
      return symbolStyle(stream, state, escaped ? word.slice(1) : word, escaped);
    }
    const char = stream.next();
    if (state.contextual) symbolPunctuation(stream, state, char || undefined);
    if (char === "#") return stream.match(identifier) ? "annotation" : null;
    return char && /[=+*/%!&|^~<>?.:-]/.test(char) ? "operator" : null;
  }
  return "string";
}

function token(stream: StringStream, state: State): string | null {
  if (stream.sol()) {
    state.typeThrough = -1;
    state.variantAt = -1;
  }
  const top = state.stack.at(-1);
  if (top?.kind === "comment") return comment(stream, state, top);
  if (top?.kind === "interpolation") {
    if (top.depth === 0 && stream.eat("}")) {
      state.stack.pop();
      return "operator";
    }
    if (top.depth === 0 && (top.format || stream.eat(/[:,]/))) {
      top.format = true;
      stream.eatWhile(/[^}]/);
      return "string";
    }
    if (stream.eat(/[({\[]/)) {
      top.depth++;
      return null;
    }
    if (stream.eat(/[)}\]]/)) {
      top.depth = Math.max(0, top.depth - 1);
      return null;
    }
  } else if (top) return quoted(stream, state, top.kind);
  return code(stream, state);
}

function language(contextual: boolean) {
  return StreamLanguage.define<State>({
    name: "Yog Script",
    startState: () => ({ ...startSymbols(), stack: [], contextual }),
    copyState: (state) => ({
      ...state,
      enumBody: state.enumBody && { ...state.enumBody },
      stack: state.stack.map((frame) => ({ ...frame })),
    }),
    tokenTable: { ...enumTags, ...identifierTags },
    languageData: { commentTokens: { line: "//", block: { open: "/*", close: "*/" } } },
    token,
  });
}

export const yogScriptLanguage = language(true);
export const yogScriptLexicalLanguage = language(false);
