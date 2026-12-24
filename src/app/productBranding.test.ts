import { expect, it } from "vitest";
import stableIcon from "../../src-tauri/icons/icon.svg";
import nightlyIcon from "../../src-tauri/icons/nightly/icon.svg";
import { applyProductBranding } from "./productBranding";

it("keeps the webview icon, title and header channel aligned with native product identity", () => {
  const page = document.implementation.createHTMLDocument();
  const link = page.head.appendChild(page.createElement("link"));
  link.rel = "icon";
  expect(stableIcon).not.toBe(nightlyIcon);

  applyProductBranding(page, "Yog IDLE Nightly");
  expect(page.documentElement.dataset.yogChannel).toBe("nightly");
  expect(page.title).toBe("Yog IDLE Nightly");
  expect(link.getAttribute("href")).toBe(nightlyIcon);

  applyProductBranding(page, "Yog IDLE");
  expect(page.documentElement.dataset.yogChannel).toBe("stable");
  expect(page.title).toBe("Yog IDLE");
  expect(link.getAttribute("href")).toBe(stableIcon);
});
