# 方块与物品（`.yblock`／`.yitem`）

模组的方块和物品都位于 `content/`，各用一个 JSON 文件保存名称、属性、三维模型、方块状态和物品形态。`yog build` 将定义编译为 Minecraft 的资源和数据，并生成用于注册的 Rust 代码。Yog-IDLE 用三维模型编辑器打开它们。

```
my-mod/
  content/
    ores/ruby_ore.yblock
    ruby.yitem
  resources/
    Textures.yres        # "ruby": { "type": "image", "value": "item/ruby.png" }
    item/ruby.png
```

## 格式

使用 JSON，允许 `//` 注释和尾部逗号。遇到未知键就报错，避免拼写错误被悄悄忽略。`yog content check` 不构建模组即可检查所有文件。

### 通用键

| 键 | 含义 |
|---|---|
| `format` | 可选，值为 `1`。 |
| `id` | `namespace:name` 或 `name`（使用模组的命名空间）。默认取去掉扩展名的文件名。 |
| `name` | 显示名称，可为直接写入 `en_us` 的英文文本，或 `@Set.name` 形式的 `.yres` 文本引用；相应的语言变体提供其他语言的译文。 |
| `tooltip` | 名称下的提示文字，可以直接写文本或写 `@Set.name`。 |
| `register` | `"auto"`（默认）：由 `yog_api::content!()` 注册；`"manual"`：手动注册（见 [Rust](#rust)）。 |
| `model` | 必填，见[模型](#models)。 |

### `.yblock`

```jsonc
{
  "name": "@Strings.ruby_ore",
  "block": {
    "hardness": 3, "resistance": 3, "sound": "stone",
    "tool": "pickaxe", "tool_level": "iron", "requires_tool": true,
    "drops": { "item": "mymod:ruby", "count": [1, 3] }
  },
  "model": { "parent": "cube_all", "textures": { "all": "@Textures.ruby_ore" } },
  "states": { "rotations": [{ "y": 0 }, { "y": 90 }, { "y": 180 }, { "y": 270 }] }
}
```

`block`：

| 键 | 值 |
|---|---|
| `hardness`、`resistance` | 数值（石头为 1.5、6；`hardness: -1` 表示不可破坏）。 |
| `sound` | `stone wood grass gravel sand snow metal glass wool nether_brick` |
| `light` | 0–15。 |
| `tool` | `pickaxe axe shovel hoe`，对应标签 `minecraft:mineable/<tool>`。 |
| `tool_level` | `stone iron diamond`，对应标签 `needs_<level>_tool`。 |
| `requires_tool` | 不使用正确工具挖掘就没有掉落物。 |
| `collision` | 为 `false` 时实体可以穿过。 |
| `slipperiness` | 0–1（冰为 0.98）。 |
| `shape` | `"auto"`（默认，取模型元素的包围盒）、`"full"`，或者以像素为单位的 `[x1, y1, z1, x2, y2, z2]`。 |
| `render_layer` | `solid cutout cutout_mipped translucent`；`cutout` 适用于含透明像素的纹理。 |
| `drops` | `"self"`（默认）、`"none"`，或 `{ "item": "ns:id", "count": n \| [min, max] }`。 |
| `connect_groups` | 启用 `states.connect` 时可连接的组名。默认为方块自身 ID。 |

`item_model` 可为手中和物品栏的方块物品指定单独的模型（通常为平面图像），而不沿用方块模型。

`states`：

- `rotations` 按位置随机选择变体，类似原版石头：`[{ "x": 0, "y": 90, "weight": 1, "uvlock": false }, …]`，角度可为 0／90／180／270。
- `connect`：`{ "arm": <model>, "uvlock": false }`。让方块与相邻方块相连（如管道、栅栏）。`arm` 为朝北的连接段模型，会旋转到每个连接方向。加载器给方块提供六个布尔状态（`north` 到 `down`）。

### `.yitem`

```jsonc
{
  "name": "@Strings.ruby",
  "tooltip": "Shiny.",
  "item": { "stack_size": 16, "food": { "nutrition": 4, "saturation": 0.3 } },
  "model": { "parent": "generated", "textures": { "layer0": "@Textures.ruby" } }
}
```

`item`：`stack_size`（1–99）、`durability`、`fire_resistant`、`fuel_ticks`、`food`（`{ nutrition, saturation, always_edible }`）。

<a id="models"></a>

### 模型

使用 Minecraft 的方块模型 JSON，并提供以下便利写法：

- `parent`：可填预设或任意模型 ID（如 `minecraft:block/lantern`）。预设：`cube_all`（`all` 槽）、`cube_column`（`end`、`side`）、`cube_bottom_top`（`top`、`bottom`、`side`）、`cube`（每面一槽）、`orientable`（`front`、`side`、`top`）、`cross`（`cross`）；物品可用 `generated` 和 `handheld`（`layer0`、`layer1` 等）。不设父模型、直接提供 `elements` 即可自定义模型。
- `textures`：由槽映射到纹理，可填：
  - `@Set.name`，引用 `.yres` 图片；
  - `path/in/resources.png`，指向 `resources/` 中的 PNG，打包时也会包含同目录下同名的 `.png.mcmeta` 动画元数据；
  - 纹理 ID，例如 `minecraft:block/stone`、`mymod:block/x`（来自 `assets/`）；
  - `#slot`，引用另一槽。

  `particle` 默认采用第一项纹理。
- `elements`：与 Minecraft 相同，`from`／`to` 以像素为单位（−16…32）；`rotation` 只绕一个轴，可选角度 −45／−22.5／0／22.5／45，支持 `origin`、`rescale`。另有 `shade` 和 `faces`；面包含 `texture`（`#slot`）、`uv`（默认根据元素位置推导）、`rotation`（0／90／180／270）、`cullface` 和 `tint`。元素的 `name` 仅供编辑器使用，Minecraft 会忽略。
- `display`、`ambient_occlusion`、`gui_light` 同 Minecraft。

## `yog build` 的输出

每个方块生成 `models/block/<name>.json`（及 `_arm`）、`blockstates/<name>.json`、物品模型、1.21.4+ 的物品定义（`items/<name>.json`）、战利品表及挖掘标签；每件物品生成模型和定义。名称和提示写入语言文件（`block.<ns>.<name>`／`item.<ns>.<name>`，提示添加 `.desc` 后缀）。此外还会生成 `obj/generated/yog-content.g.rs`。

方块和物品不再通过其他来源创建：仅把纹理放在 `assets/` 不会生成方块或物品模型。

## Rust

```rust
yog_api::content!();          // in lib.rs, before export_mod!

// Everything with "register": "auto" is registered after Mod::register.
// The generated code also gives you the ids and the definitions:
let id: &str = content::Blocks::RUBY_ORE;          // "mymod:ruby_ore"
let def: yog_api::BlockDef = content::Blocks::ruby_ore();
```

为有行为的方块或物品设置 `"register": "manual"`，自行注册定义并添加所需功能：

```rust
use crate::content::Items;

pub fn register(registry: &mut yog_api::Registry) {
    registry.register_item(Items::thehexbook() /* .on_use(...) etc. */);
}
```

## 导入

```sh
yog import resourcepack <pack.zip|dir> --model mymod:block/ruby_ore   # one model
yog import resourcepack <pack.zip|dir> --all                         # every block and item
yog import bbmodel model.bbmodel [--id name] [--item]
```

导入会把纹理复制到 `resources/` 并使用路径引用；除非传入 `--force`，否则不覆盖已有文件。在 Yog-IDLE 中使用 **项目 → 导入…**。Blockbench 导入支持 Java 方块／物品模型（立方体、各面 UV、Minecraft 允许的旋转），不导入网格、动画和骨骼变换。

## 编辑器

打开 `.yblock`／`.yitem` 可进入模型编辑器；按 **F7** 或点击代码按钮可查看 JSON，通过“打开方式”可以切回来。

- **视图**：鼠标中键（或 Alt+左键／右键）环绕；Shift+中键平移；滚轮缩放。小键盘 1／3／7 切换前／右／上视图（加 Ctrl 为后／左／下），5 在透视和正交之间切换，4／6／8／2 分步环绕，0 或 `.` 重新居中。网格显示方块 16×16 的底面和边界，N 表示北。**明暗处理**可开关 Minecraft 分面亮度。纹理采用最近邻采样；动画纹理显示第一帧。
- **元素**：在大纲或视图中点击选择，点击模型时也会选中对应的面。**移动**（G）和**调整大小**（S）显示轴向手柄。拖动按整像素吸附，按 Shift 改为四分之一像素，按 Ctrl 关闭吸附。Ctrl+D 创建副本，Delete 删除，Ctrl+C／V 以 JSON 复制／粘贴元素。编辑预设或父模型继承的元素时，会先复制到当前模型。
- **属性**：包括方块／物品属性、模型的父级和纹理，当前元素、面、显示变换及方块状态。纹理选择器列出 `.yres` 图片、`resources/` 与 `assets/` 的 PNG 和原版纹理。元素旋转限制与 Minecraft 一致。
- **UV**：显示所选面在纹理上的矩形。拖动可移动，拖动边或角可改变大小。**自动 UV** 恢复按位置计算的 UV。
- **显示**：在参考坐标中预览显示槽位（界面、地面、固定展示、头部、双手），并编辑旋转、平移和缩放。
- **变体**：定义 `states.rotations` 后，可预览各个变体。
- **物品模型**／**连接臂**：切换要编辑的模型；连接段叠加在半透明方块上。
- **绘制**（P）：可直接在三维模型或旁边的二维纹理上绘制。二维视图中可滚轮缩放、按中键或右键拖动平移、按 Home 适应窗口；当前元素的面会描边。工具有铅笔（B）、橡皮擦（E）、填充（F，可填相连区域或所有同色像素）、取色（I 或二维视图中 Alt+点击）、直线（L）、矩形（R，可描边或填充）。还可选择画笔大小 1–4（`[`、`]`）、X 轴镜像（M）、像素网格、带 Alpha 的颜色（或 `#rrggbbaa` 十六进制）、调色板（+ 添加，右键移除）与最近使用的颜色。**新建纹理…** 为当前槽添加 16／32／64 像素的空白纹理。如果绘制的纹理不属于模组（如 `minecraft:item/apple`），第一笔会复制到模组的 `resources/item/<file>.png`（方块使用 `block/`；多槽位模型添加 `_<slot>` 后缀），并让槽引用副本。绘制后的纹理随文件在“保存”或“全部保存”时写入，之前会标记为未保存。若纹理在磁盘上发生更改，窗口重新获得焦点时会载入新版本，除非还有未保存的绘制改动。
- **平面物品**（`generated`／`handheld`）在绘制模式下打开，左侧列出可添加、删除和重排的图层，色块预览该图层着色索引对应的颜色。**转换为 3D 元素**会把平面图像变成模型自己的元素：每块由不透明像素组成的矩形对应一个厚 1 像素的元素；保留原显示变换，可以继续移动或调整大小。
- 撤销／重做（Ctrl+Z／Ctrl+Y）会一起处理文件文本和绘制的像素；保存时运行 `yog content check` 重新生成 Rust 代码。

新建文件：**添加 → 新建项 → 方块／物品／带物品的方块**。

## v1 的限制

- 方块状态目前仅支持随机旋转和连接，不支持朝向／轴向放置、台阶、楼梯或门。
- 尚不支持精准采集或时运掉落、稀有度和创造模式标签页。
- `render_layer` 写入模型的 `render_type`，NeoForge／Forge 会采用该值。Fabric 在加载器添加映射前会按实心方块渲染（裁切像素呈黑色）。
- 同一个合并包中，两个模组的同名标签可能冲突。
- 动画纹理只预览第一帧。

## 定义（`.ydef`）

其他文件要引用、但不是方块或物品的内容，可以写成定义：每个文件一个定义，由 `kind` 指定类型，用 `@<kind>:<id>` 引用。取值不是封闭枚举：游戏本身的值也只是同类定义中的内置项。

- `ladder` 是有序层级。可用于工具等级（内置 `minecraft:tool`，包括 `wood`、`stone`、`iron`、`diamond`、`netherite`），也可表达模组电压、稀有度、法术环阶等。
- `level` 是层级中的一级，通过 `above` 指定处于哪一级之上；不指定则为最低一级。

```jsonc
// content/mythril.ydef — a level above diamond: a diamond pickaxe can't mine it
{ kind: "level", id: "mythril", ladder: "@ladder:minecraft:tool", above: "@level:minecraft:diamond" }

// a mod's own ladder, which its code reads
{ kind: "ladder", id: "voltage" }
{ kind: "level", id: "lv", ladder: "@ladder:mymod:voltage" }
{ kind: "level", id: "mv", ladder: "@ladder:mymod:voltage", above: "@level:mymod:lv" }
```

方块的 `tool_level` 对应工具层级的一项（如 `iron` 或 `@level:mymod:mythril`）。`yog build` 生成各 Minecraft 版本识别的标签：游戏的 `needs_*_tool`、在钻石等级之上适用的 1.21 `incorrect_for_*_tool`、Fabric 1.20 的 `needs_tool_level_N` 和 Forge 的 `needs_netherite_tool`。它们写入 `.yog` 的 `when/<loader>/<version>/` 覆盖层，由对应宿主应用。`tool` 可指定 `pickaxe`、`axe`、`shovel`、`hoe` 或模组工具标签（如 `@tag:block:mymod:mineable/hammer`），可以填写一个值或一个列表。

## 配方（`.yrecipe`）

每个文件一个配方，存放在 `content/` 下的任意位置（惯例是 `content/recipes/`）。若文件未指定 `"id"`，则取 `<模组 ID>:<文件名>`。IDLE 会用工作台样式打开配方，也可一键切换到 JSON。

```jsonc
// shaped: a pattern of key characters (space = empty), 1–3 rows of 1–3
{ type: "shaped", pattern: ["ISI", " S "],
  key: { I: "@item:minecraft:iron_ingot", S: "@item:minecraft:stick" },
  result: "@item:mymod:hammer" }

// shapeless: 1–9 ingredients in any arrangement; an ingredient may be a
// list — any of them does
{ type: "shapeless", ingredients: ["@item:minecraft:paper", ["@tag:item:c:dusts", "@item:minecraft:sugar"]],
  result: "@item:mymod:note", count: 2 }

// smelting (blasting, smoking, campfire_cooking): one ingredient;
// experience (default 0.1), cook_time in ticks (the station's default)
{ type: "smelting", ingredient: "@tag:item:c:ores", result: "@item:mymod:ingot", experience: 0.7 }

// stonecutting: one ingredient; smithing: template, base, addition
{ type: "smithing", template: "@item:minecraft:netherite_upgrade_smithing_template",
  base: "@item:mymod:ruby_sword", addition: "@item:minecraft:netherite_ingot", result: "@item:mymod:dark_sword" }

// the mod's own kind, for its machines and books: named slots and values
{ type: "mymod:infusion", slots: { core: ["@item:minecraft:diamond"], ring: ["@tag:item:c:dusts"] },
  values: { time: 200 }, result: "@item:minecraft:emerald" }
```

配方使用 Yog Data，允许注释、尾部逗号和不带引号的名称。物品必须用引用指定，例如 `@item:minecraft:paper`，也可用标签 `@tag:item:c:dusts`；裸写 `minecraft:paper` 会报错并提示写法。`yog build` 会检查配方所用的每件物品，包括当前模组、Yog 支持的每个版本中的 Minecraft 物品，以及已在 `yog.toml` 中声明 ID 的其他模组物品。所有配方都自动注册，无需代码。IDLE 使用原版配方内置的合成、烧炼、切石、锻造布局，模组自定义配方则使用模组布局；其他类型以表单打开。

### 配方布局（`.ylayout`）

书籍如何展示配方也可由数据定义。原版的内置布局采用 Patchouli 的合成网格、熔炉和锻造栏；模组可在 `content/<kind>.ylayout` 中自定义布局。如果书页显示的配方类型没有对应布局，构建时会报错：

```jsonc
// content/infusion.ylayout
{
  kinds: ["mymod:infusion"],
  size: [96, 60],                        // GUI pixels
  parts: [
    { type: "image", source: "mymod:gui/altar", uv: [0, 0, 96, 60] },  // optional picture
    { type: "slots", slot: "ring", at: [[22, 4], [42, 22], [22, 40], [2, 22]], frame: true },
    { type: "slots", slot: "core", at: [[22, 22]], frame: true },
    { type: "item", item: "@item:minecraft:beacon", at: [56, 4] },     // the station
    { type: "result", at: [76, 22], frame: true },
    { type: "count", at: [78, 40] },                                    // when more than one
    { type: "text", text: "{time} ticks", at: [52, 44] },               // the recipe's values
  ],
}
```

原料按顺序填入槽位。游戏内置的合成配方使用 `grid`，烧炼和切石使用 `input`，锻造使用 `template`、`base`、`addition`。模组为其中一种配方提供布局时，会替换其内置布局。文本中的 `{name}` 引用配方值，例如 `time`、`experience`，也可引用模组配方的 `values`。
