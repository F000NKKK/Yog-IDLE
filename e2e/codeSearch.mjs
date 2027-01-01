// Runs the actual Ctrl+T component in Chromium with real Rust and Yog Script
// language servers. Only the Tauri IPC boundary is bridged for this test.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { LspBridge } from "./lspBridge.mjs";

const yog = resolve(process.env.YOG_VISUAL_CLI ?? "");
assert(process.env.YOG_VISUAL_CLI, "YOG_VISUAL_CLI must point to a development Yog CLI");
assert(process.env.YOG_SCRIPT_ANALYZER, "YOG_SCRIPT_ANALYZER must point to the standalone analyzer");
const analyzer = resolve(process.env.YOG_SCRIPT_ANALYZER);
const root = await mkdtemp(join(tmpdir(), "yog-code-search-"));
const shots = resolve(process.env.CODE_SEARCH_SHOTS ?? "artifacts/code-search");
const src = join(root, "src");
await mkdir(src);
await mkdir(shots, { recursive: true });
await writeFile(join(root, "yog.toml"), '[mod]\nid = "search-probe"\nname = "Search probe"\nversion = "0.1.0"\ndescription = "Search test"\n');
await writeFile(join(src, "lib.rs"), "mod support;\npub fn run() -> u32 { support::read_symbol() }\ntrait Readable { fn read(&self); }\nstruct First;\nstruct Second;\nimpl Readable for First { fn read(&self) {} }\nimpl Readable for Second { fn read(&self) {} }\nfn use_type() { let reader = First; reader.read(); }\nfn assist_probe() {\n    let inferred = 41_u32;\n    let _ = inferred;\n}\nfn snippet_target(value: u32) -> u32 { value }\nfn snippet_probe() {\n    snip\n}\n\nfn refactor_probe(value: u32) -> u32 { value + 1 }\ntrait ImplementProbe { fn produce(&self) -> u32; }\nstruct ImplementTarget;\nimpl ImplementProbe for ImplementTarget {}\nstruct ExtractProbe;\nimpl ExtractProbe { fn measure(&self) -> u32 { 4 } }\nmod split_probe { pub fn greet() -> u32 { 42 } }\n");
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
const requestLog = [];
const live = [];
async function start(language) {
  if (sessions.has(language)) return sessions.get(language);
  const started = (async () => {
    const rust = language === "rust";
    assert(rust || language === "yog-script", language);
    const bridge = rust
      ? new LspBridge("rustup", ["run", "1.100.0", "rust-analyzer"], { cwd: root, env })
      : new LspBridge(analyzer, [], { cwd: root, env });
    live.push(bridge);
    bridge.onNotification = message => {
      if (page && !page.isClosed() && (message.method === "textDocument/publishDiagnostics" || /^workspace\/(semanticTokens|inlayHint|codeLens)\/refresh$/.test(message.method))) {
        void page.evaluate(payload => window.emitFixtureEvent?.("substrate://lsp-notification",payload), {root,language,method:message.method,params:message.params ?? null}).catch(()=>{});
      }
    };
    const uri = pathToFileURL(root).href;
    const result = await bridge.request("initialize", {
      processId: process.pid, rootUri: uri, workspaceFolders: [{ uri, name: "Code search probe" }],
      capabilities: { workspace: { workspaceEdit: { documentChanges: true, resourceOperations: ["create"] } }, textDocument: { completion: { completionItem: { snippetSupport: true } }, callHierarchy: { dynamicRegistration: false }, typeHierarchy: { dynamicRegistration: false }, definition: { linkSupport: true }, typeDefinition: { linkSupport: true }, implementation: { linkSupport: true }, foldingRange: { lineFoldingOnly: false }, codeAction: { codeActionLiteralSupport: { codeActionKind: { valueSet: ["", "quickfix", "refactor", "refactor.rewrite"] } }, dataSupport: true, resolveSupport: { properties: ["edit"] } } } },
      initializationOptions: rust ? {
        linkedProjects: [manifest], checkOnSave: false,
        cargo: { buildScripts: { enable: false } }, procMacro: { enable: false },
        workspace: { symbol: { search: { kind: "all_symbols", scope: "workspace", limit: 200 } } },
      } : {},
    });
    assert(result.capabilities.workspaceSymbolProvider, result);
    console.log(language, "supports type hierarchy:", !!result.capabilities.typeHierarchyProvider, "range formatting:", !!result.capabilities.documentRangeFormattingProvider);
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
    const capabilities = (await start(params.language)).capabilities;
    return {...capabilities,_substrateResourceCreate:params.resourceCreate===true};
  }
  if (command.endsWith("|file_create_workspace")) {
    // Bridge the guarded, exclusive native command at the IPC boundary.
    // The Rust host's no-clobber/security tests run separately.
    assert.equal(params.root, root);
    assert([join(src,"split_probe.rs"),join(src,"IFileProbe.ys"),join(src,"MoveProbe.ys")].includes(params.path),params.path);
    await writeFile(params.path,params.contents,{flag:"wx"});
    return;
  }
  if (command.endsWith("|lsp_request")) {
    assert.equal(params.root, root);
    assert.equal(typeof params.method, "string");
    requestLog.push({language:params.language,method:params.method,params:params.params});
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
  const pageErrors=[];
  page.on("pageerror", error => {pageErrors.push(error.message); console.error("page:", error.message);});
  await page.exposeFunction("codeSearchHost", host);
  await page.addInitScript(project => {
    if (!["http:","https:"].includes(location.protocol)) return;
    localStorage.setItem("yog-idle.lastOpened", JSON.stringify({ root: project, kind: "project" }));
    let callback = 1;
    const eventHandlers = new Map();
    window.emitFixtureEvent = (event,payload) => {
      for (const id of eventHandlers.get(event) ?? []) window["_"+id]?.({event,id,payload});
    };
    window.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
      unregisterListener(event,id){eventHandlers.get(event)?.delete(id);},
    };
    window.__TAURI_INTERNALS__ = {
      metadata: { currentWindow: { label: "main" }, currentWebview: { label: "main", windowLabel: "main" } },
      transformCallback: handler => { const id = callback++; window[`_${id}`] = handler; return id; },
      unregisterCallback(id){delete window["_"+id];}, convertFileSrc: path => path,
      invoke: (name, args) => {
        if(name==="plugin:event|listen") {
          const ids=eventHandlers.get(args.event)??new Set();ids.add(args.handler);eventHandlers.set(args.event,ids);return Promise.resolve(args.handler);
        }
        if(name==="plugin:event|unlisten"){eventHandlers.get(args.event)?.delete(args.eventId);return Promise.resolve();}
        return window.codeSearchHost(name,args);
      },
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

  // The actual rust-analyzer assists use the same context menu and WorkspaceEdit path.
  const rustRefactor = async (label, line, selection, name, changed, caret = false) => {
    await page.evaluate(({line,selection,caret}) => window.navigationSelect(line, selection, caret), {line,selection,caret});
    await page.keyboard.press("Control+.");
    const action = page.getByRole("menuitem", { name }).first();
    await action.waitFor({ timeout: 30000 });
    assert.equal(await page.locator(".sp-contextmenu").count(), 1);
    assert.equal(await page.locator(".sp-contextmenu-submenu").count(), 1);
    assert(await page.locator(".sp-contextmenu").getByRole("menuitem", {name:/^Copy/}).isVisible());
    assert(await page.locator(".sp-contextmenu svg.sp-quick-action-icon").isVisible());
    assert(await action.locator("svg[data-code-action-icon]").count()>0);
    await page.screenshot({ animations: "disabled", path: join(shots, label + "-menu.png") });
    const before = await page.evaluate(() => window.navigationDocument());
    await action.click();
    await page.waitForFunction(({before,changed}) => {
      const after = window.navigationDocument();
      return after !== before && new RegExp(changed).test(after);
    }, {before,changed});
    await page.screenshot({ animations: "disabled", path: join(shots, label + "-applied.png") });
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+z");
    await page.waitForFunction(before => window.navigationDocument() === before, before);
  };
  await rustRefactor("rust-extract-variable", "fn refactor_probe", "value + 1", /extract.*variable/i, "let\\s+\\w+\\s*=\\s*value \\+ 1");
  await rustRefactor("rust-extract-function", "fn refactor_probe", "value + 1", /extract.*function/i, "fn\\s+(?!refactor_probe)\\w+\\([^)]*value[^)]*\\)[^{]*\\{\\s*value \\+ 1");
  await rustRefactor("rust-inline-variable", "let _ = inferred", "inferr", /inline.*(local|variable)/i, "let _ = 41_u32", true);
  await rustRefactor("rust-implement-trait", "impl ImplementProbe", "ImplementPr", /implement.*missing|add.*missing.*member/i, "impl ImplementProbe for ImplementTarget\\s*\\{[\\s\\S]*fn produce", true);
  console.log("Live rust-analyzer extract variable/function, inline variable and missing trait members");
  // A right click on an inherent implementation offers the actual analyzer's
  // trait extraction inside the complete editor menu, not a second popup.
  await page.evaluate(()=>window.navigationSelect("impl ExtractProbe","ExtractProbe",true));
  const implPoint=await page.evaluate(()=>window.navigationPoint("impl ExtractProbe","ExtractProbe"));
  await page.mouse.click(implPoint.x,implPoint.y,{button:"right"});
  const quick=page.locator(".sp-contextmenu").getByRole("menuitem",{name:/^Quick Actions and Refactorings/});
  await quick.waitFor({timeout:30000});
  await quick.hover();
  const traitAction=page.locator(".sp-contextmenu-submenu").getByRole("menuitem",{name:/generate.*trait|extract.*trait/i}).first();
  await traitAction.waitFor({timeout:30000});
  assert(await page.locator(".sp-contextmenu").getByRole("menuitem",{name:/^Copy/}).isVisible());
  await page.screenshot({animations:"disabled",path:join(shots,"rust-extract-trait-menu.png")});
  const beforeTrait=await page.evaluate(()=>window.navigationDocument());
  await traitAction.click();
  await page.waitForFunction(()=>/trait\s+\w+\s*\{/.test(window.navigationDocument())&&/impl\s+\w+\s+for ExtractProbe/.test(window.navigationDocument()));
  await page.screenshot({animations:"disabled",path:join(shots,"rust-extract-trait-applied.png")});
  await page.keyboard.press("Control+z");
  await page.waitForFunction(before=>window.navigationDocument()===before,beforeTrait);
  // Rust Analyzer actually supplies CreateFile and source changes. The same
  // review dock shows the new file and existing text before either is changed.
  await page.evaluate(()=>window.navigationSelect("mod split_probe","split_probe",true));
  const modulePoint=await page.evaluate(()=>window.navigationPoint("mod split_probe","split_probe"));
  await page.mouse.click(modulePoint.x,modulePoint.y,{button:"right"});
  await page.locator(".sp-contextmenu").getByRole("menuitem",{name:/^Quick Actions and Refactorings/}).hover();
  const toFile=page.locator(".sp-contextmenu-submenu").getByRole("menuitem",{name:"Extract module to file",exact:true});
  await toFile.waitFor({timeout:30000});
  assert(await page.locator(".sp-contextmenu svg.sp-quick-action-icon").isVisible());
  await page.screenshot({animations:"disabled",path:join(shots,"rust-extract-file-menu.png")});
  const beforeFile=await page.evaluate(()=>window.navigationDocument());
  await toFile.click();
  const preview=page.locator(".sp-rename-dock");
  await preview.getByRole("button",{name:"Apply",exact:true}).waitFor({timeout:30000});
  assert.equal(await preview.locator(".sp-rename-file-group").count(),2);
  assert(await preview.getByText("New File",{exact:true}).isVisible());
  assert.equal(await page.evaluate(()=>window.navigationDocument()),beforeFile);
  assert(!(await readdir(src)).includes("split_probe.rs"));
  await preview.getByRole("button",{name:"Expand all",exact:true}).click();
  const createdGroup=preview.locator("details.sp-rename-file-group").filter({has:page.getByText("split_probe.rs",{exact:true})});
  await createdGroup.locator("ins").waitFor();
  assert.match(await createdGroup.locator("ins").textContent(),/pub fn greet\(\).*42/s);
  assert(await createdGroup.locator("ins span").count()>0,"new file has lexical highlighting");
  await page.screenshot({animations:"disabled",path:join(shots,"rust-extract-file-preview.png")});
  await preview.getByRole("button",{name:"Apply",exact:true}).click();
  await page.waitForFunction(()=>window.navigationDocument().includes("mod split_probe;"));
  assert.match(await readFile(join(src,"split_probe.rs"),"utf8"),/pub fn greet\(\).*42/s);
  await page.screenshot({animations:"disabled",path:join(shots,"rust-extract-file-applied.png")});
  // Reset only this disposable test fixture for the remaining scenarios.
  await page.evaluate(()=>window.navigationSelect("mod split_probe;","split_probe",true));
  await page.keyboard.press("Control+z");
  await page.waitForFunction(before=>window.navigationDocument()===before,beforeFile);
  await rm(join(src,"split_probe.rs"));
  console.log("Live rust-analyzer module extraction previewed both files; exclusive bridge created exact new source");

  // Format Document is the actual rustfmt result, through the same full menu.
  await page.evaluate(()=>window.navigationSelect("fn refactor_probe","value + 1",true));
  const formatPoint=await page.evaluate(()=>window.navigationPoint("fn refactor_probe","value + 1"));
  await page.mouse.click(formatPoint.x,formatPoint.y,{button:"right"});
  await page.getByRole("menuitem",{name:/^Format Document/}).click();
  await page.waitForFunction(()=>window.navigationDocument().includes("fn refactor_probe(value: u32) -> u32 {\n    value + 1\n}"));
  await page.screenshot({animations:"disabled",path:join(shots,"rust-format-document.png")});
  console.log("Live rust-analyzer generate trait from impl and rustfmt, full menu remains visible");


  await page.goto(new URL("e2e/code-search.html?hierarchyNavigation", server.resolvedUrls.local[0]).href);
  await page.waitForFunction(() => typeof window.navigationPoint === "function");
  const run = await page.evaluate(() => window.navigationPoint("pub fn run()", "run"));
  const calls = page.getByRole("menuitem", { name: /^Call Hierarchy(?:\s+Ctrl\+K Ctrl\+T)?$/ });
  for (let attempt = 0; attempt < 20; attempt++) {
    await page.mouse.click(run.x, run.y, { button: "right" });
    if (await calls.isEnabled()) break;
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
  assert(await calls.isEnabled(), "rust-analyzer advertises call hierarchy");
  await calls.click();
  const hierarchy = page.locator(".sp-hierarchy-panel");
  await hierarchy.getByText("Incoming Calls", { exact: true }).waitFor();
  await hierarchy.getByRole("button", { name: "Outgoing Calls", exact: true }).click();
  await hierarchy.getByText("Outgoing Calls", { exact: true }).waitFor();
  const runNode = hierarchy.getByRole("treeitem").filter({ hasText: /^run/ }).first();
  await runNode.waitFor({ timeout: 30000 });
  // A single resolved root opens its immediate relations automatically.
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
  await typeHierarchy.click();
  await hierarchy.getByText("Subtypes", { exact: true }).waitFor();
  const contractRoot = hierarchy.getByRole("treeitem").filter({ hasText: /^ScriptContract/ }).first();
  await contractRoot.waitFor({ timeout: 30000 });
  const derived = hierarchy.getByRole("treeitem").filter({ hasText: "ScriptImplementation" }).first();
  await derived.waitFor({ timeout: 30000 });
  await page.screenshot({ animations: "disabled", path: join(shots, "yog-type-hierarchy.png") });
  await derived.dblclick();
  await page.waitForFunction(() => window.codeSearchOpened?.path?.endsWith("/Implementation.ys"));
  assert.deepEqual(await page.evaluate(() => window.codeSearchOpened), { path: join(src, "Implementation.ys"), line: 1, column: 7 });
  await hierarchy.getByRole("button", { name: "Supertypes", exact: true }).click();
  await hierarchy.getByText("Supertypes", { exact: true }).waitFor();
  assert.equal(await hierarchy.getByRole("treeitem").filter({hasText:"ScriptImplementation"}).count(),0);
  const scriptCaller = await page.evaluate(() => window.navigationPoint("i32 RunHierarchy", "RunHierarchy"));
  await page.mouse.click(scriptCaller.x, scriptCaller.y, { button: "right" });
  assert(await calls.isEnabled(), "Yog Script advertises call hierarchy");
  await calls.click();
  await hierarchy.getByText("Incoming Calls", { exact: true }).waitFor();
  await hierarchy.getByRole("button", { name: "Outgoing Calls", exact: true }).click();
  await hierarchy.getByText("Outgoing Calls", { exact: true }).waitFor();
  const callerRoot = hierarchy.getByRole("treeitem").filter({ hasText: /^RunHierarchy/ }).first();
  await callerRoot.waitFor({ timeout: 30000 });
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
  // The chosen root stays pinned while the call changes to a different
  // checked overload. The refreshed tree must use new server handles.
  await page.evaluate(()=>window.navigationSelect("i32 RunHierarchy","Compute(3)"));
  await page.keyboard.insertText("Compute(3, 4)");
  await page.waitForFunction(()=>window.navigationDocument().includes("Compute(3, 4)"));
  await hierarchy.getByText("public static i32 Compute(i32 a, i32 b)",{exact:false}).waitFor({timeout:30000});
  await page.waitForFunction(()=>document.querySelector(".sp-hierarchy-panel")?.getAttribute("aria-busy")==="false");
  await page.screenshot({animations:"disabled",path:join(shots,"yog-hierarchy-auto-refresh.png")});
  await page.keyboard.press("Control+z");
  await page.waitForFunction(()=>window.navigationDocument().includes("Compute(3);"));
  await hierarchy.getByText("public static i32 Compute(i32 value)",{exact:false}).waitFor({timeout:30000});

  const expression = await page.evaluate(() => window.navigationPoint("i32 RefactorProbe", "value + 1"));
  await page.mouse.click(expression.x, expression.y, {button:"right"});
  await page.getByRole("menuitem", {name:/^Quick Actions and Refactorings/}).click();
  const extract = page.getByRole("menuitem", { name: "Extract variable", exact: true });
  await extract.waitFor({ timeout: 30000 });
  assert.equal(await page.locator(".sp-contextmenu").count(),1);
  assert.equal(await page.locator(".sp-code-action-menu").count(),0);
  assert.equal(await page.locator(".sp-contextmenu-submenu").count(),1);
  assert(await page.locator(".sp-contextmenu").getByRole("menuitem",{name:/^Copy/}).isVisible());
  await page.screenshot({ animations: "disabled", path: join(shots, "yog-extract-variable.png") });
  await extract.click();
  await page.waitForFunction(() => window.navigationDocument().includes("let result = value + 1; return result;"));
  assert(await page.locator(".cm-language-symbol-method").count()>0,"unchanged semantic paint survives refactor");
  await page.waitForFunction(()=>document.querySelector(".sp-hierarchy-panel")?.getAttribute("aria-busy")==="false");
  await hierarchy.getByRole("treeitem").filter({hasText:"Compute"}).first().waitFor({timeout:30000});
  assert(!await hierarchy.getByText("Source changed; reopen the hierarchy.").count());
  await page.screenshot({ animations: "disabled", path: join(shots, "yog-extract-variable-applied.png") });
  const resultRef = await page.evaluate(() => window.navigationPoint("i32 RefactorProbe", "result"));
  await page.mouse.click(resultRef.x, resultRef.y);
  await page.keyboard.press("Control+.");
  const inline = page.getByRole("menuitem", { name: "Inline variable", exact: true });
  await inline.waitFor({ timeout: 30000 });
  await inline.click();
  await page.waitForFunction(() => window.navigationDocument().includes("i32 RefactorProbe(i32 value) { return value + 1; }"));
  assert(await page.locator(".cm-language-symbol-method").count()>0);
  await page.waitForFunction(()=>document.querySelector(".sp-hierarchy-panel")?.getAttribute("aria-busy")==="false");
  await page.screenshot({ animations: "disabled", path: join(shots, "yog-inline-variable-applied.png") });
  console.log("Live Yog Script extract and inline code actions apply versioned edits through the editor");
  await page.evaluate(()=>window.navigationSelect("i32 RefactorProbe","value + 1"));
  await page.keyboard.press("Control+.");
  const extractMethod=page.getByRole("menuitem",{name:"Extract method",exact:true});
  await extractMethod.waitFor({timeout:30000});
  assert.equal(await page.locator(".sp-contextmenu").count(),1);
  await page.screenshot({animations:"disabled",path:join(shots,"yog-extract-method-menu.png")});
  await extractMethod.click();
  await page.waitForFunction(()=>window.navigationDocument().includes("i32 Extracted(i32 value) { return value + 1; } return Extracted(value);"));
  assert(await page.locator(".cm-language-symbol-method").count()>0);
  await page.screenshot({animations:"disabled",path:join(shots,"yog-extract-method-applied.png")});
  // Real diagnostic-driven interface generation: notifications traverse the
  // same Tauri event boundary as in the actual desktop app.
  await writeFile(join(src,"InterfaceAction.ys"),"interface ActionContract { i32 Measure(i32 value); void Stop(); }\nclass ActionImpl : ActionContract {\n}\n");
  await page.goto(new URL("e2e/code-search.html?scriptNavigation&interfaceProbe",server.resolvedUrls.local[0]).href);
  await page.waitForFunction(()=>typeof window.navigationSelect==="function");
  await page.locator(".cm-lintRange-error").first().waitFor({timeout:30000});
  await page.evaluate(()=>window.navigationSelect("class ActionImpl","ActionImpl",true));
  await page.keyboard.press("Control+.");
  const implement=page.getByRole("menuitem",{name:"Implement ActionContract (2)",exact:true});
  await implement.waitFor({timeout:30000});
  await page.screenshot({animations:"disabled",path:join(shots,"yog-implement-interface-menu.png")});
  await implement.click();
  await page.waitForFunction(()=>window.navigationDocument().includes("public i32 Measure(i32 value) => todo!();")&&window.navigationDocument().includes("public void Stop() => todo!();"));
  await page.locator(".cm-lintRange-error").first().waitFor({state:"detached"});
  await page.screenshot({animations:"disabled",path:join(shots,"yog-implement-interface-applied.png")});
  await rm(join(src,"InterfaceAction.ys"));
  // Actual snippet completion and eager type import, not fabricated options.
  await writeFile(join(src,"Completion.ys"),"class SnippetTarget { public static i32 Multiply(i32 left, i32 right) => left * right; }\ni32 Use() => SnippetTarget.Mul;\n");
  await page.goto(new URL("e2e/code-search.html?scriptNavigation&snippetProbe",server.resolvedUrls.local[0]).href);
  await page.waitForFunction(()=>typeof window.navigationSelect==="function");
  await page.evaluate(()=>window.navigationSelect("i32 Use()","Mul",true));
  await page.keyboard.press("Control+Space");
  const snippet=page.getByRole("option").filter({hasText:"Multiply"}).first();
  await snippet.waitFor({timeout:30000});
  await page.screenshot({animations:"disabled",path:join(shots,"yog-completion-menu.png")});
  await snippet.click();
  await page.waitForFunction(()=>window.navigationSelection()==="left");
  await page.keyboard.type("3"); await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(()=>window.navigationSelection()),"right");
  await page.keyboard.type("4"); await page.keyboard.press("Tab");
  await page.waitForFunction(()=>window.navigationDocument().includes("SnippetTarget.Multiply(3, 4)"));
  await page.screenshot({animations:"disabled",path:join(shots,"yog-snippet-applied.png")});
  await rm(join(src,"Completion.ys"));
  await writeFile(join(src,"AutoImport.ys"),"namespace Storage; public class ImportProbe {}");
  await writeFile(join(src,"ImportUse.ys"),"void UseType(Imp value) { let x = move value; }\n");
  await page.goto(new URL("e2e/code-search.html?scriptNavigation&importProbe",server.resolvedUrls.local[0]).href);
  await page.waitForFunction(()=>typeof window.navigationSelect==="function");
  await page.evaluate(()=>window.navigationSelect("void UseType","Imp",true));
  await page.keyboard.press("Control+Space");
  const autoImport=page.getByRole("option").filter({hasText:"ImportProbe"}).first();
  await autoImport.waitFor({timeout:30000});
  await page.screenshot({animations:"disabled",path:join(shots,"yog-auto-import-menu.png")});
  await autoImport.click();
  await page.waitForFunction(()=>window.navigationDocument().startsWith("using Storage;\n")&&window.navigationDocument().includes("ImportProbe value"));
  await page.screenshot({animations:"disabled",path:join(shots,"yog-auto-import-applied.png")});
  await rm(join(src,"ImportUse.ys"));
  // Scroll a real multi-page source and return to the same viewport.
  const scrollText=Array.from({length:270},(_,i)=>"i32 Scroll"+i+"(i32 value) { let result = value + 1; return result; }").join("\n")+"\n";
  await writeFile(join(src,"Scroll.ys"),scrollText);
  await page.goto(new URL("e2e/code-search.html?scriptNavigation&scrollProbe",server.resolvedUrls.local[0]).href);
  await page.locator(".cm-lsp-code-lens").first().waitFor({timeout:30000});
  await page.locator(".cm-lsp-inlay-hint").first().waitFor({timeout:30000});
  await page.waitForTimeout(600);
  const scrollRequests=method=>requestLog.filter(r=>r.method===method&&r.params?.textDocument?.uri?.endsWith("/Scroll.ys")).length;
  const listStart=scrollRequests("textDocument/codeLens"), hintsStart=scrollRequests("textDocument/inlayHint");
  await page.screenshot({animations:"disabled",path:join(shots,"yog-scroll-initial.png")});
  await page.locator(".cm-scroller").first().evaluate(el=>{el.scrollTop=el.scrollHeight*.65;});
  for(let i=0;i<60&&scrollRequests("textDocument/inlayHint")<=hintsStart;i++)await page.waitForTimeout(100);
  assert(scrollRequests("textDocument/inlayHint")>hintsStart,"new viewport fetched only its new page");
  await page.locator(".cm-lsp-inlay-hint").first().waitFor({timeout:30000});
  await page.waitForTimeout(600);
  const hintsAway=scrollRequests("textDocument/inlayHint");
  assert.equal(scrollRequests("textDocument/codeLens"),listStart);
  await page.screenshot({animations:"disabled",path:join(shots,"yog-scroll-away.png")});
  await page.locator(".cm-scroller").first().evaluate(el=>{el.scrollTop=0;});
  await page.waitForTimeout(900);
  assert.equal(scrollRequests("textDocument/codeLens"),listStart);
  assert.equal(scrollRequests("textDocument/inlayHint"),hintsAway);
  await page.locator(".cm-lsp-inlay-hint").first().waitFor({timeout:30000});
  await page.screenshot({animations:"disabled",path:join(shots,"yog-scroll-return.png")});
  // Introduce a syntax mistake, then undo it. Existing unaffected paint
  // survives and the language server remains usable after correction.
  await page.evaluate(()=>window.navigationSelect("i32 Scroll0","value + 1"));
  await page.keyboard.insertText("+");
  await page.waitForFunction(()=>window.navigationDocument().includes("let result = +;"));
  await page.locator(".cm-lintRange-error").first().waitFor({timeout:30000});
  assert(await page.locator(".cm-language-symbol-method").count()>0);
  await page.screenshot({animations:"disabled",path:join(shots,"yog-incomplete-syntax.png")});
  await page.keyboard.press("Control+z");
  await page.waitForFunction(()=>window.navigationDocument().includes("let result = value + 1;"));
  await page.locator(".cm-lintRange-error").first().waitFor({state:"detached"});
  await page.locator(".cm-lsp-code-lens").first().waitFor({timeout:30000});
  await page.locator(".cm-lsp-inlay-hint").first().waitFor({timeout:30000});
  assert.deepEqual(pageErrors,[],"no unhandled editor errors across malformed source and open/close");
  console.log("Live Yog extract method, interface quick fix, snippets, auto-import, viewport cache and syntax recovery");
  const formatText="mod FormatProbe {\n i32 A=1;\n i32 B=2;\n}\n";
  await writeFile(join(src,"Formatting.ys"),formatText);
  await page.goto(new URL("e2e/code-search.html?scriptNavigation&formatProbe",server.resolvedUrls.local[0]).href);
  await page.waitForFunction(()=>typeof window.navigationSelect==="function");
  const selectionCommand=page.getByRole("menuitem",{name:"Format Selection",exact:true});
  for(let attempt=0;attempt<30;attempt++){
    await page.evaluate(()=>window.navigationSelect("i32 B","i32 B=2;"));
    const formatSelection=await page.evaluate(()=>window.navigationPoint("i32 B","B"));
    await page.mouse.click(formatSelection.x,formatSelection.y,{button:"right"});
    if(await selectionCommand.isEnabled({timeout:1000}).catch(()=>false))break;
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
  assert(await selectionCommand.isEnabled(),"range formatting capability is ready");
  await selectionCommand.click();
  await page.waitForFunction(()=>window.navigationDocument()==="mod FormatProbe {\n i32 A=1;\n i32 B = 2;\n}\n");
  await page.screenshot({animations:"disabled",path:join(shots,"yog-format-selection.png")});
  await page.keyboard.press("Shift+Alt+f");
  await page.waitForFunction(()=>window.navigationDocument()==="mod FormatProbe {\n    i32 A = 1;\n    i32 B = 2;\n}\n");
  await page.screenshot({animations:"disabled",path:join(shots,"yog-format-document.png")});
  assert.deepEqual(pageErrors,[]);
  console.log("Live Yog document and selection formatting preserve unselected source");
  // Start a fresh real server and a valid authored project for destructive
  // refactors. Previous isolated fixtures deliberately contain broken syntax.
  await page.goto("about:blank");
  const oldYog = await sessions.get("yog-script");
  await oldYog.bridge.close();
  sessions.delete("yog-script");
  for (const name of await readdir(src)) {
    if (name.endsWith(".ys")) await rm(join(src,name));
  }
  const extractedSource="public class ExtractExample {\n    public i32 Measure(i32 value) => value;\n    public i32 Measure(string value) => 0;\n    private i32 Hidden() => 5;\n}\n";
  await writeFile(join(src,"ExtractContract.ys"),extractedSource);
  await writeFile(join(src,"UseExtract.ys"),"i32 UseExtract(ExtractExample example) => example.Measure(7);\n");
  await page.goto(new URL("e2e/code-search.html?scriptNavigation&extractContract",server.resolvedUrls.local[0]).href);
  await page.waitForFunction(()=>typeof window.navigationSelect==="function");
  await page.locator(".cm-lsp-code-lens").first().waitFor({timeout:30000});
  await page.evaluate(()=>window.navigationSelect("private i32 Hidden","Hidden",true));
  const classPoint=await page.evaluate(()=>window.navigationPoint("private i32 Hidden","Hidden"));
  async function openStructuralQuickActions(point) {
    // At first open an analyzer may still be negotiating capabilities.
    // The disabled menu row stays visible; reopen when discovery completes.
    const quick=page.locator(".sp-contextmenu").getByRole("menuitem",{name:/^Quick Actions and Refactorings/});
    for(let attempt=0;attempt<30;attempt++){
      await page.mouse.click(point.x,point.y,{button:"right"});
      if(await quick.isEnabled({timeout:1000}).catch(()=>false)){
        await quick.hover();
        return;
      }
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);
    }
    throw new Error("Analyzer did not enable Quick Actions and Refactorings");
  }
  await openStructuralQuickActions(classPoint);
  const extractContract=page.locator(".sp-contextmenu-submenu").getByRole("menuitem",{name:/Extract interface IExtractExample/});
  try {
    await extractContract.waitFor({timeout:30000});
  } catch (error) {
    await page.screenshot({animations:"disabled",path:join(shots,"yog-extract-interface-failure.png")});
    console.log("Extract action requests:",JSON.stringify(requestLog.filter(r=>r.method==="textDocument/codeAction"&&r.params.textDocument?.uri?.endsWith("ExtractContract.ys"))));
    throw error;
  }
  assert(await page.locator(".sp-contextmenu svg.sp-quick-action-icon").isVisible());
  await page.screenshot({animations:"disabled",path:join(shots,"yog-extract-interface-menu.png")});
  await extractContract.click();
  const contractPreview=page.locator(".sp-rename-dock");
  await contractPreview.getByRole("button",{name:"Apply",exact:true}).waitFor({timeout:30000});
  assert.equal(await page.evaluate(()=>window.navigationDocument()),extractedSource);
  await contractPreview.locator("ins").first().waitFor();
  const interfaceInsert=(await contractPreview.locator("ins").allTextContents()).join("\n");
  assert(interfaceInsert.includes("IExtractExample")&&interfaceInsert.includes("Measure(i32 value);")&&interfaceInsert.includes("Measure(string value);")&&!interfaceInsert.split("public interface IExtractExample").at(-1).includes("Hidden"));
  await page.screenshot({animations:"disabled",path:join(shots,"yog-extract-interface-preview.png")});
  await contractPreview.getByRole("button",{name:"Apply",exact:true}).click();
  await page.waitForFunction(()=>window.navigationDocument().includes("class ExtractExample : IExtractExample")&&window.navigationDocument().includes("public interface IExtractExample"));
  await page.screenshot({animations:"disabled",path:join(shots,"yog-extract-interface-applied.png")});
  // A second closed class already has the exact method; the analyzer must
  // preserve it when moving only the signature up to the shared contract.
  const pullSource="interface PullContract {}\nclass PullReader : PullContract { public i32 Read(i32 value) => value + 1; }\ni32 UsePull(PullReader reader) => reader.Read(2);\n";
  await writeFile(join(src,"PullContract.ys"),pullSource);
  await writeFile(join(src,"PullSibling.ys"),"class PullSecond : PullContract { public i32 Read(i32 value) => value * 2; }\n");
  await page.goto(new URL("e2e/code-search.html?scriptNavigation&pullContract",server.resolvedUrls.local[0]).href);
  await page.waitForFunction(()=>typeof window.navigationSelect==="function");
  await page.locator(".cm-lsp-code-lens").first().waitFor({timeout:30000});
  await page.evaluate(()=>window.navigationSelect("class PullReader","Read(i32",true));
  const memberPoint=await page.evaluate(()=>window.navigationPoint("class PullReader","Read(i32"));
  await openStructuralQuickActions(memberPoint);
  const pullAction=page.locator(".sp-contextmenu-submenu").getByRole("menuitem",{name:"Pull member up to PullContract",exact:true});
  await pullAction.waitFor({timeout:30000});
  await page.screenshot({animations:"disabled",path:join(shots,"yog-pull-member-menu.png")});
  await pullAction.click();
  await contractPreview.getByRole("button",{name:"Apply",exact:true}).waitFor({timeout:30000});
  assert.equal(await page.evaluate(()=>window.navigationDocument()),pullSource);
  await contractPreview.locator("ins").first().waitFor();
  assert((await contractPreview.locator("ins").allTextContents()).join("\n").includes("i32 Read(i32 value);"));
  const beforeContract=contractPreview.locator(".sp-rename-diff-line").nth(0).locator("code");
  const afterContract=contractPreview.locator(".sp-rename-diff-line").nth(1).locator("code");
  assert.equal(await beforeContract.textContent(),"interface PullContract {}");
  assert.equal(await afterContract.textContent(),"interface PullContract {\n    i32 Read(i32 value);\n}");
  assert.equal(await afterContract.locator(".cm-language-symbol-method").textContent(),"Read");
  await page.screenshot({animations:"disabled",path:join(shots,"yog-pull-member-preview.png")});
  await contractPreview.getByRole("button",{name:"Apply",exact:true}).click();
  await page.waitForFunction(()=>window.navigationDocument().includes("interface PullContract {\n    i32 Read(i32 value);\n}")&&window.navigationDocument().includes("public i32 Read(i32 value) => value + 1;"));
  assert.match(await readFile(join(src,"PullSibling.ys"),"utf8"),/public i32 Read\(i32 value\) => value \* 2/);
  await page.screenshot({animations:"disabled",path:join(shots,"yog-pull-member-applied.png")});
  assert.deepEqual(pageErrors,[]);
  console.log("Live Yog interface extraction and Pull Members Up with reviewed exact contracts");

  // Both resource actions come from the actual Yog LSP, not synthetic edits.
  const fileSource="public class FileProbe {\n    public i32 Measure(i32 value) => value;\n}\n";
  const moveSource="public class MoveProbe { public i32 Read() => 3; }\nclass KeepProbe {}\n";
  await writeFile(join(src,"FileContract.ys"),fileSource);
  await writeFile(join(src,"Combined.ys"),moveSource);
  await writeFile(join(src,"UseMoved.ys"),"i32 UseMoved(MoveProbe probe) => probe.Read();\n");
  async function reviewNewYogFile(query,line,word,title,filename,original,inserted,changed,shot) {
    await page.goto(new URL("e2e/code-search.html?scriptNavigation&"+query,server.resolvedUrls.local[0]).href);
    await page.waitForFunction(()=>typeof window.navigationSelect==="function");
    await page.locator(".cm-lsp-code-lens").first().waitFor({timeout:30000});
    await page.evaluate(({line,word})=>window.navigationSelect(line,word,true),{line,word});
    const position=await page.evaluate(({line,word})=>window.navigationPoint(line,word),{line,word});
    await openStructuralQuickActions(position);
    const action=page.locator(".sp-contextmenu-submenu").getByRole("menuitem",{name:title,exact:true});
    await action.waitFor({timeout:30000});
    await page.screenshot({animations:"disabled",path:join(shots,shot+"-menu.png")});
    await action.click();
    const panel=page.locator(".sp-rename-dock");
    await panel.getByRole("button",{name:"Apply",exact:true}).waitFor();
    const group=panel.locator("details.sp-rename-file-group").filter({has:page.getByText(filename,{exact:true})});
    await group.locator("ins").first().waitFor();
    assert((await group.locator("ins").allTextContents()).join("\n").includes(inserted));
    const roles=filename==="IFileProbe.ys"?[["type","IFileProbe"],["method","Measure"],["parameter","value"]]:[["type","MoveProbe"],["method","Read"]];
    for(const [role,name] of roles)assert((await group.locator("ins .cm-language-symbol-"+role).allTextContents()).includes(name),`semantic ${role}: ${name}`);
    assert(requestLog.some(entry=>entry.language==="yog-script"&&entry.method==="workspace/semanticTokensPreview"&&entry.params.documents.some(doc=>doc.uri.endsWith("/"+filename))),"proposed source analyzed through LSP");
    assert.equal(await page.evaluate(()=>window.navigationDocument()),original);
    await assert.rejects(readFile(join(src,filename),"utf8"),{code:"ENOENT"});
    await page.screenshot({animations:"disabled",path:join(shots,shot+"-preview.png")});
    await panel.getByRole("button",{name:"Apply",exact:true}).click();
    await page.waitForFunction(expected=>window.navigationDocument()===expected,changed);
    assert.equal(await readFile(join(src,filename),"utf8"),inserted+"\n");
    await page.screenshot({animations:"disabled",path:join(shots,shot+"-applied.png")});
  }
  await reviewNewYogFile("fileContract","public class FileProbe","FileProbe","Extract interface to IFileProbe.ys","IFileProbe.ys",fileSource,"public interface IFileProbe {\n    i32 Measure(i32 value);\n}",fileSource.replace("FileProbe {","FileProbe : IFileProbe {"),"yog-extract-interface-file");
  // The actual LSP receives the applied unsaved document, but the next
  // isolated fixture reads disk so keep its source in sync with the edit.
  await writeFile(join(src,"FileContract.ys"),fileSource.replace("FileProbe {","FileProbe : IFileProbe {"));
  await reviewNewYogFile("moveType","public class MoveProbe","MoveProbe","Move type to MoveProbe.ys","MoveProbe.ys",moveSource,"public class MoveProbe { public i32 Read() => 3; }","class KeepProbe {}\n","yog-move-type-file");
  assert.match(await readFile(join(src,"UseMoved.ys"),"utf8"),/probe.Read\(\)/);
  assert.deepEqual(pageErrors,[]);
  console.log("Live Yog Script interface and type extraction to exclusive new files");

  await writeFile(join(src,"Combined.ys"),"class KeepProbe {}\n");
  const propertySource="interface PropertyContract {}\nclass PropertyReader : PropertyContract {\n    public i32 Count { get; set; }\n}\n";
  const baseSource="public class BaseShell {\n}\npublic class DerivedShell : BaseShell {\n    public i32 Read(i32 value) => value + 1;\n    public i32 Count => 3;\n}\n";
  await writeFile(join(src,"PropertyPull.ys"),propertySource);
  await writeFile(join(src,"PropertySecond.ys"),"class PropertySecond : PropertyContract { public i32 Count { get; set; } }\n");
  await writeFile(join(src,"BasePull.ys"),baseSource);
  await writeFile(join(src,"UseBase.ys"),"i32 UseBase(DerivedShell reader) => reader.Read(2);\n");
  async function reviewMemberMove(line,word,title,before,after,inserted,shot) {
    await page.evaluate(({line,word})=>window.navigationSelect(line,word,true),{line,word});
    const position=await page.evaluate(({line,word})=>window.navigationPoint(line,word),{line,word});
    await openStructuralQuickActions(position);
    const action=page.locator(".sp-contextmenu-submenu").getByRole("menuitem",{name:title,exact:true});
    await action.waitFor({timeout:30000});
    await page.screenshot({animations:"disabled",path:join(shots,shot+"-menu.png")});
    await action.click();
    const panel=page.locator(".sp-rename-dock");
    await panel.getByRole("button",{name:"Apply",exact:true}).waitFor();
    await panel.locator("ins").first().waitFor();
    assert((await panel.locator("ins").allTextContents()).join("\n").includes(inserted));
    if(shot==="yog-pull-base-method"){
      const diff=panel.locator(".sp-rename-diff-line");
      assert((await diff.nth(0).locator("code").textContent()).includes("class BaseShell {"));
      assert((await diff.nth(1).locator("code").textContent()).includes("class BaseShell {"));
    }
    assert.equal(await page.evaluate(()=>window.navigationDocument()),before);
    await page.screenshot({animations:"disabled",path:join(shots,shot+"-preview.png")});
    await panel.getByRole("button",{name:"Apply",exact:true}).click();
    await page.waitForFunction(expected=>window.navigationDocument()===expected,after);
    await page.screenshot({animations:"disabled",path:join(shots,shot+"-applied.png")});
  }
  await page.goto(new URL("e2e/code-search.html?scriptNavigation&propertyPull",server.resolvedUrls.local[0]).href);
  await page.waitForFunction(()=>typeof window.navigationSelect==="function");
  await page.locator(".cm-lsp-code-lens").first().waitFor({timeout:30000});
  const propertyChanged=propertySource.replace("interface PropertyContract {}","interface PropertyContract {\n    i32 Count { get; set; }\n}");
  await reviewMemberMove("public i32 Count","Count","Pull property up to PropertyContract",propertySource,propertyChanged,"i32 Count { get; set; }","yog-pull-property");
  await page.goto(new URL("e2e/code-search.html?scriptNavigation&basePull",server.resolvedUrls.local[0]).href);
  await page.waitForFunction(()=>typeof window.navigationSelect==="function");
  await page.locator(".cm-lsp-code-lens").first().waitFor({timeout:30000});
  const methodLine="    public i32 Read(i32 value) => value + 1;\n";
  const getterLine="    public i32 Count => 3;\n";
  const baseWithMethod=baseSource.replace(methodLine,"").replace("class BaseShell {\n","class BaseShell {\n"+methodLine);
  const baseWithBoth=baseWithMethod.replace(getterLine,"").replace(methodLine,methodLine+getterLine);
  await reviewMemberMove("public i32 Read","Read","Pull implementation up to BaseShell",baseSource,baseWithMethod,methodLine.trim(),"yog-pull-base-method");
  // The caret now targets the remaining authored getter in DerivedShell.
  await reviewMemberMove("public i32 Count","Count","Pull implementation up to BaseShell",baseWithMethod,baseWithBoth,getterLine.trim(),"yog-pull-base-getter");
  assert.match(await readFile(join(src,"UseBase.ys"),"utf8"),/reader.Read\(2\)/);
  assert.deepEqual(pageErrors,[]);
  console.log("Live Yog property contract and base implementation movement through reviewed edits");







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
