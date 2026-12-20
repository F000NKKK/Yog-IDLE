# 视图模型界面（yog-kit）

在 `.yui` 的根元素上写入 `x:ViewModel="MyVm"`，编译生成的就是 [`yog-kit`](https://crates.io/crates/yog-kit) 视图，而不是 [YUI 指南](yui.md)中的普通 `build()`／`render()` 函数。标记既定义布局，也定义绑定、命令和列表等连接关系（`{x:Bind ...}`）。后台代码用普通 Rust 结构体维护界面的状态和逻辑。渲染、命中测试、滚动、文本输入框、焦点、键盘导航、列表虚拟化及选择均由 yog-kit 处理。

模组需要在 `yog.toml` 中声明依赖：

```toml
[dependencies]
yog-kit = "0.3"
```

`YOG_API_PATH`（由 `dev.sh --local-api` 设置）也会让 yog-kit 使用本地检出的代码。

视图模型界面可使用任意布局元素，包括 [`<Grid>`](yui.md#grid)。划分页眉、内容、页脚，或在列表一旁放置详情面板时，可使用一个带 `rows`／`columns` 的 `Grid`，而无需嵌套多个 `Row`／`Column`（参见 `Yog-Modlist/src/mod_list.yui`）。

## 示例

```xml
<Screen id="mymod:counter" width="160" height="60" x:ViewModel="CounterVm">
    <Screen.Resources>
        <Color x:Key="Accent" value="#FFD700"/>
        <Style x:Key="Btn" target="Button" w="40" h="14" bg="#FF333333" hover:bg="#FF555555"/>
    </Screen.Resources>
    <Column w="100%" h="100%" padding="6" gap="4">
        <Label x:Name="count" text="{x:Bind count_text()}" color="@Accent"/>
        <TextBox x:Name="name" w="100%" h="14" text="{x:Bind name, Mode=TwoWay}" placeholder="@Strings.name_hint"/>
        <Row gap="4">
            <Button x:Name="add" style="@Btn" text="+1" command="{x:Bind add(1)}"/>
            <Button style="@Btn" text="@Strings.close" command="{x:Bind cx.close()}"/>
        </Row>
    </Column>
</Screen>
```

```rust
// src/counter.rs
yog_api::ui_include!("counter");

use yog_kit::prelude::*;

#[derive(Default)]
struct CounterVm {
    count: u32,
    name: String,
}

impl ViewModel for CounterVm {}

impl CounterVm {
    fn count_text(&self) -> String {
        format!("{}: {}", self.name, self.count)
    }
    fn add(&mut self, n: u32) {
        self.count += n;
    }
}
```

```rust
// lib.rs, in Mod::register
counter::register(registry);          // -> ScreenHandle<CounterVm>
registry.register_menu_entry("Counter", counter::ID);
```

## 生成的 API

由 `ui_include!` 引入的 `.g.rs` 文件定义了：

- `ID`、`WIDTH`、`HEIGHT` 和 `mod ids`（每个 `x:Name`／`id` 对应一个 `&str`）；
- 实现了 `yog_kit::View` 的私有 `View`（`type Vm = CounterVm`）；
- `register(registry) -> ScreenHandle<Vm>`，视图模型由 `<Screen>` 的 `x:Create="expr"` 构造，否则使用 `Default`；
- `register_with(registry, vm)`、`handle()`；
- `open()` 和 `close()`。

`ScreenHandle` 实现了 `Clone + Send`。可在任意位置（例如数据包处理器或另一个线程）调用 `handle.update(|vm| ...)` 修改视图模型，界面会在下一帧重绘。可用 `handle.read(|vm| ...)` 读取它。

## `ViewModel`

所有钩子都是可选的：

| 钩子 | 时机 |
|---|---|
| `on_open(&mut self, cx)` | 界面打开时（此时所有模组已加载，可在这里读取数据） |
| `on_close(&mut self, cx)` | 界面关闭时 |
| `on_back(&mut self, cx) -> bool` | 没有元素获得焦点时按 Esc；返回 `true` 则保持界面打开 |
| `customize(&self, root)` | 绑定完成后、布局前，用于必须直接调整元素树的情况 |

命令和钩子中的 `Cx` 提供 `close()`、`navigate(id)`／`navigate_to::<OtherView>(|vm| ...)`（打开另一界面并初始化其视图模型）、`back()`、`focus(id)`、`handle()` 和 `invalidate()`。

## 绑定

`attr="{x:Bind expr[, Mode=OneWay|TwoWay|OneTime][, BindBack=method][, Fallback=value]}"`

`expr` 是一门编译为 Rust 的小型表达式语言。生成代码中的 `// @yui file:line` 注释可帮助定位类型错误对应的 `.yui` 行。支持以下表达式：

- 路径和调用：`count`、`count_text()`、`state.name`、`has(Filter::Yog)`。不带前缀的名称指视图模型的字段或方法；列表项模板中则指列表项，在这种模板里用 `vm.x` 访问视图模型。
- `Type::f(args)`，例如 `Strings::details_id(id)`；作为参数传入的字段按引用传递（`&vm.id`）。
- 字面量 `1`、`1.5`、`true`、`'text'`；以及 `!x`、`a == b`、`a != b`。
- `a?.b`：链条中出现 `None` 时使用 `Fallback`，未指定时采用默认值。

其他逻辑应放到视图模型的方法里。视图模型发生变化的帧会重新求值绑定；只更新值实际变化的控件。

| 属性 | 值 |
|---|---|
| `text`（Label、Button、TextBox）、`placeholder`、`item`、`source` | 任意实现 `Display` 的类型 |
| `bg`、`color`、`focus_color` | `u32`，格式 `0xAARRGGBB` |
| `enabled`、`visible`、`checked`（Button／ToggleButton） | `bool` |
| `w`、`h` | `Into<Units>`（`f32` 表示像素） |
| `gap`、`flex`、`font_scale`、`min_w`、`min_h` | 数值 |
| `count`（InvSlot） | 整数 |
| `scroll_key`（ScrollView、ListView） | 任意实现 `Hash` 的类型；它改变后，视图滚回顶部 |

每次更新都会重新查找 `text="@Strings.name"` 对应的 `.yres` 文本，因此会随游戏语言切换。

**双向绑定：** `TextBox text="{x:Bind search, Mode=TwoWay}"` 将输入的内容写回字段（或调用 `BindBack=method(String)`）；单击设置了 `ToggleButton checked="{x:Bind dark, Mode=TwoWay}"` 的按钮会翻转对应字段。

## 命令

Button、ToggleButton 或任意其他元素（该元素会变为可点击、可聚焦）上的 `command="{x:Bind method(args)}"` 会调用视图模型；也支持 `cx.close()` 等 `Cx` 调用。TextBox 按 Enter 时执行命令。在列表项模板中，命令必须以 `vm.` 或 `cx.` 开头，传入的列表项字段会从被点击的列表项中克隆，例如 `command="{x:Bind vm.remove(id)}"`。

视图模型界面不能使用 `on_click`、`on_change` 或 `on_submit`。

## 列表

```xml
<ListView w="100%" flex="1" items="{x:Bind visible()}" key="{x:Bind id}"
          selected="{x:Bind selected_id(), BindBack=select}" item_height="24">
    <ListView.ItemTemplate>
        <DataTemplate x:DataType="ModEntry">
            <Column w="100%" selected:bg="#883A3A5A">
                <Label text="{x:Bind name}"/>
            </Column>
        </DataTemplate>
    </ListView.ItemTemplate>
    <ListView.Empty>
        <Label text="{x:Bind empty_text()}"/>
    </ListView.Empty>
</ListView>
```

- `ListView` 是可滚动、虚拟化、可选择的列表。设置 `item_height` 时仅创建可见行，各行必须符合此高度。通过鼠标或 Up/Down/PageUp/PageDown/Home/End 选择时，列表会滚到选中的行。`items` 接受任意 `IntoIterator`（例如 `&Vec<T>` 或返回迭代器的方法）。`key` 在更新之间标识同一行，默认为行号；`selected`（`Option<K>`）与 `key` 比较。可通过 `BindBack=method(K)` 或 `Mode=TwoWay`（绑定到 `Option<K>` 字段）回写选择。
- `ItemsControl` 类似，但不支持滚动和选择；`orientation="horizontal"` 表示横向排列。
- `ContentPresenter content="{x:Bind selected()}"` 用模板呈现 `Option<T>`；没有内容时不显示任何内容，或显示 `ContentPresenter.Empty`。

选中行及其非交互子元素进入 SELECTED 状态。

## 样式和状态

`<Screen.Resources>` 中可定义 `<Color x:Key="Name" value="#..."/>`（任意属性值可用 `@Name` 引用），以及 `<Style x:Key="Name" target="Button" based_on="@Other" attr="..."/>`（通过 `style="@Name"` 应用；元素自身的属性优先）。

绘制属性 `bg`、`color`、`shadow`、`focus_color` 可以使用状态前缀：`hover:`、`pressed:`、`focused:`、`selected:`、`checked:`、`disabled:`。例如 `hover:bg="#FF555555" checked:bg="#FF777777"`。

`ToggleButton` 是通过 `checked` 控制 CHECKED 状态的 Button。

## 键盘

Tab／Shift+Tab 在命令、文本框和列表间移动焦点；Enter 或空格激活当前聚焦的按钮。按 Esc 会先退出文本框焦点，然后询问 `on_back`，最后返回上一界面（若先前调用了 `navigate`）或关闭当前界面。

## 测试

```rust
#[cfg(test)]
mod tests {
    use super::*;
    use yog_kit::testing::TestHost;

    #[test]
    fn adds() {
        let mut h = TestHost::<View>::new(CounterVm::default());
        h.open();
        h.click_id(ids::ADD);
        assert_eq!(h.vm().count, 1);
        h.type_into(ids::NAME, "x");
        assert_eq!(h.text(ids::COUNT).as_deref(), Some("x: 1"));
    }
}
```

`TestHost` 能在不运行游戏的情况下执行真实视图，提供 `click_id`、`click_path`、`key`、`type_into`、`scroll`、`move_to`、`vm`／`vm_mut`、`text`、`state`、`is_visible`、`rect`、`closed()` 等方法。在 `obj/` 中运行 `cargo test` 即可执行测试。

Yog-Modlist（`src/mod_list.yui` 和 `src/mod_list.rs`）是完整示例：包括双向绑定的搜索框、筛选开关、可选择的虚拟列表、空列表状态和详情面板。
