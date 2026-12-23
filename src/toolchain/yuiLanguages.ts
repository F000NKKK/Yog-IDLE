import { cli } from "./cli";

/** Probe the installed CLI instead of guessing support from a version string.
 * Older CLI versions do not know this method; their implicit Rust templates
 * and designer's Rust code-behind operations continue to work unchanged.
 */
export async function supportedYuiLanguages(): Promise<readonly string[]> {
  try {
    const languages = await cli<unknown>("yui.languages", {}, { reportDiagnostics: false });
    return Array.isArray(languages) ? languages.filter((language): language is string => typeof language === "string") : [];
  } catch {
    return [];
  }
}
