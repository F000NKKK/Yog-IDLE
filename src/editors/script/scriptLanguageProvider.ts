import { utf8LanguageProvider, type ByteCompletion } from "substrate-platform-ui";
import { serveMethod, serveParam } from "../../data/yogIds.generated";
import { cli } from "../../toolchain/cli";

/** Protocol binding only; editor behavior is shared with LSP-backed languages. */
export function scriptLanguageProvider(path: string) {
  return utf8LanguageProvider((text, offset) => cli<ByteCompletion | null>(serveMethod.SOURCE_COMPLETE, {
    [serveParam.PATH]: path, [serveParam.TEXT]: text, [serveParam.OFFSET]: offset,
  }, { reportDiagnostics: false }));
}
