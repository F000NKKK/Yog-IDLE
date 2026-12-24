import stableIcon from "../../src-tauri/icons/icon.svg";
import nightlyIcon from "../../src-tauri/icons/nightly/icon.svg";

/** Keep the webview and custom title bar on the channel of the native application. */
export function applyProductBranding(page: Document, productName: string): void {
  const nightly = productName === "Yog IDLE Nightly";
  page.documentElement.dataset.yogChannel = nightly ? "nightly" : "stable";
  page.querySelector("link[rel=icon]")?.setAttribute("href", nightly ? nightlyIcon : stableIcon);
  page.title = productName;
}
