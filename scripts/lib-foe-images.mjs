// 對手 (關卡裡的敵人) 用到哪些圖 —— 圖鑑 (拍組) 沒有的寶可夢也會當對手, 所以抓圖 / 轉檔 / 測試都要看這一份
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FILES = ["damage-challenges.json", "gym-foes.json"];

/** @returns {{ pokemon: Map<string, string>, trainer: Set<string> }} 寶可夢 actorId → 名字 / 訓練家 actorId */
export function foeImageIds() {
  const pokemon = new Map(), trainer = new Set();
  const walk = (o) => {
    if (!o || typeof o !== "object") return;
    if (typeof o.monster === "string") {
      pokemon.set(o.monster, o.pokemon ?? o.name ?? "");
      if (typeof o.trainer === "string") trainer.add(o.trainer);
    }
    for (const v of Object.values(o)) walk(v);
  };
  for (const f of FILES) walk(JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/game", f), "utf8")));
  return { pokemon, trainer };
}
