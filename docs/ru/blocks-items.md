# Блоки и предметы (`.yblock` / `.yitem`)

Блоки и предметы мода находятся в `content/`: у каждого свой файл JSON
с названием, свойствами, трёхмерной моделью, состояниями блока и его
предметной формой. `yog build` преобразует файлы в ресурсы и данные
Minecraft и генерирует Rust-код регистрации. Yog IDLE открывает их
в редакторе 3D-моделей.

```
my-mod/
  content/
    ores/ruby_ore.yblock
    ruby.yitem
  resources/
    Textures.yres        # "ruby": { "type": "image", "value": "item/ruby.png" }
    item/ruby.png
```

## Формат

Файлы используют JSON с комментариями `//` и завершающими запятыми.
Незнакомые ключи считаются ошибками, поэтому опечатки не игнорируются.
`yog content check` проверяет все файлы без сборки.

### Общие ключи

| Ключ | Назначение |
|---|---|
| `format` | Необязательное поле, значение `1` |
| `id` | `namespace:name` или `name` (в пространстве имён мода). По умолчанию используется имя файла без расширения |
| `name` | Отображаемое название: английский текст (записывается в `en_us`) или ссылка `@Set.name` на ресурс `.yres` с переводами в локализованных вариантах файла |
| `tooltip` | Строка под названием: буквальный текст или `@Set.name` |
| `register` | `"auto"` (по умолчанию): регистрирует `yog_api::content!()`. `"manual"`: регистрируйте самостоятельно (см. [Rust](#rust)) |
| `model` | Обязательная [модель](#models) |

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

Поля `block`:

| Ключ | Значение |
|---|---|
| `hardness`, `resistance` | Числа (для камня: 1.5 и 6; `hardness: -1` делает блок неразрушимым) |
| `sound` | `stone wood grass gravel sand snow metal glass wool nether_brick` |
| `light` | От 0 до 15 |
| `tool` | `pickaxe axe shovel hoe`: тег `minecraft:mineable/<tool>` |
| `tool_level` | `stone iron diamond`: тег `needs_<level>_tool` |
| `requires_tool` | При добыче неподходящим инструментом ничего не выпадает |
| `collision` | При `false` сущности проходят сквозь блок |
| `slipperiness` | От 0 до 1 (для льда: 0.98) |
| `shape` | `"auto"` (по умолчанию: габаритная коробка элементов модели), `"full"` или `[x1, y1, z1, x2, y2, z2]` в пикселях |
| `render_layer` | `solid cutout cutout_mipped translucent`. Для текстур с полностью прозрачными пикселями используется `cutout` |
| `drops` | `"self"` (по умолчанию), `"none"` или `{ "item": "ns:id", "count": n \| [min, max] }` |
| `connect_groups` | Имена групп, с которыми соединяется блок (при `states.connect`). По умолчанию используется собственный идентификатор |

Необязательное поле `item_model` позволяет заменить модель блока в
руке и инвентарях собственной моделью предмета (обычно спрайтом).

Поля `states`:

- `rotations` — случайные варианты для отдельных позиций, как у ванильного
  камня: `[{ "x": 0, "y": 90, "weight": 1, "uvlock": false }, …]`.
  Допустимые углы: 0, 90, 180 и 270.
- `connect` — `{ "arm": <model>, "uvlock": false }`: блок соединяется
  с соседними (как трубы или заборы). Модель `arm` описывает часть,
  направленную на север; она поворачивается к каждой подключённой стороне.
  Загрузчик задаёт шесть логических состояний (`north` … `down`).

### `.yitem`

```jsonc
{
  "name": "@Strings.ruby",
  "tooltip": "Shiny.",
  "item": { "stack_size": 16, "food": { "nutrition": 4, "saturation": 0.3 } },
  "model": { "parent": "generated", "textures": { "layer0": "@Textures.ruby" } }
}
```

Поля `item`: `stack_size` (1–99), `durability`, `fire_resistant`,
`fuel_ticks`, `food` (`{ nutrition, saturation, always_edible }`).

<a id="models"></a>

### Модели

Формат JSON модели Minecraft с дополнительными возможностями:

- `parent` — шаблон или любой идентификатор модели, например
  `minecraft:block/lantern`. Шаблоны: `cube_all` (слот `all`),
  `cube_column` (`end`, `side`), `cube_bottom_top` (`top`, `bottom`,
  `side`), `cube` (по одному на грань), `orientable` (`front`,
  `side`, `top`), `cross` (`cross`). Для предметов: `generated` и
  `handheld` (`layer0`, `layer1` и т. д.). Чтобы описать собственную
  геометрию, задайте `elements` без родительской модели.
- `textures` — соответствие слотов текстурам. Текстура задаётся как:
  - `@Set.name` — изображение из файла `.yres`;
  - `path/in/resources.png` — PNG из `resources/`. Соседний
    `.png.mcmeta` тоже включается в пакет, чтобы работала анимация;
  - идентификатор текстуры из `assets/`, например
    `minecraft:block/stone`, `mymod:block/x`;
  - `#slot` — ссылка на другой слот.

  Если `particle` не указан, используется первая текстура.
- `elements` — как в Minecraft: `from` / `to` в пикселях (от −16 до 32),
  `rotation` (одна ось, углы −45/−22.5/0/22.5/45, `origin`, `rescale`),
  `shade` и `faces` с полями `texture` (`#slot`), `uv` (по умолчанию
  определяется положением элемента), `rotation` (0/90/180/270),
  `cullface`, `tint`. Имя элемента `name` сохраняется для редактора,
  а Minecraft его игнорирует.
- `display`, `ambient_occlusion`, `gui_light` — как в Minecraft.

## Что создаёт `yog build`

Для каждого блока создаются `models/block/<name>.json` (и `_arm`),
`blockstates/<name>.json`, модель предмета и его описание для 1.21.4+
(`items/<name>.json`), таблица добычи и теги инструментов. Для каждого
предмета создаются модель и описание. Названия и подсказки записываются
в языковые файлы (`block.<ns>.<name>` / `item.<ns>.<name>`; для
подсказок используется `.desc`). Также генерируется
`obj/generated/yog-content.g.rs`.

Одна текстура в `assets/` не создаёт модель блока или предмета:
блоки и предметы определяются файлами из `content/`.

## Rust

```rust
yog_api::content!();          // in lib.rs, before export_mod!

// Everything with "register": "auto" is registered after Mod::register.
// The generated code also gives you the ids and the definitions:
let id: &str = content::Blocks::RUBY_ORE;          // "mymod:ruby_ore"
let def: yog_api::BlockDef = content::Blocks::ruby_ore();
```

Если у блока или предмета есть собственное поведение, задайте
`"register": "manual"` и зарегистрируйте определение самостоятельно,
добавив нужную логику:

```rust
use crate::content::Items;

pub fn register(registry: &mut yog_api::Registry) {
    registry.register_item(Items::thehexbook() /* .on_use(...) etc. */);
}
```

## Импорт

```sh
yog import resourcepack <pack.zip|dir> --model mymod:block/ruby_ore   # one model
yog import resourcepack <pack.zip|dir> --all                         # every block and item
yog import bbmodel model.bbmodel [--id name] [--item]
```

Текстуры копируются в `resources/` и указываются путями. Существующие
файлы сохраняются, если не передать `--force`. В Yog IDLE используйте
**Проект → Импорт…**. Импорт из Blockbench поддерживает Java Block/Item
(кубы, UV каждой грани и повороты в рамках ограничений Minecraft).
Полигональные модели, анимации и преобразования костей не импортируются.

## Редактор

Файл `.yblock` или `.yitem` открывается в редакторе моделей.
**F7** или кнопка кода показывают JSON. Вернуться можно через «Открыть с помощью».

- **Вид.** Средняя кнопка мыши или Alt+левая/правая вращает камеру,
  Shift+средняя перемещает её, колесо масштабирует. Клавиши цифрового
  блока 1/3/7 показывают вид спереди/справа/сверху (с Ctrl — сзади/слева/снизу);
  5 переключает перспективу и ортографическую проекцию, 4/6/8/2
  пошагово поворачивают камеру, 0 или `.` центрируют её. Сетка
  показывает площадку и границы блока 16×16, N отмечает север.
  Переключатель **Освещение** применяет яркость граней Minecraft.
  Текстуры используют фильтрацию по ближайшему пикселю; для анимации
  показывается первый кадр.
- **Элементы.** Выберите элемент в дереве или в 3D-виде (там одновременно
  выбирается грань). **Перемещение** (G) и **Изменение размера** (S)
  показывают осевые маркеры. Перетаскивание привязывается к целым
  пикселям, с Shift — к четвертям пикселя, с Ctrl — не привязывается.
  Ctrl+D дублирует элемент, Delete удаляет, Ctrl+C/V копируют и
  вставляют JSON элементов. Элементы шаблона и родительской модели
  видны; редактирование копирует их в текущую модель.
- **Свойства.** Свойства блока или предмета, модель (родитель и текстуры,
  включая изображения `.yres`, PNG из `resources/` и `assets/`,
  ванильные текстуры), выбранный элемент (с ограничениями поворота
  Minecraft), его грань, преобразования отображения и состояния блока.
- **UV.** Прямоугольник выбранной грани на текстуре. Его можно переместить,
  а также изменить размер, потянув за край или угол. **Авто UV**
  возвращает UV, рассчитанные по положению грани.
- **Отображение.** Предпросмотр слота отображения (GUI, земля, фиксированное
  размещение, голова, руки) с контрольной рамкой и регулировкой
  поворота, смещения и масштаба.
- **Варианты.** Предпросмотр каждого варианта при заданном `states.rotations`.
- **Модель предмета** / **Элемент соединения.** Переключение редактируемой
  модели; элемент соединения рисуется поверх полупрозрачного блока.
- **Рисование** (P). Рисовать можно на самой модели или на соседнем
  2D-виде текстуры (колесо масштабирует, средняя или правая кнопка
  перемещает, Home вписывает текстуру в окно). Грани выбранного
  элемента отмечаются на текстуре. Инструменты: карандаш (B), ластик
  (E), заливка (F; смежная область или все пиксели одного цвета),
  пипетка (I или Alt+щелчок в 2D), линия (L), прямоугольник (R; контур
  или заливка). Доступны размер кисти 1–4 (`[` и `]`), зеркальное
  рисование по X (M), пиксельная сетка, цвет с альфа-каналом
  (`#rrggbbaa`), палитра (+ добавляет, правая кнопка удаляет) и
  недавние цвета. **Новая текстура…** создаёт в слоте пустую текстуру
  16, 32 или 64 пикселя. При первом штрихе чужая текстура (например
  `minecraft:item/apple`) копируется в мод: `resources/item/<file>.png`
  (для блока `block/`; для нескольких слотов добавляется `_<slot>`).
  Слот перенаправляется на копию. Изменённые текстуры записываются при
  сохранении (или «Сохранить всё»), а до этого документ помечен как
  несохранённый. Текстура, изменённая на диске, перечитывается при
  возвращении фокуса окну, если в ней нет несохранённых правок.
- **Предметы-спрайты** (`generated` / `handheld`) открываются в
  рисовании. Слева перечислены слои: их можно добавлять, удалять и
  менять местами. Цветной образец показывает оттенок для индекса слоя.
  **Преобразовать в 3D-элементы** создаёт собственную геометрию:
  по одному элементу толщиной один пиксель на каждый прямоугольник
  непрозрачных пикселей. Преобразования отображения сохраняются, а
  форму можно доработать инструментами перемещения и изменения размера.
- Отмена и повтор (Ctrl+Z / Ctrl+Y) работают одновременно с текстом
  файла и нарисованными пикселями. Сохранение обновляет Rust-код
  через `yog content check`.

Новые файлы: **Добавить → Новый элемент → Блок / Предмет / Блок с предметом**.

## Ограничения (v1)

- Состояния блоков ограничены случайными поворотами и соединениями:
  пока нет установки по направлению и оси, плит, ступеней и дверей.
- Нет особенностей добычи для «Шёлкового касания» и «Удачи», редкости и
  вкладки творческого режима.
- `render_layer` записывается как `render_type` модели. Его учитывают
  NeoForge и Forge; на Fabric блок рисуется непрозрачным (пиксели
  cutout выглядят чёрными), пока загрузчик не сопоставит слой.
- Одноимённые теги разных модов в объединённом пакете могут конфликтовать.
- Предпросмотр анимированной текстуры показывает только первый кадр.

## Определения (`.ydef`)

Объекты, на которые ссылаются другие файлы и которые не являются блоками
или предметами, описываются определениями. В каждом файле одно
определение с типом `kind`; на него ссылаются как `@<kind>:<id>`.
Списки не закрыты: игровые значения — встроенные определения тех же типов.

- `ladder` — упорядоченная шкала: уровни инструментов
  (`minecraft:tool`; встроены `wood`, `stone`, `iron`, `diamond`,
  `netherite`), напряжения мода, редкости или магические круги.
- `level` — ступень шкалы. Поле `above` указывает нижестоящую ступень;
  без него ступень находится в самом низу.

```jsonc
// content/mythril.ydef — a level above diamond: a diamond pickaxe can't mine it
{ kind: "level", id: "mythril", ladder: "@ladder:minecraft:tool", above: "@level:minecraft:diamond" }

// a mod's own ladder, which its code reads
{ kind: "ladder", id: "voltage" }
{ kind: "level", id: "lv", ladder: "@ladder:mymod:voltage" }
{ kind: "level", id: "mv", ladder: "@ladder:mymod:voltage", above: "@level:mymod:lv" }
```

Поле блока `tool_level` задаёт ступень шкалы инструментов (`iron` или
`@level:mymod:mythril`). `yog build` генерирует то, что поддерживает
каждая версия Minecraft: ванильные теги `needs_*_tool`, а для уровней
выше алмаза — `incorrect_for_*_tool` в 1.21, `needs_tool_level_N`
в Fabric 1.20 и `needs_netherite_tool` в Forge. Специфичные для
загрузчика и версии файлы находятся в слоях `when/<loader>/<version>/`
пакета `.yog`, которые применяет соответствующая среда.
Поле `tool` принимает `pickaxe`, `axe`, `shovel`, `hoe` или тег
инструмента мода (`@tag:block:mymod:mineable/hammer`): одно значение
или список.

## Рецепты (`.yrecipe`)

Один рецепт на файл в любой подпапке `content/`; принято использовать
`content/recipes/`. Его идентификатор — `<mod id>:<имя файла>`, если
в файле нет поля `"id"`. IDLE открывает рецепт в редакторе верстака,
откуда можно переключиться на JSON.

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

Рецепт использует Yog Data (комментарии, завершающие запятые, имена
без кавычек). Предметы и теги указываются ссылками, например
`@item:minecraft:paper` и `@tag:item:c:dusts`. Голый идентификатор
`minecraft:paper` вызовет ошибку с подсказкой. `yog build` проверяет
каждый предмет: собственный предмет мода, наличие игрового предмета
на всех поддерживаемых Yog версиях и объявление объектов других модов
в `yog.toml`. Рецепты регистрируются без дополнительного кода. IDLE
показывает ванильные виды рецептов (крафт, готовка, камнерез, кузнечный
стол) во встроенных макетах, виды мода — в их собственных, а остальные
виды открывает как форму.

### Макеты рецептов (`.ylayout`)

Отображение рецепта определённого вида в книге тоже задаётся данными.
У игровых видов есть встроенные макеты (сетка верстака Patchouli,
полоски печи и кузнечного стола). Для вида мода определите макет в
`content/<kind>.ylayout`. Если страница книги ссылается на рецепт вида
без макета, сборка завершится ошибкой:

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

Ингредиенты слота заполняют его позиции по порядку. Для игровых
видов имена слотов такие: `grid` (крафт), `input` (готовка и камнерез),
`template` / `base` / `addition` (кузнечный стол). Макет мода для
такого вида заменяет встроенный. Запись `{name}` в тексте подставляет
значение рецепта: `time`, `experience` или параметр из `values` вида мода.
