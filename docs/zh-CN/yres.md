# `.yres` 资源文件

`.yres` 文件是一组模组资源，类似 C# 项目中的 `Resources/*.resx`。它可以保存按语言翻译的玩家可见文本、图片、声音、其他文件、颜色、数值和布尔值，每项都有名称，也可附注释。模组资源统一放在这里：`yog build` 将文本生成 Minecraft 语言文件，将其他文件放到 `assets/<mod id>/...` 的对应位置，并生成类似 Visual Studio 的 `Resources.Designer.cs` 的类型化访问器，例如 `Strings::screen_title()` 与 `Icons::logo()`。`.yui` 界面和 `yog.toml` 使用 `@<File>.<name>` 引用条目。

Yog-IDLE 使用类似 Visual Studio ResX 设计器的表格打开 `.yres`（名称｜值｜类型｜注释），每种语言可有一列。按 **查看代码**（F7）可打开 JSON。参见[在 Yog-IDLE 中编辑](#in-yog-idle)。

<a id="where-they-go"></a>

## 文件位置

```
mymod/
  yog.toml
  resources/
    Strings.yres          ← neutral (English, en_us) texts and other resources
    Strings.ru_ru.yres    ← Russian texts
    Strings.ja_jp.yres
    Icons.yres
    Items.yres
    images/logo.png       ← files the entries point at
    item/ruby.png
    sounds/click.ogg
  src/...
```

`yog build` 读取所有 `resources/**/*.yres`。**资源集**的名称是去掉区域设置和扩展名的文件名：基础文件 `Strings.yres` 的文本为 `en_us`，翻译变体为 `Strings.<locale>.yres`，其中 `ru_ru`、`pt_br` 等是 Minecraft 的小写语言代码。它们一起组成资源集 `Strings`。资源集名称必须是标识符（如 `Strings`、`Icons`、`MenuTexts`），且无论位于哪个 `resources/` 子目录，在模组中都必须唯一。缺少基础文件的翻译变体会报错，`Strings.en_us.yres` 也会报错，因为基础文件本身就是 `en_us`。

## 格式

一个 Yog Data 对象（UTF-8，编辑器使用两个空格缩进），即 JSON 加上 `//`、`/* */` 注释、尾部逗号和不带引号的名称，与其他 Yog 格式一致。条目按编辑器的显示顺序将名称映射到值。文本若以 `@` 开头，必须写作 `@@`（`"@@home"` 表示 `@home`）：在 Yog Data 中单个 `@` 表示引用，而文本条目不能是引用。从表格保存会重写文件，因此希望保留原始代码注释时，应在代码视图中编辑。

```json
{
  "mod_name": "Mod List",
  "screen.title": { "value": "Yog Mods", "comment": "Title of the mod list screen" },
  "mods_count": { "value": "{count} mods", "comment": "{count}: number of mods" },
  "logo": { "type": "image", "value": "images/logo.png" },
  "accent": { "type": "color", "value": "#FF8800" },
  "rows_per_page": { "type": "number", "value": 20 },
  "show_badges": { "type": "bool", "value": true }
}
```

条目可以是字符串（文本）或对象：

| 字段 | 含义 |
|---|---|
| `value` | 必填：文本、路径、颜色、数值或布尔值。 |
| `type` | `string`（默认）、`image`、`file`、`sound`、`color`、`number`、`bool`。 |
| `comment` | 给翻译人员和其他开发者的注释，不随模组发布。 |
| `key` | 仅文本：覆盖默认翻译键。 |
| `texture` | 仅图片：覆盖默认纹理路径，位置相对于 `assets/<mod id>/textures/`。 |
| `event` | 仅声音：覆盖默认声音事件名称。 |
| `subtitle` | 仅声音：字幕翻译键，可用文本条目的 `key` 或任意翻译键。 |

直接写 `123`、`true` 等值也可定义 `number`、`bool` 条目。

**名称**是标识符，可用点分段，例如 `title`、`mods_count`、`screen.title`、`ruby.tooltip`。每段由字母、数字和 `_` 组成，且不能以数字开头。生成的 Rust 访问器使用蛇形命名（`screen.title` → `screen_title`，`ModName` → `mod_name`）；两个名称若生成同一访问器则报错。

### 类型

| 类型 | 值 | `yog build` 行为 | 访问器 |
|---|---|---|---|
| `string` | 文本，可带[占位符](#placeholders) | 按[翻译键](#translation-keys)写入 `assets/<mod id>/lang/<locale>.json` | `fn name(args…) -> String` 返回玩家语言的文本；另有 `const NAME_KEY: &str` |
| `image` | 相对于 `.yres` 文件的 `.png` 路径 | 复制到 `assets/<mod id>/textures/<texture>.png`；`<texture>` 是相对于 `resources/` 的无扩展名路径，或指定的 `texture` | `const fn name() -> &'static str` 返回图片源 `<mod id>:<texture>`（参见 `yog_gfx::image`），可用于 `Image`、`Draw2D::image` 和物品模型（如物品 `ruby` 的模型使用 `item/ruby` 纹理） |
| `file` | 相对于 `.yres` 的路径 | 复制到 `assets/<mod id>/<相对于 resources/ 的路径>` | `const fn name() -> &'static str` 返回资源 ID `<mod id>:<path>` |
| `sound` | 相对于 `.yres` 的 `.ogg` 路径 | 复制到 `assets/<mod id>/sounds/` 下、沿用相对于 `resources/` 的路径；不带 `.ogg` 的路径写入 `sounds.json`，生成播放该声音的 `<event>`（默认为小写条目名称） | `const fn name() -> &'static str` 返回声音事件 ID `<mod id>:<event>` |
| `color` | `#RRGGBB` 或 `#AARRGGBB` | — | `const NAME: u32`（`0xAARRGGBB`；`#RRGGBB` 表示不透明） |
| `number` | JSON 数值 | — | 整数为 `const NAME: i64`，其他数值为 `f64` |
| `bool` | `true`／`false` | — | `const NAME: bool` |

路径不得超出 `resources/`，且相应文件必须存在。自行编写的 `assets/<mod id>/sounds.json` 会和生成的文件合并；两者若定义了同一个事件则报错。

<a id="translation-keys"></a>

### 翻译键

语言文件的键（即 `Text.translatable`、`/tellraw` 及其他模组看到的键）是条目的 `key`，未定义时采用以下规则：

| 资源集 | 键 |
|---|---|
| `Items` | `item.<mod id>.<name>`；例如在 `Items.yres` 中写 `"ruby": "Ruby"` 就可为物品 `<mod id>:ruby` 命名；`"ruby.tooltip"` 生成 `item.<mod id>.ruby.tooltip` |
| `Blocks` | `block.<mod id>.<name>` |
| `Entities` | `entity.<mod id>.<name>` |
| 其他 | `<mod id>.<name>` |

因此注册物品或方块无需手写语言文件。不同条目（包括不同资源集）生成同一个键会报错；如果手写的 `assets/<mod id>/lang/<locale>.json` 已定义该键，也会报错。手写文件中的其他键会合并进来。

<a id="placeholders"></a>

### 占位符

文本用 `{name}` 或 `{0}`、`{1}` 等接收参数，同一条文本只能用一种风格。`{{` 和 `}}` 表示字面大括号，`%` 表示字面百分号。生成语言文件时，它们转换为 Minecraft 的 `%1$s`、`%2$s` 等（百分号为 `%%`），因此 `Text.translatable(key, args)` 也能填充它们。访问器按首次出现的顺序为每个占位符接收一个 `impl Display` 参数（`{0}`、`{1}` 对应 `arg0`、`arg1`）：

```json
"mods_count": "{count} mods",
"shown_of": "Showing {shown} of {total}"
```

```rust
Strings::mods_count(58)          // "58 mods" / "Модов: 58"
Strings::shown_of(3, 58)
```

译文可调整占位符顺序或省略部分占位符，但不能添加基础文本中不存在的占位符。

### 语言变体

`Strings.ru_ru.yres` 用相同的名称保存同一资源集的另一语言文本。该文件只允许文本，出现图片、颜色等会报错；翻译键 `key` 由基础文件指定。基础文件不存在的名称会被忽略并发出警告。翻译变体中缺少或为空的文本不会写入该语言文件，游戏会回退到基础 `en_us` 文本。`yog build` 会逐项警告；`yog res check` 不进行构建，也可按语言列出这些问题。

## 模组元数据

`yog.toml` 的 `[mod]` 中，`name` 与 `description` 可引用文本，`icon` 可引用图片：

```toml
[mod]
id = "mymod"
name = "@Strings.mod_name"
description = "@Strings.mod_description"
icon = "@Icons.logo"
```

打包后的 `.yog` 以基础文本填充 `name`、`description`，另附翻译键 `name_key`、`description_key`，并用图片源填充 `icon`。加载器按玩家语言显示名称和描述（包括模组列表和 `yog_api` 的 `mods_list()`）。

## 在代码中使用

```rust
// src/lib.rs
yog_api::resources!();
```

在 `lib.rs` 中写一次即可声明模块 `res`（`crate::res`）。每个资源集生成一个无字段结构体：`resources/Strings.yres` 对应 `Strings`，`resources/Icons.yres` 对应 `Icons`。结构体按文件命名，因此 `resources/` 和所有子目录中的资源集名称都必须唯一。添加资源集时无需再增添声明。

`yog build`、`yog check` 和 `yog res check` 会生成以下代码（yog-cli 0.27.2+、yog-api 0.89.2+），不需要提交，重新执行命令即可更新：

- `obj/generated/resources/<Set>.g.rs`：每个资源集一个文件，带有 `// <auto-generated>` 标记。Yog-IDLE 在项目资源管理器中将其嵌套于基础 `.yres` 下并以只读方式打开，类似 `.resx` 下的 `Resources.Designer.cs`。
- `obj/generated/resources.g.rs`：用 `include!` 引入各资源集的文件；此文件正是 `resources!()` 在 `mod res` 内引入的文件。

每项都成为一个关联函数或常量，所附文档类似 `Resources.Designer.cs`：先写用途或内容（文本列出基础值），再给出名称、注释和定义位置：

```rust
// obj/generated/resources/Strings.g.rs
pub struct Strings;
impl Strings {
    /// Translation key of [`Self::screen_title`]: `mymod.screen.title`.
    pub const SCREEN_TITLE_KEY: &'static str = "mymod.screen.title";
    /// Looks up a localized string similar to "Yog Mods".
    ///
    /// `screen.title` — Title of the mod list screen (resources/Strings.yres:4)
    pub fn screen_title() -> String { ::yog_api::tr(Self::SCREEN_TITLE_KEY) }
    pub const MODS_COUNT_KEY: &'static str = "mymod.mods_count";
    /// Looks up a localized string similar to "{count} mods".
    pub fn mods_count(count: impl Display) -> String { ::yog_api::tr_args(Self::MODS_COUNT_KEY, &[&count]) }
}

// obj/generated/resources/Icons.g.rs
pub struct Icons;
impl Icons {
    /// The image `images/logo.png`.
    pub const fn logo() -> &'static str { "mymod:images/logo" }   // image/file/sound: a source / id
    /// The color `#FF8800`.
    pub const ACCENT: u32 = 0xFFFF8800;                             // color
    /// The number `20`.
    pub const ROWS_PER_PAGE: i64 = 20;                              // number
    /// The flag `true`.
    pub const SHOW_BADGES: bool = true;                             // bool
}
```

```rust
use crate::res::{Icons, Strings};

label(Strings::screen_title());
label(Strings::mods_count(mods.len()));
image(Icons::logo());
register_menu_entry(Strings::MENU_BUTTON_KEY, "mymod:main"); // takes a key
```

每次调用都会查找文本（`yog_api::tr`／`tr_args`），因此应在构建界面时调用，而不是只在启动时调用一次，玩家可随时更改语言。也可不用访问器，直接按键调用 `yog_api::tr("mymod.screen.title")`、`yog_api::tr!("mymod.mods_count", n)`；`yog_api::translation(key)` 对未知键返回 `None`。

## 在 `.yui` 界面中使用

以 `@` 开头的 `text` 或 `placeholder` 属性表示资源：

```xml
<Label text="@Strings.screen.title" />    <!-- a .yres text -->
<Label text="@lang:gui.done" />           <!-- any translation key -->
<Label text="@item:minecraft:stick" />    <!-- an item's (block's, entity's) name -->
<Label text="@@home" />                   <!-- the literal text "@home" -->
<Image source="@Icons.logo" />            <!-- a .yres image -->
```

`@<Set>.<name>` 指向 `resources/<Set>.yres` 条目的翻译键或图片源；`@lang:` 后接游戏或模组语言文件中的原样翻译键；`@item:`、`@block:`、`@entity:` 显示对应内容的名称。其他 `@…` 写法会报错（`@gui.done` 应写成 `@lang:gui.done`）。此语法与其他 Yog 格式一致。设计器按 IDE 的语言显示文本，无法匹配时回退到基础文件；构建产物则按玩家语言查找。

<a id="in-yog-idle"></a>

## 在 Yog-IDLE 中编辑

- **添加 → 新建项 → 资源文件** 创建 `<Name>.yres`（默认 `Strings.yres`）；**语言文件**创建 `Strings.<locale>.yres`（默认 `Strings.ru_ru.yres`）。在项目根节点添加时会保存到 `resources/`（如不存在会创建该目录），否则保存到所选文件夹。项目资源管理器为 `resources/` 和 `.yres` 文件显示专用图标，并把翻译变体嵌套在资源集的基础文件下。
- `.yres` 在资源编辑器中打开：表格列为名称｜值｜类型｜注释。语言变体不含类型列，并在旁边以只读列显示基础文本。双击、按 F2 或直接输入可编辑单元格；Enter 提交并移到下一行，Tab 移到下一个单元格，Esc 取消。用底部空行添加条目。不同类型使用不同控件：文本、带取色器的 `#AARRGGBB` 字段、带 **…** 文件选择器的路径（图片显示缩略图）、数值和复选框；类型列用下拉框。Delete 删除所选行，Ctrl+C／Ctrl+X／Ctrl+V 以制表符分隔的名称、值、类型、注释复制／剪切／粘贴行，也可从电子表格粘贴两列或三列。搜索框按名称、值、注释或译文筛选。空白、非法或重复的名称（以及生成同一访问器的名称）、类型不匹配的值均标红，原因显示在单元格提示中；空文本会高亮。
- **所有语言** 为资源集的每种翻译变体显示一列，可就地编辑。变更写入该文件已打开的选项卡，未打开时直接写入磁盘。未翻译单元格会高亮。此处重命名或删除条目会对所有语言执行同样操作。**添加语言** 新建 `<Set>.<locale>.yres`，预先列出全部待翻译文本。
- 撤销、重做、保存、未保存标记及外部变更后重新载入与其他文档相同。保存 `.yres` 会运行 `yog res check`，重新生成只读的 `<Set>.g.rs`（嵌套于 `.yres` 下）；错误通过通知显示。**查看代码**（F7，或工具栏代码按钮）将选项卡切换到 JSON。
- 界面设计器按 IDE 语言显示模组 `.yres` 的 `@Strings.title` 和 `@<key>` 文本（先查相应变体，否则使用基础文本），并将 `source="@Icons.logo"` 显示为打包的图片。
