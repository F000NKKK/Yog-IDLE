import { describe, expect, it } from "vitest";
import { missingTools, type ToolsStatus } from "./toolsStore";

const installed: ToolsStatus = {
  yog: "/home/user/.cargo/bin/yog",
  loaderSdk: "/home/user/.yog/loader",
  installer: null,
  hostTag: "linux-x86_64",
  requiredRustToolchain: "1.100.0",
  cliRustToolchain: "1.100.0",
  cliVersion: "0.58.1",
  cliCompatible: true,
  rustc: "rustc 1.100.0",
  rustReady: true,
  rustAnalyzer: "rust-analyzer 1.100.0",
  rustSourceReady: true,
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

  it("reports a missing CLI only once", () => {
    expect(missingTools({ ...installed, yog: null, cliVersion: null, cliCompatible: false })).toEqual(["Yog CLI"]);
  });
});
