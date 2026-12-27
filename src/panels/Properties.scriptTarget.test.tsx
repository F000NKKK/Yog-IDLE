import { act } from "react";
import { createRoot } from "react-dom/client";
import { clearMocks, mockIPC } from "@tauri-apps/api/mocks";
import { expect, it, vi } from "vitest";
import { setSelection, substrate } from "substrate-platform-ui";
import { yog } from "../host.generated";
import { scriptTarget } from "../data/yogIds.generated";
import { Properties } from "./Properties";

const testState = vi.hoisted(() => ({
  tabs: [] as { path: string; dirty: boolean; diskContent: string }[],
  recheckDisk: vi.fn(async () => undefined),
}));
vi.mock("../project/ProjectContext", () => ({
  useProject: () => ({ project: { root: "/mod", name: "probe" } }),
}));
vi.mock("../openFiles/OpenFilesContext", () => ({
  useOpenFiles: () => ({ tabs: testState.tabs, pathRenamed: vi.fn(), recheckDisk: testState.recheckDisk }),
}));
vi.mock("substrate-platform-ui", async importOriginal => ({
  ...await importOriginal<typeof import("substrate-platform-ui")>(),
  useWatchedFolders: () => undefined,
  useFilesChanged: () => undefined,
}));

it("shows the real Properties target selector and writes the canonical values", async () => {
  const box = document.createElement("div");
  document.body.append(box);
  const root = createRoot(box);
  const scope = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const old = scope.IS_REACT_ACT_ENVIRONMENT;
  scope.IS_REACT_ACT_ENVIRONMENT = true;
  const path = "/mod/src/A.ys";
  let overrideTarget: string | null = null;
  let manifest = "[mod]\nid='probe'\n[script]\ntarget='rust'\n";
  const values: (string | null)[] = [];
  const cmd = (command: { plugin: string; command: string }) => `plugin:${command.plugin}|${command.command}`;
  mockIPC((name, args) => {
    if (name === cmd(yog.project.pathInfo)) return { kind: "file", size: 15, modified: null, created: null, readOnly: false, itemCount: null, isModProject: false };
    if (name === cmd(yog.project.scriptTargetRead)) return { projectDefault: scriptTarget.RUST, overrideTarget };
    if (name === cmd(yog.project.scriptTargetSet)) {
      overrideTarget = (args as { target: string | null }).target;
      values.push(overrideTarget);
      manifest += overrideTarget ?? "default";
      return { projectDefault: scriptTarget.RUST, overrideTarget };
    }
    if (name === cmd(substrate.fs.fileRead)) return manifest;
    return undefined;
  });
  const button = () => box.querySelector<HTMLElement>('[aria-label="Compilation Target"]');
  const pick = async (label: string) => {
    await act(async () => button()!.click());
    const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(o => o.textContent === label);
    expect(option).toBeTruthy();
    await act(async () => option!.click());
  };
  try {
    await act(async () => {
      setSelection({ id: path, kind: "file", source: "explorer", data: { path } });
      root.render(<Properties />);
    });
    expect(button()?.textContent).toContain("Default (Rust)");
    await pick("Java");
    expect(values).toEqual([scriptTarget.JVM]);
    expect(button()?.textContent).toContain("Java");
    await pick("Default (Rust)");
    expect(values).toEqual([scriptTarget.JVM, null]);
    expect(testState.recheckDisk).toHaveBeenCalledTimes(2);
    // An edited manifest must never be written underneath the open tab.
    testState.tabs = [{ path: "/mod/yog.toml", dirty: true, diskContent: manifest }];
    await act(async () => root.render(<Properties />));
    await pick("Shared");
    expect(values).toEqual([scriptTarget.JVM, null]);
    expect(testState.recheckDisk).toHaveBeenCalledTimes(2);
  } finally {
    await act(async () => { root.unmount(); setSelection(null); });
    box.remove();
    testState.tabs = [];
    clearMocks();
    scope.IS_REACT_ACT_ENVIRONMENT = old;
  }
});
