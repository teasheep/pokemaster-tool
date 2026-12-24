// 排軸頁「場上狀態」用的遊戲圖示 (2026-12-11 使用者:「降抗 降防增傷等等的圖示 icon 可以做到跟遊戲一樣嗎?
//   就是所有會掛在敵人頭上的狀態 還有場地領域 鬥陣那些」→ 同日:「圖示的數字 大小 邊距 呈現位置 … 細細雕琢 真的很醜」)
//   來源: www.pomatools.site/assets/images/ —— 根目錄 = 戰鬥畫面裡那個尺寸的圖 (能力 / 異常 / 爆擊 / 下次增強 / 天氣 / 我方場地),
//         filter/ = 它篩選器的版本 (屬性抵抗 / 特殊狀態 / 場地 / 領域 / 鬥陣), 外圈多一道粗白邊 —— 遊戲戰鬥畫面沒有, 這裡剝掉
//   ⚠ pomatools 沒有的檔案回的是 200 + text/html (SPA 首頁), 判斷要看 content-type 不是狀態碼
//   每一張都 裁掉透明邊 → 縮進 60×60 → 置中補成 64×64: 原圖大小不一 (34–64 px、有的留很多邊), 不統一的話一排排起來大大小小
//   產出: public/reference/ui/battle/<名字>.webp —— 線上只吃 webp (AGENTS「線上的圖一律 .webp」); 每次重跑先清空那個資料夾
//   對照 (引擎的狀態名 → 檔名) 在 src/components/axis/editor/live-state.tsx 的 ICON_OF / iconOf
//   沒有的 (目前): EX 版 (畫面上用一般版 + 「EX」字)、薄霧場地、下雪、傷害場地
//   用法: node scripts/fetch-battle-icons.mjs [--sheet <out.png>] [--only <regex>]   (冪等; --sheet = 另外輸出一張對照表給人看)
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = "https://www.pomatools.site/assets/images/";
const F = "filter/";
const OUT = path.resolve("public/reference/ui/battle");

/** [輸出檔名, 來源路徑 (相對 ROOT, 不含 .png), 剝白邊?] */
const LIST = [];
const add = (out, src, strip = false) => LIST.push([out, src, strip]);

// 能力: 上升 = 棕橘 (icon_stat_*), 下降 = 藍 (icon_stat_t_*, t = target); 要害 = ct
for (const s of ["atk", "def", "spa", "spd", "spe", "acc", "eva"]) {
  add(`stat_${s}`, `icon_stat_${s}`);
  add(`stat_${s}_down`, `icon_stat_t_${s}`);
}
add("stat_crit", "icon_stat_ct");
add("stat_crit_down", "icon_stat_t_ct");
// 屬性抵抗: 屬性的盾 + 藍 ▼ (下降) / 橘 ▲ (上升); 01 一般 … 18 妖精, 99 星晶 (= 引擎的屬性編號)
for (const i of [...Array.from({ length: 18 }, (_, k) => k + 1), 99]) { // 99 = 星晶 (太樂巴戈斯)
  const n = String(i).padStart(2, "0");
  add(`rebuff_down_${n}`, `${F}icon_rebuff_lower_${n}`, true);
  add(`rebuff_up_${n}`, `${F}icon_rebuff_raise_${n}`, true);
}
// 異常 / 妨害 (pomatools 的檔名拼法照抄: forzen / cofused)
for (const [o, s] of [["poison", "poisoned"], ["bad_poison", "badlypoisoned"], ["burn", "burned"], ["paralysis", "paralyzed"], ["freeze", "forzen"], ["sleep", "asleep"]]) add(`abnormal_${o}`, `icon_abnormal_${s}`);
for (const [o, s] of [["confusion", "cofused"], ["flinch", "flinching"], ["trap", "trapped"]]) add(`hindrance_${o}`, `icon_hindrance_${s}`);
// 爆擊狀態 (對手身上) / 下次招式威力增強 (「>」+ 圖案)
for (const s of ["physical", "special", "sync"]) {
  add(`break_${s}`, `icon_break_${s}`);
  add(`boost_${s}`, `icon_boost_${s}`);
}
// 其他特殊狀態
for (const s of [
  "super_effective_up_next", "sure_crit_next", "sure_hit_next", "free_move_next", "endure", "no_switch", "must_hit", "damage_guard_next", "gradual_healing", "attention",
]) add(`special_${s}`, `${F}icon_status_special_${s}`, true);
add("special_endure_restore", `${F}icon_attention_gimick_273`, true);
// 我方場地: 計量槽加速 / 物理減傷 / 特殊減傷
add("gauge_accel", "icon_acceleration");
add("reduce_physical", "icon_physicaldamagereduction");
add("reduce_special", "icon_specialdamagereduction");
// 天氣 (戰鬥畫面那一版) / 場地 / 領域 (13 種, 遊戲裡就這 13 種) / 鬥陣 (10 個地區 × 物理 / 特殊 / 防禦)
for (const [o, s] of [["sun", "sunny"], ["rain", "rainy"], ["sandstorm", "sandstorm"], ["hail", "hailstorm"]]) add(`weather_${o}`, `icon_weather_${s}`);
for (const s of ["electric", "grassy", "psychic"]) add(`terrain_${s}`, `${F}icon_field_terrain_${s}`, true);
for (const s of ["normal", "ice", "fighting", "poison", "ground", "flying", "bug", "rock", "ghost", "dragon", "dark", "steel", "fairy"]) add(`zone_${s}`, `${F}icon_field_zone_${s}`, true);
for (const r of ["kanto", "johto", "hoenn", "sinnoh", "unova", "kalos", "alola", "galar", "paldea", "pasio"])
  for (const k of ["physical", "special", "defensive"]) add(`circle_${r}_${k}`, `${F}icon_field_circle_${r}_${k}`, true);

async function get(src) {
  const r = await fetch(`${ROOT}${src}.png`);
  const type = r.headers.get("content-type") ?? "";
  if (!r.ok || !type.startsWith("image/")) throw new Error(`${src}: HTTP ${r.status} ${type}`);
  return Buffer.from(await r.arrayBuffer());
}

/** 剝掉外圈的白邊: 從透明的地方往裡面淹, 碰到的「接近白色」一律變透明, 碰到有顏色的就停 (圖案裡面的白不會被碰到) */
async function stripOutline(buf) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const clear = (i) => data[i * 4 + 3] < 24;
  const whiteish = (i) => {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    return Math.min(r, g, b) >= 205 && Math.max(r, g, b) - Math.min(r, g, b) <= 40;
  };
  const seen = new Uint8Array(W * H);
  const q = [];
  for (let i = 0; i < W * H; i++) if (clear(i)) { seen[i] = 1; q.push(i); }
  while (q.length) {
    const i = q.pop();
    const x = i % W, y = (i - x) / W;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (seen[j] || !whiteish(j)) continue;
      seen[j] = 1;
      data[j * 4 + 3] = 0;
      q.push(j);
    }
  }
  return sharp(data, { raw: info }).png().toBuffer();
}

/** 裁掉透明邊 → 縮進 60×60 → 置中 64×64 (每一張的實際大小一致) */
async function normalize(buf) {
  const trimmed = await sharp(buf).trim({ threshold: 1 }).png().toBuffer();
  return sharp(trimmed)
    .resize(60, 60, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .extend({ top: 2, bottom: 2, left: 2, right: 2, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
}

fs.mkdirSync(OUT, { recursive: true });
const oi = process.argv.indexOf("--only"); // 只抓名字符合的 (其他檔不動); 不帶 = 全部重抓 (會清空, 之後要再跑 make-effect-icons.mjs)
const only = oi > 0 ? new RegExp(process.argv[oi + 1]) : null;
if (!only) for (const f of fs.readdirSync(OUT)) if (f.endsWith(".webp")) fs.rmSync(path.join(OUT, f));
const queue = LIST.filter(([out]) => !only || only.test(out));
const fails = [];
const done = new Map();
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let job = queue.shift(); job; job = queue.shift()) {
    const [out, src, strip] = job;
    try {
      let buf = await get(src);
      if (strip) buf = await stripOutline(buf);
      buf = await normalize(buf);
      done.set(out, buf);
      await sharp(buf).webp({ quality: 92, alphaQuality: 100 }).toFile(path.join(OUT, `${out}.webp`));
    } catch (e) {
      fails.push(String(e.message ?? e));
    }
  }
}));
console.log(`ok → ${path.relative(process.cwd(), OUT)} (${fs.readdirSync(OUT).length} / ${LIST.length} 個)`);

// --sheet: 淺色底 (排軸頁的卡片色) 上每一張排一格, 一大一小, 給人用眼睛檢查剝白邊有沒有剝壞
const si = process.argv.indexOf("--sheet");
if (si > 0 && process.argv[si + 1]) {
  const names = LIST.map(([o]) => o).filter((o) => done.has(o));
  const COLS = 12, CW = 96, CH = 88;
  const comp = [];
  for (const [k, name] of names.entries()) {
    const x = (k % COLS) * CW, y = Math.floor(k / COLS) * CH;
    comp.push({ input: await sharp(done.get(name)).resize(48, 48).png().toBuffer(), left: x + 4, top: y + 4 });
    comp.push({ input: await sharp(done.get(name)).resize(20, 20).png().toBuffer(), left: x + 60, top: y + 18 });
    const label = Buffer.from(`<svg width="${CW}" height="16"><text x="2" y="12" font-size="10" font-family="sans-serif" fill="#555">${name.slice(0, 16)}</text></svg>`);
    comp.push({ input: label, left: x, top: y + 58 });
  }
  const rows = Math.ceil(names.length / COLS);
  await sharp({ create: { width: COLS * CW, height: rows * CH, channels: 3, background: "#fbf8f1" } }).composite(comp).png().toFile(process.argv[si + 1]);
  console.log(`sheet → ${process.argv[si + 1]}`);
}
if (fails.length) {
  console.error(fails.join("\n"));
  process.exit(1);
}
