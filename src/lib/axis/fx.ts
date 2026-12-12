// 出招回饋 (照遊戲): 按了一招、引擎結果回來的那一刻, 這一招造成的變化 —— 12/13 使用者:
//   「拍組倒數的效果 跟出招之後的效果 可以跳一個 -1 -2 -3 的小字 然後消失 打在敵人身上的招式也會跳一個 2000 3000 1000000 這樣」
//   「加各種狀態也是 從中間跳狀態icon 然後直接跳進現在的icon列裡面」
// 這裡只算「哪些東西變了」(純函式, 有測試); 畫在哪裡 / 怎麼動在 components/axis/editor/fx-play.ts
// ⚠ 不可以標 "use client" (測試 import)
import type { LiveState, StatusItem } from "@/components/axis/editor/live-state";
import type { Row } from "./engine-types";

/** 新狀態從哪裡跳出來: 被加的那一隻對手 / 那一對 / 場地類 = 戰鬥畫面中間 */
export type FxFrom = { kind: "foe"; f: number } | { kind: "ally"; k: number } | { kind: "field" };
export type FxEvents = {
  /** 每一隻被打的對手一個數字 (那一下的代表值 = 引擎的期望值; 出招列表照舊寫區間) */
  dmg: { foe: number; n: number }[];
  /** 拍招倒數減了幾 (d 是負的; 沒變 / 放了拍招 = null); 跳在出招那一對 (actor) 的六角旁邊 */
  cd: { d: number; actor: number } | null;
  /** 原本就在的狀態, 數字變了 (能力 +1 → +2 / 屬性抵抗 / 層數) */
  deltas: { key: string; d: number }[];
  /** 新加的狀態 (key = 狀態列那一格的 key); d = 有階數的 (能力 / 抵抗 / 要害) 從 0 變成幾 */
  added: { key: string; from: FxFrom; d?: number }[];
};

export const NO_FX: FxEvents = { dmg: [], cd: null, deltas: [], added: [] };
export const hasFx = (e: FxEvents) => e.dmg.length > 0 || e.cd != null || e.deltas.length > 0 || e.added.length > 0;

/** 狀態列: 場地 / 我方全體 = 中間; 對手每一隻 (倒下的不畫狀態, 也不跳); 我方每一對 */
function groups(s: LiveState | null): { items: StatusItem[]; from: FxFrom }[] {
  if (!s) return [];
  return [
    { items: s.field, from: { kind: "field" } },
    { items: s.side, from: { kind: "field" } },
    ...s.foes.map((items, f) => ({ items: s.foeHp?.[f]?.fainted ? [] : items, from: { kind: "foe", f } as FxFrom })),
    ...s.allies.map((items, k) => ({ items, from: { kind: "ally", k } as FxFrom })),
  ];
}

/**
 * before = 按下這一招那一刻的場上狀態, after = 下一招那一刻 (= 結果回來之後畫面上那一份)
 * cdBefore / cdAfter = 同一刻的拍招倒數
 */
export function fxEvents(
  before: LiveState | null, after: LiveState | null, row: Row, cdBefore: number | null | undefined, cdAfter: number | null | undefined, nFoes: number,
): FxEvents {
  const dmg: FxEvents["dmg"] = [];
  if (row.t != null && row.dmg > 0) {
    if (row.per?.length) row.per.forEach((v, f) => v > 0.5 && dmg.push({ foe: f, n: Math.round(v) }));
    else if (nFoes <= 1) dmg.push({ foe: 0, n: Math.round(row.dmg) });
  }
  const cd = !row.sync && cdBefore != null && cdAfter != null && cdBefore > 0 && cdAfter < cdBefore ? { d: cdAfter - cdBefore, actor: row.actor } : null;
  const deltas: FxEvents["deltas"] = [];
  const added: FxEvents["added"] = [];
  // 只比得出來的時候才比: 舊引擎 (沒有能力 / 狀態) 前後都只有場地類, 照樣比得出場地
  if (before && after) {
    const old = new Map<string, StatusItem>();
    for (const g of groups(before)) for (const it of g.items) old.set(it.key, it);
    for (const g of groups(after))
      for (const it of g.items) {
        const was = old.get(it.key);
        if (!was) added.push({ key: it.key, from: g.from, ...(it.cap != null && it.n ? { d: it.n } : {}) });
        else if (typeof was.n === "number" && typeof it.n === "number" && was.n !== it.n) deltas.push({ key: it.key, d: it.n - was.n });
      }
  }
  return { dmg, cd, deltas, added };
}

/** 跳字: 能力 / 抵抗 / 倒數 (+1 / −2, 負號用全形減號跟狀態圖的全名一致); 傷害 = 完整數字 + 千分位 (照遊戲) */
export const fxSigned = (d: number) => (d > 0 ? `+${d}` : `−${-d}`);
export const fxDamage = (n: number) => Math.round(n).toLocaleString("en-US");
