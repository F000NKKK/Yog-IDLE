import { registerTranslations, ZH } from "substrate-platform-ui";

/** Code Search and the Edit menu's search items in Simplified Chinese (Find and Replace is Substrate's). */
registerTranslations(ZH, {
  "Quick Find": "快速查找",
  "Quick Replace": "快速替换",
  "Go To": "转到",
  "Code Search…": "搜索代码…",
  "Code Search": "搜索代码",
  "Keep open as a tool window": "保持为工具窗口",
  All: "全部",
  Files: "文件",
  Types: "类型",
  Members: "成员",
  "Press Enter to go to line {line} in {file}": "按 Enter 转到 {file} 的第 {line} 行",
  "Open a document to go to a line in it.": "先打开一个文档，再转到其中的行。",
  "Open a project or folder to search its code. Type :line to go to a line.":
    "打开项目或文件夹后即可搜索代码。输入 :行号 可跳转。",
  "Type to search files, types, members and text.": "输入内容以搜索文件、类型、成员和文本。",
  "No results found.": "未找到结果。",
  "Search code ({keys}) — f: files, t: types, m: members, x: text, :line":
    "搜索代码（{keys}）：f: 文件，t: 类型，m: 成员，x: 文本，:行号",
  navigate: "导航",
  open: "打开",
  "next filter": "下一个筛选条件",
  line: "行",
  "Enable language servers to search declarations.": "启用语言服务器以搜索声明。",
  "Language server search failed.": "语言服务器搜索失败。",
  "No language server provides declaration search.": "没有语言服务器提供声明搜索。",
});
