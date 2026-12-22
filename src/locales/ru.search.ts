import { registerTranslations, RU } from "substrate-platform-ui";

/** Code Search and the Edit menu's search items in Russian (Find and Replace is Substrate's). */
registerTranslations(RU, {
  "Quick Find": "Быстрый поиск",
  "Quick Replace": "Быстрая замена",
  "Go To": "Перейти",
  "Code Search…": "Поиск кода…",
  "Code Search": "Поиск кода",
  "Keep open as a tool window": "Оставить открытым как окно инструментов",
  All: "Все",
  Files: "Файлы",
  Types: "Типы",
  Members: "Члены",
  "Press Enter to go to line {line} in {file}": "Нажмите ВВОД, чтобы перейти к строке {line} в {file}",
  "Open a document to go to a line in it.": "Откройте документ, чтобы перейти к строке в нем.",
  "Open a project or folder to search its code. Type :line to go to a line.":
    "Откройте проект или папку, чтобы искать в коде. Введите :строка, чтобы перейти к строке.",
  "Type to search files, types, members and text.": "Начните вводить для поиска файлов, типов, членов и текста.",
  "No results found.": "Ничего не найдено.",
  "Search code ({keys}) — f: files, t: types, m: members, x: text, :line":
    "Поиск кода ({keys}) — f: файлы, t: типы, m: члены, x: текст, :строка",
  navigate: "перемещение",
  open: "открыть",
  "next filter": "следующий фильтр",
  line: "строка",
  "Enable language servers to search declarations.": "Включите языковые серверы для поиска объявлений.",
  "Language server search failed.": "Не удалось выполнить поиск через языковой сервер.",
  "No language server provides declaration search.": "Ни один языковой сервер не поддерживает поиск объявлений.",
});
