// 排軸工具 · 裝備 = 整隊一套三件 (遊戲規則: 一隊共用 手繩 / 領巾 / 胸針, 三對穿同一套;
//   poma-sim research/gear.md「装備編成」; 2026-12-12 使用者:「裝備一隊只能裝一組 這種最基本的遊戲規則」)
//   每一件各自是: 一般裝備 (一個屬性, ★3 Lv15) / 技能裝備 (主題 1-3 個 + 白值 + 詞條) / 沒穿
//   逐對判斷 (引擎 gear.js resolveGear 做, 這裡只為了畫面標得出來): 一般裝備屬性跟這一對不同 = 白值 ×50% (捨去);
//   技能裝備的主題沒有一個跟這一對相符 = 整件不生效
//   這個檔不可以標 "use client" (doc.ts / engine.ts 在 server 端也 import)
//   直接填數值 (flat, 2026-12-15 使用者:「裝備的地方再多一個直接填數值 … 白值 跟 招式加成 拍招加成 三個」「原本的功能還是要在」):
//   三對吃一樣的, 不看屬性 / 主題; 三件照樣存著 (切回「三件」就回來)
import type { FlatGear, FlatWhen, GearPiece, GearSet, GearSlot, PairGear, SkillPiece, TeamGear } from "./engine-types";

export const SET_SLOTS: GearSlot[] = ["Bracelet", "Bandana", "Pin"];
/** 三件各自一個值 (GearSet 的三個部位) */
const bySlot = (f: (s: GearSlot) => GearPiece | null): Record<GearSlot, GearPiece | null> =>
  Object.fromEntries(SET_SLOTS.map((s) => [s, f(s)])) as Record<GearSlot, GearPiece | null>;

/** 一般裝備 ★3 Lv15 的白值 (引擎 DeckItemParam; 屬性不同 ×50% 捨去) */
export const TYPE_GEAR_STATS: Record<GearSlot, [string, number][]> = {
  Bracelet: [["atk", 60], ["def", 20]],
  Bandana: [["spa", 60], ["spd", 20]],
  Pin: [["hp", 70], ["spe", 20]],
};

/** 預設 = 三件都是這一關弱點屬性的一般裝備 ★3 (遊戲裡大部分人會穿的; sim 12/12 建議); 不知道弱點 = null (交給引擎的舊預設) */
export function defaultGearSet(weak: number | null | undefined): GearSet | null {
  if (!weak || weak < 1 || weak > 18) return null;
  return bySlot(() => ({ kind: "type", type: weak }));
}

/** 這一份軸實際穿的那一套 (沒改過 = 預設) */
export function effectiveGearSet(set: GearSet | undefined, weak: number | null | undefined): GearSet | null {
  return set ?? defaultGearSet(weak);
}

/** 直接填數值的上限 (poma-sim checkFlatGear 同一組數字):
 *  白值 = 三件加起來 (手繩 攻 ≤80 + 胸針 攻 ≤20; 領巾 特攻 ≤80 + 胸針 特攻 ≤20); 招式 + 拍招 = 九格詞條 × 每格最多 5% */
export const FLAT_MAX = { stat: 100, pct: 45, slotPct: 5 } as const;

export type GearValueKey = "atk" | "spa" | "move" | "sync";
/** 裝備的四個數值: 全站只有這四個名字, 不簡寫 (2026-12-23 使用者:「物攻白值 特攻白值 招式傷害 拍招傷害 不要簡寫但可以考慮 icon」);
 *  放不下字的地方 = 圖 + 數字, 名字放 title。step = 加減一次多少 (遊戲的裝備白值都是 5 的倍數) */
export const GEAR_VALUES: Record<GearValueKey, { name: string; icon: string; unit: "" | "%"; step: number }> = {
  atk: { name: "物攻白值", icon: "/reference/ui/battle/stat_atk.webp", unit: "", step: 5 },
  spa: { name: "特攻白值", icon: "/reference/ui/battle/stat_spa.webp", unit: "", step: 5 },
  move: { name: "招式傷害", icon: "/reference/ui/battle/effect_move_damage.webp", unit: "%", step: 1 },
  sync: { name: "拍招傷害", icon: "/reference/ui/sync_icon.webp", unit: "%", step: 1 },
};
export const GEAR_VALUE_KEYS = ["atk", "spa", "move", "sync"] as const;

/** 打字: 進到最近的 step 倍數, 不超過 max (max 本身不是倍數時停在 max) */
export const snapTo = (n: number, step: number, max: number) => Math.max(0, Math.min(max, Math.round(n / step) * step));
/** 加減一次: 不是倍數的先走到隔壁那個倍數 (82 → ＋ 85 / − 80) */
export const stepBy = (n: number, dir: 1 | -1, step: number, max: number) =>
  Math.max(0, Math.min(max, dir > 0 ? (Math.floor(n / step) + 1) * step : (Math.ceil(n / step) - 1) * step));

const int = (v: unknown, lo: number, hi: number): number | null => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.round(n))) : null;
};

function cleanSkill(x: SkillPiece): Extract<GearPiece, { kind: "skill" }> {
  const stats = Object.fromEntries(Object.entries(x.stats ?? {}).flatMap(([k, v]) => (Number(v) > 0 ? [[k, Math.round(Number(v))]] : [])));
  const tags = Array.isArray(x.tags) ? x.tags.map(Number).filter(Number.isInteger).slice(0, 5) : [];
  const skills = Array.isArray(x.skills) ? x.skills.map(Number).filter(Number.isInteger).slice(0, 3) : [];
  return { kind: "skill", stats, tags, skills, ...(x.match === false && !tags.length ? { match: false } : {}) };
}

function cleanPiece(x: unknown): GearPiece | null {
  if (!x || typeof x !== "object") return null;
  const p = x as Partial<GearPiece> & SkillPiece;
  if (p.kind === "type") {
    const type = int(p.type, 1, 18);
    return type == null ? null : { kind: "type", type, ...(p.rarity != null && p.rarity !== 3 ? { rarity: int(p.rarity, 1, 3)! } : {}) };
  }
  if (p.kind === "skill") return cleanSkill(p);
  return null;
}

/** 條件詞條認得的條件: 對手的狀態, 自己異常 (自己中毒 / 灼傷 … 時, 12/25 引擎 #53), 「物理 / 特殊」= 只有那一類的招式才加, 要害 / 無傷 (自己 HP 全滿) / 天氣 / 場地 / 領域 (EX 版也算) (poma-sim gear.js FLAT_WHEN 同一串, tests/axis-gear-flat.test.ts 比對) */
export const FLAT_WHEN = ["灼傷", "冰凍", "麻痺", "中毒", "睡眠", "混亂", "畏縮", "束縛", "異常", "妨害", "異常妨害", "自己異常", "物理", "特殊",
  "要害", "無傷", "晴天", "下雨", "冰雹", "沙暴", "電氣場地", "青草場地", "精神場地",
  "淨空領域", "冰柱領域", "拳頭領域", "劇毒領域", "大地領域", "藍天領域", "玉蟲領域", "岩石領域", "妖怪領域", "龍之領域", "惡顏領域", "鋼鐵領域", "妖精領域"] as const;
/** 條件的說法 (備註): 照技能裝備詞條的官方字 (「對手麻痺時招式威力提升N%」「擊中要害時…」「無傷時…」); 物理 / 特殊 = 只有那一類的招式 */
const FOE_WHEN = new Set(["灼傷", "冰凍", "麻痺", "中毒", "睡眠", "混亂", "畏縮", "束縛", "妨害"]);
const whenLabel = (when: string) =>
  FOE_WHEN.has(when) ? `對手${when}` : when === "異常" ? "對手異常狀態" : when === "異常妨害" ? "對手異常狀態妨害" : when === "自己異常" ? "異常狀態" : when === "要害" ? "擊中要害" : when;
/** 只有那一對吃到的白值 (stat = 攻擊特攻都加 / atk / spa = 只加那一項): 沒有 when, 不佔 45% */
export const isStatWhen = (w: Pick<FlatWhen, "on">): boolean => w.on === "stat" || w.on === "atk" || w.on === "spa";
/** 同一條 = 同一類 + 同一個條件 + 同一對 */
export const whenKey = (w: Pick<FlatWhen, "on" | "when" | "who">) => [w.on, w.when, w.who].filter(Boolean).join("-");

/** 直接填的數值夾進範圍: 招式先佔, 拍招最多到 45 − 招式, 剩下的才給條件詞條 (引擎 checkFlatGear 同一個順序) */
export function cleanFlat(x: unknown): FlatGear | undefined {
  if (!x || typeof x !== "object") return undefined;
  const o = x as Record<string, unknown>;
  const move = int(o.move, 0, FLAT_MAX.pct) ?? 0;
  const sync = Math.min(int(o.sync, 0, FLAT_MAX.pct) ?? 0, FLAT_MAX.pct - move);
  const stat = int(o.stat, 0, FLAT_MAX.stat) ?? 0;
  const spa = o.spa == null ? stat : (int(o.spa, 0, FLAT_MAX.stat) ?? stat);
  // 45% 看「每一對各自吃到多少」: 兩對吃到同一件、第三對沒有 = 寫成兩筆 who, 是同一批詞條, 不加兩次 (引擎同一條)
  const base = FLAT_MAX.pct - move - sync;
  const usedBy: Record<string, number> = {};
  let usedAll = 0;
  const leftFor = (who?: string) => base - usedAll - (who ? (usedBy[who] ?? 0) : Math.max(0, ...Object.values(usedBy)));
  const when: FlatWhen[] = [], list = Array.isArray(o.when) ? (o.when as Partial<FlatWhen>[]) : [];
  /** 那一對的 "stat" 加了多少 (atk / spa 的上限要扣掉, 不看先後) */
  const statAdd = (who: string) => int(list.find((w) => w?.on === "stat" && String(w.who ?? "") === who)?.pct, 0, FLAT_MAX.stat - Math.max(stat, spa)) ?? 0;
  for (const w of list) {
    const who = /^\d{8,14}$/.test(String(w?.who ?? "")) ? String(w.who) : undefined;
    if (w?.on === "stat") {
      const add = who && !when.some((y) => y.on === "stat" && y.who === who) ? (int(w.pct, 0, FLAT_MAX.stat - Math.max(stat, spa)) ?? 0) : 0;
      if (who && add > 0) when.push({ on: "stat", who, pct: add });
      continue;
    }
    if (w?.on === "atk" || w?.on === "spa") {
      const { on } = w;
      const add = who && !when.some((y) => y.on === on && y.who === who) ? (int(w.pct, 0, FLAT_MAX.stat - (on === "atk" ? stat : spa) - statAdd(who)) ?? 0) : 0;
      if (who && add > 0) when.push({ on, who, pct: add });
      continue;
    }
    if (!w || (w.on !== "move" && w.on !== "sync")) continue;
    if (w.when ? !(FLAT_WHEN as readonly unknown[]).includes(w.when) : !who) continue;
    const one = { on: w.on, ...(w.when ? { when: w.when } : {}), ...(who ? { who } : {}) };
    if (when.some((y) => whenKey(y) === whenKey(one))) continue;
    const pct = Math.min(leftFor(who), int(w.pct, 0, FLAT_MAX.pct) ?? 0);
    if (pct <= 0) continue;
    when.push({ ...one, pct });
    if (who) usedBy[who] = (usedBy[who] ?? 0) + pct;
    else usedAll += pct;
  }
  return { stat, move, sync, ...(spa !== stat ? { spa } : {}), ...(when.length ? { when } : {}) };
}

/** 「輸入數值」畫的四個數字: 沒條件的 + 有條件的合起來 (2026-12-27 使用者:「無傷跟其他條件不要變成一個獨立的框了 … 你就寫在備註就好」)
 *  只有某一對吃得到的 (who) = 每一格各自取「條件都成立時, 拿到最多的那一對」, 不把不同對的加在一起; team = 隊伍的拍組 id (給了就不算已經換掉的那一對)
 *  ⚠ 只給畫面用, 計算照舊吃 stat / spa / move / sync / when */
export function flatValues(f: FlatGear, team?: readonly string[]): Record<GearValueKey, number> {
  const base = { atk: f.stat, spa: f.spa ?? f.stat, move: f.move, sync: f.sync };
  const when = f.when ?? [];
  const who = [undefined, ...(team?.length ? team : new Set(when.flatMap((w) => w.who ?? [])))];
  const of = (k: GearValueKey, id?: string) => base[k] + when.reduce((n, w) => n + (hits(w, k) && (!w.who || w.who === id) ? w.pct : 0), 0);
  return Object.fromEntries(GEAR_VALUE_KEYS.map((k) => [k, Math.max(...who.map((id) => of(k, id)))])) as Record<GearValueKey, number>;
}
/** 這一條加在哪一格 (stat = 物攻白值與特攻白值都加) */
const hits = (w: FlatWhen, k: GearValueKey) => w.on === k || (w.on === "stat" && (k === "atk" || k === "spa"));

/** 改了某一格的數字 = 那一格變成單純的數字 (那一格的條件拿掉, 備註跟著消失), 其他格的條件照留
 *  from = 打開時存著的那一份: 數字改回跟它一樣的格子, 條件也回來 (打字「16」會先經過「1」; 全部改回去 = 原本那一份, 不算改過) */
export function setFlatValue(flat: FlatGear, key: GearValueKey, value: number, from: FlatGear = flat, team?: readonly string[]): FlatGear {
  const was = flatValues(from, team), now = { ...flatValues(flat, team), [key]: value };
  const changed = GEAR_VALUE_KEYS.filter((k) => now[k] !== was[k]);
  if (!changed.length) return from;
  const base = { atk: from.stat, spa: from.spa ?? from.stat, move: from.move, sync: from.sync };
  for (const k of changed) base[k] = now[k];
  const when: FlatWhen[] = [];
  for (const w of from.when ?? []) {
    const left = GEAR_VALUE_KEYS.filter((k) => hits(w, k) && !changed.includes(k));
    if (!left.length) continue;
    // 物攻 / 特攻都加的那一條, 只改了其中一格 = 剩另一格的 (同一對本來就有的合起來)
    const one: FlatWhen = w.on === "stat" && left.length === 1 ? { ...w, on: left[0]! } : { ...w };
    const same = when.find((y) => whenKey(y) === whenKey(one));
    if (same) same.pct += one.pct;
    else when.push(one);
  }
  return cleanFlat({ stat: base.atk, spa: base.spa, move: base.move, sync: base.sync, when })!;
}

/** 備註: 四格裡哪些是有條件的 —— 同一個條件一行 (「無傷：招式傷害 14%」), 同一對一行 (「莎莉娜：物攻白值 20、招式傷害 14%」); 沒有 = 空的 */
export type FlatNote = { key: string; head: string; items: string[] };
export function flatNotes(f: FlatGear, nameOf: (id: string) => string | undefined): FlatNote[] {
  type Part = { when?: string; k: GearValueKey; pct: number };
  const conds = new Map<string, Part[]>(), pairs = new Map<string, Part[]>();
  for (const w of f.when ?? []) {
    const [to, id] = w.who ? [pairs, w.who] : [conds, w.when!];
    const list = to.get(id) ?? to.set(id, []).get(id)!;
    for (const k of GEAR_VALUE_KEYS.filter((x) => hits(w, x))) {
      const same = list.find((p) => p.k === k && p.when === w.when);
      if (same) same.pct += w.pct;
      else list.push({ when: w.when, k, pct: w.pct });
    }
  }
  const amount = (p: Part) => `${GEAR_VALUES[p.k].name} ${p.pct}${GEAR_VALUES[p.k].unit}`;
  const during = (when: string) => `${whenLabel(when)}${when === "物理" || when === "特殊" ? "" : "時"}`;
  // 照四格的順序; 同一對的先寫一直都加的, 有條件的接在後面
  const order = (x: Part, y: Part) => Number(!!x.when) - Number(!!y.when) || GEAR_VALUE_KEYS.indexOf(x.k) - GEAR_VALUE_KEYS.indexOf(y.k);
  return [
    ...[...conds].map(([when, list]) => ({ key: when, head: whenLabel(when), items: list.sort(order).map(amount) })),
    // 名字查不到 = 那一對已經換掉了, 不寫
    ...[...pairs].flatMap(([who, list]) => {
      const head = nameOf(who);
      return head ? [{ key: who, head, items: list.sort(order).map((p) => (p.when ? during(p.when) : "") + amount(p)) }] : [];
    }),
  ];
}
export const noteText = (n: FlatNote) => `${n.head}：${n.items.join("、")}`;

/** 裝備鈕 / 圖卡畫的那四格 (圖 + 數字, 名字在 title): 一律 物攻白值 · 特攻白值 · 招式傷害 · 拍招傷害, 不因為條件多一格 (條件 = flatNotes) */
export type FlatCell = { key: GearValueKey; icon: string; value: string; unit: "" | "%"; sync: boolean; title: string };
export function flatCells(f: FlatGear, team?: readonly string[]): FlatCell[] {
  const v = flatValues(f, team);
  return GEAR_VALUE_KEYS.map((k) => {
    const { name, icon, unit } = GEAR_VALUES[k];
    return { key: k, icon, value: String(v[k]), unit, sync: k === "sync" && v[k] > 0, title: `${name} +${v[k]}${unit}` };
  });
}

/** 讀回來的形狀不保證: 三件各自清一次; 不是物件 = undefined (照預設) */
export function normalizeGearSet(x: unknown): GearSet | undefined {
  if (!x || typeof x !== "object") return undefined;
  const o = x as Record<string, unknown>;
  const flat = cleanFlat(o.flat);
  return { ...bySlot((s) => cleanPiece(o[s])), ...(flat ? { flat } : {}) };
}

/** 切到「數值」時的起點: 三件全吃的話 攻擊 / 特攻 各加多少 (取大的那個), 倍率從 0 開始 */
export function flatFromPieces(set: GearSet | null): FlatGear {
  const sum = { atk: 0, spa: 0 };
  for (const s of SET_SLOTS) {
    const p = set?.[s];
    if (!p) continue;
    const stats = p.kind === "type" ? TYPE_GEAR_STATS[s] : Object.entries(p.stats ?? {});
    for (const [k, v] of stats) if (k === "atk" || k === "spa") sum[k] += Number(v) || 0;
  }
  return { stat: Math.min(FLAT_MAX.stat, Math.max(sum.atk, sum.spa)), move: 0, sync: 0 };
}

/** 舊的軸 (12/12 以前): 每一對各自一套 (team[k].gear) / 整隊的 teamGear 字串 → 一套
 *  - 有一對設了裝備 → 拿第一個設了的那一對 (影片軸三對本來就是同一套 —— sim 12/12 比過)
 *  - 「自己屬性」(type: "own") 沒辦法變成一套 (一件只有一個屬性) → 預設
 *  - 整隊 none = 都沒穿; type:<n> = 三件都是那個屬性; type = 預設 */
export function legacyGearSet(pairGears: (PairGear | null | undefined)[], teamGear: TeamGear | undefined): GearSet | undefined {
  const g = pairGears.find((x) => x != null);
  if (g) {
    if (g.kind === "none") return { Bracelet: null, Bandana: null, Pin: null };
    if (g.kind === "skill") return bySlot((s) => (g.slots[s] ? cleanSkill(g.slots[s]!) : null));
    if (g.kind === "type" && typeof g.type === "number") {
      const type = g.type;
      return bySlot(() => ({ kind: "type", type }));
    }
    return undefined;
  }
  if (teamGear === "none") return { Bracelet: null, Bandana: null, Pin: null };
  if (teamGear?.startsWith("type:")) {
    const t = Number(teamGear.slice(5));
    return bySlot(() => ({ kind: "type", type: t }));
  }
  return undefined;
}

/** 一件對一對的效果: full = 全吃 / half = 一般裝備屬性不同 (白值一半) / off = 技能裝備主題不符 (不生效) / none = 沒穿 */
export type PieceEffect = "full" | "half" | "off" | "none";
export function pieceEffect(p: GearPiece | null, pair: { type: number | null; themes: readonly number[] }): PieceEffect {
  if (!p) return "none";
  if (p.kind === "type") return pair.type == null || p.type === pair.type ? "full" : "half";
  const tags = p.tags ?? [];
  if (tags.length) return tags.some((t) => pair.themes.includes(t)) ? "full" : "off";
  return p.match === false ? "off" : "full";
}

/** 一般裝備一件給這一對的白值 */
export function typePieceStats(slot: GearSlot, p: Extract<GearPiece, { kind: "type" }>, pairType: number | null): [string, number][] {
  const half = pairType != null && p.type !== pairType;
  return TYPE_GEAR_STATS[slot].map(([k, v]) => [k, half ? Math.floor(v / 2) : v]);
}

/** 這一套給這一對的合計: 一般裝備屬性不同 = 白值一半, 技能裝備主題不符 = 整件不算 (pieceEffect 同一條);
 *  招式 / 拍招 % = 詞條的條件全部成立時 (遊戲的詞條都有條件, 所以畫面寫「最多」) */
export function pairGearTotals(
  set: Pick<GearSet, GearSlot>,
  pair: { type: number | null; themes: readonly number[] },
  skills: readonly { id: number; name: string; on: string; pct: number }[] | null | undefined,
): { stats: Record<string, number>; move: number; sync: number; names: string[] } {
  const out = { stats: {} as Record<string, number>, move: 0, sync: 0, names: [] as string[] };
  for (const slot of SET_SLOTS) {
    const p = set[slot];
    if (!p || pieceEffect(p, pair) === "off") continue;
    for (const [k, v] of p.kind === "type" ? typePieceStats(slot, p, pair.type) : Object.entries(p.stats ?? {})) if (Number(v) > 0) out.stats[k] = (out.stats[k] ?? 0) + Number(v);
    if (p.kind !== "skill") continue;
    for (const id of p.skills ?? []) {
      const s = skills?.find((x) => x.id === id);
      if (s?.on !== "move" && s?.on !== "sync") continue;
      out[s.on] += s.pct;
      out.names.push(s.name);
    }
  }
  return out;
}

/** 兩套一不一樣 (選回預設 = 存 undefined, 不算改過) */
export function sameGearSet(a: GearSet | null | undefined, b: GearSet | null | undefined): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/** 送給引擎 (poma-sim lab/run.mjs checkTeamGear): { Bracelet, Bandana, Pin }, 一件 null = 沒穿; 直接填數值 = { flat: { atk, spa, move, sync, when? } } (白值攻擊特攻都加) */
export function gearSetBody(set: GearSet): Record<GearSlot, unknown> | { flat: { atk: number; spa: number; move: number; sync: number; when?: FlatWhen[] } } {
  if (set.flat) return { flat: { atk: set.flat.stat, spa: set.flat.spa ?? set.flat.stat, move: set.flat.move, sync: set.flat.sync, ...(set.flat.when?.length ? { when: set.flat.when } : {}) } };
  return Object.fromEntries(
    SET_SLOTS.map((s) => {
      const p = set[s];
      if (!p) return [s, null];
      if (p.kind === "type") return [s, { kind: "type", type: p.type, rarity: p.rarity ?? 3, level: 15 }];
      // 主題: 有設 = 逐對判斷; 沒設而且是舊的「主題不符」= match: false (引擎當成整件不生效); 都沒有 = 當作相符
      return [s, { kind: "skill", stats: p.stats ?? {}, skills: p.skills ?? [], ...(p.tags?.length ? { tags: p.tags } : p.match === false ? { match: false } : { tags: [] }) }];
    }),
  ) as Record<GearSlot, unknown>;
}

/** 整隊裝備的合計 (三件都當作生效): 白值每一項加起來 / 招式 % / 拍招 % —— 影片軸從傷害反推的裝備只定得出合計 (三件怎麼分推不出來),
 *  ⓘ 那個視窗照這個寫 (2026-12-16 使用者:「至少要幫我假設他的裝備要多少白值多少增傷」); skills = skill-gear.json 的詞條 (還沒載 = 技能裝備的 % 不算) */
export function gearTotals(
  set: GearSet | null | undefined,
  skills: readonly { id: number; on: string; pct: number }[] | null | undefined,
  /** 隊伍的拍組 id (填數值時, 只有某一對吃得到的取最多的那一對) */
  team?: readonly string[],
): { stats: Record<string, number>; move: number; sync: number } {
  if (!set) return { stats: {}, move: 0, sync: 0 };
  if (set.flat) {
    const { atk, spa, move, sync } = flatValues(set.flat, team);
    return { stats: { atk, spa }, move, sync };
  }
  const byId = new Map((skills ?? []).map((s) => [s.id, s]));
  const stats: Record<string, number> = {};
  let move = 0, sync = 0;
  for (const slot of SET_SLOTS) {
    const p = set[slot];
    if (!p) continue;
    if (p.kind === "type") {
      for (const [k, v] of TYPE_GEAR_STATS[slot]) stats[k] = (stats[k] ?? 0) + v;
      continue;
    }
    for (const [k, v] of Object.entries(p.stats ?? {})) if (Number(v) > 0) stats[k] = (stats[k] ?? 0) + Number(v);
    for (const id of p.skills ?? []) {
      const s = byId.get(id);
      if (s?.on === "move") move += s.pct;
      else if (s?.on === "sync") sync += s.pct;
    }
  }
  return { stats, move, sync };
}
