// Runs the actual Ctrl+T component in Chromium with real Rust and Yog Script
// language servers. Only the Tauri IPC boundary is bridged for this test.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { LspBridge } from "./lspBridge.mjs";

const yog = resolve(process.env.YOG_VISUAL_CLI ?? "");
assert(process.env.YOG_VISUAL_CLI, "YOG_VISUAL_CLI must point to a development Yog CLI");
const root = await mkdtemp(join(tmpdir(), "yog-code-search-"));
const shots = resolve(process.env.CODE_SEARCH_SHOTS ?? "artifacts/code-search");
const src = join(root, "src");
await mkdir(src);
await mkdir(shots, { recursive: true });
await writeFile(join(root, "yog.toml"), '[mod]\nid = "search-probe"\nname = "Search probe"\nversion = "0.1.0"\ndescription = "Search test"\n');
await writeFile(join(src, "lib.rs"), "mod support;\npub fn run() -> u32 { support::read_symbol() }\ntrait Readable { fn read(&self); }\nstruct First;\nstruct Second;\nimpl Readable for First { fn read(&self) {} }\nimpl Readable for Second { fn read(&self) {} }\nfn use_type() { let reader = First; reader.read(); }\nfn assist_probe() {\n    let inferred = 41_u32;\n    let _ = inferred;\n}\nfn snippet_target(value: u32) -> u32 { value }\nfn snippet_probe() {\n    snip\n}\n");
await writeFile(join(src, "support.rs"), "pub struct RustReader;\npub fn read_symbol() -> u32 { 4 }\n");
await writeFile(join(src, "Reader.ys"), "class ScriptReader {\n    static i32 ReadSymbol() => 3;\n}\n");
await writeFile(join(src, "Use.ys"), "ScriptReader UseReader() { let reader = new ScriptReader(); return reader; }\ninterface ScriptContract { i32 Read(i32 value); }\nclass ScriptFold {\n    i32 Value;\n}\ni32 RunHierarchy() => HierarchyTarget.Compute(3);\ni32 RefactorProbe(i32 value) { return value + 1; }\n");
await writeFile(join(src, "Implementation.ys"), "class ScriptImplementation : ScriptContract { public i32 Read(i32 value) => value; public i32 Read(string value) => 0; }\n");
await writeFile(join(src, "Hierarchy.ys"), "class HierarchyTarget { public static i32 Compute(i32 value) => value; public static i32 Compute(i32 a, i32 b) => a+b; }\n");
const env = { ...process.env, RUSTUP_TOOLCHAIN: "1.100.0", YOG_API_VERSION: "0.110.0", YOG_HOME: join(root, "home") };
delete env.YOG_API_PATH;
const prepare = spawnSync(yog, ["prepare", "--json"], { cwd: root, env, encoding: "utf8", timeout: 30000 });
assert.equal(prepare.status, 0, prepare.stderr);
const manifest = JSON.parse(prepare.stdout).manifestPath;
assert.equal(resolve(manifest), join(root, "obj/Cargo.toml"));

let releaseScriptResults;
const scriptResultsGate = new Promise(resolve => { releaseScriptResults = resolve; });
const sessions = new Map();
const live = [];
async function start(language) {
  if (sessions.has(language)) return sessions.get(language);
  const started = (async () => {
    const rust = language === "rust";
    assert(rust || language === "yog-script", language);
    const bridge = rust
      ? new LspBridge("rustup", ["run", "1.100.0", "rust-analyzer"], { cwd: root, env })
      : new LspBridge(yog, ["lsp"], { cwd: root, env });
    live.push(bridge);
    const uri = pathToFileURL(root).href;
    const result = await bridge.request("initialize", {
      processId: process.pid, rootUri: uri, workspaceFolders: [{ uri, name: "Code search probe" }],
      capabilities: { textDocument: { completion: { completionItem: { snippetSupport: true } }, callHierarchy: { dynamicRegistration: false }, typeHierarchy: { dynamicRegistration: false }, definition: { linkSupport: true }, typeDefinition: { linkSupport: true }, implementation: { linkSupport: true }, foldingRange: { lineFoldingOnly: false }, codeAction: { codeActionLiteralSupport: { codeActionKind: { valueSet: ["", "quickfix", "refactor", "refactor.rewrite"] } }, dataSupport: true, resolveSupport: { properties: ["edit"] } } } },
      initializationOptions: rust ? {
        linkedProjects: [manifest], checkOnSave: false,
        cargo: { buildScripts: { enable: false } }, procMacro: { enable: false },
        workspace: { symbol: { search: { kind: "all_symbols", scope: "workspace", limit: 200 } } },
      } : {},
    });
    assert(result.capabilities.workspaceSymbolProvider, result);
    bridge.notify("initialized");
    return { bridge, capabilities: result.capabilities };
  })();
  sessions.set(language, started);
  return started;
}
async function host(command, params = {}) {
  if (command.endsWith("|project_open")) return { root, name: "Code search probe", kind: "mod" };
  if (command.endsWith("|project_items")) return (await readdir(src)).map(name => ({ name, path: join(src, name), kind: "file" }));
  if (command.endsWith("|lsp_languages")) return [
    { id: "rust", extensions: ["rs"], fileNames: [], hasServer: true },
    { id: "yog-script", extensions: ["ys"], fileNames: [], hasServer: true },
  ];
  if (command.endsWith("|lsp_start")) {
    assert.equal(params.root, root);
    return (await start(params.language)).capabilities;
  }
  if (command.endsWith("|lsp_request")) {
    assert.equal(params.root, root);
    assert.equal(typeof params.method, "string");
    const result = await (await start(params.language)).bridge.request(params.method, params.params);
    // Deliberately hold only the real script result; Rust must be visible first.
    if (params.language === "yog-script" && params.params.query === "Reader") await scriptResultsGate;
    return result;
  }
  if (command.endsWith("|lsp_did_open")) {
    assert.equal(params.root, root);
    (await start(params.language)).bridge.notify("textDocument/didOpen", {
      textDocument: { uri: pathToFileURL(params.path).href, languageId: params.language, version: params.version, text: params.text },
    });
    return;
  }
  if (command.endsWith("|lsp_did_change")) {
    (await start(params.language)).bridge.notify("textDocument/didChange", {
      textDocument: { uri: pathToFileURL(params.path).href, version: params.version }, contentChanges: [{ text: params.text }],
    });
    return;
  }
  if (command.endsWith("|lsp_did_close")) {
    (await start(params.language)).bridge.notify("textDocument/didClose", { textDocument: { uri: pathToFileURL(params.path).href } });
    return;
  }
  if (command.endsWith("|lsp_notify")) {
    (await start(params.language)).bridge.notify(params.method, params.params);
    return;
  }
  if (command.endsWith("|code_search")) return []; // File mode is tested separately; no synthetic declarations.
  if (command === "plugin:event|listen") return 1;
  if (command === "plugin:window|is_maximized") return true;
  return null;
}
const server = await createServer({ server: { host: "127.0.0.1", port: 0, strictPort: false } });
let browser;
let page;
try {
  await server.listen();
  browser = await chromium.launch({ executablePath: process.env.CODE_SEARCH_BROWSER });
  page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
  page.on("pageerror", error => console.error("page:", error.message));
  await page.exposeFunction("codeSearchHost", host);
  await page.addInitScript(project => {
    localStorage.setItem("yog-idle.lastOpened", JSON.stringify({ root: project, kind: "project" }));
    let callback = 1;
    window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
    window.__TAURI_INTERNALS__ = {
      metadata: { currentWindow: { label: "main" }, currentWebview: { label: "main", windowLabel: "main" } },
      transformCallback: handler => { const id = callback++; window[`_${id}`] = handler; return id; },
      unregisterCallback() {}, convertFileSrc: path => path,
      invoke: (name, args) => window.codeSearchHost(name, args),
    };
  }, root);
  await page.goto(new URL("e2e/code-search.html", server.resolvedUrls.local[0]).href);
  const input = page.getByRole("combobox");
  await input.waitFor();
  async function search(query, names) {
    // The Rust server may be indexing during the first request. Reissue
    // through the actual input, not a synthetic protocol result.
    for (let attempt = 0; attempt < 8; attempt++) {
      await input.fill("");
      await input.fill(query);
      try {
        await Promise.all(names.map(name => page.getByRole("option").filter({ hasText: name }).first().waitFor({ timeout: 15000 })));
        return;
      } catch {
        if (attempt === 7) throw new Error(`Missing ${names.join(", ")}: ${await page.getByRole("option").allTextContents()}`);
      }
    }
  }
  await search("t: Reader", ["RustReader"]);
  assert(!((await page.getByRole("option").allTextContents()).some(row => row.includes("ScriptReader"))));
  await input.press("ArrowDown"); // explicitly select the only available declaration
  releaseScriptResults();
  await page.getByRole("option").filter({ hasText: "ScriptReader" }).first().waitFor({ timeout: 30000 });
  assert.match(await page.getByRole("option").first().textContent(), /ScriptReader/);
  assert.match(await page.getByRole("option", { selected: true }).textContent(), /RustReader/);
  await page.screenshot({ animations: "disabled", path: join(shots, "code-search-selection.png") });
  assert(!((await page.getByRole("option").allTextContents()).some(row => row.includes("read_symbol"))));
  await page.screenshot({ animations: "disabled", path: join(shots, "code-search-types.png") });
  await search("m: read", ["read_symbol", "ReadSymbol"]);
  assert(!((await page.getByRole("option").allTextContents()).some(row => row.includes("RustReader"))));
  await page.screenshot({ animations: "disabled", path: join(shots, "code-search-members.png") });
  await page.getByRole("option").filter({ hasText: "ReadSymbol" }).first().click();
  const opened = await page.evaluate(() => window.codeSearchOpened);
  assert.deepEqual(opened, { path: join(src, "Reader.ys"), line: 2, column: 16 });
  console.log("Live Rust and Yog Script LSP results in actual Code Search: type and member filters, exact navigation");
  await page.goto(new URL("e2e/code-search.html?navigation", server.resolvedUrls.local[0]).href);
  await page.waitForFunction(() => typeof window.navigationPoint === "function");
  const trait = await page.evaluate(() => window.navigationPoint("trait Readable", "Readable"));
  // Right-click the actual trait name, not a fake result or direct invocation.
  const implementation = page.getByRole("menuitem", { name: /Go To Implementation/ });
  for (let attempt = 0; attempt < 20; attempt++) {
    await page.mouse.click(trait.x, trait.y, { button: "right" });
    if (await implementation.isEnabled()) break;
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
  assert(await implementation.isEnabled(), "rust-analyzer advertises implementation navigation");
  await page.screenshot({ animations: "disabled", path: join(shots, "navigation-context-menu.png") });
  await implementation.click();
  const second = page.getByRole("treeitem").filter({ hasText: "impl Readable for Second" });
  await second.waitFor({ timeout: 30000 });
  await page.getByText("Locations: 2 Matching files: 1", { exact: false }).waitFor();
  await page.screenshot({ animations: "disabled", path: join(shots, "navigation-implementations.png") });
  await second.dblclick();
  const implementationTarget = await page.evaluate(() => window.codeSearchOpened);
  assert.equal(implementationTarget.path, join(src, "lib.rs"));
  assert.equal(implementationTarget.line, 7);
  const local = await page.evaluate(() => window.navigationPoint("let reader = First", "reader"));
  await page.mouse.click(local.x, local.y, { button: "right" });
  await page.getByRole("menuitem", { name: /Go To Type Definition/ }).click();
  await page.waitForFunction(() => window.codeSearchOpened?.line === 4);
  assert.equal((await page.evaluate(() => window.codeSearchOpened)).path, join(src, "lib.rs"));
  console.log("Live rust-analyzer type and two implementation targets, actual editor menu and Find Results navigation");
  const inferred = await page.evaluate(() => window.navigationPoint("let inferred = 41", "inferred"));
  await page.mouse.click(inferred.x, inferred.y);
  await page.keyboard.press("Control+.");
  const assist = page.getByRole("menuitem", { name: /explicit type|type annotation/i });
  await assist.waitFor({ timeout: 30000 });
  await page.screenshot({ animations: "disabled", path: join(shots, "rust-quick-action.png") });
  await assist.click();
  await page.waitForFunction(() => window.navigationDocument().includes("inferred: u32"));
  await page.screenshot({ animations: "disabled", path: join(shots, "rust-quick-action-applied.png") });
  const snippetPoint = await page.evaluate(() => window.navigationPoint("    snip", "snip"));
  await page.mouse.click(snippetPoint.x, snippetPoint.y);
  await page.keyboard.press("End");
  await page.keyboard.press("Control+Space");
  const snippetOption = page.getByRole("option").filter({ hasText: "snippet_target" }).first();
  await snippetOption.waitFor({ timeout: 30000 });
  await snippetOption.click();
  await page.waitForFunction(() => window.navigationDocument().includes("snippet_target(value)"));
  assert.equal(await page.evaluate(() => window.navigationSelection()), "value");
  await page.screenshot({ animations: "disabled", path: join(shots, "rust-snippet.png") });
  await page.keyboard.type("42_u32");
  await page.keyboard.press("Tab");
  await page.waitForFunction(() => window.navigationDocument().includes("snippet_target(42_u32)"));
  await page.screenshot({ animations: "disabled", path: join(shots, "rust-snippet-applied.png") });
  await page.goto(new URL("e2e/code-search.html?hierarchyNavigation", server.resolvedUrls.local[0]).href);
  await page.waitForFunction(() => typeof window.navigationPoint === "function");
  const run = await page.evaluate(() => window.navigationPoint("pub fn run()", "run"));
  const calls = page.getByRole("menuitem", { name: "Call Hierarchy", exact: true });
  for (let attempt = 0; attempt < 20; attempt++) {
    await page.mouse.click(run.x, run.y, { button: "right" });
    if (await calls.isEnabled()) break;
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
  assert(await calls.isEnabled(), "rust-analyzer advertises call hierarchy");
  await calls.hover();
  await page.getByRole("menuitem", { name: "Outgoing Calls", exact: true }).click();
  const hierarchy = page.locator(".sp-hierarchy-panel");
  await hierarchy.getByText("Outgoing Calls", { exact: true }).waitFor();
  const runNode = hierarchy.getByRole("treeitem").filter({ hasText: /^run/ }).first();
  await runNode.waitFor({ timeout: 30000 });
  await runNode.locator(".sp-tree-chevron").click();
  const readNode = hierarchy.getByRole("treeitem").filter({ hasText: "read_symbol" }).first();
  await readNode.waitFor({ timeout: 30000 });
  await readNode.locator(".sp-tree-chevron").click();
  const site = hierarchy.getByRole("treeitem").filter({ hasText: "Call site" }).first();
  await site.waitFor({ timeout: 30000 });
  await page.screenshot({ animations: "disabled", path: join(shots, "rust-call-hierarchy.png") });
  await site.dblclick();
  await page.waitForFunction(() => window.codeSearchOpened?.line === 2);
  assert.equal((await page.evaluate(() => window.codeSearchOpened)).path, join(src, "lib.rs"));

  await page.goto(new URL("e2e/code-search.html?scriptNavigation", server.resolvedUrls.local[0]).href);
  await page.waitForFunction(() => typeof window.navigationPoint === "function");
  // Select the value reference, not its type annotation or initializer.
  const reader = await page.evaluate(() => window.navigationPoint("ScriptReader UseReader", "reader;"));
  const typeAction = page.getByRole("menuitem", { name: /Go To Type Definition/ });
  for (let attempt = 0; attempt < 20; attempt++) {
    await page.mouse.click(reader.x, reader.y, { button: "right" });
    if (await typeAction.isEnabled()) break;
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
  assert(await typeAction.isEnabled());
  assert(await page.getByRole("menuitem", { name: /Go To Implementation/ }).isEnabled());
  await page.screenshot({ animations: "disabled", path: join(shots, "navigation-yog-type.png") });
  await typeAction.click();
  await page.waitForFunction(() => window.codeSearchOpened?.path?.endsWith("/Reader.ys"));
  assert.deepEqual(await page.evaluate(() => window.codeSearchOpened), { path: join(src, "Reader.ys"), line: 1, column: 7 });
  console.log("Live Yog Script type definition navigates from inferred local to a closed declaration");
  const contract = await page.evaluate(() => window.navigationPoint("interface ScriptContract", "ScriptContract"));
  await page.mouse.click(contract.x, contract.y, { button: "right" });
  await page.getByRole("menuitem", { name: /Go To Implementation/ }).click();
  await page.waitForFunction(() => window.codeSearchOpened?.path?.endsWith("/Implementation.ys"));
  assert.deepEqual(await page.evaluate(() => window.codeSearchOpened), { path: join(src, "Implementation.ys"), line: 1, column: 7 });
  const method = await page.evaluate(() => window.navigationPoint("interface ScriptContract", "Read"));
  await page.mouse.click(method.x, method.y, { button: "right" });
  await page.getByRole("menuitem", { name: /Go To Implementation/ }).click();
  await page.waitForFunction(() => window.codeSearchOpened?.path?.endsWith("/Implementation.ys") && window.codeSearchOpened?.column > 7);
  assert.equal((await page.evaluate(() => window.codeSearchOpened)).column, "class ScriptImplementation : ScriptContract { public i32 ".length + 1);
  const fold = page.locator(".cm-foldGutter .cm-gutterElement span:visible").first();
  await fold.waitFor({ timeout: 30000 });
  await fold.click();
  await page.locator(".cm-foldPlaceholder").waitFor();
  await page.screenshot({ animations: "disabled", path: join(shots, "yog-folding.png") });
  await fold.click();
  await page.locator(".cm-foldPlaceholder").waitFor({ state: "detached" });
  console.log("Live Yog Script implementation and authored folding; actual Rust code action applied");
  // Both hierarchy requests go through the actual editor menu and a pinned shell panel.
  await page.goto(new URL("e2e/code-search.html?scriptNavigation&hierarchyNavigation", server.resolvedUrls.local[0]).href);
  await page.waitForFunction(() => typeof window.navigationPoint === "function");
  // Code lenses insert lines asynchronously after editor creation. Wait for the real
  // server lens before measuring coordinates, otherwise the pointer may hit another symbol.
  await page.locator(".cm-editor").getByText("References: 0", { exact: true }).first().waitFor({ timeout: 30000 });
  const typeHierarchy = page.getByRole("menuitem", { name: "Type Hierarchy", exact: true });
  for (let attempt = 0; attempt < 20; attempt++) {
    const scriptContract = await page.evaluate(() => window.navigationPoint("interface ScriptContract", "ScriptContract"));
    await page.mouse.click(scriptContract.x, scriptContract.y, { button: "right" });
    if (await typeHierarchy.isEnabled()) break;
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
  assert(await typeHierarchy.isEnabled(), "Yog Script advertises type hierarchy");
  await typeHierarchy.hover();
  await page.getByRole("menuitem", { name: "Subtypes", exact: true }).click();
  await hierarchy.getByText("Subtypes", { exact: true }).waitFor();
  const contractRoot = hierarchy.getByRole("treeitem").filter({ hasText: /^ScriptContract/ }).first();
  await contractRoot.waitFor({ timeout: 30000 });
  await contractRoot.locator(".sp-tree-chevron").click();
  const derived = hierarchy.getByRole("treeitem").filter({ hasText: "ScriptImplementation" }).first();
  await derived.waitFor({ timeout: 30000 });
  await page.screenshot({ animations: "disabled", path: join(shots, "yog-type-hierarchy.png") });
  await derived.dblclick();
  await page.waitForFunction(() => window.codeSearchOpened?.path?.endsWith("/Implementation.ys"));
  assert.deepEqual(await page.evaluate(() => window.codeSearchOpened), { path: join(src, "Implementation.ys"), line: 1, column: 7 });
  const scriptCaller = await page.evaluate(() => window.navigationPoint("i32 RunHierarchy", "RunHierarchy"));
  await page.mouse.click(scriptCaller.x, scriptCaller.y, { button: "right" });
  assert(await calls.isEnabled(), "Yog Script advertises call hierarchy");
  await calls.hover();
  await page.getByRole("menuitem", { name: "Outgoing Calls", exact: true }).click();
  await hierarchy.getByText("Outgoing Calls", { exact: true }).waitFor();
  const callerRoot = hierarchy.getByRole("treeitem").filter({ hasText: /^RunHierarchy/ }).first();
  await callerRoot.waitFor({ timeout: 30000 });
  await callerRoot.locator(".sp-tree-chevron").click();
  const compute = hierarchy.getByRole("treeitem").filter({ hasText: "Compute" }).first();
  await compute.waitFor({ timeout: 30000 });
  await compute.dblclick();
  await page.waitForFunction(() => window.codeSearchOpened?.path?.endsWith("/Hierarchy.ys"));
  assert.deepEqual(await page.evaluate(() => window.codeSearchOpened), { path: join(src, "Hierarchy.ys"), line: 1, column: "class HierarchyTarget { public static i32 ".length + 1 });
  await compute.locator(".sp-tree-chevron").click();
  const scriptSite = hierarchy.getByRole("treeitem").filter({ hasText: "Call site" }).first();
  await scriptSite.waitFor({ timeout: 30000 });
  await hierarchy.getByText("Loading…", { exact: true }).waitFor({ state: "detached" });
  await page.screenshot({ animations: "disabled", path: join(shots, "yog-call-hierarchy.png") });
  await scriptSite.dblclick();
  await page.waitForFunction(() => window.codeSearchOpened?.path?.endsWith("/Use.ys"));
  assert.deepEqual(await page.evaluate(() => window.codeSearchOpened), { path: join(src, "Use.ys"), line: 6, column: "i32 RunHierarchy() => HierarchyTarget.".length + 1 });
  console.log("Live Yog Script type and call hierarchies: pinned panel, exact overload and callsite in separate files");
  const expression = await page.evaluate(() => window.navigationPoint("i32 RefactorProbe", "value + 1"));
  await page.mouse.click(expression.x, expression.y);
  await page.keyboard.press("Control+.");
  const extract = page.getByRole("menuitem", { name: "Extract variable", exact: true });
  await extract.waitFor({ timeout: 30000 });
  await page.screenshot({ animations: "disabled", path: join(shots, "yog-extract-variable.png") });
  await extract.click();
  await page.waitForFunction(() => window.navigationDocument().includes("let result = value + 1; return result;"));
  await page.screenshot({ animations: "disabled", path: join(shots, "yog-extract-variable-applied.png") });
  const resultRef = await page.evaluate(() => window.navigationPoint("i32 RefactorProbe", "result"));
  await page.mouse.click(resultRef.x, resultRef.y);
  await page.keyboard.press("Control+.");
  const inline = page.getByRole("menuitem", { name: "Inline variable", exact: true });
  await inline.waitFor({ timeout: 30000 });
  await inline.click();
  await page.waitForFunction(() => window.navigationDocument().includes("i32 RefactorProbe(i32 value) { return value + 1; }"));
  await page.screenshot({ animations: "disabled", path: join(shots, "yog-inline-variable-applied.png") });
  console.log("Live Yog Script extract and inline code actions apply versioned edits through the editor");


  await page.close();
} catch (error) {
  if (page && !page.isClosed()) await page.screenshot({ path: join(shots, "code-search-failure.png") }).catch(() => {});
  throw error;
} finally {
  releaseScriptResults();
  await browser?.close();
  await server.close();
  await Promise.allSettled(live.map(bridge => bridge.close()));
  await rm(root, { recursive: true, force: true });
}
