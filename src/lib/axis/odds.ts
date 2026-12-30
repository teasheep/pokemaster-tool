// 一份軸多難照著打 (2026-12-27 使用者:「軸也想要寫個機率欄位 表示大概多難復刻」「可以給軸一些標籤 還有難易度等等」)
//   機率 = 照著打一次, 打到九成以上分數的機會 (道館對戰原本有打倒的 = 還打得倒)
//   難易度 = 簡單 / 普通 / 困難, 看搶拍幾次 + 最後一招剩幾秒 (2026-12-28 使用者:「困難與否應該是搶拍次數 最後幾動能不能打得出來等等」;
//     12/29:「剩0.7秒這種tag就不用了 放難易度就好」「這種模糊一點沒關係」), 跟機率分開看。只用影片讀到的, 兩樣都沒有 = 不標
//   標籤 = 自動判斷; 資料: 影片軸 = data/video-axis-odds.json (poma-sim tools/video/odds.mjs 產生)
//   ⚠ 這個檔不可以標 "use client", 也不可以有 runtime import (server / client / 產生器都 import)
import type { AxisDoc } from "./doc";

/** 操作 (poma-sim lab/odds.mjs op): races = 第 i 招拍招演完要搶在對手前面按下第 n 招 (都從 0 數), 只有沒搶到就掉一成以上的; left = 沒搶到剩幾成分數, ko false = 沒搶到就打不倒
 *  tail = 必要的最後一招 (第 i 招) 出手時剩幾秒 (影片上的秒數; 沒有影片 = 沒有), 它和後面的佔全部傷害幾成 */
export type AxisOp = { races: { i: number; n: number; left?: number; ko?: false }[]; tail?: { i: number; left: number; share: number } };
/** 剩這麼多秒以內 = 最後一招很趕 */
export const TIGHT_S = 2;
export const isTight = (op: AxisOp) => op.tail != null && op.tail.left <= TIGHT_S;
export type AxisEase = "easy" | "mid" | "hard";
export const EASES: readonly AxisEase[] = ["easy", "mid", "hard"];
export const EASE_LABELS: Record<AxisEase, string> = { easy: "簡單", mid: "普通", hard: "困難" };
/** 搶拍一次 = 1, 最後一招剩 2 秒以內 = 1、半秒以內 = 2; 0 簡單 / 1 普通 / 2 以上 困難。搶拍和秒數都沒有 = 不知道 (null) */
export const easeOf = (op: AxisOp): AxisEase | null => {
  if (!op.races.length && !op.tail) return null;
  const n = op.races.length + (isTight(op) ? (op.tail!.left <= 0.5 ? 2 : 1) : 0);
  return n === 0 ? "easy" : n === 1 ? "mid" : "hard";
};
/** 滑過去的說明:「搶拍 2 · 剩 0.7 秒」; 有搶拍而且時間還很多 = 不寫秒數 */
export const easeWhy = (op: AxisOp): string =>
  [...(op.races.length ? [`搶拍 ${op.races.length}`] : []), ...(op.tail && (isTight(op) || !op.races.length) ? [`剩 ${op.tail.left.toFixed(1)} 秒`] : [])].join(" · ");
const readOp = (x: unknown): AxisOp | null => {
  const o = x as Partial<AxisOp> | null | undefined, int = (v: unknown) => Number.isInteger(v) && (v as number) >= 0;
  if (!o || typeof o !== "object" || !Array.isArray(o.races)) return null;
  const t = o.tail;
  return {
    races: o.races.filter((r) => r && int(r.i) && int(r.n)).map((r) => ({ i: r.i, n: r.n, ...(typeof r.left === "number" ? { left: r.left } : {}), ...(r.ko === false ? { ko: false as const } : {}) })),
    ...(t && int(t.i) && typeof t.left === "number" && typeof t.share === "number" ? { tail: { i: t.i, left: t.left, share: t.share } } : {}),
  };
};

/** 關鍵的一項: 成功的那幾趟裡, 單獨把它翻掉就失敗 (產生器試過); 有 min = 同一種的 n 次裡至少要 min 次 */
export type OddsKey = {
  /** 我方第幾招 (從 0 數); 沒有 = 對手的行動 / 開場 */
  i?: number;
  /** 到第幾招 (從 0 數; min 那一種才有) */
  to?: number;
  /** 對手第幾隻的行動 */
  foe?: number;
  /** 第幾秒 */
  t: number;
  /** 引擎的分類 (hit / crit / effect / para / confuse / pick) */
  what: string;
  name?: string;
  p: number;
  /** false = 要「沒發生」 */
  on?: boolean;
  /** 同一招一樣的有幾件; 有 min = 整組幾次 */
  n?: number;
  min?: number;
};
export type AxisTag = "restart" | "gear" | "relay" | "status" | "low";
export const AXIS_TAGS: readonly AxisTag[] = ["restart", "status", "gear", "relay", "low"];
export const TAG_LABELS: Record<AxisTag, string> = { restart: "開場重開", status: "異常", gear: "指定裝備", relay: "接力", low: "寶3 以下" };
export type AxisOdds = {
  /** 4 = 來不來得及 / 剩幾秒照影片真正出手的秒數 (12/28); 以前的當沒有, 重算 */
  v: 4;
  p: number;
  op: AxisOp;
  /** 影響最大的, 最多四項 */
  keys: OddsKey[];
  /** 沒列出來的加起來的機會: 列出來的相乘 × rest = p */
  rest?: number;
  tags: AxisTag[];
  /** 引擎算到時間到、影片上有出手的招數 (照影片的秒數判斷) */
  forced?: number;
};

/** 畫面上的值: 95% 以上 = 穩定 (100), 10% 以上取整十, 5–10% = 5, 以下 = 0 —— 不寫得比準度還細; 篩選也用這個值 */
export const oddsShown = (p: number): number => (p >= 0.95 ? 100 : p >= 0.1 ? Math.min(90, Math.round(p * 10) * 10) : p >= 0.05 ? 5 : 0);
export const oddsText = (p: number): string => {
  const n = oddsShown(p);
  return n === 100 ? "穩定" : n === 0 ? "< 5%" : `約 ${n}%`;
};

export type OddsBand = "sure" | "high" | "low" | "rare";
export const ODDS_BANDS: readonly OddsBand[] = ["sure", "high", "low", "rare"];
export const ODDS_BAND_LABELS: Record<OddsBand, string> = { sure: "穩定", high: "50–90%", low: "10–40%", rare: "< 10%" };
export const oddsBand = (p: number): OddsBand => {
  const n = oddsShown(p);
  return n === 100 ? "sure" : n >= 50 ? "high" : n >= 10 ? "low" : "rare";
};

/** 開場重開 = 要靠運氣的都在前 30 秒 (沒中馬上重開), 後面剩下的穩定; 異常 = 要靠對手中異常 / 妨害 */
export function oddsTags(p: number, keys: readonly OddsKey[], rest = 1): AxisTag[] {
  const out: AxisTag[] = [];
  if (p < 0.95 && keys.length && rest >= 0.9 && keys.every((k) => k.t < 30 && k.min == null)) out.push("restart");
  if (keys.some((k) => k.on !== false && k.i != null && /麻痺|畏縮|睡眠|冰凍|混亂/.test(k.name ?? ""))) out.push("status");
  return out;
}
/** 看軸的內容就知道的: 指定裝備 (對手有異常 / 妨害時才加成的詞條; 只看「有沒有條件」的話九成的軸都有) / 接力 / 三對都寶3 以下 (沒設寶數 = 引擎預設寶5) */
export function docTags(doc: Pick<AxisDoc, "team" | "gearSet" | "carry">): AxisTag[] {
  const out: AxisTag[] = [];
  if (doc.gearSet?.flat?.when?.some((w) => /^(?!自己).*(麻痺|混亂|束縛|畏縮|毒$|灼傷|冰凍|睡眠|異常|妨害)/.test(w.when ?? ""))) out.push("gear");
  if (doc.carry) out.push("relay");
  if (doc.team.length === 3 && doc.team.every((p) => p.state?.bonusLevel != null && p.state.bonusLevel <= 3)) out.push("low");
  return out;
}

/** 存的東西不保證形狀: 讀不懂 = null */
export function readOdds(x: unknown): AxisOdds | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Partial<AxisOdds>;
  const op = readOp(o.op);
  if (o.v !== 4 || typeof o.p !== "number" || !(o.p >= 0 && o.p <= 1) || !op) return null;
  const keys = (Array.isArray(o.keys) ? o.keys : []).filter((k) => k && typeof k.p === "number" && typeof k.t === "number" && typeof k.what === "string").slice(0, 4);
  return { v: 4, p: o.p, op, keys, tags: (Array.isArray(o.tags) ? o.tags : []).filter((t) => AXIS_TAGS.includes(t)), ...(typeof o.rest === "number" && o.rest >= 0 && o.rest <= 1 ? { rest: o.rest } : {}), ...(o.forced ? { forced: o.forced } : {}) };
}

/** 展開那一列列出來的: 「第 1 招 招式次數回復 30%」「第 1–22 招 招式次數回復 30% 至少 4/9」; 列的相乘不到左邊那個數字 = 最後補一項「其他」 */
/** i = 我方那一招 (從 0 數; 一段範圍的不給) */
export type OddsLine = { key: string; i?: number; at: string; name: string; p: string; note: string };
export function oddsLines(odds: AxisOdds): OddsLine[] {
  const out = odds.keys.map((k): OddsLine => {
    // 引擎的名字帶「招式後…2」這種尾巴: 只留是什麼
    const name = (k.name ?? (k.what === "pick" ? "隨機能力" : "追加效果")).replace(/^招式後/, "").replace(/(回復|提升|增強)\d+$/, "$1");
    const at = k.i != null ? `第 ${k.i + 1}${k.to != null ? `–${k.to + 1}` : ""} 招` : k.t > 0 ? `對手 ${Math.floor(k.t / 60)}:${String(k.t % 60).padStart(2, "0")}` : "開場";
    const note = k.min != null ? `至少 ${k.min}/${k.n}` : k.n ? `×${k.n}` : "";
    return { key: [at, k.t, name, k.on, k.p, note].join("|"), ...(k.i != null && k.to == null ? { i: k.i } : {}), at, name: k.on === false ? name.replace(/^(對手)?/, "$1未") : name, p: `${Math.max(1, Math.round(k.p * 100))}%`, note };
  });
  const rest = odds.rest == null ? 100 : oddsShown(odds.rest);
  if (out.length && rest < 100) out.push({ key: "rest", at: "", name: "其他", p: oddsText(odds.rest!), note: "" });
  return out;
}

// ---- 自己的軸: 引擎一次只算一段 (一份軸要跑兩三百趟, 一次請求有 CPU 上限), 算到哪存到哪, 存在 axes.stats 的 odds
//   內容 / 引擎換了 → stats 整份重寫, odds 跟著不見 = 重算, 不用另外比版本
/** 算到一半: win = 成功的是第幾次; rolled = 擲了幾次 */
export type OddsTodo = { v: 4; op: AxisOp; forced: number; blind: number; win: number[]; rolled: number };
/** engine = 存著的分數是哪一版引擎算的: 不同就不算, 直接回引擎現在的版本 */
export type OddsAsk = OddsPart & { engine: string | null };
export type OddsPart = { step: "start" } | { step: "more"; from: number } | { step: "keys"; win: number[]; rolled: number };
/** 引擎回的一段 (照哪一段有不同的欄位); empty = 沒有傷害 */
export type OddsReply = { empty?: boolean; op?: AxisOp; forced?: number; blind?: number; rolled?: number; win?: number[]; p?: number; rest?: number; keys?: OddsKey[]; engine?: string };
/** 存的樣子: 算好的 / 算到一半 / 不寫 (基準打不出來 / 算失敗: 同一份內容和引擎不再試) */
export type StoredOdds = AxisOdds | { todo: OddsTodo } | { none: true };

const ENOUGH = 12, MOST = 1000;
export type OddsState = { odds: AxisOdds | null; todo: OddsTodo | null; done: boolean };
export const NO_STORED_ODDS: OddsState = { odds: null, todo: null, done: false };
export function readStoredOdds(stats: unknown): OddsState {
  const x = (stats as { odds?: unknown } | null | undefined)?.odds as { none?: unknown; todo?: Partial<OddsTodo> } | null | undefined;
  if (!x || typeof x !== "object") return NO_STORED_ODDS;
  if (x.none === true) return { odds: null, todo: null, done: true };
  const t = x.todo, n = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  const op = readOp(t?.op);
  if (t?.v === 4 && op && n(t.forced) && n(t.blind) && n(t.rolled) && t.rolled > 0 && Array.isArray(t.win) && t.win.every(n)) return { odds: null, todo: { v: 4, op, forced: t.forced, blind: t.blind, rolled: t.rolled, win: t.win }, done: false };
  const odds = readOdds(x);
  return { odds, todo: null, done: !!odds };
}
/** 下一段: 成功太少先多擲, 夠了才找是哪幾件 */
export const oddsPart = (t: OddsTodo | null): OddsPart =>
  !t ? { step: "start" } : t.win.length < ENOUGH && t.rolled < MOST ? { step: "more", from: t.rolled } : { step: "keys", win: t.win, rolled: t.rolled };
/** 這一段的結果接上去 → 要存的 */
export function foldOdds(t: OddsTodo | null, part: OddsPart, r: OddsReply, doc: Pick<AxisDoc, "team" | "gearSet" | "carry">): StoredOdds {
  if (r.empty) return { none: true };
  const finish = (x: OddsTodo, p: number, keys: OddsKey[], rest: number): StoredOdds => {
    if (x.blind >= 10 && p < 0.05) return { none: true };
    const tags = [...oddsTags(p, keys, rest), ...docTags(doc)];
    return { v: 4, p: Math.round(p * 1000) / 1000, op: x.op, keys, tags, ...(keys.length ? { rest: Math.round(rest * 1000) / 1000 } : {}), ...(x.forced ? { forced: x.forced } : {}) };
  };
  if (part.step === "keys") return finish(t!, r.p ?? 0, r.keys ?? [], r.rest ?? 1);
  const op = part.step === "start" ? readOp(r.op) : t!.op;
  if (!op) throw new Error("機率: 引擎沒有回操作");
  const next: OddsTodo = part.step === "start" ? { v: 4, op, forced: r.forced ?? 0, blind: r.blind ?? 0, win: r.win ?? [], rolled: r.rolled ?? 0 } : { ...t!, win: [...t!.win, ...(r.win ?? [])], rolled: r.rolled ?? t!.rolled };
  if (!(next.rolled > (t?.rolled ?? 0))) throw new Error("機率: 沒有往前");
  const p = next.win.length / next.rolled;
  return p >= 0.95 ? finish(next, p, [], 1) : { todo: next };
}

type Play = { team: { id: unknown }[]; script: { actor: number; sync?: boolean; moveId?: number | null }[] };
/** 隊伍與出招都一樣 (順序也要): 影片上的秒數才算數 */
export function samePlay(a: Play, b: Play) {
  const key = (d: Play) => JSON.stringify([d.team.map((p) => p.id), d.script.map((c) => [c.actor, c.sync ? "s" : (c.moveId ?? "")])]);
  return key(a) === key(b);
}
/** 整份都跟影片一樣 (練度 / 裝備 / 開關 / 對手也沒改) = 機率直接用影片那一份; 影片秒數 / 分數 / 練度來源只是標示, 不比 (影片的秒數之後修過也算一樣) */
export function sameDoc(a: AxisDoc, b: AxisDoc): boolean {
  const skip = new Set(["vt", "vtKind", "videoScore", "derived", "home"]);
  const flat = (x: unknown): unknown =>
    Array.isArray(x) ? x.map(flat)
      : x && typeof x === "object" ? Object.entries(x).filter(([k, v]) => !skip.has(k) && v != null).sort(([p], [q]) => (p < q ? -1 : 1)).map(([k, v]) => [k, flat(v)])
        : x;
  return JSON.stringify(flat(a)) === JSON.stringify(flat(b));
}
/** 送引擎的影片秒數: 跟影片不一樣 / 那一支的秒數不能用 (end 是 null) = undefined → 照引擎; end = 看影片量到的最後一招出手秒數, 沒量 = 照每一招的秒數 */
export function videoSeconds(same: boolean, video: unknown): { end?: number } | undefined {
  const end = (video as { end?: number | null } | null | undefined)?.end;
  return !same || end === null ? undefined : { end };
}
