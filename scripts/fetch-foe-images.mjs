// 補對手的圖 (寶可夢 + 訓練家): 關卡資料用到、手上沒有的才抓, 轉成 webp。有一張補不到 = 失敗 (data:refresh 會停下來)
//   npm run data:foes            補缺的
//   npm run data:foes -- --check 不抓, 只列缺哪些
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { foeImageIds } from "./lib-foe-images.mjs";

const PUB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public/reference");
const check = process.argv.includes("--check");
const { pokemon, trainer } = foeImageIds();
const want = [...[...pokemon.keys()].map((id) => ["pokemon", "Monster", id]), ...[...trainer].map((id) => ["trainer", "Trainer", id])];
const miss = want.filter(([dir, , id]) => !fs.existsSync(path.join(PUB, dir, `${id}_128.webp`)));

const bad = [];
let done = 0;
await Promise.all(miss.map(async ([dir, kind, id]) => {
  const png = path.join(PUB, dir, `${id}_128.png`), label = `${id} ${pokemon.get(id) ?? ""}`.trim();
  if (check) return bad.push(label);
  try {
    if (!fs.existsSync(png)) {
      const r = await fetch(`https://pokemon.brybry.ch/masters/data/actor/${kind}/${id}/${id}_128.png`);
      if (!r.ok || !/^image\//.test(r.headers.get("content-type") ?? "")) throw new Error(String(r.status));
      let buf = Buffer.from(await r.arrayBuffer());
      const m = await sharp(buf).metadata(); // 抓到的不是圖 = 丟例外, 不寫檔
      if (m.width !== 128 || m.height !== 128) {
        // 上游有的寶可夢圖差 1px (頓甲 128×127): 去背的圖補成正方形; 其他尺寸 = 換了規格, 停下來看
        if (dir !== "pokemon" || Math.abs(m.width - 128) > 2 || Math.abs(m.height - 128) > 2) throw new Error(`${m.width}×${m.height}`);
        buf = await sharp(buf).resize(128, 128, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
      }
      fs.mkdirSync(path.dirname(png), { recursive: true });
      fs.writeFileSync(png, buf);
    }
    await sharp(png).webp({ quality: 90, alphaQuality: 100 }).toFile(png.replace(/\.png$/, ".webp")); // 同 convert-card-images.mjs
    done++;
  } catch (e) {
    bad.push(`${label} (${e.message})`);
  }
}));
console.log(`對手的圖 ${want.length} 張, 補了 ${done} 張`);
if (bad.length) {
  console.error(`✗ 缺 ${bad.length} 張:\n  ${bad.sort().join("\n  ")}`);
  process.exit(1);
}
