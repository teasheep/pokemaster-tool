// 排軸工具: 遊戲裡沒有狀態圖的「機率效果」補幾張同風格的小圖 → public/reference/ui/battle/effect_*.webp
//   2026-12-12 使用者:「加一個icon 讓我點 … 旁邊寫個機率 … 不需要那麼多文字」→ 開關上看得到的只能是圖 + %, 沒有遊戲圖的也不准退回文字 (gym 12/12)
//   風格照 fetch-battle-icons.mjs 抓的那一批: 平塗 + 同色系深一階的粗外框 + 一點白色高光; 一樣「裁邊 → 縮進 60×60 → 置中 64×64」
//   用法: node scripts/make-effect-icons.mjs [--sheet <out.png>]   (圖名與用途見 src/lib/axis/status-icons.ts 的 effectIconFile)
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const sharp = require("sharp");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public/reference/ui/battle");

const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="256" height="256">${body}</svg>`;
const ICONS = {
  // 招式次數回復: 藍色招式鍵 (special_free_move_next 那一顆) + 白色回轉箭頭
  effect_move_restore: svg(`
    <rect x="5" y="14" width="54" height="36" rx="9" fill="#46b6ea" stroke="#1d5f86" stroke-width="4"/>
    <path d="M12 22 h22" stroke="#ffffff" stroke-opacity=".55" stroke-width="3" stroke-linecap="round"/>
    <path d="M41 32a9 9 0 1 1-3.2-6.9" fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round"/>
    <path d="M40.5 18.5l-1.2 9.6 9.2-2.6z" fill="#ffffff"/>`),
  // 計量槽回復: 橘色計量格 (gauge_accel 那一條) + 綠色「+」
  effect_gauge_restore: svg(`
    <rect x="4" y="12" width="12" height="40" rx="3" fill="#f2a236" stroke="#b5600f" stroke-width="4"/>
    <rect x="22" y="12" width="12" height="40" rx="3" fill="#f2a236" stroke="#b5600f" stroke-width="4"/>
    <circle cx="47" cy="39" r="14" fill="#5fcf6d" stroke="#25803a" stroke-width="4"/>
    <path d="M47 31v16M39 39h16" stroke="#ffffff" stroke-width="5" stroke-linecap="round"/>`),
  // 裝備的「招式傷害」(12/23): 藍色招式鍵 + 白色爆裂 —— 跟 物攻 (米色星芒) / 特攻 (米色圈) / 拍招 (彩色六角) 縮到 12px 也分得開
  effect_move_damage: svg(`
    <rect x="4" y="11" width="56" height="42" rx="10" fill="#2f9fe0" stroke="#174f74" stroke-width="5"/>
    <path d="M32 14l4.6 9.4 9.4-4.4-3.4 9.6 10.4 3.4-10.4 3.4 3.4 9.6-9.4-4.4-4.6 9.4-4.6-9.4-9.4 4.4 3.4-9.6L11 32l10.4-3.4L18 19l9.4 4.4z" fill="#ffffff"/>`),
  // HP 回復: 綠色十字 (special_gradual_healing 的綠)
  effect_heal: svg(`
    <path d="M24 6h16v18h18v16H40v18H24V40H6V24h18z" fill="#64d273" stroke="#25803a" stroke-width="4" stroke-linejoin="round"/>
    <path d="M28 12v14" stroke="#ffffff" stroke-opacity=".6" stroke-width="3" stroke-linecap="round"/>`),
  // 無傷 (自己 HP 全滿, 裝備詞條「無傷時招式威力提升N%」): 滿滿的愛心, 跟 HP 回復同一組綠 —— 滿格 HP 條縮到 12px 像一個減號
  effect_hp_full: svg(`
    <path d="M32 57C14 44 5 34 5 22.5C5 13.5 12 7 20 7C25 7 29.5 9.5 32 14C34.5 9.5 39 7 44 7C52 7 59 13.5 59 22.5C59 34 50 44 32 57z" fill="#64d273" stroke="#25803a" stroke-width="4.5" stroke-linejoin="round"/>
    <path d="M13.5 23c0-4.5 3-7.5 7-7.5" fill="none" stroke="#ffffff" stroke-opacity=".75" stroke-width="4" stroke-linecap="round"/>`),
  // 拍招倒數縮短: 金色六角 (拍招) + 白色往下的箭頭
  effect_sync_countdown: svg(`
    <polygon points="32,4 57,18 57,46 32,60 7,46 7,18" fill="#f4c13e" stroke="#a86d0c" stroke-width="4" stroke-linejoin="round"/>
    <path d="M32 17v24" stroke="#ffffff" stroke-width="6" stroke-linecap="round"/>
    <path d="M21 34l11 12 11-12" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`),
  // 屬性抵抗↓ / ↑ (沒寫哪個屬性的, 例如招式的「屬性抵抗降低」): 遊戲的 rebuff_* 那個盾 (灰盾不放屬性圖案) + 左上角藍色倒三角 / 橘色正三角
  effect_rebuff_down: svg(`
    <path d="M14 10h38a4 4 0 0 1 4 4v22c0 11-9 18-23 24C19 54 10 47 10 36V14a4 4 0 0 1 4-4z" fill="#a3a7ad" stroke="#4d5257" stroke-width="4" stroke-linejoin="round"/>
    <path d="M22 22h20" stroke="#ffffff" stroke-opacity=".5" stroke-width="3" stroke-linecap="round"/>
    <path d="M2 4h22L13 22z" fill="#5a7fe0" stroke="#2c4aa3" stroke-width="2.5" stroke-linejoin="round"/>`),
  effect_rebuff_up: svg(`
    <path d="M14 10h38a4 4 0 0 1 4 4v22c0 11-9 18-23 24C19 54 10 47 10 36V14a4 4 0 0 1 4-4z" fill="#a3a7ad" stroke="#4d5257" stroke-width="4" stroke-linejoin="round"/>
    <path d="M22 22h20" stroke="#ffffff" stroke-opacity=".5" stroke-width="3" stroke-linecap="round"/>
    <path d="M2 22h22L13 4z" fill="#e8742a" stroke="#a6461a" stroke-width="2.5" stroke-linejoin="round"/>`),
  // 當作有出手 (超時 / 引擎判沒出手的招, 12/13): 碼錶 —— 藍框白面 + 深色指針, 頂上一顆按鈕
  effect_timer: svg(`
    <rect x="27" y="3" width="10" height="7" rx="2" fill="#5aa6e6" stroke="#22568c" stroke-width="3"/>
    <path d="M46.5 12.5l4.5-4.5" stroke="#22568c" stroke-width="4.5" stroke-linecap="round"/>
    <circle cx="32" cy="36" r="24" fill="#5aa6e6" stroke="#22568c" stroke-width="4"/>
    <circle cx="32" cy="36" r="17" fill="#ffffff"/>
    <path d="M32 36V24.5M32 36l8 5" stroke="#1f3550" stroke-width="4.5" stroke-linecap="round"/>
    <circle cx="32" cy="36" r="2.6" fill="#1f3550"/>
    <path d="M17 25a18 18 0 0 1 8-7" stroke="#ffffff" stroke-opacity=".55" stroke-width="3" stroke-linecap="round" fill="none"/>`),
  // 倒下 (這一下打倒了對手 / 開場就倒下的那一隻): 遊戲裡被打倒那一刻頭上的大紅 ✕
  effect_ko: svg(`
    <path d="M14 14L50 50M50 14L14 50" stroke="#8c1d14" stroke-width="20" stroke-linecap="round"/>
    <path d="M14 14L50 50M50 14L14 50" stroke="#ea4634" stroke-width="12" stroke-linecap="round"/>
    <path d="M13 14.5L23 24.5M51 14.5L44.5 21" stroke="#ffffff" stroke-opacity=".6" stroke-width="3" stroke-linecap="round"/>`),
  // 其他追加效果 (認不出是哪一種): 灰藍圓章 + 白色四角星 —— 只在分類不到的時候出現, 名字一律在 title
  effect_other: svg(`
    <circle cx="32" cy="32" r="27" fill="#8fa3bd" stroke="#4a5d78" stroke-width="4"/>
    <path d="M32 13c2 10 5 15 15 19c-10 4-13 9-15 19c-2-10-5-15-15-19c10-4 13-9 15-19z" fill="#ffffff"/>`),
};

async function norm(buf) {
  const trimmed = await sharp(buf).trim({ threshold: 1 }).png().toBuffer();
  return sharp(trimmed)
    .resize(60, 60, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .extend({ top: 2, bottom: 2, left: 2, right: 2, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 92, alphaQuality: 100 })
    .toBuffer();
}

const done = {};
for (const [name, body] of Object.entries(ICONS)) {
  done[name] = await norm(await sharp(Buffer.from(body)).png().toBuffer());
  await sharp(done[name]).toFile(path.join(OUT, `${name}.webp`));
  console.log("寫入", `${name}.webp`);
}
const sheetAt = process.argv.indexOf("--sheet");
if (sheetAt > 0) {
  // 跟遊戲圖並排看風格對不對
  const ref = ["gauge_accel", "special_free_move_next", "special_gradual_healing", "rebuff_down_01", "rebuff_up_02"];
  const all = [...ref.map((n) => path.join(OUT, `${n}.webp`)), ...Object.keys(done).map((n) => path.join(OUT, `${n}.webp`))];
  const comp = [];
  for (const [k, f] of all.entries()) {
    comp.push({ input: await sharp(f).resize(96, 96).png().toBuffer(), left: 8 + k * 104, top: 8 });
    comp.push({ input: await sharp(f).resize(18, 18).png().toBuffer(), left: 8 + k * 104 + 39, top: 112 });
  }
  await sharp({ create: { width: 8 + all.length * 104, height: 140, channels: 4, background: { r: 246, g: 242, b: 233, alpha: 1 } } }).composite(comp).png().toFile(process.argv[sheetAt + 1]);
  console.log("對照表", process.argv[sheetAt + 1]);
}
