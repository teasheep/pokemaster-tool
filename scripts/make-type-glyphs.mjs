// 排軸工具: 拍招六角裡的屬性圖 = 遊戲那樣「只有圖形、屬性色 + 深色外框」, 不是一顆圓形徽章
//   2026-12-13 使用者:「中間拍招可不可以也像遊戲一點」—— 遊戲的拍招六角裡畫的是屬性圖形本身 (電 = 黃色閃電 + 深色外框),
//   站上只有遊戲的圓形屬性徽章 (public/reference/ui/TYPE_0xx.webp: 屬性色的圓 + 白色圖形), 這支從徽章把白色圖形摳出來重新上色:
//     圖形 = 徽章裡比底色亮的像素 (從徽章底色往白色投影: 0.25 → 0.55 漸變成不透明; 只看「接近白」會漏掉圖形下半那段淡色漸層); 填色 = 出招鍵的屬性色 (lib/axis/move-colors.ts) 往白混 35%;
//     外框 = 圖形往外長 4px, 屬性色往黑混 65%; 裁邊後置中進 128×128 (四周留 4px)
//   用法: node scripts/make-type-glyphs.mjs [--sheet <out.png>]   → public/reference/ui/type-glyph/TYPE_0xx.webp
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const sharp = require("sharp");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "public/reference/ui");
const OUT = path.join(ROOT, "public/reference/ui/type-glyph");
const ORDER = ["normal", "fire", "water", "electric", "grass", "ice", "fighting", "poison", "ground", "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark", "steel", "fairy"];
// 色票只有一份: 從 move-colors.ts 讀 (那個檔是 TS, 這裡用正規式拿值)
const colorsSrc = fs.readFileSync(path.join(ROOT, "src/lib/axis/move-colors.ts"), "utf8");
const HEX = Object.fromEntries(ORDER.map((k) => [k, colorsSrc.match(new RegExp(`${k}: "#([0-9a-f]{6})"`))[1]]));
const rgb = (h) => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

fs.mkdirSync(OUT, { recursive: true });
const sheet = [];
for (let n = 0; n < ORDER.length; n++) {
  const type = ORDER[n];
  const file = `TYPE_${String(n + 1).padStart(3, "0")}.webp`;
  const { data, info } = await sharp(path.join(SRC, file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  // 徽章底色 = 不透明像素裡最多的那一格顏色
  const bins = new Map();
  for (let i = 0; i < W * H; i++) {
    if (data[i * 4 + 3] < 250) continue;
    const k = ((data[i * 4] >> 3) << 10) | ((data[i * 4 + 1] >> 3) << 5) | (data[i * 4 + 2] >> 3);
    const e = bins.get(k) ?? [0, 0, 0, 0];
    e[0]++; e[1] += data[i * 4]; e[2] += data[i * 4 + 1]; e[3] += data[i * 4 + 2];
    bins.set(k, e);
  }
  const top = [...bins.values()].sort((x, y) => y[0] - x[0])[0];
  const disc = [top[1] / top[0], top[2] / top[0], top[3] / top[0]];
  const wv = disc.map((v) => 255 - v);
  const wl = wv.reduce((s2, v) => s2 + v * v, 0);
  const a = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const al = data[i * 4 + 3] / 255;
    const t = ((data[i * 4] - disc[0]) * wv[0] + (data[i * 4 + 1] - disc[1]) * wv[1] + (data[i * 4 + 2] - disc[2]) * wv[2]) / wl;
    a[i] = al * smooth(0.25, 0.55, t);
  }
  const R = 4;
  const d = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let m = 0;
      for (let dy = -R; dy <= R; dy++)
        for (let dx = -R; dx <= R; dx++) {
          if (dx * dx + dy * dy > R * R + 1) continue;
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const v = a[yy * W + xx];
          if (v > m) m = v;
        }
      d[y * W + x] = m;
    }
  const base = rgb(HEX[type]);
  const fill = mix(base, [255, 255, 255], 0.35);
  const line = mix(base, [0, 0, 0], 0.65);
  const out = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const ga = a[i], oa = Math.min(1, d[i] * 1.6);
    const A = ga + oa * (1 - ga);
    for (let c = 0; c < 3; c++) out[i * 4 + c] = A > 0 ? Math.round((fill[c] * ga + line[c] * oa * (1 - ga)) / A) : 0;
    out[i * 4 + 3] = Math.round(A * 255);
  }
  const trimmed = await sharp(out, { raw: { width: W, height: H, channels: 4 } }).png().trim({ threshold: 1 }).toBuffer();
  const buf = await sharp(trimmed)
    .resize({ width: 120, height: 120, fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .extend({ top: 4, bottom: 4, left: 4, right: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 92, alphaQuality: 100 })
    .toBuffer();
  fs.writeFileSync(path.join(OUT, file), buf);
  sheet.push(buf);
}
console.log(`${sheet.length} → ${path.relative(ROOT, OUT)}`);
const si = process.argv.indexOf("--sheet");
if (si > 0) {
  // 對照: 每一張放在拍招六角那種深色金屬底上看
  const cell = 96;
  const comps = [];
  for (let i = 0; i < sheet.length; i++) comps.push({ input: await sharp(sheet[i]).resize(64, 64).png().toBuffer(), left: (i % 9) * cell + 16, top: Math.floor(i / 9) * cell + 16 });
  await sharp({ create: { width: cell * 9, height: cell * 2, channels: 3, background: "#4a616a" } }).composite(comps).png().toFile(process.argv[si + 1]);
  console.log("sheet", process.argv[si + 1]);
}
