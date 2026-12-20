# Сокращение шаблонного кода IDE

Статус: историческое предложение, на момент составления не реализованное. Документ описывает проект изменений, а не возможности текущей версии. Область работы: интерфейс Yog-IDLE (`src/`), серверная часть Tauri (`src-tauri/src/`) и необходимые универсальные средства Substrate-Platform (`ui/` и крейт `substrate-platform`).

Основные правила:

- **Substrate остаётся универсальным.** Механизмы форм и схем, реестр команд, хранилища, асинхронные хуки, обработка ошибок и управление окнами относятся к Substrate. Всё, что знает о `yog.toml`, модах, целях запуска, ключах Git или `.yres`, остаётся в Yog-IDLE.
- **Без обратной совместимости.** При переносе страницы, меню или API старый код удаляется в том же изменении. Не нужны прослойки и псевдонимы, включая `requestOpenFile = openFile`.
- **Поведение сохраняется.** Подтверждение по Enter или при потере фокуса, повторное чтение с возвратом нового состояния в бэкенде, сохранение отклонённого значения в поле вместе с сообщением и подписи в стиле Visual Studio остаются. Меняется только реализация.

Номера строк соответствуют коммиту Yog-IDLE `afed408`. Строки посчитаны через `wc -l`. Оценка экономии приведена за вычетом нового общего кода и намеренно округлена вниз.

---

## Сводка по приоритету

| № | Что найдено | Где встречается | Экономия строк | Где исправить |
|---|---|---|---|---|
| 1 | Ручные формы: `FormField`, `CommitTextField`, `validate`, `onCommit` и `.trim()` для каждого поля | 9 страниц, около 70 полей | **650–750** | `SchemaForm` в Substrate и схемы Yog |
| 2 | Поля `[mod]` из `yog.toml` определены дважды: в окне «Свойства» и на странице «Приложение». Бэкенды также разные: `mod_manifest_*` и `project_properties_*` | 2 интерфейса, 2 пути Rust | **250** (TS 120 + Rust 130) | Одна схема для формы и `PropertyGrid` |
| 3 | Ручные TS-копии структур Rust и обёртки `invoke("name", {...})`, основанные на строках | 97 вызовов, около 40 зеркальных интерфейсов, 66 структур с `Serialize` | **350** и проверка при компиляции | Привязки, генерируемые `tauri-specta` |
| 4 | Команды объявляются 2–4 раза: в меню, панели инструментов, сочетании клавиш и кнопке панели. Строки сочетаний повторяются | 58 `useKeybinding`, 51 литерал `shortcut:`, 3 структуры пунктов | **250** и единый источник сочетаний | Реестр команд Substrate |
| 5 | Загрузка, ошибки и отмена: два `useState(null)`, `useEffect`, флаг `cancelled`, `.catch(setError)`, отключение правила ESLint | Около 20 мест: 10 `cancelled`, 14 состояний ошибки, 27 отключений `exhaustive-deps` | **200** | `useResource` и `useLatest` в Substrate |
| 6 | Модульные хранилища и шины реализованы заново: `let state; const subscribers = new Set(); notify; useSyncExternalStore(...)` | 14 копий | **130** | `createStore` и `createSignal` в Substrate |
| 7 | Каждый редактор определяет свои построители дескрипторов: `num/text/choice/flag/vec` в ContentEditor, `text()` в Properties, отображение `AttrKind` в дизайнере | 3 семейства | **150** | Построители `prop.*` и линзы в Substrate |
| 8 | Обвязка команд Rust: `PathBuf::from`, `validate_within_roots`, `spawn_blocking(...).await.map_err(...)?` | 45 + 17 мест | **180** (Rust) | Экстрактор `Scoped<PathBuf>` и `blocking()` |
| 9 | Открытие окон по-разному: по `useState` на окно в `App`, шины из наборов слушателей, прокидывание колбэков через `Shell → ShellChrome → Menu` | 5 окон, 2 шины, 33 употребления прокидываемых props | **120** | `defineWindow` и `WindowHost` в Substrate |
| 10 | Пять разных способов подготовить сообщение и вывести ошибку | 23 `reportError(t("…: {error}", {error: String(err)}))`, 52 `String(err)` | **60** и единообразие | `errorMessage` и `reportError(what, err)` в Substrate |
| 11 | Подписки Tauri: `const unlistens = [listen(...)]; return () => unlistens.forEach(p => p.then(f => f()))` | 31 вызов `listen` в 7 файлах | **60** | `useEvents` в Substrate с типами из пункта 3 |
| 12 | Обвязка локализации: ручные массивы `*Keywords`, таблицы с переводом только при выводе через `t`, точное строковое сопоставление ошибок бэкенда | 5 массивов ключевых слов, около 10 таблиц | **40** | Данные схем и команд из пунктов 1 и 4 |

**Итого около 2 400–2 600 строк** из примерно 21,7 тыс. TS и 15,2 тыс. Rust. Важнее то, что новая настройка займёт одну строку схемы вместо примерно восьми строк JSX, ключевого слова, двух валидаторов (Rust и TS) и повторного перевода.

---

## 1. От ручных страниц к формам на основе схем

### Исходное состояние

В каждом поле страниц настроек и свойств повторяется по 5–9 строк:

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

В `src/git/GitSettings.tsx:42-50` та же конструкция повторяется три раза подряд, каждый раз со своим `disabled={!config.version}` и `.trim()`:

```tsx
<FormField label={t("User name")} hint={t("Recorded as the author of your commits.")}>
  <CommitTextField value={values["user.name"] ?? ""} onCommit={(v) => save("user.name", v.trim())} disabled={!config.version} />
</FormField>
<FormField label={t("Email")}>
  <CommitTextField value={values["user.email"] ?? ""} onCommit={(v) => save("user.email", v.trim())} disabled={!config.version} />
</FormField>
```

Валидатор обычного значения обёрнут локально **пять раз**: `ApplicationPages.tsx:18-21` и `:118-121`, `DebugPage.tsx:163-166`, `DependenciesPage.tsx:154-157`, `PublishPage.tsx:38-41`:

```tsx
const plain = (v: string) => {
  const error = checkPlain(v);
  return error ? t(error) : null;
};
```

`RunTargetEditor` (`DebugPage.tsx:160-231`) и `DependencyEditor` (`DependenciesPage.tsx:152-187`) редактируют одну запись списка; каждое поле повторяет `onCommit={(x) => onChange({ ...target, x: x.trim() })}`.

У каждой страницы своя логика загрузки, ошибки и состояния ожидания (`GitSettings.tsx:8-32`, `ProjectPropertiesWindow.tsx:47-73`, `PublishPage.tsx:17-24`). Страницы в «Параметрах» поддерживают отдельные поисковые списки, дублирующие подписи (`GitSettings.tsx:77`, `EnvironmentSettings.tsx:51-61`, `EditorSettings.tsx:9-17` в Substrate).

Собственные страницы Substrate не используют даже виджеты Form: в `EditorSettings.tsx` отдельный `NumberSetting` (строки 24–42) и непосредственно `<Label>/<TextField>/<input type=checkbox>`.

| Файл | Строки | Поля |
|---|---|---|
| `src/git/GitSettings.tsx` | 77 | 5 |
| `src/projectProperties/ApplicationPages.tsx` | 142 | 9 и список платформ с флажками |
| `src/projectProperties/DebugPage.tsx` | 231 | 8 на цель и список с деталями |
| `src/projectProperties/DependenciesPage.tsx` | 249 | 7 на зависимость и 2 раздела со списками |
| `src/projectProperties/PublishPage.tsx` | 67 | 1 поле и список только для чтения |
| `src/projectProperties/ProjectPropertiesWindow.tsx` | 110 | Контейнер |
| `src/environment/EnvironmentSettings.tsx` | 224 | 7 и строки для отдельных JDK |
| `src/panels/PublishWindow.tsx` | 194 | Форма с черновиком, 3 поля |
| `pages/*Settings.tsx` в Substrate | 245 | Около 10 |
| **Итого** | **Около 1 540** | |

### Предлагаемый API (Substrate, `ui/src/widgets/Form/schema.ts`)

Отрисовка по-прежнему использует `FormPage`, `FormSection`, `FormField` и `CommitTextField`. Схема убирает только ручные связи каждого поля.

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

Построители полей из того же модуля дают краткую запись: одно поле схемы на строку.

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

Источники данных (Substrate):

```ts
/** A value in the app's StateStore (state.json), defaults merged in; `onChange` sees every write (e.g. push to the backend). */
export function useStoredSource<V extends object>(key: string, defaults: V, opts?: { onChange?: (next: V) => void | Promise<void> }): FormSource<V>;

/** Load once (re-load on `deps`), commit through `write`, which resolves the new full value (the "re-read and return" pattern yog.toml uses). */
export function useRemoteSource<V>(load: () => Promise<V>, write: (patch: Partial<V> | FieldWrite, field: FieldSpec<V>) => Promise<V | void>, deps: unknown[], opts?: { after?: (next: V) => void }): FormSource<V>;
```

### После переноса: настройки Git (Yog-IDLE)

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

### После переноса: страница «Приложение» (Yog-IDLE)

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

Вместо примерно 65 строк JSX в `ApplicationPage` останется около 25 строк схемы. `RunTargetEditor` и `DependencyEditor` станут `FormSchema<RunTarget>` и `FormSchema<Dependency>` соответственно, отрисованными общим разделом списка записей. Пять обёрток `plain` уйдут: сообщения `Validator` английские, перевод выполняет отрисовщик один раз.

### Универсальный раздел со списком записей (Substrate)

`DebugPage` (цели слева, редактор справа) и `DependenciesPage` (строки с ⚙/🗑 и редактированием на месте) представляют один и тот же случай: список записей с ключами, редактирование каждой по схеме, добавление и удаление с подтверждением.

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

### Режим с черновиком: PublishWindow

В `PublishWindow.tsx:36-89` пять `useState` (`name`, `mode`, `dryRun`, `editingId`, `error`); `resetForm()` и `editProfile()` копируют поля вручную. С `useBufferedForm(publishProfileSchema, empty)` это заменяется на `form.reset(profile)` и `form.submit(save)`, а список переключателей задаётся через `f.select(..., { variant: "radio" })`. Экономия около 60 строк. Собственное оформление окна сохраняется.

### Оценка

Примерно 1 540 строк превращаются примерно в 600 строк (около 350 строк схем и 150 строк `RecordList`; в чистой оценке учтены также около 200 новых строк отрисовщика в Substrate). **Чистая экономия около 650–750 строк**. Собственные страницы настроек Substrate перейдут на тот же механизм.

### Вопросы для решения

- **D1. Оставить клиентские валидаторы или полагаться на бэкенд?** Rust уже проверяет каждую запись в `yog.toml` и возвращает те же английские сообщения (`check_field` в `properties.rs:201-220` и `ApplicationPages.tsx:29-46`). Вариант A: сохранить оба места проверки, отражать Rust в схеме и показывать ошибки при вводе. Вариант B: удалить TS-проверки полей, проверяемых бэкендом. Неверное значение отклоняется по Enter или при потере фокуса, а сообщение бэкенда уже умеет показывать `CommitTextField`. Уйдёт ещё около 60 строк, а правила не разойдутся. Рекомендация: **B** для `yog.toml`; TS-валидаторы оставить там, где нет серверной проверки (диалоги и конфигурация Git).
- **D2. Кнопка «Применить» или немедленное сохранение?** Сейчас каждое поле сохраняется отдельно; так же работают новые страницы свойств в VS 2022. Предлагается сохранить немедленное применение на страницах свойств и параметров. Черновики нужны только диалогам (публикация, новый элемент). «Применить / ОК / Отмена» в окне параметров возможны при наличии черновика, но это уже изменение UX.

---

## 2. Одна схема `yog.toml`, два интерфейса и два бэкенда

### Исходное состояние

Окно «Свойства» повторно объявляет поля `[mod]` через свой построитель, со своими описаниями, **без проверки на клиенте**, и вызывает другую пару команд бэкенда:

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

В `src/panels/Properties.tsx:235` вызывается `invoke<Manifest>("mod_manifest_set", …)`, а на странице «Приложение» используется `project_properties_set_field` (`src-tauri/src/lib.rs:205-222` и `:237-247`). Rust держит `ManifestOut`, `summarize` и `table_len` (`properties.rs:96-200`) только для этого окна. При этом `project_properties::set_field` уже вызывает тот же `set_manifest_field` и перечитывает результат.

Окно «Свойства» также имеет свой TS-интерфейс `Manifest` (`Properties.tsx:22-31`) и отдельное объединение `ManifestField`. Оно не записывает данные, пока во вкладке `yog.toml` есть несохранённые изменения (`:231-234`); в «Свойствах проекта» такой проверки нет.

### Предложение

- Удалить `mod_manifest_read`, `mod_manifest_set`, `ManifestOut`, `summarize`, `table_len` и TS-интерфейс `Manifest`. Окно «Свойства» читает `ProjectProps` (`project_properties_read`), а нужные счётчики берёт из `props.dependencies.length` и аналогичных полей.
- Рисовать строки модов через `schemaToProperties(applicationForm, source, { category: () => "Mod" })`. Для описания использовать `hint` из схемы: один текст на поле вместо двух.
- Перенести защиту несохранённой вкладки в общий `projectSource` (обёртку `useRemoteSource` в Yog-IDLE), чтобы она работала в обоих окнах.

**Экономия около 120 строк TS (`Properties.tsx:352-431` и обвязка манифеста) и 130 строк Rust.**

### Решение (13 октября 2026 года, согласно рекомендации)

- **D3.** Должны ли поля `[mod]` в окне «Свойства» оставаться редактируемыми или лучше оставить сводку только для чтения с кнопкой `edit` (…) для открытия «Свойств проекта»? В VS окно свойств показывает только неизменяемые сведения о проекте. Схема одна для обоих вариантов, а режим только чтения убирает ещё около 20 строк. Возможности сохраняются: до редактирования любого поля один щелчок, и «Свойства проекта» уже редактируют их все.

---

## 3. Ручные копии типов Rust и строковые вызовы `invoke`

### Исходное состояние

- 97 вызовов `invoke` в 33 файлах. Из них 13 расположены в двух рукописных объектах-обёртках (`src/git/gitApi.ts:85-112`, 25 команд; `src/projectProperties/api.ts:74-87`, 10 команд). Остальные напрямую вызывают `invoke<T>("snake_name", { camelArgs })`: `PublishWindow.tsx:51,81,94,105`, `Properties.tsx:131,136,235,311`, `PublishPage.tsx:23`, `App.tsx:236,242`, `ProjectExplorer.tsx:37-41,98,233,242,252,253,292,309,316` и другие.
- Интерфейсы TS дублируют структуры Rust вручную, обычно с комментарием `/** project_properties::Dependency */` (`api.ts:4-44`), или определены дважды: `PublishProfile` в `PublishWindow.tsx:7-12` и `PublishPage.tsx:8-13`; для одного события используются `{ stage: string }` и `GameStatusEvent` (`useModRunTargets.tsx:30`, `outputSource.tsx:74`, `useGameStatus.tsx:81`).
- В Rust 66 `#[derive(Serialize…)]` и 66 `#[serde(rename_all = "camelCase")]`. Их соответствие TS-типам ничем не проверяется.

### Предложение: генерируемые привязки (`tauri-specta` v2 и `specta`)

```rust
// src-tauri/src/lib.rs
let builder = tauri_specta::Builder::<tauri::Wry>::new()
    .commands(tauri_specta::collect_commands![git::git_status, git::git_stage, /* … same list as invoke_handler … */])
    .events(tauri_specta::collect_events![GameStatus, WorkflowExit, HotReload, DebugStopped /* … */]);
#[cfg(debug_assertions)]
builder.export(specta_typescript::Typescript::default(), "../src/bindings.ts").expect("bindings");
tauri::Builder::default().invoke_handler(builder.invoke_handler()) /* replaces generate_handler![…] */
```

Для каждого сериализуемого типа добавляется `#[derive(specta::Type)]`: ещё один элемент в существующем списке derive.

```ts
// generated src/bindings.ts (checked in)
export const commands = {
  gitStatus(root: string): Promise<Result<RepoStatus | null, string>>,
  projectDependencySet(projectRoot: string, mods: boolean, original: string | null, dependency: Dependency): Promise<Result<ProjectProps, string>>,
  …
};
export const events = { gameStatus: __makeEvents__<GameStatus>("game-status"), … };
```

В результате:
- В `gitApi.ts` останутся только чистые вспомогательные функции (`changeLetter`, `splitRepoPath` и т. п.): 161 → около 60 строк.
- `projectProperties/api.ts`: 87 → около 15 строк (`PLATFORMS`, `emptyDependency`).
- Удалятся все локальные `interface X`, зеркалирующие Rust (около 40 из 146 интерфейсов).
- Переименование команды или поля Rust вызовет ошибку компиляции TS, а не «команда не найдена» во время работы.

Режим распаковки `Result` через обработку ошибок “throw” в `specta` сохранит форму вызова `await commands.gitStatus(root)`. Ошибки будут передаваться в `useResource` и `errorMessage` (пункты 5 и 10).

**Экономия около 350 строк. Важнее, что расхождения интерфейсов перестанут оставаться незаметными.**

### Решение (13 октября 2026 года, согласно рекомендации)

- **D4.** Добавить в `yog-idle-tauri` зависимости `tauri-specta`, `specta` и `specta-typescript`? Альтернатива без зависимостей: вести `commands.ts` вручную и централизовать каждый `invoke`, сэкономив около 100 строк без проверки типов. Рекомендация: tauri-specta. Привязки генерирует отладочное приложение при запуске или `cargo test export_bindings`; `src/bindings.ts` коммитится.
- **D5.** Объединить восемь `project_*_set/remove` в `project_edit(root, edit: ProjectEdit)` с размеченным перечислением (`SetField | SetYogApi | SetDependency | RemoveDependency | SetRunTarget | …`)? Это убирает около 80 строк одинаковой обвязки в Rust (`lib.rs:226-324`) и позволяет `set` в форме вернуть типизированный `ProjectEdit`. Рекомендация: да; это в точности соответствует `set → FieldWrite` в схеме.

---

## 4. Команды объявляются 2–4 раза

### Исходное состояние

Одна операция описывается вплоть до четырёх раз. Строка сочетания клавиш копируется в каждое место без связи с остальными:

| Действие | Пункт меню | Привязка | Панель инструментов или отдельная панель |
|---|---|---|---|
| Шаг с обходом | `App.tsx:412` — `{ label: t("Step Over"), shortcut: "F10", disabled: !paused, … }` | `DebugSessionContext.tsx:35` — `useKeybinding("F10", …, { id: "debug.stepOver" })` | `DebugPanel.tsx:105` — `title={withShortcut("Step Over", "F10")}` |
| Сохранить всё | FileMenu в `App.tsx` — `shortcut: "Ctrl+Shift+S"` | `EditorActions.tsx:145` | `EditorActions.tsx:193` — `withShortcut("Save All", "Ctrl+Shift+S")` |
| Найти в файлах | `EditorActions.tsx:167` | `search/SearchHost.tsx:15` | — |
| Изменения Git | `git/GitMenu.tsx:48` — `"Ctrl+0 Ctrl+G"` | `git/GitHost.tsx:58` | — |
| Управление ветками | `git/GitMenu.tsx:55` | `git/GitHost.tsx:59` | Контекстное меню `git/GitChangesWindow.tsx:165`, третья копия строки |
| Сборка / очистка | `App.tsx:255-259` через `runModCommand` | — | `ProjectExplorer.tsx:433-436`, вторая реализация `runModCommand` |

Всего 58 вызовов `useKeybinding` и 51 литерал `shortcut: "…"`. В Substrate уже есть `keybindingLabel(id)` и пользовательские переопределения (`keys.tsx:233-241`), но меню их не использует, поэтому **новые сочетания не отражаются в меню**. Для одного понятия нужны три структуры: `MenuBarDropdownEntry` (`onClick`, `items`), `ContextMenuItem` (`onSelect`, `submenu`), `ToolbarItem` (`icon`, `onClick`).

В `ContentEditor.tsx:779-800` регистрируется 20 сочетаний, каждое с `{ when: editable }`. Ссылка `commands` нужна только для стабильных замыканий в `registerDocumentCommands`.

### Предлагаемый API (Substrate, `ui/src/infra/commands/`)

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

### После переноса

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

`EditMenu`, `editorToolbarSections` и `EditorKeybindings` (`EditorActions.tsx:142-204`, около 60 строк) заменяются списком `useCommands` и двумя массивами ID. `DebugMenu`, кнопки `DebugPanel` и привязки `DebugSessionContext` также сводятся в один список.

**Около 250 строк экономии; меню показывает действительные сочетания пользователя; «Ctrl+0 Ctrl+R» объявляется один раз.**

### Решение (13 октября 2026 года, согласно рекомендации)

- **D6.** Объединить `MenuBarDropdownEntry`, `ContextMenuItem`, `ToolbarItem` и `TreeMenuItem` в единый `MenuEntry`? Это несовместимое изменение Substrate, все вызовы мигрируют в том же коммите. Рекомендация: да, согласно правилу об отказе от обратной совместимости.

---

## 5. Обвязка асинхронной загрузки, ошибок и отмены

### Исходное состояние (около 20 мест)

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

Та же конструкция: `GitSettings.tsx:9-18`, `GitRepositoryWindow.tsx:40-62`, `ProjectPropertiesWindow.tsx:47-59`, `PublishPage.tsx:17-24`, `DebugPage.tsx:114-123`, `PublishWindow.tsx:36-59`, `Properties.tsx:114-150`, `useModRunTargets.tsx:15-20`, `RunToolbar.tsx:~40`, `ScreenDesigner.tsx:297,457`, `YresEditor.tsx`, `VariableWindows.tsx`. Варианты с задержкой и правилом «побеждает последний запрос» вручную используют ссылку `seq`: `DependenciesPage.tsx:192-221` (CrateSearch) и `search/CodeSearch.tsx:66-110`.

Всего 10 `let cancelled = false`, 14 состояний ошибки `useState<string | null>(null)`, 27 `eslint-disable-next-line react-hooks/exhaustive-deps`.

### Предлагаемый API (Substrate, `ui/src/infra/hooks/useResource.ts`)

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

### После переноса

```tsx
const diff = useResource(root ? () => commands.gitDiffTexts(root, request.left, request.right) : null, [root, revision, request]);
```


```tsx
// CrateSearch: 30 lines of seq/timer/busy → 1
const hits = useResource(query.trim() ? () => commands.cratesSearch(query.trim(), mods) : null, [query, mods], { debounceMs: 350 });
```

**Экономия около 200 строк. Большую часть из 27 отключений `exhaustive-deps` можно удалить, так как зависимости заданы явно.**

---

## 6. Четырнадцать ручных модульных хранилищ

### Исходное состояние

Повторяются 10–15 строк (`let state`, подписчики в `Set`, `notify`, `useSyncExternalStore(subscribe, () => state)`): `outputSource.tsx:32`, `search/findStore.ts:70`, `search/searchUi.ts:25`, `designer/components.ts:60`, `designer/activeDesigner.ts:21`, `designer/imageSources.ts:20`, `environment/environmentStore.ts:107`, `git/BranchPicker.tsx:13`, `git/gitStore.ts:35`, `git/gitDocuments.tsx:34`, `lang/designResources.ts:31`. Шины только с подписчиками: `fileOpenBus.tsx:23`, `projectProperties/bus.ts:10`, `git/gitStore.ts:342` (`openGitSettings`). В Substrate то же самое реализовано в `Dialog.tsx:51-58`, `Notifications` и `outputBuffer`.

### Предлагаемый API (Substrate, `ui/src/infra/state/store.ts`)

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

### После переноса

```ts
// src/search/searchUi.ts: 30 lines of plumbing → 3
const ui = createStore<SearchUiState>({ find: null, codeSearch: null, codeSearchPopup: false });
export const useSearchUi = () => ui.use();
export const openCodeSearch = () => ui.set({ codeSearch: { seq: ++seq } });
```

Пункт 9 полностью удаляет `projectProperties/bus.ts` (21 строка) и `openGitSettings` с `onOpenGitSettings`.

**Экономия около 130 строк.**

---

## 7. Каждый редактор заново определяет построители дескрипторов PropertyGrid

### Исходное состояние

- В `editors/ContentEditor.tsx:840-910` определены `num`, `text`, `choice`, `flag`, `vec` и `prune`. Пять построителей по 10 строк повторяют `id, name, category, readOnly: ro`. Для каждой строки вручную воспроизводится линза: `num("hardness", t("Hardness"), c, b.hardness, (v) => setB((x) => void (x.hardness = v)), { min: -1 })` (`:946-976`, около 30 строк для блока и примерно столько же для предмета).
- В `panels/Properties.tsx:354-361` есть свой построитель `text()`. Каждое свойство только для чтения записано семистрочным литералом объекта (`:190-222`, `:261-348`).
- В `designer/properties.ts:12-115` уже есть более удобная декларативная таблица `AttrSpec[]`, но преобразование `AttrKind → PropertyDescriptor` закрыто внутри редактора.

### Предлагаемый API (Substrate, `ui/src/widgets/PropertyGrid/props.ts`)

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

### После переноса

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

Названия, категории и описания задаются на английском, а переводит их `PropertyGrid`, который уже вызывает `useT`. Из дескрипторов уйдёт примерно 100 обёрток `t(...)`.

**Экономия около 150 строк**: около 90 в ContentEditor, 40 в Properties и 20 в дизайнере.

### Решение (13 октября 2026 года, согласно рекомендации)

- **D7.** Пусть `PropertyGrid` сам переводит `name`, `category` и `description`, сохраняя `raw: true` для названий свойств компонентов модов, как уже сделано в `AttrSpec.raw`? Рекомендация: да. Это соответствует работе `Msg` в формах.

---

## 8. Обвязка команд Rust (src-tauri)

### Исходное состояние

В `lib.rs` 45 копий следующего кода, в `git.rs` ещё 21:

```rust
let root = PathBuf::from(project_root);
validate_within_roots(&state, &root)?;
```

В `lib.rs` 17 копий следующего кода:

```rust
tauri::async_runtime::spawn_blocking(move || …).await.map_err(|e| e.to_string())?
```

При этом в `git.rs:192-198` уже есть закрытая вспомогательная функция `blocking()`. Список `invoke_handler` (`lib.rs:1500-1605`) дублирует перечень всех команд вручную.

### Предложение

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

(Для `specta` нужны три строки реализации `impl specta::Type for Scoped`, представляющей значение как `String`.)

При D5 восемь `project_*` станут одной командой. При D4 список обработчиков генерируется из `collect_commands!`, поэтому остаётся один список вместо двух.

**Экономия около 180 строк Rust**: примерно по две на каждую из 66 команд, 17×3 на блокирующих вызовах и примерно 80 на проектных командах, за вычетом примерно 40 новых строк.

### Решение (13 октября 2026 года, согласно рекомендации)

- **D8.** Где разместить `Scoped` и ограничение доступа корнями проекта? Сейчас `substrate-platform` не зависит от Tauri. Вариант (a): оставить в Yog-IDLE, так проще. Вариант (b): добавить опциональную возможность `tauri` в `substrate-platform` с состоянием `ProjectRoots` и `Scoped`, поскольку это общая инфраструктура IDE. Рекомендация: пока (a), при появлении второго приложения на Substrate перейти на (b).

---

## 9. Обвязка открытия окон

### Исходное состояние

В `App.tsx:585-650` пять `useState` для окон (`settingsOpen`, `settingsSection`, `publishOpen`, `installerOpen`, `propertiesPage`), два эффекта подписки на шины (`onOpenGitSettings`, `onOpenProjectProperties`). `onOpenSettings`, `onOpenInstaller`, `onOpenPublish` проходят через `Shell → ShellChrome → Menu → BuildMenu → ModBuildMenu` и `ProjectPropertiesWindow → PublishPage` (33 употребления этих props). `EnvironmentSettingsPage` принимает `onOpenInstaller` лишь для кнопки.

### Предлагаемый API (Substrate; на основе `createStore`, как `DialogHost`)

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

Любой компонент вызывает `publishWindow.open({ root })` или, после пункта 4, `runCommand("build.publish")`.

**Экономия около 120 строк**: `bus.ts`, канал настроек в gitStore, состояния и эффекты в App и все прокидываемые свойства.

---

## 10. Сообщения и вывод ошибок

### Исходное состояние: пять способов записи

- `String(err)` (52 раза) и `err instanceof Error ? err.message : String(err)` (Form.tsx, PropertyGrid.tsx, `api.ts:57`, `ScreenDesigner.tsx:1026`).
- В части мест сообщения бэкенда переводятся: `errorText(err)` (`projectProperties/api.ts:56-59`), `t(String(err))` (`GitSettings.tsx:16`, `GitRepositoryWindow.tsx:55`, `DiffDocument.tsx:35`). В `Properties.tsx:138,143` и `PublishWindow.tsx:45` перевода нет.
- Есть 23 вызова `reportError(t("X failed: {error}", { …, error: String(err) }))`. В `PublishWindow.tsx:44-48` и `ProjectExplorer.tsx:66-69` формируется непереведённое сообщение `` `${what}: ${err}` ``.

### Предлагаемый API (Substrate)

```ts
/** A display string for anything thrown/rejected — Error.message, a string (a Tauri command's Err), or JSON; backend English is passed through `t`. */
export function errorMessage(err: unknown): string;

/** Output's General source + an error notification. `what` is the English context ("Failed to save {path}"). */
export function reportError(what: Msg, err?: unknown): void;

/** `promise.catch(err => reportError(what, err))`, returning undefined on failure. */
export function attempt<T>(promise: Promise<T>, what: Msg): Promise<T | undefined>;
```

`reportError.tsx` из Yog-IDLE удаляется: имя события вывода становится настройкой источника “ide” для `OutputPanel` в Substrate. Сейчас каждое сообщение `"… failed: {error}"` требует отдельного ключа перевода. При `reportError(what, err)` суффикс `": {error}"` добавляется в одном месте, а число ключей сокращается.

**Экономия около 60 строк. Правило едино: сообщение бэкенда переводится всегда.**

### Решение (13 октября 2026 года, согласно рекомендации)

- **D9.** Ошибки бэкенда приходят как английские строки и переводятся по точному совпадению (`t(String(err))`). Сохранить это или возвращать из Rust `{ code, params }` с переводом по коду? Рекомендация: пока оставить совпадение строк, поскольку оно работает и в `ru.ts` уже около 1 385 ключей, но проводить его только через `errorMessage`.

---

## 11. Подписки на события Tauri

### Исходное состояние

`useGameStatus.tsx:59-139`, `outputSource.tsx:72-89`, `App.tsx:221-228`, `useModRunTargets.tsx:28-35`, `environmentStore.ts:252-275`, `useDebugSession.tsx:79-126` (пять отдельно названных промисов `unlistenX` и пять `.then(f => f())`), `useHotReload.tsx:17-19`. События именуются простыми строками, типы данных объявляются заново у каждого слушателя.

### Предлагаемый API (Substrate)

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

**Экономия около 60 строк.**

---

## 12. Обвязка локализации

Сам механизм локализации исправлять не требуется: английские ключи, `t`/`pt`/`tn`, 938 разных литералов `t("…")`, из которых в `ru.ts` отсутствуют лишь пять. Повторяется окружающий код:

- Ручные массивы поисковых слов для «Параметров»: `gitSettingsKeywords` (`GitSettings.tsx:77`), `environmentSettingsKeywords` (`EnvironmentSettings.tsx:51-61`), а в Substrate `editorSettingsKeywords`, `appearanceSettingsKeywords`, `internationalSettingsKeywords`. Их заменит `schemaKeywords(schema)` из пункта 1. Термины, которые не являются подписями (`user.name`, “Java”, “CARGO_HOME”), переходят в `keywords` схемы. Всё, что находилось до миграции, должно находиться и после неё.
- Таблицы английских строк, переводимых через `t` при отрисовке: `MODES` в `PublishWindow.tsx:14-18`, `EMPTY_LABELS` в `App.tsx:136-143`, `changeKindLabel` в `gitApi.ts:136-155`, `LANGUAGES` в `Properties.tsx:42-62`. При общем соглашении `Msg` (английский в данных, `t` при выводе) таблицы остаются, но комментарии у каждого вызова больше не нужны. Подписи меню и панелей переходят в определения команд (пункт 4).
- В 11 местах `useLocale()` нужен только для перерисовки. Кроме того, в `App.tsx:572-573,592-593` и `ProjectPropertiesWindow.tsx:88-89` есть `useMemo(…, [locale])` с отключённой проверкой ESLint. Когда виджеты сами переводят английские подписи, эти конструкции уйдут.
- Добавить небольшой `scripts/i18n-check.mjs`, запускаемый обычным Node без сборки. Он перечисляет литералы `t("…")` и `Msg`, отсутствующие в `ru.ts`, а также неиспользуемые ключи. Строк это не экономит, но заменяет ручную проверку полноты русского перевода.

**Экономия около 40 строк.**

---

## Что уже устроено хорошо

- Таблица `AttrSpec[]` из `designer/properties.ts` и `ITEM_TEMPLATES` из `NewItemDialog` уже декларативны; достаточно доработки из пункта 7.
- Контракт «запись возвращает перечитанное состояние» (`project_properties::edit`) упрощает `useRemoteSource`.
- Семантика `CommitTextField` и `StringListField` сохраняется; отрисовщик схемы представляет собой тонкий слой над ними.
- `useStoredState`, `StateStore`, `keys.tsx` (составные сочетания, независимость от раскладки, переопределения).

---

## Поэтапный план

Один коммит на репозиторий на каждом этапе: перенос всех вызовов и удаление старого кода. Сначала коммитится Substrate, затем Yog-IDLE переводится на него через локальную зависимость.

**Этап 1. Примитивы Substrate, без изменений интерфейса.**
Реализовать `createStore`/`createSignal`, `useResource`/`useAction`, `errorMessage`/`reportError`/`attempt`, `useEvents`; перенести собственные реализации Substrate (очередь Dialog, Notifications, outputBuffer). В Yog-IDLE перенести 14 хранилищ и шин (пункт 6), около 20 мест загрузки (пункт 5), вывод ошибок (пункт 10) и подписки (пункт 11). Удалить `reportError.tsx` и псевдоним `requestOpenFile`.
*Около −450 строк.*

**Этап 2. Типизированный бэкенд Yog-IDLE (Rust и TS).** Требуются D4, D5, D8.
Добавить derive для `specta`, построитель `tauri-specta` и генерируемый `src/bindings.ts`. Реализовать экстрактор `Scoped` и общую `blocking()`. Заменить восемь команд проекта на `project_edit` и удалить `mod_manifest_*`. Заменить каждый `invoke` на `commands.*`, удалить обёртки `gitApi`, типы из `projectProperties/api.ts` и повторные интерфейсы.
*Около −600 строк TS и Rust.*

**Этап 3. Схемы форм (Substrate: `Form/schema.ts`, `RecordList`) и схемы Yog.** Требуются D1, D2.
Перенести сначала страницы Substrate (редактор, оформление, международные параметры), затем настройки Git, окружение, пять страниц свойств проекта и PublishWindow с черновиком. Удалить массивы `*Keywords`.
*Около −700 строк.*

**Этап 4. Свойства.** Требуются D3, D7.
Добавить построители `prop.*`, `buildProps`, `schemaToProperties`; перенести ContentEditor, окно «Свойства» (на `applicationForm`) и дизайнер.
*Около −270 строк.*

**Этап 5. Команды и окна.** Требуется D6.
Создать реестр команд и единый `MenuEntry`. Перенести меню, панели инструментов, DebugPanel, контекстные меню («Обозреватель проекта», «Изменения Git», «Вывод») и сочетания в ContentEditor и ScreenDesigner. Добавить `defineWindow` и `WindowHost`; удалить прокидывание `onOpen*`, `projectProperties/bus.ts` и канал `openGitSettings`.
*Около −370 строк.*

Первые два этапа уменьшают объём последующих изменений: формы и команды сразу пишутся с `useResource` и `commands.*`. Третий заметно упрощает формы для пользователя. Пятый затрагивает больше всего файлов, поэтому его легче выполнять после остальных.

На каждом этапе, если разрешена сборка: запустить `tsc` для обоих пакетов и имеющиеся `cargo test` в `src-tauri` (есть тесты project_properties и environment). Потом вручную проверить «Параметры», «Свойства проекта», окно «Свойства», публикацию, меню и сочетания. После этапа 5 проверить, что пользовательское переопределение сочетания отображается в меню.

---

## Сводка вопросов пользователю

| ID | Вопрос | Рекомендация |
|---|---|---|
| D1 | Оставить TS-валидаторы, повторяющие Rust `check_field`, или полагаться на отклонение при записи бэкендом? | Для полей `yog.toml` только бэкенд |
| D2 | Сохранять сразу везде или добавить «Применить / ОК» в параметры? | Сразу на страницах, с черновиком в диалогах |
| D3 | Редактировать `[mod]` из окна «Свойства» или оставить только чтение с «…» для перехода к свойствам проекта? | Оба варианта допустимы; только чтение ближе к VS |
| D4 | Добавить `tauri-specta` и `specta`, коммитить генерируемый `bindings.ts`? | Да |
| D5 | Объединить 8 `project_*` в `project_edit(ProjectEdit)`? | Да |
| D6 | Использовать единый `MenuEntry` для строки меню, контекстных меню, панели инструментов и дерева (несовместимое изменение)? | Да |
| D7 | Переводить названия, категории и описания в самом `PropertyGrid`? | Да |
| D8 | Хранить экстрактор пути `Scoped` в Yog-IDLE или в опциональной возможности `tauri` у `substrate-platform`? | Пока в Yog-IDLE |
| D9 | Переводить ошибки по точной строке или перейти на коды? | Оставить, централизовав обработку |
