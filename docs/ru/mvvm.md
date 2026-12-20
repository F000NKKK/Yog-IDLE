# Экраны с моделью представления (yog-kit)

Если у корневого элемента экрана `.yui` задано `x:ViewModel="MyVm"`,
экран компилируется в представление
[`yog-kit`](https://crates.io/crates/yog-kit), а не в обычные функции
`build()` и `render()` из [руководства по YUI](yui.md).
Разметка содержит и компоновку, и привязки (`{x:Bind ...}`, команды,
списки). В сопутствующем коде остаётся обычная структура Rust с состоянием
и логикой экрана. Отрисовку, определение элемента под указателем, прокрутку,
текстовые поля, фокус, клавиатурную навигацию, виртуализацию и выделение
списков обрабатывает yog-kit.

Добавьте зависимость в `yog.toml`:

```toml
[dependencies]
yog-kit = "0.3"
```

Переменная `YOG_API_PATH` (её устанавливает `dev.sh --local-api`) также
направляет yog-kit к локальной копии репозитория.

Экраны с моделью представления поддерживают все элементы компоновки,
включая [`<Grid>`](yui.md#grid). Шапку, содержимое и подвал, как и список
с соседней панелью деталей, можно описать одним `Grid` с `rows` и
`columns` вместо вложенных `Row` и `Column`
(см. `Yog-Modlist/src/mod_list.yui`).

## Пример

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

## Сгенерированный API

Сгенерированный файл `.g.rs`, подключаемый через `ui_include!`, определяет:

- `ID`, `WIDTH`, `HEIGHT` и модуль `ids`: по одному `&str` на каждый `x:Name` / `id`;
- приватное представление `View`, реализующее `yog_kit::View` (`type Vm = CounterVm`);
- `register(registry) -> ScreenHandle<Vm>`: модель создаётся выражением
  `x:Create="expr"` на элементе `<Screen>` или через `Default`;
- `register_with(registry, vm)`, `handle()`;
- `open()` и `close()`.

Тип `ScreenHandle` поддерживает `Clone + Send`. Вызов
`handle.update(|vm| ...)` обновляет модель откуда угодно, например из
обработчика пакетов или другого потока. Экран перерисуется в следующем кадре.
Вызов `handle.read(|vm| ...)` читает модель.

## `ViewModel`

Все обработчики необязательны:

| Обработчик | Когда вызывается |
|---|---|
| `on_open(&mut self, cx)` | При открытии экрана. Здесь можно загрузить данные: к этому моменту все моды уже загружены |
| `on_close(&mut self, cx)` | При закрытии экрана |
| `on_back(&mut self, cx) -> bool` | При нажатии Esc вне элемента с фокусом; `true` оставляет экран открытым |
| `customize(&self, root)` | После привязок, до компоновки. Используйте только если дерево нельзя настроить через разметку |

Объект `Cx` в командах и обработчиках предоставляет `close()`,
`navigate(id)` / `navigate_to::<OtherView>(|vm| ...)` (открывает другой
экран и настраивает его модель), `back()`, `focus(id)`, `handle()`,
`invalidate()`.

## Привязки

`attr="{x:Bind expr[, Mode=OneWay|TwoWay|OneTime][, BindBack=method][, Fallback=value]}"`

Выражение `expr` компилируется в Rust. При ошибке типов нужную строку
`.yui` можно найти по комментарию `// @yui file:line` в сгенерированном
коде. Поддерживаются:

- пути и вызовы: `count`, `count_text()`, `state.name`, `has(Filter::Yog)`.
  Неквалифицированные имена обозначают поля или методы модели. В шаблоне
  элемента они относятся к элементу, а модель доступна через `vm.x`;
- статические вызовы `Type::f(args)`, например `Strings::details_id(id)`.
  Поля в аргументах передаются по ссылке (`&vm.id`);
- литералы `1`, `1.5`, `true`, `'text'`; операции `!x`, `a == b`, `a != b`;
- обращение `a?.b`: если на любом этапе встречается `None`, используется
  `Fallback` или значение по умолчанию.

Остальные вычисления выносите в метод модели. Привязки пересчитываются в
кадрах, в которых изменилась модель. Виджет обновляется только при изменении
своего значения.

| Атрибут | Значение |
|---|---|
| `text` (Label, Button, TextBox), `placeholder`, `item`, `source` | Любое значение с `Display` |
| `bg`, `color`, `focus_color` | `u32` в формате `0xAARRGGBB` |
| `enabled`, `visible`, `checked` (Button/ToggleButton) | `bool` |
| `w`, `h` | `Into<Units>` (`f32` означает пиксели) |
| `gap`, `flex`, `font_scale`, `min_w`, `min_h` | Число |
| `count` (InvSlot) | Целое число |
| `scroll_key` (ScrollView, ListView) | Любое значение с `Hash`; при его изменении представление прокручивается к началу |

Текст `text="@Strings.name"` из `.yres` разрешается при каждом обновлении
и следует языку игры.

**Двусторонняя привязка.** `TextBox text="{x:Bind search, Mode=TwoWay}"`
записывает введённый текст в поле или вызывает `BindBack=method(String)`.
`ToggleButton checked="{x:Bind dark, Mode=TwoWay}"` переключает значение
поля при нажатии.

## Команды

Атрибут `command="{x:Bind method(args)}"` вызывает метод модели.
Его можно задать у Button, ToggleButton или любого другого элемента:
он становится кликабельным и может получать фокус. Вызовы `Cx`
(например, `cx.close()`) тоже работают. У TextBox команда срабатывает
на Enter. В шаблонах элементов команда должна начинаться с `vm.` или
`cx.`. Поля в аргументах клонируются из выбранного элемента:
`command="{x:Bind vm.remove(id)}"`.

Обработчики `on_click` / `on_change` / `on_submit` недоступны на экранах
с моделью представления.

## Списки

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

- `ListView` — прокручиваемый виртуализированный список с выделением.
  При заданном `item_height` создаются только видимые строки, и их
  высота должна совпадать с этим значением. Щелчок или клавиши
  Up/Down/PageUp/PageDown/Home/End выделяют строку; список прокручивается
  до неё. `items` принимает любой `IntoIterator` (`&Vec<T>`, метод,
  возвращающий итератор). `key` идентифицирует строку при обновлениях
  (по умолчанию это её индекс). Значение `selected` сравнивается с
  `key` (`Option<K>`). Выделение передаётся обратно через
  `BindBack=method(K)` или `Mode=TwoWay` (поле `Option<K>`).
- `ItemsControl` — такой же список без прокрутки и выбора.
  Для горизонтального ряда задайте `orientation="horizontal"`.
- `ContentPresenter content="{x:Bind selected()}"` показывает шаблон
  для значения `Option<T>`, а при его отсутствии ничего не показывает
  либо использует `ContentPresenter.Empty`.

Выбранная строка и её неинтерактивные дочерние элементы получают
состояние SELECTED.

## Стили и состояния

В `<Screen.Resources>` объявляются цвета
`<Color x:Key="Name" value="#..."/>` (на них ссылаются значением `@Name`
любого атрибута) и стили
`<Style x:Key="Name" target="Button" based_on="@Other" attr="..."/>`.
Стиль применяется через `style="@Name"`; собственные атрибуты элемента
имеют приоритет.

Атрибуты `bg`, `color`, `shadow`, `focus_color` принимают префиксы
состояния `hover:`, `pressed:`, `focused:`, `selected:`, `checked:`,
`disabled:`. Пример: `hover:bg="#FF555555" checked:bg="#FF777777"`.

`ToggleButton` — кнопка, состояние CHECKED которой определяется
атрибутом `checked`.

## Клавиатура

Tab и Shift+Tab перемещают фокус между командами, полями ввода и списками.
Enter или пробел активируют кнопку в фокусе. Esc сначала снимает фокус
с текстового поля, затем вызывает `on_back`, а после этого возвращает
назад (после `navigate`) или закрывает экран.

## Тестирование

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

`TestHost` запускает настоящее представление без игры. Доступны
`click_id`, `click_path`, `key`, `type_into`, `scroll`, `move_to`,
`vm` / `vm_mut`, `text`, `state`, `is_visible`, `rect`, `closed()` и
другие методы. Запускайте тесты командой `cargo test` в `obj/`.

Полный пример в Yog-Modlist (`src/mod_list.yui` и `src/mod_list.rs`):
поле поиска с двусторонней привязкой, переключатели фильтров,
виртуализированный список с выделением и представлением для пустого
состояния, а также панель деталей.
