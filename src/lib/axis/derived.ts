// 影片軸: 練度每一項是從哪裡來的 (2026-12-16 使用者選「影片軸資訊視窗加一塊」:
//   影片沒寫出來的石盤 / 潛能 / 裝備從傷害反推, 結果放在標題旁邊 ⓘ 那個視窗; 反推只在 gym 的腳本跑, 網站只顯示)
//   doc.derived 由 C:\code\team\axis-tool\video-tools\publish.mjs 寫 (build.mjs 的 export const derived)
//   每一項帶一把 key = 寫的時候那一份練度的指紋: 使用者後來改了那一項 (存到我的軸之後換裝備 / 改石盤), key 對不上 = 那一項的來源不成立, 不畫
//   這個檔不可以標 "use client" (doc.ts 在 server 端也 import), 也不可以有 runtime import (publish.mjs 用 node 直接 import 這個檔算 key)

/** 影片 = 畫面上看得到 (練度畫面 / 跳出來的被動名字); 反推 = 從每一下傷害算出來的 (alts = 傷害一樣的有幾種, 1 = 唯一); 推定 = 推不出來, 照別支片 / 預設 */
export type BuildSrc = "video" | "damage" | "guess";
export const BUILD_SRC_LABELS: Record<BuildSrc, string> = { video: "影片", damage: "由傷害推算", guess: "推定" };

export type DerivedItem = { src: BuildSrc; key: string; alts?: number };
/** 裝備: stats = 傷害定得出來的白值 (物理隊只定得出攻擊, 特攻是隨便填的就不列) */
export type GearDerived = DerivedItem & { stats?: ("atk" | "spa")[] };
export type AxisDerived = {
  gear?: GearDerived;
  /** 照 team 的序號; null = 那一對沒有寫 */
  pairs?: ({ grid?: DerivedItem; potential?: DerivedItem } | null)[];
};

/** 鍵照字母排的 JSON (同一份內容不管欄位順序都是同一個字串) */
function canon(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(canon).join(",")}]`;
  if (x && typeof x === "object")
    return `{${Object.keys(x as Record<string, unknown>)
      .filter((k) => (x as Record<string, unknown>)[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canon((x as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  return JSON.stringify(x ?? null);
}
/** FNV-1a 32 位元 → 36 進位 (只拿來比「改過沒有」, 不是安全用途) */
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/** 裝備的指紋: 三件 (或直接填數值) 的內容; 白值是 0 的不算 (normalizeGearSet 會拿掉) */
export function gearKey(set: unknown): string {
  if (!set || typeof set !== "object") return hash("none");
  const s = set as Record<string, unknown>;
  const piece = (p: unknown) => {
    if (!p || typeof p !== "object") return null;
    const x = p as Record<string, unknown>;
    if (x.kind === "type") return { kind: "type", type: Number(x.type), rarity: x.rarity == null || x.rarity === 3 ? 3 : Number(x.rarity) };
    if (x.kind === "skill") {
      const stats = Object.fromEntries(Object.entries((x.stats ?? {}) as Record<string, unknown>).flatMap(([k, v]) => (Number(v) > 0 ? [[k, Math.round(Number(v))]] : [])));
      return { kind: "skill", stats, tags: ((x.tags ?? []) as unknown[]).map(Number), skills: ((x.skills ?? []) as unknown[]).map(Number) };
    }
    return null;
  };
  if (s.flat && typeof s.flat === "object") return hash(canon({ flat: s.flat }));
  return hash(canon({ Bracelet: piece(s.Bracelet), Bandana: piece(s.Bandana), Pin: piece(s.Pin) }));
}
/** 石盤的指紋: 點亮的格子 (順序不算) */
export const gridKey = (grid: readonly (string | number)[] | null | undefined): string => hash((grid ?? []).map(String).sort().join(","));
/** 潛能的指紋 */
export const potentialKey = (p: number | null | undefined): string => hash(p === undefined ? "default" : p === null ? "none" : String(p));

const SRCS = new Set<BuildSrc>(["video", "damage", "guess"]);
function cleanItem(x: unknown): DerivedItem | undefined {
  if (!x || typeof x !== "object") return undefined;
  const v = x as Record<string, unknown>;
  if (!SRCS.has(v.src as BuildSrc) || typeof v.key !== "string" || !v.key || v.key.length > 16) return undefined;
  const alts = Number(v.alts);
  return { src: v.src as BuildSrc, key: v.key, ...(Number.isInteger(alts) && alts > 1 && alts < 100000 ? { alts } : {}) };
}
/** 讀回來: 形狀不保證, 讀不懂的丟掉; 什麼都沒有 = null */
export function cleanDerived(x: unknown, nTeam: number): AxisDerived | null {
  if (!x || typeof x !== "object") return null;
  const d = x as Record<string, unknown>;
  const g = cleanItem(d.gear);
  const gs = g && Array.isArray((d.gear as Record<string, unknown>).stats) ? ((d.gear as Record<string, unknown>).stats as unknown[]).filter((k): k is "atk" | "spa" => k === "atk" || k === "spa") : [];
  const gear: GearDerived | undefined = g ? { ...g, ...(gs.length ? { stats: [...new Set(gs)] } : {}) } : undefined;
  const pairs = Array.isArray(d.pairs)
    ? d.pairs.slice(0, nTeam).map((p) => {
        if (!p || typeof p !== "object") return null;
        const grid = cleanItem((p as Record<string, unknown>).grid);
        const potential = cleanItem((p as Record<string, unknown>).potential);
        return grid || potential ? { ...(grid ? { grid } : {}), ...(potential ? { potential } : {}) } : null;
      })
    : [];
  const out: AxisDerived = { ...(gear ? { gear } : {}), ...(pairs.some(Boolean) ? { pairs } : {}) };
  return Object.keys(out).length ? out : null;
}

/** 現在這一份練度還對得上的那幾項 (key 一樣才算; 改過的那一項不回) */
export function liveDerived(
  derived: AxisDerived | null | undefined,
  gearSet: unknown,
  team: readonly { grid: readonly string[] | null; potential?: number | null }[],
): { gear: GearDerived | null; pairs: { grid: DerivedItem | null; potential: DerivedItem | null }[] } | null {
  if (!derived) return null;
  const gear = derived.gear && derived.gear.key === gearKey(gearSet) ? derived.gear : null;
  const pairs = team.map((p, k) => {
    const d = derived.pairs?.[k];
    return {
      grid: d?.grid && d.grid.key === gridKey(p.grid) ? d.grid : null,
      potential: d?.potential && d.potential.key === potentialKey(p.potential) ? d.potential : null,
    };
  });
  return gear || pairs.some((p) => p.grid || p.potential) ? { gear, pairs } : null;
}
