import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const loader = process.argv[2];
if (!loader) throw new Error("Usage: node scripts/update-yog-script-words.mjs /path/to/Yog-Mod-Loader [--check]");
const directory = join(loader, "rust/crates/yog-script-analyze/src/words");
const keywords = [];
const types = [];

for (const name of (await readdir(directory)).filter((file) => file.endsWith(".rs"))) {
  const source = await readFile(join(directory, name), "utf8");
  const word = source.match(/pub static WORD: Word = Word \{\n([\s\S]*?)^\};/m)?.[1];
  const text = word?.match(/^\s*text: "(\w+)",/m)?.[1];
  const reserved = word?.match(/^\s*reserved: (true|false),/m)?.[1];
  if (!text || !reserved) throw new Error("Unrecognized Yog Script word declaration: " + name);
  if (reserved === "true") (word?.includes("Role::BuiltinType") ? types : keywords).push(text);
}

const declaration = (name, words) => "export const " + name + " = new Set(" + JSON.stringify(words.sort(), null, 2) + ");\n";
const generated = "// Generated from Yog Script compiler words by scripts/update-yog-script-words.mjs.\n" +
  declaration("scriptKeywords", keywords) + "\n" + declaration("scriptTypes", types);
const output = new URL("../src/editors/script/words.generated.ts", import.meta.url);
if (process.argv.includes("--check")) {
  if (generated !== await readFile(output, "utf8")) throw new Error("Yog Script highlight vocabulary is out of sync");
} else {
  await writeFile(output, generated);
}
