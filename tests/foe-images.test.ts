// 對手的圖 (12/23 W45: 道館戰 / 傷害挑戰的對手破圖): 關卡資料用到的每一張都要在, 而且線上真的會帶
import fs from "node:fs";
import { describe, expect, it } from "vitest";

import { foeImageIds } from "../scripts/lib-foe-images.mjs";

const { pokemon, trainer } = foeImageIds();
const missing = (dir: string, ids: Iterable<string>) => [...ids].filter((id) => !fs.existsSync(`public/reference/${dir}/${id}_128.webp`));

describe("對手的圖", () => {
  it("掃得到對手", () => {
    expect(pokemon.size).toBeGreaterThan(100);
    expect(trainer.size).toBeGreaterThan(50);
  });
  it("一張都不缺 (缺 = npm run data:foes)", () => {
    expect(missing("pokemon", pokemon.keys())).toEqual([]);
    expect(missing("trainer", trainer)).toEqual([]);
  });
  it("轉檔時不會被當成孤兒清掉; 更新遊戲資料時缺圖就停", () => {
    expect(fs.readFileSync("scripts/convert-card-images.mjs", "utf8")).toContain("foeImageIds()");
    expect(fs.readFileSync("scripts/refresh-game-data.mjs", "utf8")).toContain("scripts/fetch-foe-images.mjs");
  });
});
