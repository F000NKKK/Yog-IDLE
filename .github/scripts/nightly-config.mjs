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
  // Every bundle format must use the Nightly artwork, including the native
  // window icon embedded by Tauri and the platform's installed application.
  const icon = stable.bundle.icon.map((asset) => {
    if (!asset.startsWith("icons/") || asset.startsWith("icons/nightly/")) {
      throw new Error("Expected a Stable icon path under icons/");
    }
    return `icons/nightly/${asset.slice("icons/".length)}`;
  });
  // The Linux native program ID is the product identifier without "dev.".
  // Keep the canonical menu entry and hidden legacy package alias separate
  // for both channels; never transform paths outside these desktop entries.
  const stableId = stable.identifier.replace(/^dev\./, "");
  const nightlyId = `${stableId}.nightly`;
  const paths = new Map([
    [`desktop/${stableId}.desktop`, `desktop/${nightlyId}.desktop`],
    [`desktop/${stableId}.legacy.desktop`, `desktop/${nightlyId}.legacy.desktop`],
    [`/usr/share/applications/${stableId}.desktop`, `/usr/share/applications/${nightlyId}.desktop`],
    [`/usr/share/applications/${stable.productName}.desktop`, `/usr/share/applications/${name}.desktop`],
  ]);
  const rewrite = (path) => paths.get(path) ?? path;
  const linux = stable.bundle.linux;
  const rewritePackage = (pkg) => ({
    ...pkg,
    ...(pkg.desktopTemplate && { desktopTemplate: rewrite(pkg.desktopTemplate) }),
    ...(pkg.files && { files: Object.fromEntries(Object.entries(pkg.files).map(([destination, source]) => [rewrite(destination), rewrite(source)])) }),
  });
  const nightlyLinux = linux && {
    ...linux,
    ...(linux.deb && { deb: rewritePackage(linux.deb) }),
    ...(linux.rpm && { rpm: rewritePackage(linux.rpm) }),
  };
  return {
    ...stable,
    productName: name,
    identifier: `${stable.identifier}.nightly`,
    mainBinaryName: `${stable.mainBinaryName}-nightly`,
    version: `${stable.version}-nightly.${year}${month}${day}.${Number(`${hour}${minute}${second}`)}`,
    bundle: { ...stable.bundle, icon, ...(nightlyLinux && { linux: nightlyLinux }) },
    app: {
      ...stable.app,
      windows: stable.app.windows.map((window) => ({ ...window, title: name })),
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [tag, output] = process.argv.slice(2);
  if (!output) throw new Error("Usage: node .github/scripts/nightly-config.mjs TAG OUTPUT");
  const stable = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
  writeFileSync(output, `${JSON.stringify(nightlyConfig(stable, tag), null, 2)}\n`);
}
