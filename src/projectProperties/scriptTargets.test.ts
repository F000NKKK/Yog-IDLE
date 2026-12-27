import { afterEach, expect, it } from "vitest";
import { clearMocks, mockIPC } from "@tauri-apps/api/mocks";
import { scriptManifest, scriptTarget } from "../data/yogIds.generated";
import { yog } from "../host.generated";
import { assertTargetPathChange, isAuthoredScript, SCRIPT_TARGET_OPTIONS, scriptTargets, targetOptionLabel } from "./scriptTargets";

afterEach(clearMocks);

it("uses the generated CLI target identifiers, displaying JVM as Java", () => {
  expect(SCRIPT_TARGET_OPTIONS).toEqual(["", ...Object.values(scriptTarget)]);
  expect(targetOptionLabel(scriptTarget.JVM, { projectDefault: scriptTarget.RUST, overrideTarget: null }, true)).toBe("Java");
  expect(targetOptionLabel("", { projectDefault: scriptTarget.RUST, overrideTarget: null }, true)).toContain("Rust");
  expect(targetOptionLabel("", { projectDefault: scriptTarget.RUST, overrideTarget: scriptTarget.RUST }, false)).toContain("Java");
  expect(scriptManifest.DEFAULT_TARGET).toBe(scriptTarget.JVM);
});

it("only exposes the setting for authored script sources", () => {
  expect(isAuthoredScript("/mods/probe", "/mods/probe/src/nested/A.ys")).toBe(true);
  expect(isAuthoredScript("C:\\mods\\Probe", "c:\\mods\\probe\\src\\A.ys")).toBe(true);
  for (const path of ["/mods/probe/src/A.yns", "/mods/probe/obj/A.ys", "/mods/probe/src/../A.ys", "/mods/probe/src//A.ys", "/mods/probe-other/src/A.ys"]) {
    expect(isAuthoredScript("/mods/probe", path)).toBe(false);
  }
});

it("sends the canonical identifier and sends null when Default is selected", async () => {
  const calls: unknown[] = [];
  mockIPC((name, args) => {
    expect(name).toBe(`plugin:${yog.project.scriptTargetSet.plugin}|${yog.project.scriptTargetSet.command}`);
    calls.push(args);
    return { projectDefault: scriptTarget.JVM, overrideTarget: (args as { target: string | null }).target };
  });
  const root = "/mods/probe", path = root + "/src/A.ys";
  await scriptTargets.set(root, path, scriptTarget.JVM);
  await scriptTargets.set(root, path, "");
  expect(calls).toEqual([{ projectRoot: root, path, target: scriptTarget.JVM }, { projectRoot: root, path, target: null }]);
});

it("guards dirty manifests on both sides of source moves and folder deletion", () => {
  const tabs = [{ path: "C:\\mods\\A\\yog.toml", dirty: true }];
  expect(() => assertTargetPathChange(["c:/mods/a/src/One.ys"], tabs)).toThrow("unsaved changes");
  expect(() => assertTargetPathChange(["C:/mods/B/src/One.ys", "c:/mods/a/src/sub/One.ys"], tabs)).toThrow("unsaved changes");
  expect(() => assertTargetPathChange(["C:/mods/A/src"], tabs)).toThrow("unsaved changes");
  expect(() => assertTargetPathChange(["C:/mods/A/src-old/One.ys"], tabs)).not.toThrow();
  expect(() => assertTargetPathChange(["C:/mods/A/resources/One.ys"], tabs)).not.toThrow();
  expect(() => assertTargetPathChange(["C:/mods/A/src/lib.rs"], tabs, false)).not.toThrow();
  expect(() => assertTargetPathChange(["C:/mods/A/src/One.ys"], [{ ...tabs[0], dirty: false }])).not.toThrow();
});

it("routes Explorer file mutations through the manifest-aware generated commands", async () => {
  const { files } = await import("../project/files");
  const calls: [string, unknown][] = [];
  mockIPC((name, args) => { calls.push([name, args]); });
  await files.rename("/mod/src/A.ys", "/mod/src/B.ys");
  await files.remove("/mod/src/B.ys");
  expect(calls).toEqual([
    [`plugin:${yog.project.pathRename.plugin}|${yog.project.pathRename.command}`, { from: "/mod/src/A.ys", to: "/mod/src/B.ys" }],
    [`plugin:${yog.project.pathRemove.plugin}|${yog.project.pathRemove.command}`, { path: "/mod/src/B.ys" }],
  ]);
});
