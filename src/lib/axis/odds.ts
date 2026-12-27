// 一份軸多難照著打 (2026-12-27 使用者:「軸也想要寫個機率欄位 表示大概多難復刻」「可以給軸一些標籤 還有難易度等等」)
//   機率 = 照著打一次, 打到九成以上分數的機會 (道館對戰原本有打倒的 = 還打得倒)
//   難易度 = 操作多緊 (每一招慢幾 % 分數就掉一成), 跟機率分開看
//   標籤 = 自動判斷; 資料: 影片軸 = data/video-axis-odds.json (poma-sim tools/video/odds.mjs 產生)
//   ⚠ 這個檔不可以標 "use client", 也不可以有 runtime import (server / client / 產生器都 import)
import type { AxisDoc } from "./doc";

export type AxisEase = "easy" | "mid" | "hard";
export const EASES: readonly AxisEase[] = ["easy", "mid", "hard"];
export const EASE_LABELS: Record<AxisEase, string> = { easy: "簡單", mid: "普通", hard: "困難" };

/** 關鍵的一件: 沒照這樣發生, 分數掉 5% 以上 (打倒的 = 打不倒) */
export type OddsKey = {
  /** 我方第幾招 (從 0 數); 沒有 = 對手的行動 / 開場 */
  i?: number;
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
};
export type AxisTag = "restart" | "gear" | "relay" | "status" | "low";
export const AXIS_TAGS: readonly AxisTag[] = ["restart", "status", "gear", "relay", "low"];
export const TAG_LABELS: Record<AxisTag, string> = { restart: "開場重開", status: "異常", gear: "指定裝備", relay: "接力", low: "寶3 以下" };
export type AxisOdds = {
  v: 1;
  p: number;
  ease: AxisEase;
  keys: OddsKey[];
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

/** 開場重開 = 關鍵的都在前 30 秒 (沒中馬上重開); 異常 = 要靠對手中異常 / 妨害 */
export function oddsTags(p: number, keys: readonly OddsKey[]): AxisTag[] {
  const out: AxisTag[] = [];
  if (p < 0.95 && keys.length && keys.every((k) => k.t < 30)) out.push("restart");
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
  if (o.v !== 1 || typeof o.p !== "number" || !(o.p >= 0 && o.p <= 1) || !EASES.includes(o.ease as AxisEase)) return null;
  const keys = (Array.isArray(o.keys) ? o.keys : []).filter((k) => k && typeof k.p === "number" && typeof k.t === "number" && typeof k.what === "string").slice(0, 60);
  return { v: 1, p: o.p, ease: o.ease!, keys, tags: (Array.isArray(o.tags) ? o.tags : []).filter((t) => AXIS_TAGS.includes(t)), ...(o.forced ? { forced: o.forced } : {}) };
}

/** 展開那一列列出來的: 同一招的同一件事收成一項 (×3) */
export type OddsLine = { key: string; at: string; name: string; p: string; n: number };
export function oddsLines(odds: AxisOdds): OddsLine[] {
  const out: OddsLine[] = [];
  for (const k of odds.keys) {
    // 引擎的名字帶「招式後…2」這種尾巴: 只留是什麼
    const name = (k.name ?? "追加效果").replace(/^招式後/, "").replace(/(回復|提升|增強)\d+$/, "$1");
    const at = k.i != null ? `第 ${k.i + 1} 招` : k.t > 0 ? `對手 ${Math.floor(k.t / 60)}:${String(k.t % 60).padStart(2, "0")}` : "開場";
    const key = [at, name, k.on, k.p].join("|");
    const same = out.find((x) => x.key === key);
    if (same) same.n++;
    else out.push({ key, at, name: k.on === false ? `未${name}` : name, p: `${Math.max(1, Math.round(k.p * 100))}%`, n: 1 });
  }
  return out;
}
