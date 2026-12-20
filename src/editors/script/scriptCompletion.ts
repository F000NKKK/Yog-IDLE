import { acceptCompletion, autocompletion, completionStatus, type CompletionSource } from "@codemirror/autocomplete";
import { Prec } from "@codemirror/state";
import { keymap } from "@codemirror/view";
import { serveMethod, serveParam } from "../../data/yogIds.generated";
import { cli } from "../../toolchain/cli";
import { utf16Offsets, type SemanticKind } from "./semanticSymbols";

interface CompletionReply {
  start: number;
  end: number;
  names: { spelling: string; kind: SemanticKind }[];
}

const word = /@?[\p{Alphabetic}_][\p{Alphabetic}\p{Number}_]*/u;
const memberTrigger = /\.[ \t]*$/;
const encoder = new TextEncoder();

/** Asks the compiler about the current buffer, never the saved copy. */
export function scriptCompletionSource(path: string): CompletionSource {
  return async (context) => {
    const { state, view, pos } = context;
    if (!view || state.readOnly) return null;
    if (!context.explicit && !context.matchBefore(word) && !context.matchBefore(memberTrigger)) return null;
    const doc = state.doc;
    const text = doc.toString();
    const offset = encoder.encode(text.slice(0, pos)).length;
    // Do not display or apply an answer from a previous document revision.
    const stillCurrent = () => !context.aborted && view.state.doc === doc;
    context.addEventListener("abort", () => {}, { onDocChange: true });

    try {
      const result = await cli<CompletionReply | null>(serveMethod.SOURCE_COMPLETE, {
        [serveParam.PATH]: path, [serveParam.TEXT]: text, [serveParam.OFFSET]: offset,
      }, { reportDiagnostics: false });
      if (!stillCurrent() || !result?.names?.length || !(result.start <= offset && offset <= result.end)) return null;
      const offsets = utf16Offsets(text, new Set([result.start, result.end]));
      const from = offsets.get(result.start);
      const to = offsets.get(result.end);
      if (from === undefined || to === undefined) return null;
      return {
        from, to,
        // The resolver filtered the prefix; CodeMirror must not filter the old suffix.
        filter: false,
        options: result.names.map(({ spelling, kind }) => ({
          label: spelling,
          type: kind === "parameter" ? "variable" : kind === "enum_variant" ? "enum" : kind,
        })),
      };
    } catch {
      // Older Yog binaries do not provide completion; live diagnostics remain independent.
      return null;
    }
  };
}

export function scriptCompletion(path: string) {
  return [
    autocompletion({ override: [scriptCompletionSource(path)] }),
    // Outside an open menu, leave Tab to the shared editor's indentation.
    Prec.highest(keymap.of([{ key: "Tab", run: (view) =>
      completionStatus(view.state) === "active" && acceptCompletion(view),
    }])),
  ];
}
