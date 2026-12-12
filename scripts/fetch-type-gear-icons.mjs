// 一般 (屬性) 裝備的圖: 18 屬性 × 手繩 / 領巾 / 胸針, 每一件用遊戲裡那一件自己的圖 (★3)
//   2026-12-12 使用者:「如果是屬性裝備有對應的圖示 不要混用」—— 原本是灰階的技能裝備圖 + 角落屬性圖示, 改成照遊戲
//   來源: 神奇寶貝百科「道具列表（Masters）」的圖 (PM_<名稱><部位>★３_icon.png; 技能裝備的三張也是從那裡抓的, scripts/fetch-skill-gear.mjs)
//   名稱 = 遊戲裡那一件的前綴 (拳頭 / 藍天 … 跟領域同一套), 對照表在下面; 少一張就整支失敗 (不要留破圖)
//   產出 public/reference/ui/gear/type_<屬性>_<部位>.webp (線上只吃 webp; 最大顯示約 48px × DPR3 → 128px)
//   用法: node scripts/fetch-type-gear-icons.mjs
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const PREFIX = {
  normal: "淨空", fire: "火球", water: "水滴", electric: "雷電", grass: "碧綠", ice: "冰柱",
  fighting: "拳頭", poison: "劇毒", ground: "大地", flying: "藍天", psychic: "神奇", bug: "玉蟲",
  rock: "岩石", ghost: "妖怪", dragon: "龍之", dark: "惡顏", steel: "鋼鐵", fairy: "妖精",
};
const SLOTS = { Bracelet: "手繩", Bandana: "領巾", Pin: "胸針" };

const dir = path.join(process.cwd(), "public/reference/ui/gear");
fs.mkdirSync(dir, { recursive: true });
const api = "https://wiki.52poke.com/api.php?action=query&prop=imageinfo&iiprop=url&format=json&titles=";
const headers = { "User-Agent": "Mozilla/5.0", Referer: "https://wiki.52poke.com/" };

let n = 0;
for (const [type, prefix] of Object.entries(PREFIX)) {
  // 一次問三件的網址
  const titles = Object.values(SLOTS).map((s) => `File:PM_${prefix}${s}★３_icon.png`);
  const j = await (await fetch(api + encodeURIComponent(titles.join("|")), { headers })).json();
  const urlOf = new Map(Object.values(j.query.pages).map((p) => [p.title.replace(/ /g, "_"), p.imageinfo?.[0]?.url]));
  for (const [slot, zh] of Object.entries(SLOTS)) {
    const url = urlOf.get(`File:PM_${prefix}${zh}★３_icon.png`);
    if (!url) throw new Error(`${type} ${zh} 找不到圖 (PM_${prefix}${zh}★３_icon.png)`);
    const res = await fetch(url, { headers });
    if (!res.ok || !String(res.headers.get("content-type")).startsWith("image/")) throw new Error(`${type} ${zh} 的圖抓不到 (HTTP ${res.status})`);
    await sharp(Buffer.from(await res.arrayBuffer()))
      .trim()
      .resize(128, 128, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ quality: 92, alphaQuality: 100 })
      .toFile(path.join(dir, `type_${type}_${slot.toLowerCase()}.webp`));
    n++;
  }
}
console.log(`屬性裝備的圖 ${n} 張 → ${path.relative(process.cwd(), dir)}`);
