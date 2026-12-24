<div align="center">

<a id="top"></a>

<img src="src-tauri/icons/128x128.png" alt="Yog IDLE" width="96">

# Yog IDLE

**IDE для модов Yog: дизайн, сборка, запуск, отладка и горячая перезагрузка в одном месте**

[![Release](https://img.shields.io/github/v/release/F000NKKK/Yog-IDLE?label=скачать)](https://github.com/F000NKKK/Yog-IDLE/releases/latest)
[![Скачивания](https://img.shields.io/github/downloads/F000NKKK/Yog-IDLE/total)](https://github.com/F000NKKK/Yog-IDLE/releases)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)
[![Commercial license](https://img.shields.io/badge/commercial-available-blueviolet.svg)](COMMERCIAL-LICENSE.md)
![Platforms](https://img.shields.io/badge/platforms-Linux%20%7C%20Windows%20%7C%20macOS-informational)

[English](README.md) · **Русский** · [简体中文](README.zh-CN.md)

[Скачать](#-скачать) · [Обзор](#-обзор) · [Начало работы](#-начало-работы) · [Сборка из исходников](#-сборка-из-исходников) · [История изменений](docs/ru/CHANGELOG.md) · [Документация](docs/ru/README.md) · [Участие](docs/ru/CONTRIBUTING.md)

</div>

---

Yog IDLE — десктопная IDE для модов на
[загрузчике Yog](https://github.com/F000NKKK/Yog-Mod-Loader). Выглядит и
работает как Visual Studio — обозреватель проекта, вкладки, свойства, панель
элементов, вывод, терминал — и добавляет визуальный редактор для каждого вида
файлов мода: экранов, блоков, предметов, рецептов, книг-руководств, моделей и
анимаций, звуков, частиц, видео, рельефа, переводов и таблиц данных. То, что видно в редакторе, рисует тот же код, что и в игре.

<p align="center"><img src="docs/images/screen-designer-ru.png" alt="Дизайнер экранов со списком модов Yog-Modlist" width="900"></p>

Поддерживаются английский, русский и упрощённый китайский. Редактор использует языковые серверы для семантической подсветки, встроенных подсказок типов и навигации по ссылкам.

## 📦 Скачать

Для установки IDLE и инструментов разработки используйте [Yog Installer](https://github.com/F000NKKK/Yog-Installer/releases/latest).
Он настраивает Yog CLI, Rust, нужные JDK и SDK загрузчика. Инструменты Yog обычно лежат в `~/.yog`.

Отдельные установщики для Windows, Linux и macOS доступны в [релизах Yog IDLE](https://github.com/F000NKKK/Yog-IDLE/releases/latest)
после завершения сборки. Для macOS распакуйте универсальный архив `.app.tar.gz` (Intel и Apple Silicon) и откройте приложение. Оно подписано ad-hoc, без Developer ID и нотариализации. Если установили IDLE отдельно, откройте **Сервис → Проверить компоненты…**, чтобы увидеть недостающие инструменты, и **Сервис → Yog Installer…**, чтобы их установить.

## 🧭 Обзор

### Экраны

Экраны и компоненты пишутся на разметке в духе XAML. Дизайнер показывает
разметку и холст рядом и держит их в согласии: перетащили кнопку — поменялась
разметка, поправили разметку — перерисовался холст. Всё рисуется шрифтом и
текстурами Minecraft из вашей игры, включая стили, темы, списки и собственные
компоненты. В режиме предпросмотра можно нажимать кнопки, прокручивать списки
и печатать в поля ввода, как в игре.

<p align="center"><img src="docs/images/screen-preview-ru.png" alt="Экран Yog-Modlist в интерактивном предпросмотре" width="900"></p>

### Блоки и предметы

3D-редактор моделей, сделанный под Minecraft: вращение, сдвиг и масштаб,
перемещение и изменение размера элементов с привязкой к пикселям, UV,
состояния блока и то, как предмет держат в руке. Все свойства блока —
прочность, инструмент, свет, звук, дроп — в таблице свойств справа.

<p align="center"><img src="docs/images/block-editor-ru.png" alt="Незеритовое АЛУ из Yog-VLSI в 3D-редакторе со свойствами" width="900"></p>

Клавиша **P** включает рисование прямо по модели или по плоской текстуре:
карандаш, заливка, линия, прямоугольник, зеркало и палитра. У плоских
предметов есть слои, и они превращаются в 3D-модель в один клик. Модели из
ресурспаков и Blockbench импортируются.

<p align="center"><img src="docs/images/paint-mode-ru.png" alt="Режим рисования на предмете-чипе: текстура и 3D-предмет рядом" width="900"></p>

### Рецепты

Рецепты крафта правятся на верстаке: перетащите предметы в ячейки, задайте
результат и количество. У рецептов с формой, без формы и для печи свой вид;
любые другие, включая виды, объявленные самим модом, открываются текстом.

<p align="center"><img src="docs/images/recipe-editor-ru.png" alt="Редактор рецептов: рецепт железного АЛУ" width="900"></p>

### Книги-руководства

Дизайнер книг рисует книгу тем же отрисовщиком, что и игра. Листайте её как
игрок — категории, записи, стрелки страниц, — и структура слева следует за
вами. Добавляйте и переставляйте категории, записи и страницы, правьте их в
таблице свойств и переключайте язык, чтобы прочитать каждый перевод.

<p align="center"><img src="docs/images/book-designer-ru.png" alt="Дизайнер книг с Hex Notebook из HexMod" width="900"></p>

### Модели, анимации и сущности

Скелеты `.ymodel`, анимации `.yanim` и сущности мода редактируются в своих
редакторах: позы костей, ключи на таймлайне и сущность такой, какой её рисует
игра (yog-body).

<p align="center"><img src="docs/images/model-editor-ru.png" alt="Редактор модели Altiora из HexMod-Yog" width="900"></p>

### Звуки, частицы и видео

- **Звуки**: небольшой DAW для `.ysound` — варианты, волновые формы, микшер и
  монтаж; звучит так же, как в игре.
- **Частицы**: внешний вид, поведение и отрисовка `.yparticle` с живым
  предпросмотром.
- **Видео**: `.yvideo` с дизайнером монтажа — клипы, дорожки картинок и
  плеер — для экранов, мира, катсцен и сущностей.
- **Текстуры**: картинки любых форматов, редактируются и сохраняются так, как
  их берёт игра.

<p align="center"><img src="docs/images/sound-editor-ru.png" alt="Редактор звука HexMod-Yog с осциллограммой эффекта" width="900"></p>

<p align="center"><img src="docs/images/particle-editor-ru.png" alt="Предпросмотр частицы из HexMod-Yog" width="900"></p>

### Рельеф

Декларативный рельеф (yog-worldgen) — шум, слои, пещеры и руды — показывается
так, как его сгенерирует игра, прямо во время правки таблицы.

<p align="center"><img src="docs/images/terrain-preview-ru.png" alt="Рельеф из примера hills в Yog-Mod-Loader: вид сверху и разрез" width="900"></p>

### Тексты, переводы и таблицы данных

Ресурсы — это таблица имён и значений: тексты, цвета, числа, картинки и звуки.
**Все языки** выводит каждый перевод отдельным столбцом и подсвечивает
непереведённое. При сохранении для кода мода генерируются типизированные
методы доступа.

<p align="center"><img src="docs/images/yres-editor-ru.png" alt="Таблица ресурсов с текстами Yog-VLSI" width="900"></p>

Таблицы данных — уровни, стоимости, любые списки записей, объявленные модом, —
открываются в редакторе кода; мод получает к их строкам типизированный доступ.

<p align="center"><img src="docs/images/ydef-table-ru.png" alt="Таблица уровней Yog-VLSI" width="900"></p>

### Сборка, запуск и отладка

- **Сборка** упаковывает мод для настроенных целей сборки.
- **Запуск** стартует Minecraft с модом на Fabric, NeoForge или Forge, в
  Release или Debug.
- **Горячая перезагрузка** пересобирает мод и подменяет его (и, если нужно,
  его ресурсы) в запущенной игре через управляющий канал игры.
- **Отладчик** останавливается на точках останова в Rust-коде мода прямо во
  время игры: шаги, стек вызовов, локальные переменные, контрольные значения и
  подсказки при наведении.
- Все форматы читаются, пишутся и проверяются через Yog CLI (`yog serve`),
  поэтому IDLE показывает те же проблемы, что и `yog check`.

[Архивный снимок отладчика: интерфейс более ранней версии](docs/images/debugger.png).

### И всё остальное, что нужно IDE

Редакторы кода с предпросмотром Markdown, Git (изменения, ветки, диффы, push и
pull), поиск по файлам и символам, поиск и замена в файлах, встроенные
терминалы и настройки проекта. Установкой
занимается Yog Installer, а переопределения конкретной машины — своя копия
загрузчика, свои JDK, видеокарта — лежат в `~/.yog/local.toml`.

<p align="center"><img src="docs/images/code-search-ru.png" alt="Поиск кода с фильтром «Файлы»" width="900"></p>

<p align="center"><img src="docs/images/appearance-settings-ru.png" alt="Настройки внешнего вида" width="900"></p>

## 🚀 Начало работы

1. Установите IDLE через Yog Installer (рабочая нагрузка «Разработка модов»).
2. Откройте **Файл → Открыть папку → Обзор…** и выберите каталог с `yog.toml`.
   [Yog-Modlist](https://github.com/F000NKKK/Yog-Modlist) — небольшой мод для
   начала, [Yog-VLSI](https://github.com/F000NKKK/Yog-VLSI) использует все
   редакторы.
3. Выберите загрузчик и версию Minecraft на панели инструментов и нажмите ▶. Если список пуст, установите SDK через **Сервис → Yog Installer…**.

Форматы описаны в [документации](docs/ru/README.md): [экраны](docs/ru/yui.md),
[модели представления](docs/ru/mvvm.md), [ресурсы](docs/ru/yres.md),
[блоки и предметы](docs/ru/blocks-items.md), [книги](docs/ru/books.md).

## Язык интерфейса

В меню **Сервис → Параметры → Международные параметры → Язык** доступны английский,
русский, упрощённый китайский и язык системы. Переключение применяется сразу, в том числе
в общих панелях Substrate. Содержимое проектов и вывод сторонних инструментов не переводятся.

<p align="center"><img src="docs/images/language-settings-ru.png" alt="Выбор языка интерфейса" width="900"></p>

## 🛠 Сборка из исходников

Для сборки нужны Node.js 22, Rust 1.100 и [системные зависимости Tauri](https://v2.tauri.app/start/prerequisites/).
Используйте ту же структуру каталогов и те же ревизии зависимостей, что в [CI](.github/workflows/ci.yml).
Запустите команды из каталога, в котором должны появиться `yog/`, `Substrate-Platform/` и `Substrate-Data/`:

Rust-крейты берутся из crates.io; интерфейс Substrate, TypeScript-порт Substrate Data и синтаксический пакет Yog Script остаются исходными зависимостями.

Пять зафиксированных файлов модов обязательны для строгого режима тестов: CI проверяет редакторы опубликованным CLI.

Структура текстового документа использует общий UI Substrate, следует за курсором и позволяет искать имена и сигнатуры. Конструктор сохраняет дерево виджетов. Интерфейс и Rust-крейты Substrate соответствуют опубликованному релизу Substrate Platform 0.7.0.

```bash
git clone https://github.com/F000NKKK/Substrate-Platform.git
git -C Substrate-Platform checkout --detach 611acc667a6f09bb166d1f881d9b7427242d659d
git clone https://github.com/F000NKKK/Substrate-Data.git
git -C Substrate-Data checkout --detach 908920c087c15b0ac1ed5efc9d89cdfb296bffb8
mkdir -p yog
git clone https://github.com/F000NKKK/Yog-Mod-Loader.git yog/Yog-Mod-Loader
git -C yog/Yog-Mod-Loader checkout --detach 04216298364de0eae75db6bb63706890d3ed5068
git clone https://github.com/F000NKKK/Yog-IDLE.git yog/Yog-IDLE
git clone --filter=blob:none --no-checkout https://github.com/F000NKKK/HexMod-Yog.git yog/HexMod-Yog
git -C yog/HexMod-Yog sparse-checkout set --no-cone /resources/particle/conjure_particle.yparticle /resources/sound/abacus.ysound
git -C yog/HexMod-Yog checkout --detach af16405119d0816b4e5a4047cf872510d2ba28c3
git clone --filter=blob:none --no-checkout https://github.com/F000NKKK/Yog-VLSI.git yog/Yog-VLSI
git -C yog/Yog-VLSI sparse-checkout set --no-cone /resources/block/alu_side_diamond.ytexture /content/cost.ydef /content/tier.ydef
git -C yog/Yog-VLSI checkout --detach ce919ffa883c52313a6151bd1b356e7ac1549122

npm ci --prefix Substrate-Platform/ui
cargo +1.100.0 install --locked --path yog/Yog-Mod-Loader/rust/crates/yog-cli
cargo +1.100.0 install --locked --path yog/Yog-Mod-Loader/rust/crates/yog-script-analyzer
cd yog/Yog-IDLE
npm ci
YOG_REQUIRE_CLI=1 YOG_SCRIPT_ANALYZER="$(command -v yog-script-analyzer)" npm test
cargo fmt --manifest-path src-tauri/Cargo.toml --all --check
npm run tauri dev      # запуск с горячей заменой модулей
npm run tauri build    # сборка установщиков
```

## 🤝 Участие

Сообщения об ошибках, идеи и pull request'ы приветствуются — см.
[CONTRIBUTING.md](docs/ru/CONTRIBUTING.md). Об уязвимостях сообщайте приватно, как
описано в [SECURITY.md](SECURITY.md).

## 📄 Лицензия

Бесплатно по [AGPL-3.0](LICENSE). Для закрытого кода есть
[коммерческая лицензия](COMMERCIAL-LICENSE.md), бесплатная при чистой прибыли
до $1 000 в месяц.

<div align="center">

Часть проекта [Yog](https://github.com/F000NKKK/Yog-Mod-Loader) · [Наверх](#top)

</div>
