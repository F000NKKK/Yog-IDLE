# `.yui` 界面

`.yui` 是声明式模组界面文件：它用类似 XAML 的小型 XML 文档描述 [`yog-ui`](https://crates.io/crates/yog-ui) 控件树。Yog-IDLE 像 Visual Studio 打开 XAML 一样，在同一个标签页中显示**界面设计器**（工具箱、设计画布、属性和文档大纲）与标记代码，两者保持双向同步。参见[设计器](#designer)。

`yog build`、`yog check` 和 `yog ui gen` 会把每个 `src/**/foo.yui` 转换成 `obj/generated/**/foo.g.rs`。它相当于 WPF 的 `MainWindow.g.cs`：每次构建都在构建目录重新生成，不提交、不手动编辑，而是在手写的后台代码模块中通过 `yog_api::ui_include!("foo")` 引入（yog-cli 0.26+、yog-api 0.88+）。Yog-IDLE 每次保存 `.yui` 也会重新生成它，保证后台代码始终使用最新界面。参见[生成的代码](#generated-code)。

## 示例

```xml
<?xml version="1.0" encoding="utf-8"?>
<Screen id="mymod:main_menu"
        width="176"
        height="166"
        anchor="center"
        bg="#C0101010"
        padding="8">
    <Label id="title"
           x="8"
           y="6"
           text="Main Menu"
           color="#FFFFFF"
           no_wrap="true" />
    <!-- Starts the game. -->
    <Button id="play"
            x="38"
            y="40"
            w="100"
            h="20"
            text="Play"
            bg="#FF555555"
            color="#FFFFFF"
            on_click="play" />
    <Row x="8"
         y="70"
         w="160"
         h="22"
         gap="2"
         align="center">
        <InvSlot item="minecraft:diamond" count="3" />
        <Spacer flex="1" />
        <ItemSlot item="minecraft:apple" />
    </Row>
</Screen>
```

**格式化文档**（Ctrl+K Ctrl+D 或 Shift+Alt+F）采用 Visual Studio 的 XAML 风格：缩进四个空格；属性按固定顺序排列（先 `id`，再是位置和尺寸、内容、布局、外观、行为）；不超过三个属性且合计约 110 列以内时都放在起始标签所在行，否则每行一个，对齐第一个属性；空元素以 ` />` 结束。注释、序言和元素之间的单个空行会保留。任何排版都能解析，`yog build` 不受影响。

## 元素

| 元素 | `yog-ui` 控件 | 说明 |
|---|---|---|
| `Screen` | 列面板 | 唯一的根元素。子元素按 `x`/`y` 定位。 |
| `Grid` | `grid()` | 行列网格，子元素位于单元格中，对应 WPF 的 `Grid`。参见[网格](#grid)。yog-ui 0.39+、yog-cli 0.29+。 |
| `Canvas` | 列面板 | 子元素按 `x`/`y` 自由定位（省略时为 0）。 |
| `Column` | `panel(FlexDir::Column)` | 子元素从上到下排列。 |
| `Row` | `panel(FlexDir::Row)` | 子元素从左到右排列。 |
| `ScrollView` | `scroll_view()` | 裁剪并滚动子元素（`scroll_y`）的 Column，溢出时显示滚动条。yog-ui 0.35.2+。 |
| `Label` | `label(text)` | |
| `Button` | `button(text)` | 文本居中；未设置 `bg` 时没有背景。 |
| `TextBox` | `text_box(text)` | 单行输入框（原版 `EditBox` 外观）。参见[文本框](#text-boxes)。yog-ui 0.36+。 |
| `ItemSlot` | `item_slot(item)` | 18×18 格子中的物品图标。 |
| `InvSlot` | `inv_slot(item, count)` | 原版风格的物品栏格子。 |
| `Image` | `image(source)` | 物品或方块图标、GUI 精灵或纹理。参见[图像](#images)。yog-ui 0.37+。 |
| `Spacer` | `spacer()` | 不可见；设置 `flex` 可撑开同级元素。 |

`Row`/`Column` 内有 `x` 或 `y` 的子元素会脱离流式布局，像 `Canvas` 的子元素一样在指定位置放置（`Style::pos`、`.at(x, y)`；yog-ui 0.35.1+）。

### 尺寸计算

Row/Column 的子元素尺寸规则（yog-ui 0.35.3+；设计器预览采用同样规则）：

- 百分比 `w`/`h` 在各自轴上按容器的内容框计算一次，即容器尺寸减去 `padding`（ScrollView 还扣除 6px 的滚动条区域）。Row 和 Column 在任意嵌套深度都适用：`w="400" padding="0 10"` 的 Row 内，`w="50%"` 的子元素宽 190。若容器在该轴上仍是 `auto` 且正在测量（例如 Row 中的自动宽度 Row），百分比先按 `auto` 处理，直至容器确定最终尺寸。指定位置（`x`/`y`）的子元素也相对于内容框计算百分比，最多占用偏移后剩余区域。
- `flex` 将除其他子元素（固定尺寸、百分比、按内容定尺寸以及 `dock="right"`/`"bottom"`）和间距以外的剩余空间分给当前子元素。扩展后的尺寸保持不变，其内部也按该尺寸布局，所以里面的 `flex` 子元素同样会扩展。
- 自动高度、可扩展（`flex`）的 ScrollView 从 `min_h` 而非内容高度起算，恰好填满余下空间，其余内容可滚动。例如，标题下的 `<ScrollView flex="1">` 可以占满剩余高度。
- `auto` 容器的尺寸等于内容加内边距；`min_w`/`min_h` 是按内容定尺寸的控件下限。
- `margin` 是子元素外侧的留白（yog-ui 0.39+），适用于流式布局、停靠和定位的子元素以及网格单元格。
- Column 内的 `halign`、Row 内的 `valign` 控制该子元素在横轴上的位置，覆盖容器的 `align`。可选 `left`/`top`、`center`、`right`/`bottom` 或 `stretch`（尺寸为 `auto` 时填满宽度或高度）。对齐的子元素按内容宽度测量：Label 取文字所需宽度，而不是在 Column 的宽度处换行。Row 内的 `halign` 和 Column 内的 `valign` 不生效；这是排列方向，应使用 `flex`/`dock`。

<a id="grid"></a>

### 网格

`<Grid>` 对应 WPF/WinUI 的 `Grid`：它有行和列，每个子元素放入一个单元格。用它可以组合标题、列表与详情面板，无需嵌套堆叠面板和 `flex` 占位控件。

```xml
<Screen id="mymod:browser" width="320" height="200" padding="6">
    <Grid w="100%" h="100%" rows="Auto,*,22" columns="140,*" row_spacing="4" column_spacing="6">
        <Label Grid.ColumnSpan="2" text="@Strings.title" color="#FFFFFF" />
        <ScrollView Grid.Row="1" bg="#40000000" />
        <Column Grid.Row="1" Grid.Column="1" padding="4">
            <Label id="name" text="Name" />
        </Column>
        <Row Grid.Row="2" Grid.ColumnSpan="2" gap="4">
            <Spacer flex="1" />
            <Button text="Done" w="60" h="20" on_click="done" />
        </Row>
    </Grid>
</Screen>
```

**行和列。** `rows` 和 `columns` 使用逗号分隔尺寸：

| 尺寸 | 含义 |
|---|---|
| `Auto` | 适应内容：取其中最大的子元素。 |
| `*`、`2*`、`0.5*` | 按权重分配其他行列用完后剩余的空间：`2*` 是 `*` 的两倍。 |
| `26` | 固定大小，单位为 GUI 像素。 |

未指定 `rows` 时有一个 `*` 行；未指定 `columns` 时有一个 `*` 列（因此裸 `<Grid>` 的子元素互相叠放并填满网格）。需要尺寸限制时，采用 WPF 的属性元素形式。尺寸规则不变，省略 `height` 或 `width` 时为 `*`：

```xml
<Grid>
    <Grid.RowDefinitions>
        <RowDefinition height="Auto" />
        <RowDefinition min_height="40" />
    </Grid.RowDefinitions>
    <Grid.ColumnDefinitions>
        <ColumnDefinition width="2*" min_width="80" />
        <ColumnDefinition max_width="200" />
    </Grid.ColumnDefinitions>
    ...
</Grid>
```

同一轴只能用一种定义形式：同时写 `rows="..."` 和 `<Grid.RowDefinitions>` 会报错。`row_spacing` 与 `column_spacing` 对应 WinUI 的 `RowSpacing`/`ColumnSpacing`，在行、列之间加间距（默认 0）。

**单元格。** 子元素通过附加属性 `Grid.Row`、`Grid.Column`（从 0 开始，默认 0）、`Grid.RowSpan` 和 `Grid.ColumnSpan`（默认 1）指定位置。多个子元素可共用一个单元格，按顺序绘制。`yog build` 会拒绝越界的单元格或跨度、跨度 0、非 Grid 子元素使用 `Grid.*`，以及通过 `{x:Bind ...}` 绑定定义或单元格，因为网格形状在构建时固定。代码中构建的控件，其 `Cell` 则会像 WPF 一样限制在网格边界内。

**单元格内**，子元素可用的矩形等于单元格扣除 `margin`：

- `halign`/`valign` 为 `stretch` 时填满它，这是单元格中的默认值；显式设置 `w`/`h` 则保留该尺寸并居中，与 WPF 相同。
- `left`/`center`/`right`、`top`/`center`/`bottom` 按自身尺寸（以内容宽度测量，最大不超过单元格）放在对应位置。
- `x`/`y` 使子元素脱离单元格，像 Canvas 一样直接放入网格内容框。

**尺寸计算**采用 WPF 的算法（设计器预览相同），先列后行，分别计算两个轴：

1. 像素行或列取给定尺寸，受 `min`/`max` 限制；冲突时取 min。
2. `Auto` 行或列扩展至完全位于其中的最大子元素。跨越多个行或列的子元素只把尚缺的空间均摊给其中的 `Auto` 行或列；跨越 `*` 行或列的子元素不影响 `Auto` 的尺寸。
3. `*` 行或列按各自权重分配剩余空间。若某项超出 `min`/`max`，该项取对应限制，其余重新分配。

行按最终列宽测量，所以换行文本能得到正确高度。宽度或高度为 `auto` 的网格（无 `w`/`h`，或在 ScrollView 中）在该轴没有可分配的空间：`*` 行列按 `Auto` 对待，总尺寸为各行列尺寸加间距与内边距。因而 ScrollView 中的 `Grid` 会随内容变高并可滚动。若网格指定了高度，`*` 行不会随内容长高：放在该行 ScrollView 中的长列表会滚动，而不会将后续行挤出屏幕。

**部分名称为何用小写。** `.yui` 普通属性统一为小写 snake_case（`min_w`、`font_scale`、`on_click`），Grid 同样如此，如 `rows`、`columns`、`row_spacing`、`height`、`min_width`、`halign`、`margin`。属于 XAML 结构而非普通属性的内容保留 XAML 写法，使从 WPF 复制来的标记保持熟悉：属性元素（`<Grid.RowDefinitions>`）、定义元素（`<RowDefinition>`）以及命名其他元素属性的附加属性（`Grid.Row`、`Grid.ColumnSpan`）。普通属性误用 WPF 写法会报错并给出提示：`Height` → `height`，`HorizontalAlignment` → `halign`。

在代码中，同一个网格可写成 `widget::grid().rows([Track::auto(), Track::star(1.0), Track::px(22.0)]).cols(...).row_spacing(4.0)`，子元素使用 `.cell(row, col)` / `.span(rows, cols)`、`.halign(HAlign::Left)` 和 `.margin(t, r, b, l)`（`yog_api::ui`）。

## 属性

属性名取自生成代码调用的构建器方法。

**仅 `Screen`**

| 属性 | 默认值 | 含义 |
|---|---|---|
| `id` | 无（必填） | 界面 ID，格式 `<modid>:<name>`，用于 `register_ui`、`on_ui_render`、`open_ui`。 |
| `width`、`height` | 176、166 | 设计尺寸，单位为 GUI 像素。 |
| `anchor` | `center` | `center`、`top_left`、`top`、`top_right`、`left`、`right`、`bottom_left`、`bottom`、`bottom_right`，或 `fill`（整个窗口）。 |
| `modal` | `true` | `open_ui` 的 `modal`。 |
| `pause` | `false` | `open_ui` 的 `pause`。 |

**所有元素**

| 属性 | 值 | 含义 |
|---|---|---|
| `id` | 标识符 | 控件 ID（`Widget::find_mut`）；在 `ids` 中生成常量。 |
| `x`、`y` | 数值 | 容器内容框内（内边距以内）的位置。 |
| `w`、`h` | `80`、`50%`、`auto` | 尺寸：像素、容器尺寸的百分比，或按内容确定。 |
| `min_w`、`min_h` | 数值 | 最小尺寸（默认 4）。 |
| `flex` | 数值 | Row/Column 中剩余空间的分配权重。 |
| `dock` | `none` `fill` `left` `right` `top` `bottom` | 在 Row/Column 中停靠。 |
| `gap` | 数值 | 流式排列的子元素之间的间隔（默认 2）。 |
| `padding` | `4`、`4 8`、`1 2 3 4` | 内边距，采用 CSS 顺序（上、右、下、左）。 |
| `margin` | `4`、`4 8`、`1 2 3 4` | 外边距，顺序相同；用于 Row/Column 和网格单元格（yog-ui 0.39+）。 |
| `halign` | `left` `center` `right` `stretch` | 网格单元格（默认 `stretch`）或 Column 中的水平摆放方式（覆盖后者的 `align`）。 |
| `valign` | `top` `center` `bottom` `stretch` | 网格单元格（默认 `stretch`）或 Row 中的垂直摆放方式。 |
| `Grid.Row`、`Grid.Column`、`Grid.RowSpan`、`Grid.ColumnSpan` | 数值 | Grid 子元素的单元格。参见[网格](#grid)。 |
| `align` | `start` `center` `end` | 子元素在横轴上的对齐，也用于 Label 的文本对齐。 |
| `bg`、`color`、`focus_color` | `#RRGGBB`、`#AARRGGBB`、`0xAARRGGBB` | 背景色、文字色和焦点色。 |
| `font` | 字体 ID | 文本字体：由 Yog 绘制的模组 `.yfont`（如 `mymod:font/fancy`），或使用 Yog 别名的游戏字体：`yog:font/default`（默认）、`yog:font/uniform`（Unifont）、`yog:font/alt`（附魔台）、`yog:font/illageralt`。不接受游戏自己的 ID（如 `minecraft:alt`）。在设计器中，字体属性的 **…** 可将游戏字体复制到 `content/font/` 中编辑（`yog import font <alias>`），并改用副本。 |
| `font_scale` | 数值 | 文字尺寸倍率。 |
| `shadow` | `true`/`false` | Minecraft 文本下的投影；与原版按钮和标签一样默认打开，`shadow="false"` 可关闭。 |
| `no_wrap`、`enabled` | `true`/`false` | 分别控制文本是否限为单行，以及是否响应点击和焦点。 |
| `ellipsis` | `true`/`false` | 单行文本过宽时用 `...` 截断（yog-ui 0.35.2+）。 |
| `focus_style` | `outline` `fill` `none` | 焦点指示方式。 |
| `on_click` | 字符串 | `click()` 返回的事件；在 `events` 中生成常量。 |

专用属性：`text`（Label、Button、TextBox），`placeholder`、`max_length`、`on_change`、`on_submit`（TextBox），`rows`、`columns`、`row_spacing`、`column_spacing`（Grid），`item`（ItemSlot、InvSlot），`count`（InvSlot），`source`、`stretch`、`uv`、`tint`（Image，参见[图像](#images)）。未知元素或属性会导致错误，`yog ui gen`/`yog build` 会报告行号。

**资源与翻译。** 构建控件树时，以 `@` 开头的 `text` 或 `placeholder` 按玩家语言查找：`text="@Strings.screen.title"` 取 `resources/Strings.yres` 中的文本；`@lang:gui.done` 可引用任意翻译键；`@item:minecraft:stick`（也可用 `@block:`、`@entity:`）取对应内容的名字。用 `@@` 表示字面量 `@`（`text="@@home"` 显示 `@home`）。Image 的 `source="@Icons.logo"` 引用 `resources/Icons.yres` 中的图像。参见 [`.yres` 资源文件](yres.md)。设计器按 IDE 的语言显示文本。

设计器从不重写整个文件：编辑只修改涉及的属性或元素（增删属性时会重新排版起始标签），其余注释、属性顺序和手工排版保持不变。

<a id="images"></a>

## 图像

`<Image source="…">` 显示由 **Yog 图像源**命名的图像，不接受原始 Minecraft 资源路径。宿主根据当前 Minecraft 版本和加载器解析图像源（`draw2d_image`，yog-abi 0.27 / ABI 次版本 34），所以同一个模组二进制文件在 1.20.1 和 1.21.x，以及 Fabric、NeoForge 和 Forge 上可以画出同样的图像。

| 图像源 | 显示内容 |
|---|---|
| `item:<id>` | 通过游戏物品渲染器绘制的物品图标（含 3D 方块物品和模组物品）：`item:apple`、`item:mymod:wand`。 |
| `block:<id>` | 方块的物品形态：`block:crafting_table`。 |
| `sprite:<name>` | 使用 Yog 稳定名称的原版 GUI 精灵（见下表）：`sprite:button`、`sprite:icon/heart`。 |
| `mod:<path>` | 当前模组的图像 `assets/<mod id>/textures/<path>.png`：`mod:gui/logo`。由 `yog build` 补上模组 ID。 |
| `<ns>:<path>` | `assets/<ns>/textures/<path>.png`，即其他模组的图像（也可以显式指定自己的）：`othermod:gui/logo`。 |
| `<ns>:textures/<path>.png` | 不接受：原始资源路径随游戏版本而变。`yog build` 报错时会提示对应别名（`minecraft:textures/item/apple.png` → `item:apple`，`mymod:textures/gui/logo.png` → `mymod:gui/logo`）。 |

没有命名空间的 ID 使用 `minecraft:`。未知精灵名会导致构建错误；游戏中找不到的图像会记录一次日志并跳过。

| 属性 | 值 | 含义 |
|---|---|---|
| `source` | 图像源 | 要显示的图像（必填）。 |
| `stretch` | `None` `Fill` `Uniform` `UniformToFill` | 与 WPF 一样，控制图像如何填充控件。`None`：原始尺寸居中，超出时裁剪；`Fill`：填满矩形，不保持比例；`Uniform`（默认）：保留比例，尽可能放大并居中；`UniformToFill`：保留比例、覆盖矩形并裁剪超出部分（仅纹理支持，物品和精灵按 `Uniform` 处理）。不区分大小写。 |
| `w`、`h` | 尺寸 | 控件的矩形。若省略，采用图像原始尺寸（物品 16×16、精灵自身尺寸或纹理像素尺寸）。 |
| `uv` | `u v w h` | 显示纹理的一部分，单位为图像像素，用于精灵图集。仅适用于纹理。 |
| `tint` | 颜色 | 与图像颜色相乘（`#AARRGGBB`）。物品不着色。 |

图像以最近邻方式绘制，保证像素画清晰；与其他控件一样会被滚动视图裁剪。

在 Rust 中，可用 `widget::image(source).stretch(Stretch::Fill).region([u, v, w, h]).tint(c)`，或在 yog-ui 外使用 `Draw2D::image(source, x, y, w, h)` / `Draw2D::image_region`。

### 精灵

GUI 精灵有稳定的 Yog 名称。在 1.20.2+ 中，名称对应 GUI 精灵图集（`assets/minecraft/textures/gui/sprites/<atlas id>.png`）；在 1.20.1 中，对应 `textures/gui/widgets.png`、`icons.png` 等文件的区域（拉伸时使用九宫格缩放，与图集自身的缩放方式相同）。列表见 `yog_gfx::image::SPRITES`；`sprite:<ns>:<atlas id>` 可直接指定任意图集精灵（仅 1.20.2+）。

| 图像源 | 内容 | 尺寸 | 1.20.2+ 图集 ID |
|---|---|---|---|
| `sprite:button` | 按钮背景 | 200×20 | `widget/button` |
| `sprite:button_hover` | 悬停或聚焦的按钮背景 | 200×20 | `widget/button_highlighted` |
| `sprite:button_disabled` | 禁用的按钮背景 | 200×20 | `widget/button_disabled` |
| `sprite:scrollbar` | 滚动条滑块（创造模式物品栏） | 12×15 | `container/creative_inventory/scroller` |
| `sprite:scrollbar_disabled` | 禁用的滚动条滑块 | 12×15 | `container/creative_inventory/scroller_disabled` |
| `sprite:checkbox` | 未选中的复选框 | 20×20 | `widget/checkbox` |
| `sprite:checkbox_checked` | 已选中的复选框 | 20×20 | `widget/checkbox_selected` |
| `sprite:hotbar` | 快捷栏 | 182×22 | `hud/hotbar` |
| `sprite:hotbar_selection` | 快捷栏选中框 | 24×23 | `hud/hotbar_selection` |
| `sprite:crosshair` | 准星 | 15×15 | `hud/crosshair` |
| `sprite:xp_bar` | 空经验条 | 182×5 | `hud/experience_bar_background` |
| `sprite:xp_bar_progress` | 满经验条 | 182×5 | `hud/experience_bar_progress` |
| `sprite:icon/heart` | 心 | 9×9 | `hud/heart/full` |
| `sprite:icon/heart_half` | 半颗心 | 9×9 | `hud/heart/half` |
| `sprite:icon/heart_empty` | 空心槽 | 9×9 | `hud/heart/container` |
| `sprite:icon/food` | 饥饿值图标 | 9×9 | `hud/food_full` |
| `sprite:icon/food_half` | 半个饥饿值图标 | 9×9 | `hud/food_half` |
| `sprite:icon/food_empty` | 空饥饿值槽 | 9×9 | `hud/food_empty` |
| `sprite:icon/armor` | 护甲 | 9×9 | `hud/armor_full` |
| `sprite:icon/armor_half` | 半格护甲 | 9×9 | `hud/armor_half` |
| `sprite:icon/armor_empty` | 空护甲槽 | 9×9 | `hud/armor_empty` |
| `sprite:icon/air` | 氧气泡 | 9×9 | `hud/air` |
| `sprite:icon/air_bursting` | 破裂的氧气泡 | 9×9 | `hud/air_bursting` |
| `sprite:slot` | 物品栏格子（18×18） | 18×18 | 由 Yog 绘制 |

设计器的**图像源**属性提供当前模组的纹理、精灵列表、游戏物品和方块，并显示预览。使用原始路径时会提示应该用哪个别名。

<a id="generated-code"></a>

## 生成的代码

`src/main_menu.yui` 对应 `obj/generated/main_menu.g.rs`；`src/screens/options.yui` 对应 `obj/generated/screens/options.g.rs`。每次运行 `yog build`、`yog check`、`yog ui gen` 或在 Yog-IDLE 中保存 `.yui` 时都会生成。文件以 `// <auto-generated>` 开头，不提交到 Git（`obj/` 已被忽略）。后台代码用以下方式引入：

```rust
yog_api::ui_include!("main_menu");          // src/main_menu.yui
yog_api::ui_include!("screens/options");    // src/screens/options.yui
```

即 `include!(concat!(env!("CARGO_MANIFEST_DIR"), "/generated/<name>.g.rs"))`。`obj/` 是生成的模组 Cargo 包，所以这个路径无需配置，在 `yog build`、`obj/` 下的 `cargo clippy` 和 rust-analyzer 中解析一致。`yog build` 会让 VS Code 的 rust-analyzer 指向 `obj/Cargo.toml`，从而为生成的 `ids`、`events` 和函数提供补全和跳转。

在 Yog-IDLE 的项目资源管理器中，生成的文件嵌套在对应 `.yui` 下，使用灰色斜体，打开时为只读并提示文件由工具生成。代码搜索（Ctrl+T）会为它的符号建立索引；勾选**包含生成的文件**后，在文件中查找也会搜索它。

生成的代码定义了：

- `ID`、`WIDTH`、`HEIGHT`：界面 ID 和设计尺寸。
- `mod events` / `mod ids`：每个 `on_click`、`on_change`、`on_submit` 和 `id` 对应的 `&str` 常量。
- `build() -> Widget`：构建控件树。
- `root(screen_w, screen_h)` / `root_with(.., customize)`：为窗口布局好的 `UiRoot`，按 `anchor` 放置界面；`customize` 可在布局前修改控件树（文本、启用状态等）。
- `render(gfx)` / `render_with(gfx, customize)`：绘制界面（在 `on_ui_render` 中调用）。
- `click(event) -> Option<String>`：根据上次绘制做命中检测，返回 `"click:X:Y"` 界面事件位置下控件的 `on_click`。
- `with_last(|ui| ...)`：取得上一次绘制的布局，供需要矩形或滚动状态的事件处理程序使用（`ui.find_node(ids::LIST)`）。
- `text_box(id, &mut state, event) -> TextBoxEvent`：把界面事件传给文本框（参见[文本框](#text-boxes)）。
- `open()`：调用 `open_ui(ID, modal, pause)`。
- `close()`：若界面已打开，则像 Esc 一样关闭（`close_ui(ID)`，yog-api 0.88+），适用于完成或取消按钮。

后台代码模块示例：

```rust
// src/main_menu.rs
yog_api::ui_include!("main_menu");

pub fn register(registry: &mut yog_api::Registry) {
    registry.on_ui_render(ID, |gfx| {
        render_with(gfx, |root| {
            if let Some(title) = root.find_mut(ids::TITLE) {
                title.set_text("Hello!");
            }
        });
    });
    registry.register_ui(ID, |_ui_id, event| {
        if click(event).as_deref() == Some(events::PLAY) {
            // ...
        }
    });
}
```

### 运行时内容与滚动

仅在运行时出现的内容（比如每个物品一行）由后台代码加入，就像 WinForms 在代码中向面板添加控件。先在标记中给容器一个 `id`，再在 `render_with` 的 `customize` 中填充它（`root.find_mut(ids::LIST)`），加入具有各自 `on_click` 的 `yog_api::ui::widget::...` 子控件，例如 `"select:3"`；之后 `click()` 会返回该值。

`ScrollView` 根据控件的 `style.scroll_y` 滚动。为每个滚动视图保存一个 `yog_api::ui::ScrollState`，渲染时由 `offset` 设置 `scroll_y`，并先把界面事件交给它：

```rust
static LIST: Mutex<ScrollState> = Mutex::new(ScrollState::new());

registry.on_ui_render(ID, |gfx| render_with(gfx, |root| {
    let list = root.find_mut(ids::LIST).unwrap();
    list.style.scroll_y = LIST.lock().unwrap().offset;
    list.children = rows();
}));
registry.register_ui(ID, |_, event| {
    // wheel (`scroll:DY`), scrollbar click/drag/release
    let scrolled = with_last(|ui| {
        ui.find_node(ids::LIST)
            .is_some_and(|n| LIST.lock().unwrap().handle(event, n, 20.0))
    });
    if scrolled == Some(true) {
        return;
    }
    // ... click(event)
});
```

<a id="text-boxes"></a>

### 文本框

`TextBox` 的文本、光标、选区和焦点保存在后台代码中，每个框有一个 `yog_api::ui::TextBoxState`（类似 `ScrollState`）。渲染时对控件调用 `apply`，先把界面事件交给它。`text_box()` 在上一次绘制的布局中查找文本框：

```xml
<TextBox id="search" w="100%" h="16" placeholder="Search..." max_length="64" on_change="search" />
```

```rust
static SEARCH: Mutex<TextBoxState> = Mutex::new(TextBoxState::new());

registry.on_ui_render(ID, |gfx| render_with(gfx, |root| {
    SEARCH.lock().unwrap().apply(root.find_mut(ids::SEARCH).unwrap());
}));
// Returning `true` marks a key/char event as used, so the game skips its
// own handling of it (Esc closing the screen, E closing an inventory...).
registry.register_ui(ID, |_, event| {
    let mut search = SEARCH.lock().unwrap();
    match text_box(ids::SEARCH, &mut search, event) {
        TextBoxEvent::Changed => refilter(search.text()),
        TextBoxEvent::Submitted => { /* Enter */ }
        TextBoxEvent::Handled => {}
        TextBoxEvent::Ignored => return click(event).is_some(),
    }
    true
});
```

点击会将焦点和光标放入文本框，拖动可选中文本。有焦点时可输入文字，使用 Backspace/Delete、Left/Right/Home/End（Shift 选中，Ctrl 按词移动）、Ctrl+A/C/X/V，以及 Enter（`Submitted`）。第一次按 Esc 只解除焦点，事件被消费，界面继续打开；第二次才关闭。文本会水平滚动以保持光标可见；聚焦时边框变白（或使用 `focus_color`），文本为空时以灰色显示 `placeholder`。`max_length` 限制字符数（0 表示不限）。

按键和输入字符分别作为 `key:KEY:MODS`（GLFW 键码和修饰键位标志）与 `char:CODEPOINT` 界面事件交给处理程序（yog runtime 0.96+，ABI 0.33）。

使用 `x:ViewModel` 的界面不需要这些代码，参见下一节。

在模组的 `Mod::register` 中调用 `main_menu::register(registry)`，然后用 `main_menu::open()` 打开界面，或通过 `registry.register_menu_entry("Main Menu", main_menu::ID)` 提供菜单入口。

## 视图模型界面

`<Screen ... x:ViewModel="MyVm">` 将界面切换到 [yog-kit](mvvm.md)：支持 `{x:Bind ...}` 绑定、`command="{x:Bind method()}"`、双向绑定的文本框和开关、带条目模板的 `ListView`/`ItemsControl`/`ContentPresenter`、`<Screen.Resources>` 样式，以及 `hover:`/`checked:` 等状态属性。后台代码只需要视图模型结构体；文本框、滚动、焦点和键盘导航无需额外代码。生成文件不再包含上文的函数，而是提供 `register(registry)`（返回 `ScreenHandle`）、`open()`、`close()`、`ID` 和 `ids`。这里不允许使用 `on_click`、`on_change` 或 `on_submit`。完整参考见 [mvvm.md](mvvm.md)；Yog-Modlist 的 `src/mod_list.yui` 和 `src/mod_list.rs` 是完整示例。

<a id="components"></a>

## 组件

模组可复用的自定义控件（相当于 WPF 用户控件）也是 `.yui` 文件，根元素用 `<Component>` 而不是 `<Screen>`。在标记中声明属性和事件，然后写**一个**主体元素，通过 `{x:Bind ...}`（[视图模型](mvvm.md)绑定语法）绑定它们。通过**添加 > 新建项 > 组件 (.yui)** 创建。Yog-Modlist 的 `src/pill.yui` 和 `src/stat_bar.yui`（以及 `stat_bar.rs`）是完整示例。

```xml
<Component name="StatBar" description="@Strings.component.stat_bar" icon="item:experience_bottle"
           design_w="120" design_h="16">
    <Property name="label" type="text" default="Progress" doc="Caption above the bar"/>
    <Property name="value" type="number" default="0.5" doc="Filled fraction, 0..1"/>
    <Property name="fill" type="color" default="#FF55C055" category="Appearance"/>
    <Event name="on_select" doc="Raised when the bar is clicked"/>
    <Column min_w="60" gap="2" on_click="{x:Bind on_select}">
        <Label text="{x:Bind caption()}" d:text="Loaded 50%" no_wrap="true"/>
        <Row w="100%" h="5" bg="#FF303030">
            <Spacer w="{x:Bind filled()}" h="100%" bg="{x:Bind fill}"/>
        </Row>
    </Column>
</Component>
```

在任意界面或其他组件中都能像内置元素一样使用它，例如 `<StatBar x="8" y="30" w="120" label="Loaded" value="0.75"/>`。在实例中设置通用属性（`x`、`y`、`w`、`h`、`bg`、`padding`、`on_click` 等）会作用于主体的根元素；组件自己声明的属性则属于该组件。

**`<Component>`** 定义类型及其设计器元数据（相当于 WPF 的设计时属性）。文本可使用 `@Set.key` 资源引用，以支持翻译，参见 [yres.md](yres.md)。

| 属性 | 含义 |
|---|---|
| `name` | 元素名和 Rust 类型名，使用 PascalCase；默认来自文件名，例如 `stat_bar` → `StatBar`。 |
| `display_name` | 工具箱中显示的名称（默认 `name`）。 |
| `description` | 工具箱的提示文本及属性面板中实例的说明。 |
| `icon` | 工具箱图标：Yog 图像源（`item:…`、`block:…`、`sprite:…`、`mod:…`）或 `@Icons.x`；默认使用通用图标。 |
| `category` | 工具箱类别（默认 *&lt;mod&gt; Components*）。 |
| `toolbox` | `false` 时不显示在工具箱中，适用于只在其他组件内部使用的部件。 |
| `design_w`、`design_h` | 编辑时的设计器画布尺寸（默认 120×40），也是从工具箱拖入后实例的 `w`/`h`（未设置时不指定实例尺寸）。 |
| `d:bg` | 只在设计器中绘制的背景。 |

**`<Property name type default doc category options>`**：`name` 使用 snake_case，且不能与通用属性重名。`type` 可以是 `text`（默认）、`number`（f32）、`int`（i64）、`bool`、`color`（`#RRGGBB` / `#AARRGGBB`，u32）、`choice`（`options="a, b, c"` 中的一项，String）、`image`（图像源）。实例未指定值时（也包括设计器中）使用 `default`；`doc` 和 `category`（默认组件名）用于实例的属性面板。**`<Event name doc category>`** 声明由组件触发的事件：实例可指定名称（`on_select="pick_mod"`），主体转发它（`on_click="{x:Bind on_select}"`）。

**绑定**：`{x:Bind prop}` 读取属性；其他表达式（`{x:Bind caption()}`、`{x:Bind value * 100.0}`）是以生成结构体的组件为 `self` 执行的 Rust 代码，方法可写在可选的后台代码中。绑定在构建界面控件树时对每个实例求值一次（`Mode=OneTime`）。可绑定：`text`、`placeholder`、`source`、`item`、`count`、`bg`、`color`、`focus_color`、`tint`、`enabled`、`visible`、`shadow`、`w`、`h`（数值表示 px，也支持 `Units`、`"50%"`、`"auto"`）、`gap`、`flex`、`min_w`、`min_h`、`font_scale`、`on_click`/`on_change`/`on_submit`，以及嵌套组件的属性。`d:<attr>` 只在设计时生效：设计器会优先显示该值（例如为无法求值的绑定提供示例文本），而生成代码忽略它。

**生成的代码**：`yog build` / `yog check` / `yog ui gen`（yog-cli 0.28.2+、yog-ui 0.38.2+、yog-api 0.90.2+）生成 `obj/generated/<path>.g.rs`。其中包括 `pub struct StatBar`（每个属性对应一个有类型的 `pub` 字段）、`from_props`、`view()`、`yog_api::ui::component::Component` 的实现（`NAME`、`DOC`、`DISPLAY_NAME`、`ICON`、`CATEGORY`、`DESIGN_SIZE`、`TOOLBOX` 常量和 `PROPS` 为设计器宿主提供上述元数据），以及注册代码。有 `<name>.rs` 后台代码的组件在该文件中引入生成代码：

```rust
yog_api::ui_include!("stat_bar");

impl StatBar {
    fn caption(&self) -> String { format!("{} {}%", self.label, (self.value * 100.0).round()) }
    fn filled(&self) -> yog_api::Units { yog_api::Units::Percent(self.value.clamp(0.0, 1.0) * 100.0) }
}
```

在 `lib.rs` 中添加 `mod stat_bar;`。没有后台代码的组件在 `src/lib.rs` 里通过一个 `yog_api::ui_components!();` 一并编译（来自 `obj/generated/components.g.rs`；漏掉时 `yog build` 会警告）。

**在设计器中**

- **工具箱**始终列出当前模组的组件，归在 *&lt;mod&gt; Components* 或自定义 `category` 下，显示图标、名称和说明提示。即使没有打开 `.yui`，也会以灰色显示。列表随文件添加、重命名和删除自动更新；编辑组件自身的 `.yui` 时不会提供该组件。
- **实例按实际效果绘制。** 如果绑定只读取属性，设计器直接展开标记，无需构建；修改 `.yui` 会更新所有实例。如果绑定调用代码，则由模组本身负责绘制：IDE 为宿主机器构建模组（`yog designer-lib`，编辑完成后短暂延时触发，工具箱显示 *Building designer library…*），并将其加载到独立宿主进程。这样模组 panic 或崩溃不会导致 IDE 退出。这要求 IDE 与模组的 yog-ui ABI 匹配。遇到未知组件、构建失败或组件 panic 时，会显示带原因的红色占位框。
- 实例的**属性**按类别显示（颜色有色块，`choice` 用列表，`bool` 用复选框）。事件在“事件”分类下，其后是通用布局和外观属性。组件说明会出现在标题的提示及说明窗格中。
- **编辑组件自身的 `.yui`** 和编辑界面类似：画布尺寸为 `design_w`×`design_h`，主体根据属性默认值绘制（`d:` 优先；文本内的代码绑定显示为 `{expr}`）；新控件添加到主体内。在文档大纲或 XAML 选中根节点、`<Property>` 或 `<Event>`，就能在属性面板修改元数据和声明。和界面一样，项目资源管理器将 `stat_bar.rs` 与生成的 `stat_bar.g.rs` 嵌套在 `stat_bar.yui` 下。

<a id="designer"></a>

## 设计器

标签页采用 Visual Studio XAML 设计器的**设计与 XAML**分栏布局；标签栏按钮可切换到仅显示设计器或仅显示 XAML。分栏模式下：

- **设计 / ⇅ / XAML** 位于分隔处：点选标签可聚焦对应窗格（折叠时切换显示），⇅ 交换窗格；右侧按钮切换垂直或水平分栏，并可折叠或展开。布局和分隔条位置会记住。
- **双向同步**：XAML 编辑短暂停顿后更新设计器。标记无效时，保留最后有效的布局，并显示*无效标记*提示，点击可跳到错误处。设计器改动以补丁写入 XAML，每次操作单独进入撤销历史；在任一窗格按 Ctrl+Z 都能撤销两类编辑。
- **选区同步**：选中控件会在 XAML 中标记相应标签并移动光标；将光标移入标签则选中对应控件，属性和文档大纲也随之更新。
- **XAML 编辑**：支持高亮、自动闭合标签，以及元素名、属性名、枚举值和布尔值的补全（说明与属性面板相同）。
- **GUI 尺寸 / 缩放**：按选定的 GUI 分辨率（游戏窗口尺寸除以 GUI 缩放比例）和缩放倍数绘制。
- **与游戏内一致**：画面来自模组实际用于渲染的 `yog-ui`。设计器从 `.yui` 构建与生成 `.g.rs` 相同的控件树，由 yog-ui 布局并绘制到用于记录绘制调用的 `YogGfxApi`，然后用 Minecraft 自带的字体（位图、Unifont、`font=` ID，例如 `yog:font/alt`、`§` 格式码及投影）和纹理、物品进行光栅化。资源在运行时从本地客户端 JAR（`~/.minecraft/versions`、加载器的 Gradle 缓存）和资源索引读取，不会复制进项目。模组自己 `assets/` 下的纹理和字体优先于原版。选择手柄、对齐线及容器或占位控件的虚线轮廓会覆盖在 yog-ui 的实际矩形上。找不到客户端 JAR 时会显示提示，并使用近似效果（由移植 yog-ui 布局的 `layout.ts` 和临时 CSS 字体提供）。
- **预览**（工具栏）：界面会像游戏中一样响应鼠标和键盘。可以悬停、按下按钮，通过 yog-ui 的 `ScrollState` 用滚轮或滚动条滚动 ScrollView，也可以向 TextBox 输入文字（遵循 `max_length`，Enter 提交）。事件不会执行，而是显示在工具栏和“输出 > 常规”中，例如 `click: filter_all`、`change: search "abc"`。退出预览会重置状态；默认是设计模式。
- **事件处理程序**：像 Visual Studio 一样，双击 Button、TextBox 或任何带 `on_click` 的控件，可跳到其处理程序。如尚未命名，先添加 `on_click="<id>_click"`，然后在界面的后台代码 `<name>.rs` 中向 `match` 添加 `events::<NAME> => <name>(),` 分支和空的 `fn <name>()`。如果后台代码文件不存在，则新建带有 `ui_include!`、`on_event`、`register` 的文件，并将光标定位到事件处理程序。已有处理程序则直接打开。属性面板的**事件**类别（On Click / On Change / On Submit）也会提供一个新名称，输入名称的效果相同。
- **选择**：单击选择；Ctrl/Shift+单击可追加；在空白处拖动可框选；Esc 选择父元素；Ctrl+A 选择界面的子元素。
- **移动 / 调整大小**：拖动位置；拖动主选中项的手柄可调整尺寸。可以吸附到同级元素、容器和 2px 网格（由吸附开关控制；按住 Alt 暂停）。拖入另一个容器会将控件移过去。在 Row/Column 中，释放位置决定流式布局顺序；在 Grid 中决定单元格（设置 `Grid.Row`/`Grid.Column`，离开网格则移除 `Grid.*` 属性）。
- **网格**：与 Visual Studio 一样，每个网格的行列之间有虚线。选中的网格（或选中控件所属的网格）上方和左侧显示各列、行的尺寸（`Auto`、`2*`、`26`；提示显示像素数）。点击标尺在指针位置添加分隔线，划分对应的行或列，后面的子元素保持所在单元格。沿标尺拖动分隔线手柄可调整相邻两行或两列的尺寸（`*` 仍为 `*`，只改变权重，其他变为像素值）。右键可选择 Auto、*、像素，插入或删除行列，或打开集合编辑器。属性面板中的**行**/**列**可输入简写列表（`Auto,*,26`），其 **…** 打开 RowDefinition/ColumnDefinition 编辑器，可改尺寸、最小值、最大值和顺序。网格子元素显示**行**、**列**、**行跨度**和**列跨度**。设计器会保留文件原有写法（`rows="..."` 或 `<Grid.RowDefinitions>`）；需要设置尺寸限制时才切换为元素形式。
- **键盘**：方向键移动 1px（Ctrl 为 8px），Shift+方向键调整大小；在 Row/Column 中改变控件顺序，在 Grid 中移到相邻单元格。画布、工具箱、文档大纲或属性面板均支持 Delete、Ctrl+X/C/V、Ctrl+D（复制选中项）、Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z（撤销/重做，“编辑”菜单也有）。每个操作对应一步撤销；撤销会恢复该操作前的选区。
- **工具箱**：将控件拖到画布，或者双击以加入所选容器。这里也列出模组自己的[组件](#components)。
- **属性**：按类别显示选中项的所有属性。多选时只显示共有属性。

尚未接入运行中的游戏实时预览。可通过运行时控制套接字实现：保存时使用 `--local-api` 重新构建并发送 `{"cmd":"hot_reload",...}`，新生成的 `.g.rs` 会随模组一起加载。
