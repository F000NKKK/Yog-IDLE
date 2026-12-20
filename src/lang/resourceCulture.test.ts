import { expect, it } from "vitest";
import { resourceCulture } from "./resourceCulture";

it("chooses standard project cultures, even when other regions were loaded first", () => {
  const cultures = new Map([
    ["zh_tw", "traditional"], ["zh_cn", "simplified"],
    ["en_gb", "British English"], ["en_us", "US English"], ["ru_ru", "Russian"],
  ]);
  expect(resourceCulture(cultures, "zh")).toBe("simplified");
  expect(resourceCulture(cultures, "zh-TW")).toBe("traditional");
  expect(resourceCulture(cultures, "zh-Hans")).toBe("simplified");
  expect(resourceCulture(cultures, "en")).toBe("US English");
  expect(resourceCulture(cultures, "ru")).toBe("Russian");
  expect(resourceCulture(cultures, "fr")).toBeUndefined();
});
