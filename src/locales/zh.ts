import { registerTranslations } from "substrate-platform-ui";
import { substrateChinese } from "./zh.substrate";
import "./zh.book";
import "./zh.content";
import "./zh.particle";
import "./zh.video";
import "./zh.sound";
import "./zh.debug";
import "./zh.definitions";
import "./zh.documents";
import "./zh.entity";
import "./zh.environment";
import "./zh.explorer";
import "./zh.project";
import "./zh.properties";
import "./zh.recipe";
import "./zh.resources";
import "./zh.screen";
import "./zh.search";
import "./zh.shell";

// Substrate 0.4.1 ships its Russian catalog but not Simplified Chinese.

registerTranslations({ id: "zh", name: "简体中文" }, substrateChinese);
