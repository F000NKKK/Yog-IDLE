import { act } from "react";
import { createRoot } from "react-dom/client";
import { clearMocks, mockIPC } from "@tauri-apps/api/mocks";
import { localStorageStore, onOpenFileRequest, StateStoreProvider, substrate, ThemeProvider } from "substrate-platform-ui";
import { expect, it, vi } from "vitest";
import { yog } from "../host.generated";
import { DebugPage } from "../projectProperties/DebugPage";
import type { PageProps } from "../projectProperties/ProjectPropertiesWindow";
import { LocalMachineSettings } from "./LocalMachineSettings";
import { useOpenTabs } from "../openFiles/tabs/useOpenTabs";
import { useTabSaving } from "../openFiles/tabs/useTabSaving";
import { localConfig, type LocalConfig } from "./localConfig";

vi.mock("../running/useModRunTargets", () => ({ useModRunTargets: () => ({ targets: [], error: "invalid local.toml", localFile: "" }) }));
vi.mock("../openFiles/OpenFilesContext", () => ({ useOpenFilesIfAny: () => null }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: async () => "/new/jdk" }));

const command = (cmd: { plugin: string; command: string }) => `plugin:${cmd.plugin}|${cmd.command}`;

it("opens initialized local.toml from the real Debug page even when run-target loading failed", async () => {
  const path = "/home/f000nk/.yog/local.toml";
  const calls: string[] = [];
  mockIPC(async (name) => {
    calls.push(name);
    expect(name).toBe(command(yog.app.localConfigOpen));
    return path;
  });
  const opened = vi.fn();
  const stop = onOpenFileRequest(opened);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  try {
    const props = { root: "/mod" } as PageProps;
    await act(async () => root.render(<ThemeProvider><DebugPage {...props}/></ThemeProvider>));
    const button = [...host.querySelectorAll("button")].find((item) => item.textContent?.includes("local.toml"))!;
    expect(button.disabled).toBe(false);
    await act(async () => button.click());
    expect(calls).toEqual([command(yog.app.localConfigOpen)]);
    expect(opened).toHaveBeenCalledExactlyOnceWith({ path, name: "local.toml" });
  } finally { stop(); await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); clearMocks(); }
});

it("selects a JDK home in the actual Settings form and commits only that override", async () => {
  const initial: LocalConfig = { loaderSdk: "/old/sdk", java: { "17": "/old/jdk" }, launchEnv: ["EXISTING=yes"] };
  const updates = vi.fn();
  mockIPC((name, args) => {
    if (name === command(yog.app.localConfigRead)) return initial;
    if (name === command(yog.app.localConfigSet)) {
      updates(args);
      return { ...initial, java: { "17": "/new/jdk" } };
    }
    throw new Error(`unexpected command ${name}`);
  });
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  try {
    await act(async () => root.render(<ThemeProvider><LocalMachineSettings/></ThemeProvider>));
    const input = host.querySelector<HTMLInputElement>('input[aria-label="JDK 17 home"]')!;
    expect(input.value).toBe("/old/jdk");
    const browse = input.closest(".build-path-row")!.querySelector<HTMLButtonElement>("button")!;
    await act(async () => browse.click());
    expect(updates).toHaveBeenCalledExactlyOnceWith({ change: { kind: "jdk", major: 17, expected: "/old/jdk", value: "/new/jdk" } });
    expect(input.value).toBe("/new/jdk");
    expect(host.querySelector<HTMLInputElement>('input[aria-label="Yog Mod Loader SDK"]')?.value).toBe("/old/sdk");
  } finally { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); clearMocks(); }
});

it("keeps the typed launch environment request separate from JDK paths", async () => {
  const change = { kind: "launchEnv", expected: ["A=old"], value: ["A=new", "__NV_PRIME_RENDER_OFFLOAD=1"] } as const;
  mockIPC((name, args) => {
    expect(name).toBe(command(yog.app.localConfigSet));
    expect(args).toEqual({ change });
    return { loaderSdk: "", java: {}, launchEnv: change.value };
  });
  try {
    expect((await localConfig.set({ ...change, expected: [...change.expected], value: [...change.value] })).launchEnv).toEqual(change.value);
  } finally { clearMocks(); }
});

it("opens from Debug, edits and saves local.toml through the actual editor file bridge; structured failures keep it dirty", async () => {
  const path = "/home/f000nk/.yog/local.toml";
  let disk = "# initial\n", admitted = false, rejectWrite = false;
  const messages: string[] = [];
  const writes = vi.fn();
  mockIPC(async (name, args) => {
    if (name === command(yog.app.localConfigOpen)) { admitted = true; return path; }
    if (name === command(substrate.fs.fileRead)) {
      expect(admitted).toBe(true);
      expect(args).toEqual({ path });
      return disk;
    }
    if (name === command(substrate.fs.fileWrite)) {
      expect(admitted).toBe(true);
      const request = args as { path: string; contents: string };
      expect(request.path).toBe(path);
      if (rejectWrite) throw { text: "Permission denied: {path}", args: { path } };
      writes(request.contents);
      disk = request.contents;
      return;
    }
    if (name === "plugin:event|emit") {
      const request = args as { payload: string };
      messages.push(request.payload);
      return;
    }
    throw new Error(`unexpected command ${name}`);
  });
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  let tabs!: ReturnType<typeof useOpenTabs>, saving!: ReturnType<typeof useTabSaving>;
  function Probe() {
    tabs = useOpenTabs();
    saving = useTabSaving(tabs);
    return <DebugPage {...({ root: "/mod" } as PageProps)}/>;
  }
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  try {
    await act(async () => root.render(<ThemeProvider><StateStoreProvider store={localStorageStore}><Probe/></StateStoreProvider></ThemeProvider>));
    const button = [...host.querySelectorAll("button")].find((item) => item.textContent?.includes("local.toml"))!;
    await act(async () => button.click());
    expect(tabs.tabs).toHaveLength(1);
    expect(tabs.tabs[0].content).toBe(disk);
    const id = tabs.tabs[0].id;
    const updated = "[launch]\nenv = ['A=1']\n";
    await act(async () => saving.updateContent(id, updated));
    await act(async () => { expect(await saving.save(id)).toBe(true); });
    expect(writes).toHaveBeenCalledExactlyOnceWith(updated);
    expect(tabs.tabs[0].dirty).toBe(false);
    rejectWrite = true;
    await act(async () => saving.updateContent(id, "# unsaved\n"));
    await act(async () => { expect(await saving.save(id)).toBe(false); });
    expect(tabs.tabs[0].dirty).toBe(true);
    expect(disk).toBe(updated);
    expect(messages.join("\n")).toContain(`Permission denied: ${path}`);
    expect(messages.join("\n")).not.toContain("[object Object]");
  } finally { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); clearMocks(); }
});
