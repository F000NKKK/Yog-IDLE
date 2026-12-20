# 减少 IDE 中的样板代码

状态：原文是一份尚未实施的提案。范围：Yog-IDLE 前端（`src/`）、Tauri 后端（`src-tauri/src/`），以及在 Substrate-Platform（`ui/` 与 `substrate-platform` crate）中所需的通用基础设施。

基本原则：

- **Substrate 保持通用。** 表单及模式、命令注册表、状态存储、异步钩子、错误报告和窗口宿主属于 Substrate。认识 `yog.toml`、模组、运行目标、Git 配置键或 `.yres` 的代码则保留在 Yog-IDLE。
- **不保留向后兼容层。** 每个页面、菜单或 API 迁移时，在同一变更中删除旧代码。不添加垫片或别名，`requestOpenFile = openFile` 也不例外。
- **不改变行为。** 保留按 Enter 或失去焦点时提交、后端重新读取并返回新状态、被拒绝的值和错误仍留在字段中、Visual Studio 风格标签；只改变实现方式。

行号以 Yog-IDLE 提交 `afed408` 为准，行数用 `wc -l` 统计。节省量扣除了新共享代码，并有意向下取整。

---

## 摘要（按优先级排列）

| # | 发现 | 使用点 | 预计节省行数 | 解决位置 |
|---|---|---|---|---|
| 1 | 手写表单页：每个字段都写 `FormField`、`CommitTextField`、`validate`、`onCommit`、`.trim()` | 9 页，约 70 个字段 | **650–750** | Substrate 的 `SchemaForm` 加 Yog 模式 |
| 2 | 在属性工具窗口和应用程序页分别定义 `yog.toml` 的 `[mod]` 字段；后端也有两套（`mod_manifest_*` 和 `project_properties_*`） | 2 套界面和 Rust 路径 | **250**（TS 120 + Rust 130） | 同一模式生成表单和 `PropertyGrid` |
| 3 | TypeScript 手动镜像 Rust 结构体，`invoke("name", {...})` 包装器依赖字符串 | 97 个调用点、约 40 个镜像接口、66 个 `Serialize` 结构体 | **350**，另有编译期检查 | `tauri-specta` 生成绑定 |
| 4 | 命令声明 2–4 次（菜单、工具栏、快捷键、面板按钮），重复写快捷键字符串 | 58 处 `useKeybinding`，51 处硬编码 `shortcut:`，3 种条目结构 | **250**，且定义不再不同步 | Substrate 命令注册表 |
| 5 | 加载、错误、取消的样板代码：两处 `useState(null)`、`useEffect`、`cancelled`、`.catch(setError)`、关闭 ESLint 规则 | 约 20 处（10 个 `cancelled`、14 个 `error` 状态、27 处禁用 `exhaustive-deps`） | **200** | Substrate 的 `useResource`／`useLatest` |
| 6 | 各自实现模块级存储或事件总线：`let state; const subscribers = new Set(); notify; useSyncExternalStore(...)` | 14 份 | **130** | Substrate 的 `createStore`／`createSignal` |
| 7 | 各编辑器重复定义属性描述符辅助函数（ContentEditor 的 `num/text/choice/flag/vec`、Properties 的 `text()`、设计器的 `AttrKind` 转换） | 3 组 | **150** | Substrate 的 `prop.*` 构造器和读写透镜 |
| 8 | Rust 命令外壳：`PathBuf::from`、`validate_within_roots`、`spawn_blocking(...).await.map_err(...)?` | 45 + 17 处 | **180**（Rust） | `Scoped<PathBuf>` 提取器和 `blocking()` |
| 9 | 各自处理开窗：`App` 用每窗口的 `useState`、监听器集合式总线，并沿 `Shell → ShellChrome → Menu` 传递回调 | 5 个窗口、2 条总线、33 处逐级传递的 props | **120** | Substrate 的 `defineWindow`／`WindowHost` |
| 10 | 错误文本和报告有 5 种写法 | 23 处 `reportError(t("…: {error}", {error: String(err)}))`、52 处 `String(err)` | **60**，另有一致性 | Substrate 的 `errorMessage`／`reportError(what, err)` |
| 11 | Tauri 事件订阅：`const unlistens = [listen(...)]; return () => unlistens.forEach(p => p.then(f => f()))` | 7 个文件中 31 个 `listen` 用例 | **60** | Substrate 的 `useEvents`（采用第 3 项的类型） |
| 12 | 国际化样板：手动维护 `*Keywords`、仅渲染时调用 `t` 的英文表、按完整字符串匹配后端消息 | 5 个关键词数组、约 10 张表 | **40** | 从模式和命令派生（第 1、4 项） |

约 2.17 万行 TS、1.52 万行 Rust 中预计共节省 **2,400–2,600 行**。更大的收益是添加设置只需一行模式定义，而无需约 8 行 JSX、关键词条目、Rust 和 TS 的双重验证以及重复的翻译。

---

## 1. 手写表单页改用模式驱动的表单

### 现状

各设置／属性页面的每个字段都在重复同样的 5–9 行：

`src/projectProperties/ApplicationPages.tsx:29-35`

```tsx
<FormField label={t("Mod ID")} required hint={t("Lowercase letters, digits, '-' and '_'. Other mods depend on it by this id.")}>
  <CommitTextField
    value={fields.id ?? ""}
    monospace
    validate={(v) => (!v.trim() ? t("A mod needs an id.") : /^[a-z0-9_-]+$/.test(v.trim()) ? null : t("Use lowercase letters, digits, '-' and '_' only."))}
    onCommit={set("id")}
  />
</FormField>
```

`src/git/GitSettings.tsx:42-50` 连续出现三次类似写法，每一项各写一遍 `disabled={!config.version}` 和 `.trim()`：

```tsx
<FormField label={t("User name")} hint={t("Recorded as the author of your commits.")}>
  <CommitTextField value={values["user.name"] ?? ""} onCommit={(v) => save("user.name", v.trim())} disabled={!config.version} />
</FormField>
<FormField label={t("Email")}>
  <CommitTextField value={values["user.email"] ?? ""} onCommit={(v) => save("user.email", v.trim())} disabled={!config.version} />
</FormField>
```

“普通值”的验证器被单独包装了 **五次**（`ApplicationPages.tsx:18-21`、`:118-121`、`DebugPage.tsx:163-166`、`DependenciesPage.tsx:154-157`、`PublishPage.tsx:38-41`）：

```tsx
const plain = (v: string) => {
  const error = checkPlain(v);
  return error ? t(error) : null;
};
```

`RunTargetEditor`（`DebugPage.tsx:160-231`）和 `DependencyEditor`（`DependenciesPage.tsx:152-187`）负责编辑列表中的单条记录，几乎每个字段都重复 `onCommit={(x) => onChange({ ...target, x: x.trim() })}`。

各页面还有独立的数据加载、错误和加载中状态逻辑（`GitSettings.tsx:8-32`、`ProjectPropertiesWindow.tsx:47-73`、`PublishPage.tsx:17-24`）。出现在“选项”中的页面手工维护搜索词列表，重复了标签（`GitSettings.tsx:77`、`EnvironmentSettings.tsx:51-61`、Substrate 的 `EditorSettings.tsx:9-17`）。

Substrate 自己的页面甚至不用 Form 控件：`EditorSettings.tsx` 定义了私有 `NumberSetting`（24–42 行），并直接使用 `<Label>/<TextField>/<input type=checkbox>`。

| 文件 | 行数 | 字段 |
|---|---|---|
| `src/git/GitSettings.tsx` | 77 | 5 |
| `src/projectProperties/ApplicationPages.tsx` | 142 | 9 个和平台复选列表 |
| `src/projectProperties/DebugPage.tsx` | 231 | 每目标 8 个，加列表与详情 |
| `src/projectProperties/DependenciesPage.tsx` | 249 | 每依赖项 7 个，加 2 个列表区 |
| `src/projectProperties/PublishPage.tsx` | 67 | 1 个加只读列表 |
| `src/projectProperties/ProjectPropertiesWindow.tsx` | 110 | 宿主 |
| `src/environment/EnvironmentSettings.tsx` | 224 | 7 个加各 JDK 对应行 |
| `src/panels/PublishWindow.tsx` | 194 | 缓冲式表单，3 个字段 |
| Substrate `pages/*Settings.tsx` | 245 | 约 10 |
| **总计** | **约 1,540** | |

### 拟议 API（Substrate 的 `ui/src/widgets/Form/schema.ts`）

渲染仍使用现有的 `FormPage`／`FormSection`／`FormField`／`CommitTextField`；模式仅省掉逐字段接线。

```ts
/** A message in English — translated by whoever shows it. `[text, params]` for placeholders. */
export type Msg = string | readonly [string, Record<string, string | number>];

/** Returns an English message (translated by the renderer), "" to block silently, or null. */
export type Validator<T> = (value: T) => Msg | "" | null;

export const v: {
  required(message: Msg): Validator<string>;
  pattern(re: RegExp, message: Msg): Validator<string>;
  range(min: number | undefined, max: number | undefined, opts?: { int?: boolean }): Validator<string>;
  noneOf(taken: () => readonly string[], message: (value: string) => Msg): Validator<string>;
  all<T>(...validators: Validator<T>[]): Validator<T>;
  each(item: Validator<string>): Validator<readonly string[]>;
};

interface FieldBase<V, T> {
  /** Stable id; also the default binding (`get = v => v[key]`, `set = value => ({ [key]: value })`). Dotted keys are fine. */
  key: string;
  label: string;                        // English
  hint?: Msg;
  required?: boolean;
  get?: (values: V) => T;
  /** What to commit. Default: `{ [key]: value }` merged into the source. */
  set?: (value: T, values: V) => Partial<V> | FieldWrite;
  validate?: Validator<T>;
  disabled?: (values: V) => boolean;
  visible?: (values: V) => boolean;
  /** Extra Options-search terms beyond the label/hint (config keys like `user.name`, synonyms like "Java"). */
  keywords?: string[];
}

export type FieldSpec<V> =
  | (FieldBase<V, string> & { kind: "text"; monospace?: boolean; multiline?: boolean; trim?: boolean /* default true */;
      placeholder?: Msg | ((values: V) => string | undefined) })
  | (FieldBase<V, string> & { kind: "path"; directory?: boolean; placeholder?: Msg | ((values: V) => string | undefined) })
  | (FieldBase<V, boolean> & { kind: "check"; /** For string-backed flags (git config): stored values for on/off. */ encode?: { on: string; off: string } })
  | (FieldBase<V, string> & { kind: "select"; options: readonly SelectOption[] | ((values: V) => readonly SelectOption[]) })
  | (FieldBase<V, readonly string[]> & { kind: "list"; addLabel?: string; placeholder?: string; monospace?: boolean; item?: Validator<string> })
  | (FieldBase<V, unknown> & { kind: "custom"; render: (ctx: FieldContext<V>) => ReactNode });

export interface SectionSpec<V> {
  title: string;
  description?: Msg;
  fields: FieldSpec<V>[];
  actions?: (ctx: FormContext<V>) => ReactNode;
  visible?: (values: V) => boolean;
}

export interface FormSchema<V> {
  title: string;
  description?: Msg | ((values: V) => Msg);
  sections: SectionSpec<V>[];
  /** Applied to every field (e.g. "git isn't installed"). */
  disabled?: (values: V) => boolean;
  /** Page-level extra search terms ("Git", "CARGO_HOME"). */
  keywords?: string[];
}

/** Where a form's values come from and where commits go. */
export interface FormSource<V> {
  values: V | undefined;
  loading: boolean;
  error: string | null;
  /** Resolves null on success, or the rejection (already a display string). */
  commit(field: FieldSpec<V>, patch: Partial<V> | FieldWrite): Promise<string | null>;
}

/** Immediate mode (property pages): each field commits on Enter/blur. */
export function SchemaForm<V>(props: { schema: FormSchema<V>; source: FormSource<V>; actions?: ReactNode }): JSX.Element;

/** Buffered mode (dialogs): edits stay in a draft until `submit`; tracks dirty + validity. */
export function useBufferedForm<V>(schema: FormSchema<V>, initial: V): {
  values: V; dirty: boolean; valid: boolean; errors: Record<string, string>;
  bind: FormSource<V>; reset(next?: V): void; submit(save: (values: V) => Promise<unknown>): Promise<boolean>;
};

/** Every label/hint/section title in English plus the schema's and fields' `keywords` — the Options search's `keywords`.
 *  Replaces hand-kept arrays; the explicit `keywords` keep today's non-label terms (`user.name`, "Java",
 *  "CARGO_HOME") searchable (capability rule). */
export function schemaKeywords(schema: FormSchema<unknown>): string[];

/** The same schema as PropertyGrid rows (see finding #2). */
export function schemaToProperties<V>(schema: FormSchema<V>, source: FormSource<V>, opts?: { category?: (section: SectionSpec<V>) => string }): PropertyDescriptor[];

/** A Settings window section built from a schema — `keywords` derived. */
export function schemaSection<V>(id: string, schema: FormSchema<V>, useSource: () => FormSource<V>): SettingsSection;
```

同一模块提供字段构造器作为语法糖，让模式中的每个字段只占一行：

```ts
export const f: {
  text<V>(key: string, label: string, opts?: Omit<Extract<FieldSpec<V>, { kind: "text" }>, "key" | "label" | "kind">): FieldSpec<V>;
  path<V>(...): FieldSpec<V>;
  check<V>(...): FieldSpec<V>;
  select<V>(key: string, label: string, options: ..., opts?): FieldSpec<V>;
  list<V>(...): FieldSpec<V>;
  custom<V>(...): FieldSpec<V>;
};
```

数据源定义（Substrate）：

```ts
/** A value in the app's StateStore (state.json), defaults merged in; `onChange` sees every write (e.g. push to the backend). */
export function useStoredSource<V extends object>(key: string, defaults: V, opts?: { onChange?: (next: V) => void | Promise<void> }): FormSource<V>;

/** Load once (re-load on `deps`), commit through `write`, which resolves the new full value (the "re-read and return" pattern yog.toml uses). */
export function useRemoteSource<V>(load: () => Promise<V>, write: (patch: Partial<V> | FieldWrite, field: FieldSpec<V>) => Promise<V | void>, deps: unknown[], opts?: { after?: (next: V) => void }): FormSource<V>;
```

### 改造后的 Git 设置（Yog-IDLE）

```ts
// src/git/GitSettings.ts — replaces GitSettings.tsx (77 → ~30 lines)
const gitForm: FormSchema<GlobalConfig> = {
  title: "Source Control",
  description: (c) => c.version
    ? ["Git {version}. These settings apply to every repository (your global .gitconfig).", { version: c.version.replace(/^git version\s*/i, "") }]
    : "Git isn't installed, or isn't on PATH.",
  disabled: (c) => !c.version,
  sections: [{
    title: "Git Global Settings",
    fields: [
      f.text("user.name", "User name", { hint: "Recorded as the author of your commits." }),
      f.text("user.email", "Email"),
      f.text("init.defaultBranch", "Default branch name", { hint: "For new repositories (init.defaultBranch).", placeholder: "master" }),
      f.select("pull.rebase", "Rebase local branch when pulling", [{ value: "", label: "Unset" }, { value: "true", label: "True" }, { value: "false", label: "False" }]),
      f.check("fetch.prune", "Prune remote branches during fetch", { encode: { on: "true", off: "" } }),
    ].map(gitKey),          // get/set through config.values[key] + gitApi.configSet
  }],
};

export const gitSettingsSection = schemaSection("sourceControl", gitForm, () =>
  useRemoteSource(commands.gitConfigGet, ({ key, value }) => commands.gitConfigSet(key, value), [], {
    after: (_, field) => (field.key === "user.name" || field.key === "user.email") && void refreshGit(),
  }));
```

### 改造后的应用程序页（Yog-IDLE）

```ts
// src/projectProperties/schemas.ts
const plain = v.pattern(/^[^"\\\n\r]*$/, "Can't contain quotes, backslashes or line breaks (yog reads yog.toml values verbatim).");
const modField = (key: string, label: string, o = {}) => f.text<ProjectProps>(key, label, { get: (p) => p.manifest.fields[key] ?? "", set: (value) => ({ op: "setField", key, value }), ...o });

export const applicationForm: FormSchema<ProjectProps> = {
  title: "Application",
  description: "What the mod is called and who made it — the [mod] table of yog.toml.",
  sections: [
    { title: "Identity", fields: [
      modField("id", "Mod ID", { required: true, monospace: true, hint: "Lowercase letters, digits, '-' and '_'. Other mods depend on it by this id.",
        validate: v.all(v.required("A mod needs an id."), v.pattern(/^[a-z0-9_-]+$/, "Use lowercase letters, digits, '-' and '_' only.")) }),
      modField("name", "Display name", { required: true, validate: v.all(v.required("A mod needs a name."), plain) }),
      modField("version", "Version", { required: true, monospace: true, hint: "Semantic version, e.g. 1.2.3.", validate: v.pattern(SEMVER, "Not a version like 1.2.3 (semver).") }),
      modField("description", "Description", { validate: plain }),
      f.list("authors", "Authors", { get: (p) => p.manifest.authors, addLabel: "Add Author", placeholder: "Name",
        item: v.all(v.pattern(/^[^,]*$/, "An author's name can't contain a comma."), plain) }),
    ]},
    { title: "Legal", fields: [modField("license", "License", { monospace: true, validate: plain, hint: "An SPDX expression, e.g. MIT OR Apache-2.0." })] },
    { title: "Rust", fields: [f.select("edition", "Edition", EDITIONS, { get: (p) => p.manifest.fields.edition ?? "", set: (value) => ({ op: "setField", key: "edition", value }) })] },
  ],
};
```

`ApplicationPage` 从约 65 行 JSX 变成约 25 行模式。`RunTargetEditor` 和 `DependencyEditor` 变成 `FormSchema<RunTarget>`／`FormSchema<Dependency>`，由下述通用记录列表区渲染。五个 `plain` 包装器可以移除，因为 `Validator` 返回英文消息，再由渲染器翻译一次。

### 通用记录列表区（Substrate）

`DebugPage`（左侧目标列表、右侧编辑器）和 `DependenciesPage`（行上有 ⚙／🗑，就地编辑）本质一样：用键标识的记录列表，逐项按模式编辑，并支持添加和确认后删除。

```ts
export interface RecordListProps<R> {
  items: readonly R[];
  keyOf: (item: R) => string;
  labelOf: (item: R) => string;
  detailOf?: (item: R) => string;
  schema: FormSchema<R>;
  /** Replace the record that was `originalKey` (null = add). Resolves the rejection message. */
  save: (originalKey: string | null, next: R) => Promise<string | null>;
  remove?: { confirm: (item: R) => Msg; run: (item: R) => Promise<string | null> };
  add?: { label: string; create: () => Promise<R | null> } | { label: string; panel: (close: () => void) => ReactNode };
  layout: "master-detail" | "inline";
  emptyText: Msg;
}
export function RecordList<R>(props: RecordListProps<R>): JSX.Element;
```

### 缓冲模式：PublishWindow

`PublishWindow.tsx:36-89` 保留五个 `useState`（`name`、`mode`、`dryRun`、`editingId`、`error`），且在 `resetForm()`／`editProfile()` 手动复制字段。采用 `useBufferedForm(publishProfileSchema, empty)` 后，用 `form.reset(profile)`、`form.submit(save)` 取代这些操作，单选列表用 `f.select(..., { variant: "radio" })` 定义。约节省 60 行，并保留窗口自己的外框。

### 估算

现有约 1,540 行可降到约 600 行（模式约 350、`RecordList` 约 150，在净估算中还计入 Substrate 的约 200 行模式渲染器），预计**净省约 650–750 行**。Substrate 的设置页也迁到同一套实现。

### 待决策项

- **D1：保留客户端验证，还是只依靠后端？** Rust 已用同样的英文消息验证每次 `yog.toml` 写入（`properties.rs:201-220` 的 `check_field`，对比 `ApplicationPages.tsx:29-46`）。方案 A：两边都保留，TS 模式验证器与 Rust 同步，实现输入时提示。方案 B：后端已有验证的字段删除 TS 验证；按 Enter 或失焦后拒绝无效值，使用 `CommitTextField` 已支持的后端消息。还能再省约 60 行，避免两边行为分歧。建议 **B**：`yog.toml` 字段仅由后端验证；对话框和 Git 配置等没有后端验证的情况保留 TS 验证。
- **D2：应用按钮与即时提交。** 现在各字段独立提交，VS 2022 新属性页也如此。建议属性页和选项页仍即时提交，只对发布、新建项等对话框使用缓冲模式。“应用／确定／取消”式选项窗口也能使用缓冲模式，但这会改变交互。

---

## 2. 一套 `yog.toml` 模式、两套界面和后端

### 现状

属性工具窗口重复声明 `[mod]` 字段，自行构建控件、编写说明，没有客户端验证，并使用另一对后端命令：

`src/panels/Properties.tsx:352-397`

```ts
const text = (key: ManifestField, name: string, description: string): PropertyDescriptor => ({
  id: `mod.${key}`, name, category: t("Mod"), value: field(key), description,
  onCommit: (value) => update(key, String(value)),
});
return [
  text("id", t("Id"), t("The mod's unique id (lowercase letters, digits, '-' and '_'). …")),
  text("name", t("Name"), t("The mod's display name.")),
  ...
```

`src/panels/Properties.tsx:235` 调用 `invoke<Manifest>("mod_manifest_set", …)`，应用程序页则调用 `project_properties_set_field`（`src-tauri/src/lib.rs:205-222` 对比 `:237-247`）。Rust 仅为该窗口保留 `ManifestOut`、`summarize` 和 `table_len`（`properties.rs:96-200`）；`project_properties::set_field` 已经调用相同的 `set_manifest_field` 并重新读取。

属性窗口还维护自己的 TS 接口 `Manifest`（`Properties.tsx:22-31`）、单独的 `ManifestField` 联合类型，以及“`yog.toml` 选项卡有未保存修改时不写入”的保护逻辑（`:231-234`），而项目属性窗口没有这层保护。

### 提案

- 删除 `mod_manifest_read`、`mod_manifest_set`、`ManifestOut`、`summarize`、`table_len` 和 TS 的 `Manifest`。属性窗口改读 `ProjectProps`（`project_properties_read`），用 `props.dependencies.length` 等计算数量。
- 调用 `schemaToProperties(applicationForm, source, { category: () => "Mod" })` 渲染模组字段。字段说明从模式的 `hint` 取得，不再重复编写。
- 将未保存选项卡的保护逻辑迁到共用 `projectSource`（Yog-IDLE 的 `useRemoteSource` 包装器），两个窗口共同使用。

**预计省约 120 行 TS（`Properties.tsx:352-431` 和清单连接代码）以及约 130 行 Rust。**

### 决策（2026-10-13 按建议确定）

- **D3：** 属性工具窗口要保留可编辑的 `[mod]` 字段，还是只显示摘要，用类别上的 `edit`（…）按钮打开项目属性？VS 的属性窗口仅显示只读的项目标识。两种方案都共用一套模式；只读再省约 20 行。能力不减少：只读字段可通过一次点击进入项目属性，后者本就能编辑所有字段。

---

## 3. 手动镜像 Rust 类型及依赖字符串的 `invoke`

### 现状

- 33 个文件中有 97 个 `invoke` 调用点；其中 13 处位于两个手写包装对象内（`src/git/gitApi.ts:85-112`，25 个命令；`src/projectProperties/api.ts:74-87`，10 个命令）。其余代码直接调用 `invoke<T>("snake_name", { camelArgs })`（`PublishWindow.tsx:51,81,94,105`、`Properties.tsx:131,136,235,311`、`PublishPage.tsx:23`、`App.tsx:236,242`、`ProjectExplorer.tsx:37-41,98,233,242,252,253,292,309,316` 等）。
- TS 接口手动镜像 Rust 结构体，常见注释为 `/** project_properties::Dependency */`（`api.ts:4-44`），或在两处重复定义，例如 `PublishProfile` 位于 `PublishWindow.tsx:7-12` 和 `PublishPage.tsx:8-13`；同一事件分别使用 `{ stage: string }` 与 `GameStatusEvent`（`useModRunTargets.tsx:30`、`outputSource.tsx:74`、`useGameStatus.tsx:81`）。
- Rust 的 66 个 `#[derive(Serialize…)]` 和 66 个 `#[serde(rename_all = "camelCase")]` 所对应的 TS 类型，都没有对照检查。

### 提案：生成绑定（`tauri-specta` v2 + `specta`）

```rust
// src-tauri/src/lib.rs
let builder = tauri_specta::Builder::<tauri::Wry>::new()
    .commands(tauri_specta::collect_commands![git::git_status, git::git_stage, /* … same list as invoke_handler … */])
    .events(tauri_specta::collect_events![GameStatus, WorkflowExit, HotReload, DebugStopped /* … */]);
#[cfg(debug_assertions)]
builder.export(specta_typescript::Typescript::default(), "../src/bindings.ts").expect("bindings");
tauri::Builder::default().invoke_handler(builder.invoke_handler()) /* replaces generate_handler![…] */
```

给每个序列化类型添加 `#[derive(specta::Type)]`（在现有派生声明中增加一项）。

```ts
// generated src/bindings.ts (checked in)
export const commands = {
  gitStatus(root: string): Promise<Result<RepoStatus | null, string>>,
  projectDependencySet(projectRoot: string, mods: boolean, original: string | null, dependency: Dependency): Promise<Result<ProjectProps, string>>,
  …
};
export const events = { gameStatus: __makeEvents__<GameStatus>("game-status"), … };
```

然后：
- `gitApi.ts` 只保留纯辅助函数（`changeLetter`、`splitRepoPath` 等），从 161 行降到约 60 行。
- `projectProperties/api.ts` 从 87 行降到约 15 行（保留 `PLATFORMS`、`emptyDependency`）。
- 删除与 Rust 镜像的内联 `interface X`（146 个接口中的约 40 个）。
- Rust 命令或字段改名后，TS 编译直接报错，而不是运行时提示“找不到命令”。

采用 `Result` 解包模式（`specta` 的 “throw” 错误处理），调用点仍写作 `await commands.gitStatus(root)`，错误则传递给 `useResource`／`errorMessage`（第 5、10 项）。

**约省 350 行，更重要的是消除一类无声的接口分歧。**

### 决策（2026-10-13 按建议确定）

- **D4：** 是否为 `yog-idle-tauri` 增加 `tauri-specta`、`specta`、`specta-typescript` 依赖？零新增依赖的替代办法是维护 `commands.ts`，至少让所有 `invoke` 集中在一处（节省约 100 行，但无类型校验）。建议使用 tauri-specta。调试版程序在启动时重新生成绑定（也可用 `cargo test export_bindings`），提交 `src/bindings.ts`。
- **D5：** 是否把 8 个 `project_*_set/remove` 命令合并为 `project_edit(root, edit: ProjectEdit)`，使用带类型标签的枚举（`SetField | SetYogApi | SetDependency | RemoveDependency | SetRunTarget | …`）？可删去约 80 行相同的 Rust 命令外壳（`lib.rs:226-324`），并让表单 `set` 返回有类型的 `ProjectEdit`。建议采用，正好对应模式里的 `set → FieldWrite`。

---

## 4. 命令重复声明 2–4 次

### 现状

同一操作最多出现四次，快捷键字符串在各处复制，没有统一来源：

| 操作 | 菜单项 | 快捷键绑定 | 工具栏／面板 |
|---|---|---|---|
| 单步跳过 | `App.tsx:412` 的 `{ label: t("Step Over"), shortcut: "F10", disabled: !paused, … }` | `DebugSessionContext.tsx:35` 的 `useKeybinding("F10", …, { id: "debug.stepOver" })` | `DebugPanel.tsx:105` 的 `title={withShortcut("Step Over", "F10")}` |
| 全部保存 | `App.tsx` 的 FileMenu：`shortcut: "Ctrl+Shift+S"` | `EditorActions.tsx:145` | `EditorActions.tsx:193` 的 `withShortcut("Save All", "Ctrl+Shift+S")` |
| 在文件中查找 | `EditorActions.tsx:167` | `search/SearchHost.tsx:15` | — |
| Git 更改 | `git/GitMenu.tsx:48` 的 `"Ctrl+0 Ctrl+G"` | `git/GitHost.tsx:58` | — |
| 管理分支 | `git/GitMenu.tsx:55` | `git/GitHost.tsx:59` | `git/GitChangesWindow.tsx:165`（上下文菜单中第三次复制字符串） |
| 构建／清理 | `App.tsx:255-259` 通过 `runModCommand` | — | `ProjectExplorer.tsx:433-436` 又实现了一份 `runModCommand` |

共 58 次 `useKeybinding`、51 处 `shortcut: "…"` 字面字符串。Substrate 已有 `keybindingLabel(id)` 和用户覆盖配置（`keys.tsx:233-241`），但菜单不使用，因此**用户的改键不会反映到菜单**。同一概念还有三种条目结构：`MenuBarDropdownEntry`（`onClick`、`items`）、`ContextMenuItem`（`onSelect`、`submenu`）、`ToolbarItem`（`icon`、`onClick`）。

`ContentEditor.tsx:779-800` 注册了 20 个快捷键，每个都设置了 `{ when: editable }`，并仅为给 `registerDocumentCommands` 提供稳定闭包而保留 `commands` 引用。

### 拟议 API（Substrate 的 `ui/src/infra/commands/`）

```ts
export interface CommandDef<A extends unknown[] = []> {
  id: string;                         // "debug.stepOver"
  label: string;                      // English; menus/tooltips translate
  icon?: string;
  keys?: string | string[];           // default shortcut(s); user keymap overrides by id
  /** Evaluated on render of any menu/toolbar showing it, and on key press. */
  enabled?: (...args: A) => boolean;
  checked?: (...args: A) => boolean;
  /** Returning `false` from a key press declines it (the key goes on to the next handler), as
   *  `useKeybinding` allows today; `ctx.event` is the `KeyboardEvent` when a key fired it (capability rule). */
  run: (...args: [...A, ctx?: { event?: KeyboardEvent }]) => void | boolean | Promise<unknown>;
  /** Key press only fires while this holds (focus scoping). */
  when?: () => boolean;
}

/** Registers for the component's lifetime (closures read live — no refs needed). */
export function useCommands(defs: CommandDef[]): void;
export function registerCommand(def: CommandDef): () => void;
export function runCommand(id: string, ...args: unknown[]): void;
// `useKeybinding`/`registerKeybinding` stay as the low-level path for keys that aren't commands
// (e.g. editor-internal chords with no menu entry); a binding with an `id` is still user-rebindable.

/** One entry type for menu bar, context menu and toolbar. */
export type MenuEntry =
  | { command: string; args?: unknown[]; label?: string /* override */ }
  | { label: string; items: MenuEntry[]; disabled?: boolean }
  | { label: ReactNode; run: () => void; icon?: string; shortcut?: string; disabled?: boolean; checked?: boolean; destructive?: boolean }   // ad-hoc (recent files)
  | "separator";
// Capability rule: the ad-hoc entry keeps everything the four old shapes allow — a ReactNode label
// (ContextMenuItem), an icon (ToolbarItem), a display-only shortcut hint, submenus. Tree menus take
// `(node) => MenuEntry[]`, so per-node actions keep TreeMenuItem's `onSelect(node)`; Toolbar keeps `leading`.

// MenuBarItem, ContextMenu, Toolbar all take MenuEntry[]; shortcut text, enabled state,
// icon and tooltip ("Step Over (F10)") come from the registry.
```

### 改造后

```ts
// src/debugger/commands.ts
export function useDebugCommands() {
  const s = useDebugSessionContext();
  const paused = s.debugging && !!s.stopped && s.stopped.reason !== "exited";
  useCommands([
    { id: "debug.continue",  label: "Continue",       icon: "play",     keys: "F5",            enabled: () => paused, run: s.continue_ },
    { id: "debug.breakAll",  label: "Break All",      icon: "pause",    keys: "Ctrl+Alt+Break", enabled: () => s.debugging && !s.stopped, run: s.pause },
    { id: "debug.stepOver",  label: "Step Over",      icon: "stepOver", keys: "F10",           enabled: () => paused, run: () => s.step("over") },
    …
  ]);
}

// App.tsx
<MenuBarItem label="Debug" items={["debug.continue", "debug.breakAll", "separator", "debug.stepOver", "debug.stepInto", "debug.stepOut", "separator", "debug.restart", "debug.stop"].map(cmd)} />
// DebugPanel.tsx
<Toolbar sections={[["debug.continue", "debug.breakAll", "debug.stepOver", "debug.stepInto", "debug.stepOut"].map(cmd)]} />
```

`EditMenu`、`editorToolbarSections`、`EditorKeybindings`（`EditorActions.tsx:142-204`，约 60 行）合并成一个 `useCommands` 列表和两组 ID。`DebugMenu`、`DebugPanel` 按钮和 `DebugSessionContext` 绑定也归为同一列表。

**约省 250 行；菜单显示用户实际使用的快捷键；“Ctrl+0 Ctrl+R”只定义一次。**

### 决策（2026-10-13 按建议确定）

- **D6：** 是否将 `MenuBarDropdownEntry`、`ContextMenuItem`、`ToolbarItem`、`TreeMenuItem` 合并为 `MenuEntry`（Substrate 的破坏性变更，所有用例在同一提交迁移）？建议采用，与不保留向后兼容层的原则一致。

---

## 5. 异步加载、错误和取消的样板代码

### 现状（约 20 处）

`src/git/DiffDocument.tsx:21-41`

```tsx
const [texts, setTexts] = useState<DiffTexts | null>(null);
const [error, setError] = useState<string | null>(null);
useEffect(() => {
  if (!root) return;
  let cancelled = false;
  gitApi.diffTexts(root, request.left, request.right)
    .then((next) => { if (cancelled) return; setError(null); setTexts(…); })
    .catch((err) => !cancelled && setError(t(String(err))));
  return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [root, revision, request]);
```

同样的写法还出现在 `GitSettings.tsx:9-18`、`GitRepositoryWindow.tsx:40-62`、`ProjectPropertiesWindow.tsx:47-59`、`PublishPage.tsx:17-24`、`DebugPage.tsx:114-123`、`PublishWindow.tsx:36-59`、`Properties.tsx:114-150`、`useModRunTargets.tsx:15-20`、`RunToolbar.tsx:~40`、`ScreenDesigner.tsx:297,457`、`YresEditor.tsx`、`VariableWindows.tsx`。使用防抖并通过 `seq` 引用手动实现“仅采纳最新请求”的变体位于 `DependenciesPage.tsx:192-221`（CrateSearch）和 `search/CodeSearch.tsx:66-110`。

共 10 个 `let cancelled = false`、14 个 `useState<string | null>(null)` 错误状态、27 处 `eslint-disable-next-line react-hooks/exhaustive-deps`。

### 拟议 API（Substrate 的 `ui/src/infra/hooks/useResource.ts`）

```ts
export interface Resource<T> {
  data: T | undefined;           // last good value (kept while reloading — no flash)
  error: string | null;          // errorMessage(err), translated
  loading: boolean;
  reload(): void;
  /** Optimistic/local replace (e.g. a write returned the new state). */
  set(next: T | ((prev: T | undefined) => T)): void;
}

/** Runs `load` when `deps` change (skipped while `load` is null), drops stale responses, keeps the previous data. */
export function useResource<T>(load: (() => Promise<T>) | null, deps: readonly unknown[], opts?: { debounceMs?: number; keepPrevious?: boolean }): Resource<T>;

/** For actions: `run` wraps a promise with busy + error state; errors also go to reportError unless `silent`. */
export function useAction<A extends unknown[], R>(fn: (...args: A) => Promise<R>, opts?: { what?: Msg; silent?: boolean }): { run: (...args: A) => Promise<R | undefined>; busy: boolean; error: string | null };
```

### 改造后

```tsx
const diff = useResource(root ? () => commands.gitDiffTexts(root, request.left, request.right) : null, [root, revision, request]);
```


```tsx
// CrateSearch: 30 lines of seq/timer/busy → 1
const hits = useResource(query.trim() ? () => commands.cratesSearch(query.trim(), mods) : null, [query, mods], { debounceMs: 350 });
```

**约省 200 行。依赖显式声明后，可移除 27 处对 `exhaustive-deps` 的禁用中的大多数。**

---

## 6. 14 个手写模块存储

### 现状

同样的 10–15 行（`let state`、订阅者的 `Set`、`notify`、`useSyncExternalStore(subscribe, () => state)`）出现在 `outputSource.tsx:32`、`search/findStore.ts:70`、`search/searchUi.ts:25`、`designer/components.ts:60`、`designer/activeDesigner.ts:21`、`designer/imageSources.ts:20`、`environment/environmentStore.ts:107`、`git/BranchPicker.tsx:13`、`git/gitStore.ts:35`、`git/gitDocuments.tsx:34`、`lang/designResources.ts:31`。同样还有纯监听的总线：`fileOpenBus.tsx:23`、`projectProperties/bus.ts:10`、`git/gitStore.ts:342`（`openGitSettings`）。Substrate 的 `Dialog.tsx:51-58`、`Notifications` 和 `outputBuffer` 中也有相同实现。

### 拟议 API（Substrate 的 `ui/src/infra/state/store.ts`）

```ts
export interface Store<S> {
  get(): S;
  set(patch: Partial<S> | ((s: S) => S)): void;
  subscribe(listener: () => void): () => void;
  /** Hook; `select` + `equal` avoid re-renders for unrelated changes. */
  use<R = S>(select?: (s: S) => R, equal?: (a: R, b: R) => boolean): R;
}
export function createStore<S>(initial: S): Store<S>;

/** A fire-and-forget channel (the "bus" files). */
export interface Signal<P> { emit(payload: P): void; on(listener: (payload: P) => void): () => void; useOn(listener: (payload: P) => void): void; }
export function createSignal<P = void>(): Signal<P>;
```

### 改造后

```ts
// src/search/searchUi.ts: 30 lines of plumbing → 3
const ui = createStore<SearchUiState>({ find: null, codeSearch: null, codeSearchPopup: false });
export const useSearchUi = () => ui.use();
export const openCodeSearch = () => ui.set({ codeSearch: { seq: ++seq } });
```

第 9 项会彻底删除 `projectProperties/bus.ts`（21 行）以及 `openGitSettings`／`onOpenGitSettings`。

**约省 130 行。**

---

## 7. 各编辑器重复实现 PropertyGrid 描述符构造器

### 现状

- `editors/ContentEditor.tsx:840-910` 定义 `num`、`text`、`choice`、`flag`、`vec` 和 `prune`。五个耗费约十行的构造器分别重复 `id, name, category, readOnly: ro`。使用时每一行又手写读写透镜，例如 `num("hardness", t("Hardness"), c, b.hardness, (v) => setB((x) => void (x.hardness = v)), { min: -1 })`（`:946-976`，方块约 30 项，物品也类似）。
- `panels/Properties.tsx:354-361` 定义了自己的 `text()`；每一项只读属性又写为七行的对象字面量（`:190-222`、`:261-348`）。
- `designer/properties.ts:12-115` 的声明式 `AttrSpec[]` 表更简洁，但其 `AttrKind → PropertyDescriptor` 转换是私有的。

### 拟议 API（Substrate 的 `ui/src/widgets/PropertyGrid/props.ts`）

```ts
/** A getter/setter pair into a draft — set(undefined) removes the key; empty parents are pruned. */
export interface Lens<D, T> { get(doc: D): T | undefined; set(draft: D, value: T | undefined): void }
export function lens<D>(path: string): Lens<D, unknown>;          // "block.hardness"

export interface PropContext<D> { doc: D; update(edit: (draft: D) => void): void; readOnly?: boolean; category: string }

export const prop: {
  text<D>(id: string, name: string, at: Lens<D, string> | string, o?: Partial<PropertyDescriptor>): (ctx: PropContext<D>) => PropertyDescriptor;
  number<D>(id: string, name: string, at: Lens<D, number> | string, o?: { min?: number; max?: number; int?: boolean } & Partial<PropertyDescriptor>): …;
  choice<D>(id: string, name: string, at: …, options: readonly string[], o?: …): …;
  flag<D>(id: string, name: string, at: …, defaultValue: boolean, o?: …): …;
  vector<D>(id: string, name: string, at: …, n: number, o?: { min?: number; max?: number; optional?: boolean }): …;
  readonly(id: string, name: string, value: PropertyValue | null, o?: Partial<PropertyDescriptor>): PropertyDescriptor;
};

export function buildProps<D>(ctx: Omit<PropContext<D>, "category">, groups: Record<string /* category, English */, Array<(ctx: PropContext<D>) => PropertyDescriptor>>): PropertyDescriptor[];
```

### 改造后

```ts
const props = buildProps({ doc: file, update, readOnly }, {
  General: [prop.text("id", "Id", "id", { description: "The registry id — …" }), prop.text("name", "Name", "name", { suggestions: choices.strings }), …],
  Block: [
    prop.number("hardness", "Hardness", "block.hardness", { min: -1, description: "Mining time factor (stone 1.5, -1 unbreakable)." }),
    prop.number("resistance", "Blast Resistance", "block.resistance", { min: 0 }),
    prop.choice("sound", "Sound", "block.sound", SOUNDS),
    prop.number("light", "Light Level", "block.light", { min: 0, max: 15, int: true }),
    prop.flag("collision", "Collision", "block.collision", true),
    …
  ],
});
```

名称、分类和说明采用英文，由已调用 `useT` 的 `PropertyGrid` 翻译，该调整可删除描述符代码中约 100 处 `t(...)` 包装。

**约省 150 行**（ContentEditor 约 90、Properties 约 40、设计器约 20）。

### 决策（2026-10-13 按建议确定）

- **D7：** 是否由 `PropertyGrid` 翻译 `name`、`category`、`description`，并允许模组提供的属性名称使用 `raw: true` 跳过翻译，类似已有的 `AttrSpec.raw`？建议采用，与模式表单的 `Msg` 行为一致。

---

## 8. Rust 命令外壳（src-tauri）

### 现状

`lib.rs` 有 45 份如下代码，`git.rs` 有 21 份：

```rust
let root = PathBuf::from(project_root);
validate_within_roots(&state, &root)?;
```

`lib.rs` 有 17 处如下调用：

```rust
tauri::async_runtime::spawn_blocking(move || …).await.map_err(|e| e.to_string())?
```

与此同时，`git.rs:192-198` 已有私有 `blocking()` 辅助函数。`invoke_handler` 列表（`lib.rs:1500-1605`）又手工列出了一遍所有命令。

### 提案

```rust
/// A path argument already checked to be inside an open project root.
pub struct Scoped(pub PathBuf);

impl<'de, R: tauri::Runtime> tauri::ipc::CommandArg<'de, R> for Scoped {
    fn from_command(item: tauri::ipc::CommandItem<'de, R>) -> Result<Self, tauri::ipc::InvokeError> {
        let state = item.message.webview().state::<AppState>();
        let raw = String::deserialize(item)?;            // the named argument
        let path = PathBuf::from(raw);
        validate_within_roots(&state, &path).map_err(tauri::ipc::InvokeError::from)?;
        Ok(Scoped(path))
    }
}

pub async fn blocking<T: Send + 'static>(work: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String>;
```


```rust
#[tauri::command]
fn project_run_target_remove(project_root: Scoped, id: String) -> Result<ProjectProps, String> {
    project_properties::remove_run_target(&project_root.0, &id)
}
```

（`specta` 需要将 `impl specta::Type for Scoped` 实现为 `String`，约三行。）

D5 将八个 `project_*` 命令合并为一个；D4 让处理器列表由 `collect_commands!` 生成，两份列表合为一份。

**约省 180 行 Rust**（每条命令约两行乘以 66，阻塞调用 17×3，项目命令约 80，扣除新增约 40 行）。

### 决策（2026-10-13 按建议确定）

- **D8：** `Scoped`／项目目录访问限制应放在哪里？`substrate-platform` 当前不依赖 Tauri。方案 (a) 保存在 Yog-IDLE，最简单；方案 (b) 在 `substrate-platform` 添加可选 `tauri` 功能，包含 `ProjectRoots` 状态和 `Scoped`，供其他 IDE 共用。建议先选 (a)，出现第二个 Substrate 应用再选 (b)。

---

## 9. 打开窗口的连接代码

### 现状

`App.tsx:585-650` 管理与窗口有关的五个 `useState`（`settingsOpen`、`settingsSection`、`publishOpen`、`installerOpen`、`propertiesPage`），还用两个副作用订阅事件总线（`onOpenGitSettings`、`onOpenProjectProperties`）。`onOpenSettings`、`onOpenInstaller`、`onOpenPublish` 从 `Shell → ShellChrome → Menu → BuildMenu → ModBuildMenu` 逐层传递，也传入 `ProjectPropertiesWindow → PublishPage`，共 33 处这些属性。`EnvironmentSettingsPage` 仅为给按钮绑定操作而接收 `onOpenInstaller`。

### 拟议 API（Substrate，基于 `createStore`，类似 `DialogHost`）

```ts
export interface WindowDef<P = void> { id: string; render: (props: P, close: () => void) => ReactNode; /** One instance; reopening re-focuses/re-keys. */ single?: boolean }
export function defineWindow<P = void>(def: WindowDef<P>): { open(props: P): void; close(): void; useIsOpen(): boolean };
export function WindowHost(): JSX.Element;   // mounted by PlatformShell next to DialogHost
```


```ts
// src/windows.ts (Yog-IDLE)
export const optionsWindow   = defineWindow<{ section?: string }>({ id: "options", single: true, render: (p, close) => <SettingsWindow sections={useSettingsSections()} initialSectionId={p.section} onClose={close} /> });
export const publishWindow   = defineWindow<{ root: string }>({ id: "publish", single: true, render: (p, close) => <PublishWindow projectRoot={p.root} onClose={close} /> });
export const installerWindow = defineWindow({ id: "installer", single: true, render: (_, close) => <EnvironmentWindow onClose={close} /> });
export const projectPropertiesWindow = defineWindow<{ root: string; name: string; page?: ProjectPropertiesPage }>({ … });
```

任意位置都可以调用 `publishWindow.open({ root })`。实现第 4 项后也可调用 `runCommand("build.publish")`。

**约省 120 行**（`bus.ts`、gitStore 的设置通道、App 的状态和副作用，以及所有逐层传递的属性）。

---

## 10. 错误文本和报告

### 现状：五种写法

- `String(err)`（52 次），以及 `err instanceof Error ? err.message : String(err)`（Form.tsx、PropertyGrid.tsx、`api.ts:57`、`ScreenDesigner.tsx:1026`）。
- 有些位置翻译后端消息：`errorText(err)`（`projectProperties/api.ts:56-59`）、`t(String(err))`（`GitSettings.tsx:16`、`GitRepositoryWindow.tsx:55`、`DiffDocument.tsx:35`）。`Properties.tsx:138,143` 与 `PublishWindow.tsx:45` 则没有翻译。
- 有 23 处 `reportError(t("X failed: {error}", { …, error: String(err) }))`；`PublishWindow.tsx:44-48` 和 `ProjectExplorer.tsx:66-69` 拼接未翻译的 `` `${what}: ${err}` ``。

### 拟议 API（Substrate）

```ts
/** A display string for anything thrown/rejected — Error.message, a string (a Tauri command's Err), or JSON; backend English is passed through `t`. */
export function errorMessage(err: unknown): string;

/** Output's General source + an error notification. `what` is the English context ("Failed to save {path}"). */
export function reportError(what: Msg, err?: unknown): void;

/** `promise.catch(err => reportError(what, err))`, returning undefined on failure. */
export function attempt<T>(promise: Promise<T>, what: Msg): Promise<T | undefined>;
```

移除 Yog-IDLE 的 `reportError.tsx`（Output 事件名称改为 Substrate 对 `OutputPanel` 的 “ide” 数据源的配置项）。翻译条目也可以合并：原本每个 `"… failed: {error}"` 都是单独的键，使用 `reportError(what, err)` 后统一追加 `": {error}"` 后缀。

**约省 60 行，统一规则：始终翻译后端消息。**

### 决策（2026-10-13 按建议确定）

- **D9：** 后端错误当前是英文字符串，界面按完整字符串匹配翻译（`t(String(err))`）。是保留这种形式，还是让 Rust 返回 `{ code, params }` 并按错误码翻译？建议暂时保留完整匹配：当前有效，`ru.ts` 已约有 1,385 个键；但翻译只从 `errorMessage` 进入。

---

## 11. Tauri 事件订阅

### 现状

`useGameStatus.tsx:59-139`、`outputSource.tsx:72-89`、`App.tsx:221-228`、`useModRunTargets.tsx:28-35`、`environmentStore.ts:252-275`、`useDebugSession.tsx:79-126`（5 个单独命名的 `unlistenX` Promise 和 5 处 `.then(f => f())`），以及 `useHotReload.tsx:17-19`。事件名称是普通字符串，各监听器又分别声明事件数据类型。

### 拟议 API（Substrate）

```ts
/** Subscribes for the component's lifetime; handlers read live (no deps). */
export function useEvents(handlers: Record<string, (payload: any) => void>): void;
/** Typed variant over tauri-specta's generated `events` (D4). */
export function useEvent<T>(event: { listen(cb: (e: { payload: T }) => void): Promise<() => void> }, handler: (payload: T) => void): void;
```


```ts
useEvents({
  "workflow-start": () => setActive((n) => n + 1),
  "workflow-exit": (p: WorkflowExitEvent | null) => p && setActive((n) => Math.max(0, n - 1)),
});
```

**约省 60 行。**

---

## 12. 国际化周边代码

国际化核心无需改：使用英文键、`t`／`pt`／`tn`，938 条不同的 `t("…")` 字面量中只有 5 条未出现在 `ru.ts`。重复的是周边代码：

- 手工维护“选项”搜索词数组：`gitSettingsKeywords`（`GitSettings.tsx:77`）、`environmentSettingsKeywords`（`EnvironmentSettings.tsx:51-61`）、Substrate 的 `editorSettingsKeywords`、`appearanceSettingsKeywords`、`internationalSettingsKeywords`。改用 `schemaKeywords(schema)` 并删除数组（第 1 项）。非标签词汇（`user.name`、“Java”、“CARGO_HOME”）移入模式的 `keywords`，原本可搜到的内容不得消失。
- 多张表使用英文并在渲染时调用 `t`（`PublishWindow.tsx:14-18` 的 `MODES`、`App.tsx:136-143` 的 `EMPTY_LABELS`、`gitApi.ts:136-155` 的 `changeKindLabel`、`Properties.tsx:42-62` 的 `LANGUAGES`）。采用 `Msg` 约定（数据中统一使用英文，显示边界再用 `t`）后保留这些表，但不必逐处加注释。菜单及工具栏标签移到命令定义（第 4 项）。
- 11 处仅为重新渲染而调用的 `useLocale()`，另有关闭 ESLint 规则的 `useMemo(…, [locale])`（`App.tsx:572-573,592-593`、`ProjectPropertiesWindow.tsx:88-89`）。小部件自行翻译英文标签后可删除。
- 添加不需要构建、可直接用 Node 运行的小脚本 `scripts/i18n-check.mjs`，列出 `ru.ts` 缺失的 `t("…")` 和 `Msg` 字面量及未使用的键。此脚本不减少代码，但取代手动核对俄语译文的工作。

**约省 40 行。**

---

## 无需改动的设计

- `designer/properties.ts` 的 `AttrSpec[]` 表和 `NewItemDialog` 的 `ITEM_TEMPLATES` 已是声明式，只需从第 7 项获益。
- 后端“写入后重新读取并返回”的契约（`project_properties::edit`）让 `useRemoteSource` 易于实现。
- 保留 `CommitTextField`／`StringListField` 的行为；模式渲染器仅是其上的薄层。
- 保留 `useStoredState`、`StateStore` 及 `keys.tsx`（多键序列、独立于键盘布局、支持用户覆盖）。

---

## 分阶段计划

每阶段在每个仓库提交一次，迁移所有用例并删除旧代码。先提交 Substrate，再让 Yog-IDLE 通过本地路径依赖跟进。

**阶段 1：Substrate 基础组件，不改变界面。**
实现 `createStore`／`createSignal`、`useResource`／`useAction`、`errorMessage`／`reportError`／`attempt`、`useEvents`，并迁移 Substrate 的 Dialog 队列、Notifications 和 outputBuffer。Yog-IDLE 迁移 14 个存储／总线（第 6 项）、约 20 个加载点（第 5 项）、错误报告（第 10 项）和事件订阅（第 11 项）；删除 `reportError.tsx` 和 `requestOpenFile` 别名。
*约 −450 行。*

**阶段 2：类型化后端（Yog-IDLE，Rust + TS）。** 依赖 D4、D5、D8。
派生 `specta` 类型、添加 `tauri-specta` builder、生成 `src/bindings.ts`。加入 `Scoped` 提取器和共享 `blocking()`；以 `project_edit` 取代 8 个项目命令，删除 `mod_manifest_*`。所有 `invoke` 改为 `commands.*`；删除 `gitApi` 包装、`projectProperties/api.ts` 类型及重复接口。
*TS + Rust 约 −600 行。*

**阶段 3：Substrate 表单模式（`Form/schema.ts`、`RecordList`）及 Yog 模式。** 依赖 D1、D2。
先迁移 Substrate 的编辑器、外观、国际设置，再迁移 Git 设置、环境、五个项目属性页以及用缓冲模式的 PublishWindow。删除 `*Keywords` 数组。
*约 −700 行。*

**阶段 4：属性。** 依赖 D3、D7。
加入 `prop.*` 构造器、`buildProps`、`schemaToProperties`，迁移 ContentEditor、属性工具窗口（改用 `applicationForm`）及设计器。
*约 −270 行。*

**阶段 5：命令和窗口。** 依赖 D6。
加入命令注册表和统一的 `MenuEntry`，迁移菜单、工具栏、DebugPanel、上下文菜单（项目资源管理器、Git 更改、输出），以及 ContentEditor／ScreenDesigner 的快捷键；加入 `defineWindow`／`WindowHost`，移除逐级传递的 `onOpen*`、`projectProperties/bus.ts` 及 `openGitSettings` 通道。
*约 −370 行。*

阶段 1 和 2 缩小之后的变更规模（表单和命令从起步便可使用 `useResource` 和 `commands.*`）。阶段 3 直接简化面向用户的表单。阶段 5 触及的文件最多，其他部分精简后更易进行。

每阶段验证（允许构建时）：为两个包运行 `tsc`，在 `src-tauri` 运行现有 `cargo test`（project_properties 和 environment 已有测试），再手动检查选项、项目属性、属性窗口、发布、菜单和快捷键（阶段 5 后确认用户改键显示在菜单中）。

---

## 决策汇总

| ID | 问题 | 建议 |
|---|---|---|
| D1 | 保留与 Rust `check_field` 重复的 TS 验证器，还是提交时只由后端拒绝？ | `yog.toml` 字段只由后端验证 |
| D2 | 所有页面即时提交，还是为选项提供“应用／确定”？ | 页面即时提交，对话框用缓冲 |
| D3 | 属性工具窗口中的 `[mod]` 行可编辑，还是只读并用“…”进入项目属性？ | 两者均可；只读更接近 VS |
| D4 | 添加 `tauri-specta`／`specta`，并提交生成的 `bindings.ts`？ | 是 |
| D5 | 将 8 个 `project_*` 命令合并成 `project_edit(ProjectEdit)`？ | 是 |
| D6 | 菜单栏、上下文菜单、工具栏和树菜单使用同一 `MenuEntry` 类型（破坏性变更）？ | 是 |
| D7 | 由 `PropertyGrid` 翻译名称、分类和说明？ | 是 |
| D8 | `Scoped` 路径提取器放到 Yog-IDLE 还是 `substrate-platform` 的 `tauri` 功能？ | 暂放 Yog-IDLE |
| D9 | 后端错误继续使用完整字符串匹配，还是改用错误码？ | 保留并集中处理 |
