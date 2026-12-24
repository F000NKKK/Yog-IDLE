import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { nightlyConfig } from "./nightly-config.mjs";

const stable = JSON.parse(readFileSync(new URL("../../src-tauri/tauri.conf.json", import.meta.url), "utf8"));

test("Nightly has its own package, executable, application state and title", () => {
  const baseline = structuredClone(stable);
  const nightly = nightlyConfig(stable, "nightly-20261223-031020");
  assert.equal(nightly.productName, "Yog IDLE Nightly");
  assert.equal(nightly.identifier, "dev.yog.idle.nightly");
  assert.equal(nightly.mainBinaryName, "yog-idle-nightly");
  assert.equal(nightly.version, `${stable.version}-nightly.20261223.31020`);
  assert.equal(nightly.app.windows[0].title, nightly.productName);
  assert.deepEqual(nightly.app.security, stable.app.security);
  assert.deepEqual(
    nightly.bundle,
    { ...stable.bundle, icon: stable.bundle.icon.map((asset) => asset.replace(/^icons\//, "icons/nightly/")) },
  );
  assert.deepEqual(nightly.build, stable.build);
  assert.deepEqual(stable, baseline);
});

test("Nightly tags are exact UTC timestamps, not Stable or beta tags", () => {
  assert.throws(() => nightlyConfig(stable, `v${stable.version}`));
  assert.throws(() => nightlyConfig(stable, "nightly-20260230-010203"));
  assert.throws(() => nightlyConfig(stable, "nightly-20261223-246000"));
  assert.throws(() => nightlyConfig(stable, "nightly-20261223-000000-extra"));
  assert.notEqual(nightlyConfig(stable, "nightly-20261223-000000").version,
    nightlyConfig(stable, "nightly-20261223-000001").version);
});

test("Stable and Nightly ship distinct artwork in every native bundle format", () => {
  const nightly = nightlyConfig(stable, "nightly-20261223-031020");
  const source = new URL("../../src-tauri/", import.meta.url);
  assert.equal(stable.bundle.icon.length, nightly.bundle.icon.length);
  for (const [index, path] of stable.bundle.icon.entries()) {
    const stableBytes = readFileSync(new URL(path, source));
    const nightlyBytes = readFileSync(new URL(nightly.bundle.icon[index], source));
    assert(stableBytes.length > 0 && nightlyBytes.length > 0, path);
    assert(!stableBytes.equals(nightlyBytes), `Nightly still uses Stable artwork: ${path}`);
  }
  assert(stable.bundle.icon.some((asset) => asset.endsWith(".ico")));
  assert(stable.bundle.icon.some((asset) => asset.endsWith(".icns")));
  assert(stable.bundle.icon.some((asset) => asset.endsWith(".png")));
  assert.throws(() => nightlyConfig(
    { ...stable, bundle: { ...stable.bundle, icon: ["icons/nightly/icon.ico"] } },
    "nightly-20261223-031020",
  ));
});
