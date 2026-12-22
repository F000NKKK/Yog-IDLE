// Build identity of the Nightly distribution, derived from the Stable config.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function nightlyConfig(stable, tag) {
  const match = /^nightly-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})$/.exec(tag);
  if (!match) throw new Error("Expected a Nightly tag nightly-YYYYMMDD-HHMMSS (UTC)");
  const [, year, month, day, hour, minute, second] = match;
  const timestamp = `${year}-${month}-${day}T${hour}:${minute}:${second}.000Z`;
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== timestamp) {
    throw new Error("Invalid Nightly UTC timestamp");
  }
  if (!/^\d+\.\d+\.\d+$/.test(stable.version)) throw new Error("Expected a Stable version");
  const name = `${stable.productName} Nightly`;
  return {
    ...stable,
    productName: name,
    identifier: `${stable.identifier}.nightly`,
    mainBinaryName: `${stable.mainBinaryName}-nightly`,
    version: `${stable.version}-nightly.${year}${month}${day}.${Number(`${hour}${minute}${second}`)}`,
    app: {
      ...stable.app,
      windows: stable.app.windows.map((window) => ({ ...window, title: name })),
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [tag, output] = process.argv.slice(2);
  if (!output) throw new Error("Usage: node .github/scripts/nightly-config.mjs TAG OUTPUT");
  const stable = JSON.parse(readFileSync(new URL("../../src-tauri/tauri.conf.json", import.meta.url), "utf8"));
  writeFileSync(output, `${JSON.stringify(nightlyConfig(stable, tag), null, 2)}\n`);
}
