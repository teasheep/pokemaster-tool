// 影片軸的練度來源 (lib/axis/derived.ts, 2026-12-16): gym 的 publish.mjs 用同一支 derived.ts 算 key 寫進 doc.derived,
//   網站讀回來 (normalizeDoc) 之後 key 要對得上 —— 對不上的話 ⓘ 那一塊整個不畫, 而且不會有人發現
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { normalizeDoc, type AxisDoc } from "@/lib/axis/doc";
import { cleanDerived, gearKey, gridKey, liveDerived, potentialKey } from "@/lib/axis/derived";
import { gearTotals } from "@/lib/axis/gear-set";

const gearSet = {
  Bracelet: { kind: "skill", tags: [20010002, 20020009], stats: { hp: 15, atk: 65, def: 15 }, skills: [30010405, 30010904, 30011503] },
  Bandana: { kind: "skill", tags: [20010002, 20030001, 20020001], stats: { spa: 55 }, skills: [30010904, 30010405, 30011504] },
  Pin: { kind: "skill", tags: [20010002], stats: { hp: 55, atk: 20, spd: 20 }, skills: [30010405, 30010904, 30010103] },
};
const team = [
  { id: "10368000000", state: null, potential: 17043701, grid: ["1036800017", "1036800001"] },
  { id: "10133910000", state: null, potential: 18040702, grid: ["1800102860"] },
];
const raw = {
  v: 1, dcId: "8110", stage: 0, team, orders: [], gearSet, script: [], spans: [],
  derived: {
    gear: { src: "damage", key: gearKey(gearSet), stats: ["atk"] },
    pairs: [
      { grid: { src: "damage", key: gridKey(team[0].grid), alts: 4 }, potential: { src: "damage", key: potentialKey(17043701) } },
      { potential: { src: "video", key: potentialKey(18040702) } },
    ],
  },
};

describe("影片軸的練度來源", () => {
  it("存進去再讀回來 (normalizeDoc) key 照樣對得上", () => {
    const doc = normalizeDoc(raw)!;
    expect(doc.derived?.gear?.stats).toEqual(["atk"]);
    const live = liveDerived(doc.derived, doc.gearSet, doc.team)!;
    expect(live.gear?.src).toBe("damage");
    expect(live.pairs[0].grid).toMatchObject({ src: "damage", alts: 4 });
    expect(live.pairs[0].potential?.src).toBe("damage");
    expect(live.pairs[1].grid).toBeNull();
    expect(live.pairs[1].potential?.src).toBe("video");
  });

  it("改過的那一項不畫 (裝備換一件 / 石盤多點一格 / 換潛能), 其他照舊", () => {
    const doc = normalizeDoc(raw)! as AxisDoc;
    const gear2 = { ...doc.gearSet!, Pin: { ...(doc.gearSet!.Pin as object), skills: [30010405, 30010904, 30010102] } } as AxisDoc["gearSet"];
    const team2 = doc.team.map((p, k) => (k === 0 ? { ...p, grid: [...p.grid!, "1036800015"] } : { ...p, potential: 18040703 }));
    const live = liveDerived(doc.derived, gear2, team2)!;
    expect(live.gear).toBeNull();
    expect(live.pairs[0].grid).toBeNull();
    expect(live.pairs[0].potential?.src).toBe("damage");
    expect(live.pairs[1].potential).toBeNull();
    expect(liveDerived(doc.derived, gear2, team2.map((p, k) => (k === 0 ? { ...p, potential: 1 } : p)))).toBeNull();
    const onlyGrid = liveDerived(doc.derived, doc.gearSet, doc.team.map((p, k) => (k === 0 ? { ...p, grid: [...p.grid!, "1036800015"] } : p)))!;
    expect(onlyGrid.gear?.src).toBe("damage");
    expect(onlyGrid.pairs[0].grid).toBeNull();
    expect(onlyGrid.pairs[0].potential?.src).toBe("damage");
  });

  it("石盤的順序不算、key 跟欄位順序無關", () => {
    expect(gridKey(["b", "a"])).toBe(gridKey(["a", "b"]));
    expect(gearKey({ Pin: { skills: [1], kind: "skill", stats: { atk: 20, hp: 0 }, tags: [3] } })).toBe(gearKey({ Pin: { kind: "skill", tags: [3], stats: { atk: 20 }, skills: [1] } }));
    expect(potentialKey(undefined)).not.toBe(potentialKey(null));
  });

  it("讀不懂的丟掉", () => {
    expect(cleanDerived({ gear: { src: "magic", key: "x" } }, 3)).toBeNull();
    expect(cleanDerived({ pairs: [{ grid: { src: "damage" } }] }, 3)).toBeNull();
    expect(cleanDerived({ pairs: [null, { grid: { src: "guess", key: "k", alts: 1 } }] }, 3)).toEqual({ pairs: [null, { grid: { src: "guess", key: "k" } }] });
  });

  it("裝備合計 = 三件白值加起來 + 招式 % + 拍招 % (qHP6: 攻擊 85 / 招式 37 / 拍招 0)", () => {
    const skills = JSON.parse(fs.readFileSync(path.join(process.cwd(), "src/data/skill-gear.json"), "utf8")).skills;
    const t = gearTotals(normalizeDoc(raw)!.gearSet, skills);
    expect(t.stats.atk).toBe(85);
    expect(t.move).toBe(37);
    expect(t.sync).toBe(0);
    expect(gearTotals({ Bracelet: null, Bandana: null, Pin: null, flat: { stat: 40, move: 20, sync: 10 } }, null)).toEqual({ stats: { atk: 40, spa: 40 }, move: 20, sync: 10 });
  });

  it("derived.ts 沒有 runtime import (publish.mjs 用 node 直接 import 它算 key)", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "src/lib/axis/derived.ts"), "utf8");
    expect(src).not.toMatch(/^import (?!type )/m);
    expect(src).not.toMatch(/^"use client"/m);
  });
});
