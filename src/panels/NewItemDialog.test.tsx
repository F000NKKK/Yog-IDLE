import { act } from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider } from "substrate-platform-ui";
import { describe, expect, it, vi } from "vitest";
import { availableItemTemplates, templateFiles, NewItemDialog } from "./NewItemDialog";
import { yuiLanguage, parseYui } from "../designer/model/yui";
import { codeBehindPair } from "./explorer/explorerModel";
import { nestParent } from "./explorer/projectTree";
import { cli } from "../toolchain/cli";
import { supportedYuiLanguages } from "../toolchain/yuiLanguages";

vi.mock("../toolchain/cli", () => ({ cli: vi.fn() }));
vi.mock("../project/files", () => ({ files: { list: async () => [] } }));

it("submits the selected template through the real Add New Item dialog", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.mocked(cli).mockResolvedValueOnce(["Rust", "YogScript"]);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const added = vi.fn(async () => {});
  try {
    await act(async () => root.render(<ThemeProvider><NewItemDialog folder="/m/src/Views" full onAdd={added}
      onAddPlain={async () => {}} onClose={() => {}} /></ThemeProvider>));
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
    const selected = dialog.querySelector('.new-item-templates [aria-selected="true"]');
    expect(selected?.textContent).toContain("Yog UI Screen (Yog Script)");
    expect(dialog.querySelector<HTMLInputElement>('.new-item-name input')?.value).toBe("Screen1.yui");
    await act(async () => dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.click());
    expect(added).toHaveBeenLastCalledWith(expect.objectContaining({ id: "yui-script" }), "Screen1.yui");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

describe("Yui language templates", () => {
  it("uses the legacy Rust template until the installed CLI advertises support", async () => {
    vi.mocked(cli).mockRejectedValueOnce(new Error("unknown method"));
    const templates = availableItemTemplates(await supportedYuiLanguages());
    expect(templates[0].id).toBe("yui");
    const files = templateFiles(templates[0], "screen1.yui", { modId: "demo", srcDir: "ui" });
    expect(files.map(([name]) => name)).toEqual(["screen1.yui", "screen1.rs"]);
    expect(String(files[0][1])).not.toContain("x:Language");
    expect(yuiLanguage(String(files[0][1]))).toBe("Rust");
    expect(String(files[1][1])).toContain('ui_include!("ui/screen1")');
  });

  it("defaults to Yog Script on a capable toolchain, generates four authored files, and still offers Rust", async () => {
    vi.mocked(cli).mockResolvedValueOnce(["Rust", "YogScript"]);
    const templates = availableItemTemplates(await supportedYuiLanguages());
    const files = templateFiles(templates[0], "Workbench.yui", { modId: "demo", srcDir: "Views" });
    expect(files.map(([name]) => name)).toEqual(["Workbench.yui", "Workbench.ys", "WorkbenchViewModel.ys", "WorkbenchViewModelTests.ys"]);
    const doc = parseYui(String(files[0][1]));
    expect(doc.prolog).toBe('<?xml version="1.0" encoding="utf-8"?>\n');
    expect(doc.root.attrs["x:Language"]).toBe("YogScript");
    expect(doc.root.attrs["x:ViewModel"]).toBe("WorkbenchViewModel");
    expect(doc.root.children[0].attrs.text).toBe("{x:Bind Title}");
    expect(files[1][1]).toContain("class Workbench");
    expect(files[1][1]).toContain("ViewsWorkbenchViewHost.Open()");
    expect(files[2][1]).toContain("class WorkbenchViewModel");
    expect(files[3][1]).toContain("assert_eq!(model.Title");
    const rust = templates.find((template) => template.id === "yui")!;
    expect(String(templateFiles(rust, "screen1.yui", { modId: "demo" })[0][1])).toContain('x:Language="Rust"');
  });
});

describe("Yui code-behind pairing", () => {
  it("resolves the declared language, never a conflicting sibling", () => {
    const screen = "/m/src/Views/Workbench.yui";
    const script = "/m/src/Views/Workbench.ys";
    const rust = "/m/src/Views/Workbench.rs";
    expect(codeBehindPair(screen, "YogScript")).toEqual({ screen, code: script });
    expect(codeBehindPair(script, "YogScript")).toEqual({ screen, code: script });
    expect(codeBehindPair(rust, "YogScript")).toBeNull();
    expect(codeBehindPair(screen, "Rust")).toEqual({ screen, code: rust });
    expect(codeBehindPair(script, "Rust")).toBeNull();
    expect(nestParent("Workbench.ys", new Set(["workbench.yui"]))).toBe("workbench.yui");
    expect(yuiLanguage('<Screen x:Language="Other"/>')).toBeNull();
  });
});
