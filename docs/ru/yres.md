# Файлы ресурсов `.yres`

Файл `.yres` описывает набор ресурсов мода, как `Resources/*.resx` в
проекте C#. В набор входят локализуемые строки для игрока, изображения,
звуки, другие файлы, цвета, числа и флаги. У каждого ресурса есть имя и
может быть комментарий. `yog build` превращает строки в языковые файлы
Minecraft, размещает файлы по нужным путям `assets/<mod id>/...` и
генерирует типизированные методы доступа (`Strings::screen_title()`,
`Icons::logo()`), как Visual Studio генерирует `Resources.Designer.cs`.
В разметке `.yui` и в `yog.toml` ресурсы указываются как `@<File>.<name>`.

Yog IDLE открывает `.yres` в табличном редакторе с полями имени, значения,
типа и комментария, как в конструкторе ResX в Visual Studio. Для каждого
языка есть свой столбец. JSON доступен в режиме **Просмотр кода** (F7).
См. [Работа в Yog IDLE](#in-yog-idle).

<a id="where-they-go"></a>

## Расположение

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

Команда `yog build` читает все `resources/**/*.yres`. Имя **набора
ресурсов** — это имя файла без локали и расширения. Базовый
`Strings.yres` со строками `en_us` и локализованные варианты
`Strings.<locale>.yres` (`ru_ru`, `pt_br` и т. п.; это коды Minecraft в
нижнем регистре) входят в набор `Strings`. Имя набора — идентификатор
(`Strings`, `Icons`, `MenuTexts`), уникальный в пределах мода независимо
от подпапки `resources/`. Локализованный файл без базового считается
ошибкой. Файл `Strings.en_us.yres` также недопустим: базовый файл уже
соответствует `en_us`.

## Формат

Файл содержит один объект Yog Data (UTF-8; редактор использует отступ в
два пробела). Как и в других форматах Yog, это JSON с комментариями
`//` и `/* */`, завершающими запятыми и возможностью не заключать имена
в кавычки. Имена сопоставлены значениям в том порядке, в котором они
показаны в редакторе. Удваивайте начальный `@` у буквального текста:
`"@@home"` даёт `@home`. Одиночный `@` начинает ссылку в Yog Data,
а строковый ресурс не может быть ссылкой. Сохранение из таблицы
перезаписывает файл, поэтому комментарии сохраняются только при
редактировании в режиме кода.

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

Запись может быть строкой (текстом) или объектом:

| Поле | Назначение |
|---|---|
| `value` | Обязательно: текст, путь, цвет, число или флаг |
| `type` | `string` (по умолчанию), `image`, `file`, `sound`, `color`, `number`, `bool` |
| `comment` | Заметка для переводчиков и разработчиков, которая не попадает в сборку |
| `key` | Только у текста: переопределяет ключ перевода |
| `texture` | Только у изображения: переопределяет путь внутри `assets/<mod id>/textures/` |
| `event` | Только у звука: переопределяет имя звукового события |
| `subtitle` | Только у звука: ключ перевода субтитров (`key` текстового ресурса или любой другой ключ) |

Значения без объекта, например `123` или `true`, тоже допустимы для
`number` и `bool`.

**Имена** — идентификаторы с необязательными точками: `title`,
`mods_count`, `screen.title`, `ruby.tooltip`. Каждая часть состоит из
букв, цифр и `_` и не начинается с цифры. Имена методов доступа в Rust
приводятся к snake_case (`screen.title` → `screen_title`, `ModName` →
`mod_name`). Два имени, дающие один метод, считаются ошибкой.

<a id="types"></a>

### Типы

| Тип | Значение | Действие `yog build` | Доступ из Rust |
|---|---|---|---|
| `string` | Текст с [параметрами](#placeholders) | Записывает под [ключом](#translation-keys) в `assets/<mod id>/lang/<locale>.json` | `fn name(args…) -> String` — текст на языке игрока; `const NAME_KEY: &str` |
| `image` | Путь к `.png` относительно `.yres` | Копирует в `assets/<mod id>/textures/<texture>.png`, где `<texture>` — путь от `resources/` без `.png` (или значение `texture`) | `const fn name() -> &'static str` — источник `<mod id>:<texture>` (см. `yog_gfx::image`) для `Image`, `Draw2D::image` и моделей предметов (`item/ruby` — текстура модели предмета `ruby`) |
| `file` | Путь относительно `.yres` | Копирует в `assets/<mod id>/<путь от resources/>` | `const fn name() -> &'static str` — идентификатор ресурса `<mod id>:<path>` |
| `sound` | Путь к `.ogg` относительно `.yres` | Копирует в `assets/<mod id>/sounds/<путь от resources/ без .ogg>` и добавляет проигрывающее его событие `<event>` в `sounds.json` (по умолчанию это имя ресурса в нижнем регистре) | `const fn name() -> &'static str` — идентификатор звукового события `<mod id>:<event>` |
| `color` | `#RRGGBB` или `#AARRGGBB` | — | `const NAME: u32` (`0xAARRGGBB`; `#RRGGBB` означает непрозрачный цвет) |
| `number` | Число JSON | — | `const NAME: i64` для целого, иначе `f64` |
| `bool` | `true` / `false` | — | `const NAME: bool` |

Файлы должны существовать, а их пути не должны выходить за
`resources/`. Собственный `sounds.json` из `assets/<mod id>/` объединяется
со сгенерированным. Дубли событий считаются ошибкой.

<a id="translation-keys"></a>

### Ключи перевода

В языковых файлах, из которых читают `Text.translatable`, `/tellraw` и
другие моды, используется поле `key` или ключ по умолчанию:

| Набор | Ключ |
|---|---|
| `Items` | `item.<mod id>.<name>`: строка `"ruby": "Ruby"` в `Items.yres` называет предмет `<mod id>:ruby`, а `"ruby.tooltip"` задаёт `item.<mod id>.ruby.tooltip` |
| `Blocks` | `block.<mod id>.<name>` |
| `Entities` | `entity.<mod id>.<name>` |
| Остальные | `<mod id>.<name>` |

Для регистрации предмета или блока отдельный языковой файл не нужен.
Две записи с одним ключом (даже из разных наборов) считаются ошибкой.
То же верно, если ключ дублируется в написанном вручную файле
`assets/<mod id>/lang/<locale>.json`; остальные записи из него
объединяются со сгенерированными.

<a id="placeholders"></a>

### Параметры в тексте

Строки принимают аргументы в виде `{name}` или `{0}`, `{1}` и т. д.
(один стиль на строку). Последовательности `{{` и `}}` обозначают
буквальные скобки, а `%` — знак процента. В языковом файле параметры
превращаются в `%1$s`, `%2$s` и т. д., процент — в `%%`, так что
`Text.translatable(key, args)` также подставляет значения. Сгенерированный
метод получает по одному аргументу `impl Display` на параметр в порядке
первого появления (`{0}`, `{1}`: `arg0`, `arg1`):

```json
"mods_count": "{count} mods",
"shown_of": "Showing {shown} of {total}"
```

```rust
Strings::mods_count(58)          // "58 mods" / "Модов: 58"
Strings::shown_of(3, 58)
```

В переводе параметры можно переставлять или опускать. Параметр,
которого нет в базовом тексте, считается ошибкой.

### Локализованные варианты

Файл `Strings.ru_ru.yres` содержит переводы того же набора под теми же
именами. Разрешены только тексты: изображение, цвет и любой другой тип
вызовут ошибку. Ключ `key` берётся из базового файла. Неизвестное имя
пропускается с предупреждением. Если строки в локализованном файле
нет или она пустая, она не записывается в языковой файл, и игра
показывает базовый текст (`en_us`). Команда `yog build` предупреждает
о каждой такой строке, а `yog res check` показывает их по локалям без сборки.

## Метаданные мода

В секции `[mod]` файла `yog.toml` поля `name` и `description` могут
ссылаться на текстовые ресурсы, а `icon` — на изображение:

```toml
[mod]
id = "mymod"
name = "@Strings.mod_name"
description = "@Strings.mod_description"
icon = "@Icons.logo"
```

В собранный пакет `.yog` попадают базовые строки `name` и `description`,
их ключи (`name_key`, `description_key`) и источник изображения `icon`.
Загрузчик выводит имя и описание на языке игрока (в списке модов и
в `mods_list()` из `yog_api`).

## Использование в коде

```rust
// src/lib.rs
yog_api::resources!();
```

Вызов нужен один раз в `lib.rs`: он объявляет модуль `res` (`crate::res`)
с одной структурой без полей на набор: `Strings` для `resources/Strings.yres`,
`Icons` для `resources/Icons.yres` и т. д. Структура называется по файлу,
поэтому имена наборов должны быть уникальны во всей папке `resources/`.
Отдельно перечислять каждый набор не нужно.

`yog build`, `yog check` и `yog res check` (yog-cli 0.27.2+,
yog-api 0.89.2+) генерируют актуальный код, который не нужно коммитить:

- `obj/generated/resources/<Set>.g.rs`: один файл с пометкой
  `// <auto-generated>` на набор. Yog IDLE показывает его под базовым
  `.yres` в обозревателе проектов и открывает только для чтения, как
  `Resources.Designer.cs` у ресурса `.resx`.
- `obj/generated/resources.g.rs`: через `include!` подключает файлы всех
  наборов. Этот файл макрос `resources!()` подключает внутри `mod res`.

Каждой записи соответствует ассоциированная функция или константа.
В документации, как у `Resources.Designer.cs`, указаны тип содержимого
(для текста — базовое значение), имя, комментарий и место объявления:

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

Строки разрешаются при каждом вызове (`yog_api::tr` / `tr_args`).
Запрашивайте их при построении интерфейса, а не только при запуске:
игрок может сменить язык в любой момент. Можно обращаться к ключам
напрямую через `yog_api::tr("mymod.screen.title")` и
`yog_api::tr!("mymod.mods_count", n)`.
Для неизвестного ключа `yog_api::translation(key)` вернёт `None`.

## Использование на экранах `.yui`

Атрибут `text` или `placeholder` с начальным `@` обозначает ресурс:

```xml
<Label text="@Strings.screen.title" />    <!-- a .yres text -->
<Label text="@lang:gui.done" />           <!-- any translation key -->
<Label text="@item:minecraft:stick" />    <!-- an item's (block's, entity's) name -->
<Label text="@@home" />                   <!-- the literal text "@home" -->
<Image source="@Icons.logo" />            <!-- a .yres image -->
```

`@<Set>.<name>` указывает на запись из `resources/<Set>.yres` (её
ключ или источник изображения). После `@lang:` указывается ключ
точно как в языковом файле игры или мода. Формы `@item:`, `@block:`
и `@entity:` выводят название соответствующего объекта. Другие формы
`@…` вызывают ошибку, например для `@gui.done` будет предложено
`@lang:gui.done`. Правила совпадают с остальными форматами Yog.
Конструктор показывает текст на языке IDE, а при его отсутствии
берёт базовый вариант. В сборке используется язык игрока.

<a id="in-yog-idle"></a>

## Работа в Yog IDLE

- **Добавить → Новый элемент → Файл ресурсов** создаёт `<Name>.yres`
  (по умолчанию `Strings.yres`), **Языковой файл** — `Strings.<locale>.yres`
  (по умолчанию `Strings.ru_ru.yres`). Если команда вызвана на проекте,
  файлы записываются в `resources/` (папка создаётся при необходимости),
  иначе — в выбранную папку. У `resources/` и файлов `.yres` свои иконки
  в обозревателе проектов. Локализованные варианты находятся под базовым
  файлом набора.
- `.yres` открывается в редакторе ресурсов. В таблице базового файла есть
  имя, значение, тип и комментарий. В локализованном файле — имя,
  значение, комментарий и неизменяемая колонка с базовым текстом.
  Двойной щелчок, F2 или обычный ввод открывают редактирование. Enter
  подтверждает ввод и перемещает вниз, Tab переходит к следующей ячейке,
  Esc отменяет ввод. Пустая строка внизу добавляет запись. Значение
  редактируется по типу: текстом, полем `#AARRGGBB` с выбором цвета,
  путём с кнопкой **…** (для изображений показывается миниатюра), числом
  или флажком. Тип выбирается в выпадающем списке. Delete удаляет
  выбранные строки. Ctrl+C/Ctrl+X/Ctrl+V копируют строки в формате TSV
  (имя, значение, тип, комментарий); можно вставлять два или три столбца
  из таблицы. Поиск фильтрует имена, значения, комментарии и переводы.
  Пустые, неправильные или повторяющиеся имена (в том числе дающие
  одинаковый метод Rust), а также значения неподходящих типов
  помечаются красным с пояснением в подсказке. Пустые тексты подсвечиваются.
- **Все языки** добавляет столбец для каждого локализованного варианта.
  Перевод редактируется прямо в таблице: изменение попадает в открытую
  вкладку или сразу в файл. Непереведённые ячейки подсвечиваются.
  Переименование и удаление распространяются на все локали.
  **Добавить язык…** создаёт `<Set>.<locale>.yres` со всеми строками
  набора, которые ещё предстоит перевести.
- Отмена, повтор, сохранение, отметки несохранённых правок и перезагрузка
  после внешних изменений работают как у других документов. При
  сохранении `.yres` запускается `yog res check` и обновляет
  `<Set>.g.rs` (файл открывается только для чтения из дерева под `.yres`).
  Ошибки выводятся в уведомлениях. **Просмотр кода** (F7 или кнопка панели
  инструментов) переключает вкладку на JSON.
- Конструктор экранов показывает строки `@Strings.title` и `@<key>`
  из файлов `.yres` на языке IDE (соответствующий вариант или базовый текст),
  а `source="@Icons.logo"` — как изображение из ресурсов.
