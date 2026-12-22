// 排軸工具 · 技能裝備 (src/data/skill-gear.json 由 npm run data:build 產生; 編輯器在 components/axis/team/skill-gear.tsx)
//   壞掉沒有徵兆的三件: 資料檔被頂層 import (每個人多載 118KB) / 主題判斷跟引擎不一致 / 部位與白值的上限跟遊戲對不起來
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import data from "@/data/skill-gear.json";
import { GEAR_MAX, GEAR_SLOTS, pieceActive, type SkillGearData } from "@/lib/axis/skill-gear";

const D = data as unknown as SkillGearData;
const root = path.resolve(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

describe("skill-gear.json", () => {
  it("三個部位都有白值範圍, 每個部位剛好一項一定會有", () => {
    for (const slot of GEAR_SLOTS) {
      const r = D.stats[slot];
      expect(r.length).toBeGreaterThanOrEqual(GEAR_MAX.stats);
      expect(r.filter((x) => x.guaranteed)).toHaveLength(1);
      for (const x of r) expect(x.min).toBeLessThanOrEqual(x.max);
    }
  });
  it("主題 = 18 屬性 + 地區 + 身分, 屬性那 18 個都帶屬性編號", () => {
    const types = D.tags.filter((t) => t.kind === "type");
    expect(types).toHaveLength(18);
    expect(new Set(types.map((t) => t.type))).toEqual(new Set(Array.from({ length: 18 }, (_, i) => i + 1)));
    expect(D.tags.some((t) => t.kind === "region")).toBe(true);
    expect(D.tags.some((t) => t.kind === "class")).toBe(true);
  });
  it("詞條都有中文名與說明; 減傷 = 說明裡有「減輕」(引擎只算傷害, 畫面標「不影響傷害」)", () => {
    for (const s of D.skills) {
      expect(s.name).not.toMatch(/^\d+$/);
      expect(s.desc.length).toBeGreaterThan(0);
      expect(s.on === "guard").toBe(/減輕/.test(s.desc));
    }
    expect(D.skills.some((s) => s.best)).toBe(true);
  });
  it("拍組的主題只用得到存在的主題 id", () => {
    const ids = new Set(D.tags.map((t) => t.id));
    for (const list of Object.values(D.pairs)) for (const id of list) expect(ids.has(id)).toBe(true);
  });
});

describe("主題相不相符 (跟引擎 gear.js resolveGear 同一條: 有一個相符就生效)", () => {
  it("有設主題: 有一個相符 = on, 都不符 = off", () => {
    expect(pieceActive({ tags: [1, 2] }, [2, 9])).toBe("on");
    expect(pieceActive({ tags: [1, 2] }, [9])).toBe("off");
  });
  it("沒設主題: 當作相符; 舊的 match: false 照舊是不生效", () => {
    expect(pieceActive({}, [9])).toBe("unset");
    expect(pieceActive(undefined, [])).toBe("unset");
    expect(pieceActive({ match: false }, [9])).toBe("off");
  });
});

describe("載入方式", () => {
  it("資料檔只走 loadSkillGear() 的 dynamic import, 元件不准頂層 import", () => {
    const dir = path.join(root, "src");
    const hits: string[] = [];
    const walk = (d: string) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(tsx?|mjs)$/.test(e.name) && /^import[^;]*["']@\/data\/skill-gear\.json["']/m.test(fs.readFileSync(p, "utf8"))) hits.push(path.relative(root, p));
      }
    };
    walk(dir);
    expect(hits).toEqual([]);
  });
  it("lib/axis/skill-gear.ts 不可以標 use client (server 端也讀得到型別與常數)", () => {
    expect(read("src/lib/axis/skill-gear.ts")).not.toMatch(/^["']use client["']/m);
  });
});
