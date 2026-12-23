import { describe, expect, it } from "vitest";
import { missingTools, watchToolsStatus, type ToolsStatus } from "./toolsStore";

const installed: ToolsStatus = {
  yog: "/home/user/.cargo/bin/yog",
  loaderSdk: "/home/user/.yog/loader",
  installer: null,
  hostTag: "linux-x86_64",
  requiredRustToolchain: "1.100.0",
  cliRustToolchain: "1.100.0",
  cliVersion: "0.61.0",
  cliCompatible: true,
  rustc: "rustc 1.100.0",
  rustReady: true,
  rustAnalyzer: "rust-analyzer 1.100.0",
  rustSourceReady: true,
  scriptAnalyzerVersion: "0.1.0",
  scriptAnalyzerCompatible: true,
  scriptAnalyzerError: null,
};

describe("missing toolchain components", () => {
  it("accepts an installed compatible CLI and compiler", () => {
    expect(missingTools(installed)).toEqual([]);
  });

  it("does not mistake compiler readiness for CLI compatibility", () => {
    expect(missingTools({ ...installed, rustReady: false, rustc: null })).toEqual(["Rust toolchain"]);
    expect(missingTools({ ...installed, cliCompatible: false, cliVersion: "0.57.0" })).toEqual(["Compatible Yog CLI"]);
    expect(missingTools({ ...installed, cliCompatible: false, cliVersion: null, rustReady: false })).toEqual(["Rust toolchain", "Compatible Yog CLI"]);
  });

  it("reports missing language tools independently of an installed compiler", () => {
    expect(missingTools({ ...installed, rustAnalyzer: null })).toEqual(["Rust language server (rust-analyzer)"]);
    expect(missingTools({ ...installed, rustSourceReady: false })).toEqual(["Rust standard library sources (rust-src)"]);
    expect(missingTools({ ...installed, rustAnalyzer: null, rustSourceReady: false })).toEqual(["Rust language server (rust-analyzer)", "Rust standard library sources (rust-src)"]);
    expect(missingTools({ ...installed, rustReady: false, rustAnalyzer: null, rustSourceReady: false })).toEqual(["Rust toolchain"]);
  });

  it("requires the standalone Yog Script server independently of Rust and CLI", () => {
    expect(missingTools({ ...installed, scriptAnalyzerVersion: null, scriptAnalyzerCompatible: false })).toEqual(["Yog Script language server (yog-script-analyzer)"]);
    expect(missingTools({ ...installed, scriptAnalyzerVersion: "0.0.9", scriptAnalyzerCompatible: false })).toEqual(["Compatible Yog Script language server"]);
  });

  it("reports a missing CLI only once", () => {
    expect(missingTools({ ...installed, yog: null, cliVersion: null, cliCompatible: false })).toEqual(["Yog CLI"]);
  });
});

describe("toolchain status refresh", () => {
  function deferred() {
    let resolve!: (value: ToolsStatus) => void;
    let reject!: () => void;
    const promise = new Promise<ToolsStatus>((res, rej) => {
      resolve = res;
      reject = () => rej(new Error("probe failed"));
    });
    return { promise, resolve, reject };
  }

  it("refreshes on focus and never publishes an older in-flight probe", async () => {
    const events = new EventTarget();
    const first = deferred();
    const second = deferred();
    const third = deferred();
    const reads = [first, second, third];
    let calls = 0;
    const seen: (ToolsStatus | null)[] = [];
    const stop = watchToolsStatus(() => reads[calls++].promise, (value) => seen.push(value), events);
    expect(calls).toBe(1);
    events.dispatchEvent(new Event("focus"));
    events.dispatchEvent(new Event("focus"));
    expect(calls).toBe(1);
    first.resolve({ ...installed, cliVersion: "0.57.1", cliCompatible: false });
    await Promise.resolve();
    expect(calls).toBe(2);
    expect(seen).toEqual([]);
    second.resolve(installed);
    await Promise.resolve();
    expect(seen).toEqual([installed]);
    events.dispatchEvent(new Event("focus"));
    expect(calls).toBe(3);
    stop();
    third.resolve({ ...installed, cliVersion: "0.59.0" });
    await Promise.resolve();
    events.dispatchEvent(new Event("focus"));
    expect(calls).toBe(3);
    expect(seen).toEqual([installed]);
  });

  it("can recover from a failed probe on the next focus", async () => {
    const events = new EventTarget();
    const first = deferred();
    const second = deferred();
    let calls = 0;
    const seen: (ToolsStatus | null)[] = [];
    const stop = watchToolsStatus(() => [first, second][calls++].promise, (value) => seen.push(value), events);
    first.reject();
    await Promise.resolve();
    expect(seen).toEqual([null]);
    events.dispatchEvent(new Event("focus"));
    second.resolve(installed);
    await Promise.resolve();
    expect(seen).toEqual([null, installed]);
    stop();
  });
});
