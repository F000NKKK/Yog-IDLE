import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { availableLocales, InternationalSettings, resolvedLocale, setLocale, t, tn } from "substrate-platform-ui";
import "./ru";
import "./zh";

it("switches the shared settings in place, persists the choice, and uses the system language", async () => {
  const navigatorLanguage = vi.spyOn(window.navigator, "language", "get").mockReturnValue("zh-CN");
  const box = document.createElement("div");
  document.body.append(box);
  const root = createRoot(box);
  const runtime = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  runtime.IS_REACT_ACT_ENVIRONMENT = true;
  try {
    setLocale(null);
    await act(async () => { root.render(<InternationalSettings />); });
    expect(availableLocales().map(({ id }) => id)).toEqual(["en", "ru", "zh-CN"]);
    await act(async () => { setLocale("zh"); });
    expect(resolvedLocale()).toBe("zh-CN");
    expect(t("Open")).toBe("打开");
    await act(async () => { setLocale(null); });
    expect(resolvedLocale()).toBe("zh-CN");
    expect(box.textContent).toContain("语言");
    const select = box.querySelector<HTMLButtonElement>('[role="combobox"]')!;
    await act(async () => { select.click(); });
    const options = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')];
    expect(options()).toHaveLength(4);
    expect(options().slice(1).map((option) => option.querySelector("span")?.textContent)).toEqual(["English", "Русский", "简体中文"]);
    for (const [index, locale, title] of [[1, "en", "Project Explorer"], [2, "ru", "Обозреватель проекта"], [3, "zh-CN", "项目资源管理器"]] as const) {
      await act(async () => {
        if (select.getAttribute("aria-expanded") !== "true") select.click();
      });
      await act(async () => { options()[index].click(); });
      expect(localStorage.getItem("substrate.locale")).toBe(locale);
      expect(t("Project Explorer")).toBe(title);
    }
    const running = tn(3, "Running — pid {pid} ({count} mod)", "Running — pid {pid} ({count} mods)", { pid: 18 });
    expect(running).toContain("18");
    expect(running).toContain("3");
    expect(running).not.toContain("{");
    await act(async () => {
      select.click();
    });
    await act(async () => { options()[0].click(); });
    expect(localStorage.getItem("substrate.locale")).toBeNull();
    expect(resolvedLocale()).toBe("zh-CN");
  } finally {
    await act(async () => { root.unmount(); });
    box.remove();
    setLocale(null);
    navigatorLanguage.mockRestore();
    delete runtime.IS_REACT_ACT_ENVIRONMENT;
  }
});
