# 指南书（`.ybook`）

指南书是放在 `content/` 中的文件。`yog build` 会验证它，并和模组的方块、物品一起注册，无需编写代码。`id` 也标识用来打开书的物品（`"guide"` 对应 `<模组 ID>:guide`；需为该物品创建 `.yitem`）。

```json
{
  "id": "guide",
  "name": "@Book.title",
  "version": 1,
  "categories": [{ "id": "mymod:basics", "name": "@Book.basics", "icon": "@item:mymod:ruby" }],
  "entries": [
    {
      "id": "mymod:ruby",
      "name": "@item:mymod:ruby",
      "category": "@category:mymod:basics",
      "icon": "@item:mymod:ruby",
      "pages": [
        { "type": "spotlight", "item": "@item:mymod:ruby", "text": "@Book.ruby.intro" },
        { "type": "recipe", "recipe": "@recipe:mymod:ruby_block" },
        { "type": "entity", "entity": "@entity:minecraft:allay", "name": "@Book.allay" }
      ]
    }
  ]
}
```

## 引用

指南书用引用指定要展示的内容，不直接填写游戏 ID：

| 写法 | 含义 |
|---|---|
| `@item:minecraft:stick` | 物品，也可以是方块对应的物品 |
| `@block:minecraft:furnace[facing=north]` | 方块，可附带方块状态 |
| `@entity:minecraft:allay` | 实体 |
| `@recipe:mymod:ruby_block` | 配方 |
| `@entry:mymod:ruby` | 本书的条目 |
| `@category:mymod:basics` | 本书的分类 |

`yog build` 会验证所有引用：本模组中被引用的内容必须存在；原版 ID 必须在 **Yog 支持的每个 Minecraft 版本中**都存在（例如 `minecraft:short_grass` 仅存在于 1.21.1，因此会报错）；其他模组（原生 Java 模组或 Yog 模组）的 ID 则必须提前在 `yog.toml` 中声明：

```toml
[external.farmersdelight]
items = ["cutting_board", "tomato"]
blocks = ["stove"]
entities = []
recipes = []
```

游戏收到的是普通 ID。支持引用的字段包括：`entries[].category`（`@category:`）、分类和条目的 `icon`（`@item:` 或 `@block:`；也可直接写图片路径，如 `minecraft:textures/item/book.png`）、`spotlight.item`、`recipe.recipe`、`entity.entity`、`multiblock.mapping` 的值（`@block:`）以及 `relations.entries`（`@entry:`）。

## 文本

文本也可以使用引用。这样书籍就会以玩家的语言显示，不用重复翻译：

| 写法 | 显示内容 |
|---|---|
| `@Book.title` | `resources/Book.yres` 中的 `title` 文本（也可使用其他 `.yres` 资源集） |
| `@item:mymod:ruby`、`@block:…`、`@entity:…` | 游戏语言文件中的对应名称 |
| `@@text` | 字面文本 `@text` |

文本采用 Yog 文本格式，与 `.yres` 和界面文件一致：

| 写法 | 显示效果 |
|---|---|
| `{b\|bold}`、`{i\|…}`、`{u\|…}`、`{s\|…}` | 粗体、斜体、下划线、删除线 |
| `{#8d6acc\|…}` | 指定颜色；样式可组合（`{b #8d6acc\|…}`），也可嵌套 |
| `{accent\|term}` | 采用书的 `accent` 强调色 |
| `{link=@entry:mymod:ruby\|text}` | 指向条目的链接（与其他引用一样会被验证） |
| `{link=https://…\|text}` | 网页链接 |
| `{{`、`}}` | 字面字符 `{`、`}` |

## 书的外观

`book_texture` 是书的纹理图集（采用 Patchouli 的布局，例如 `mymod:textures/gui/book.png`；默认使用 Yog 自带纹理）。`nameplate_color` 指定标题颜色，`accent` 指定 `{accent|…}` 的颜色，`landing_text` 是首页的文本。题签第二行显示版次，例如 `"version": 1` 显示 “1st Edition”；没有 `version` 时则显示 `subtitle`。

## 页面

| `type` | 显示内容 |
|---|---|
| `text` | `text` 和可选 `title`；可选资源包字体 `font`（`assets/<ns>/font/<name>.json`，例如使用 `ttf` 提供程序），每行 `font_size` 像素 |
| `spotlight` | 物品 `item`、其 `title`（或物品名称）和 `text` |
| `recipe` | 在对应工作台样式中呈现配方 `recipe`（例如合成网格或熔炉），另有 `text` |
| `image` | 图片 `texture`（Yog 图片源，支持 `.svg`）、`title`、`text` |
| `entity` | 缓慢旋转的生物实体 `entity`，以及 `name`、`text` |
| `multiblock` | 缓慢旋转的结构 `pattern`（从上到下列出各层，每层用字母表示各行），用 `mapping` 把字母映射到方块；另有 `name`、`text` |
| `pattern` | 法术图案：`name`（或 `op_id`）、在六边形网格上绘制的 `patterns`（`{ "startdir": "NORTH_EAST", "signature": "qaq" }`）、`input` → `output` 及 `text` |
| `relations` | 指向 `entries` 所列条目的链接 |
| `empty` | 空白 |

条目可用 `secret` 隐藏、用 `read_by_default` 默认标为已读，或通过进度 `advancement` 解锁。条目按 `priority` 排序，分类按 `sortnum` 排序。

放不下的正文会自动续到后面，标题则会缩小至适合页面宽度。

## 指南书设计器

在 Yog-IDLE 中打开 `.ybook`，书籍会用与游戏内相同的 yog-book 渲染器绘制，使用游戏的字体和纹理：

- **左侧大纲**：显示书籍、分类、条目和页面，可通过工具栏添加、移除或调整顺序。
- **中间实时预览**：可像读书时那样点击分类、条目、翻页箭头或主页，大纲会同步；在大纲中选中页面也会跳转，编辑即时反映在预览中。
- **语言**：可用书中文字已有的各个译本阅读。
- **右侧属性**：显示当前选中项的属性。

设计器没有实体模型，因此用对应的刷怪蛋表示实体；游戏内会绘制 3D 模型。“查看代码”（F7）显示 JSON。
