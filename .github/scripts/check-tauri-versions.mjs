// Reject independently updated Rust/npm Tauri release lines before any build.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(process.argv[2] ?? ".");
const npm = JSON.parse(readFileSync(resolve(root, "package-lock.json"), "utf8"));
const cargo = readFileSync(resolve(root, "src-tauri/Cargo.lock"), "utf8").replace(/\r\n/g, "\n");

function releaseLine(version) {
  const match = /^(\d+)\.(\d+)\.\d+$/.exec(version ?? "");
  if (!match) throw new Error(`Invalid or missing stable version: ${version}`);
  return match.slice(1).join(".");
}

const pairs = [
  ["tauri", "@tauri-apps/api"],
  ["tauri-plugin-dialog", "@tauri-apps/plugin-dialog"],
];
for (const [crate, pkg] of pairs) {
  const versions = cargo.split("[[package]]").flatMap((record) => {
    if (!record.includes(`\nname = "${crate}"\n`)) return [];
    return [/^version = "([^"]+)"$/m.exec(record)?.[1]];
  });
  const js = npm.packages[`node_modules/${pkg}`]?.version;
  if (versions.length !== 1 || releaseLine(versions[0]) !== releaseLine(js)) {
    throw new Error(`Tauri release line mismatch: ${crate}=${versions.join(", ")}, ${pkg}=${js}`);
  }
  console.log(`${crate} ${versions[0]} / ${pkg} ${js}: compatible`);
}
