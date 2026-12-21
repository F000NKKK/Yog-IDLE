// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { parseSync, Visitor, type ESTree } from "vite";
import { expect, it, vi } from "vitest";
import type { LocaleInfo, Messages } from "substrate-platform-ui";

const capture = vi.hoisted(() => {
  const local: { locale: string; messages: Messages }[] = [];
  const shared: { locale: string; messages: Messages }[] = [];
  return {
    local, shared,
    contextKey: (context: string, text: string) => `${context}\u0004${text}`,
  };
});

vi.mock("substrate-platform-ui", () => ({
  contextKey: capture.contextKey,
  RU: { id: "ru", name: "Русский" },
  ZH: { id: "zh-CN", name: "简体中文" },
  registerTranslations: (locale: LocaleInfo | string, messages: Messages) => {
    capture.local.push({ locale: typeof locale === "string" ? locale : locale.id, messages });
  },
}));

vi.mock("../../node_modules/substrate-platform-ui/src/infra/i18n/i18n.tsx", () => ({
  registerTranslations: (locale: LocaleInfo, messages: Messages) => capture.shared.push({ locale: locale.id, messages }),
}));

import "../../node_modules/substrate-platform-ui/src/infra/i18n/index.tsx";
import "./ru";
import "./zh";

function ownCatalog(locale: string) {
  return capture.local.filter((entry) => entry.locale === locale).map((entry) => entry.messages);
}

function collect(catalogs: Messages[]) {
  return catalogs.flatMap(Object.keys);
}

function placeholders(text: string) {
  return [...new Set(text.match(/\{[a-zA-Z_]\w*\}/g) ?? [])].sort();
}

it("keeps all IDLE keys in Russian and Chinese without shadowing Substrate", () => {
  const ru = collect(ownCatalog("ru"));
  const zh = collect(ownCatalog("zh-CN"));
  const shared = new Set(collect(capture.shared.map(entry => entry.messages)));
  expect(ru.length).toBeGreaterThan(1_500);
  expect(new Set(ru).size).toBe(ru.length);
  expect(new Set(zh).size).toBe(zh.length);
  expect(zh.sort()).toEqual(ru.sort());
  expect(ru.filter((key) => shared.has(key))).toEqual([]);
});

it("uses the platform-owned Chinese catalog with Russian key parity", () => {
  const keys = (locale: string) => new Set(collect(capture.shared.filter(entry => entry.locale === locale).map(entry => entry.messages)));
  const ru = keys("ru");
  const zh = keys("zh-CN");
  expect(ru.size).toBeGreaterThan(500);
  expect([...zh].sort()).toEqual([...ru].sort());
});

it("preserves interpolation tokens in every catalog and plural form", () => {
  for (const { locale, messages } of capture.local) {
    for (const [key, variants] of Object.entries(messages)) {
      const expected = placeholders(key.split("\u0004").pop()!);
      const values = typeof variants === "string" ? [variants] : Object.values(variants);
      for (const value of values) expect(placeholders(value), `${locale}: ${key}`).toEqual(expected);
    }
  }
});

function sourceFiles(dir: URL): URL[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) {
      if (["locales", "test", "bench"].includes(entry.name)) return [];
      return sourceFiles(new URL(`${entry.name}/`, dir));
    }
    return /(?<!\.(?:test|bench))\.tsx?$/.test(entry.name) ? [new URL(entry.name, dir)] : [];
  });
}

function literals(node: ESTree.Node | undefined): string[] {
  if (node?.type === "Literal" && typeof node.value === "string") return [node.value];
  if (node?.type === "TemplateLiteral" && !node.expressions.length) return [node.quasis[0].value.cooked ?? ""];
  if (node?.type === "ConditionalExpression") return [...literals(node.consequent), ...literals(node.alternate)];
  return [];
}

it("does not leave literal UI strings to the English fallback", () => {
  const covered = new Set([...collect(ownCatalog("ru")), ...collect(capture.shared.map(entry => entry.messages))]);
  const missing: string[] = [];
  const src = new URL("../", import.meta.url);
  for (const file of sourceFiles(src)) {
    const source = readFileSync(file, "utf8");
    function check(keys: string[], start: number, context?: string) {
      for (const key of keys) {
        if (!covered.has(key) && (!context || !covered.has(capture.contextKey(context, key)))) {
          missing.push(`${file.pathname.slice(src.pathname.length)}:${source.slice(0, start).split("\n").length}: ${key}`);
        }
      }
    }
    new Visitor({
      CallExpression({ callee, arguments: args, start }) {
        if (callee.type !== "Identifier" || !["t", "tn", "pt"].includes(callee.name)) return;
        const keys = literals(args[callee.name === "t" ? 0 : 1]);
        check(keys, start, callee.name === "pt" ? literals(args[0])[0] : undefined);
      },
      JSXOpeningElement({ name, attributes }) {
        if (name.type !== "JSXIdentifier" || !["ToolbarButton", "ToolbarCheck", "ToolbarSelect"].includes(name.name)) return;
        for (const attribute of attributes) {
          if (attribute.type !== "JSXAttribute" || attribute.name.type !== "JSXIdentifier") continue;
          if (!["label", "tooltip"].includes(attribute.name.name) || attribute.value?.type !== "Literal") continue;
          check(literals(attribute.value), attribute.start);
        }
      },
    }).visit(parseSync(file.pathname, source).program);
  }
  expect(missing).toEqual([]);
});
