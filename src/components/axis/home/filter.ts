// 排軸工具首頁的篩選 (mango, 2026-12-13; 使用者:「排軸工具進去的地方要做篩選」—— 影片軸會一支一支變多)
//   種類 / 弱點屬性 / 期別 → 第幾關 / 搜尋 (拍組的名字 · 標題 · 誰的 · 關卡字); 我的軸 / 道館分享 / 影片軸三塊吃同一組
//   照 pomatools 的清單 (版本活動日程): 種類一排單選 + 一個搜尋框; 每個選項的數字 = 其他篩選不變、改選它會剩幾份 (0 的淡掉)
//   期別與第幾關跟著種類走 (同一個數字在道館戰是期別、在激鬥是關卡代號): 換種類就清掉, 換期別就清掉第幾關
//   ⚠ 這個檔不可以標 "use client": server 的 app/axes/page.tsx 用 parseAxesFilter 讀網址的初始值
import { ALL_TYPES } from "@/data/sync-pairs";
import type { SyncPairType } from "@/lib/supabase/types";

import { typeOfId } from "../team/team-state";
import type { AxisCardData } from "./card-data";
import { PICK_MODES, type PickMode } from "./stage-text";

export type AxesFilter = {
  mode: PickMode | null;
  /** 弱點屬性 */
  type: SyncPairType | null;
  /** StageText.periodKey (只在選了種類時有意義) */
  period: string | null;
  /** StageText.stageKey (道館戰 1..8 / 激鬥 0..) */
  stage: number | null;
  q: string;
};

export const EMPTY_AXES_FILTER: AxesFilter = { mode: null, type: null, period: null, stage: null, q: "" };
/** 網址上的參數名 (tests/url-state.test.ts 釘住 page.tsx 有讀) */
export const AXES_FILTER_KEYS = ["mode", "type", "period", "stage", "q"] as const;
export type AxesFilterKey = (typeof AXES_FILTER_KEYS)[number];
const Q_MAX = 40;

type Raw = string | string[] | undefined;
const first = (raw: Raw) => (Array.isArray(raw) ? raw[0] : raw);

/** 網址 → 篩選 (手改網址塞垃圾 = 那一項不篩, 頁面照樣畫得出來) */
export function parseAxesFilter(sp: Partial<Record<AxesFilterKey, Raw>>): AxesFilter {
  const mode = PICK_MODES.find((m) => m === first(sp.mode)) ?? null;
  const type = ALL_TYPES.find((t) => t === first(sp.type)) ?? null;
  const p = first(sp.period);
  const s = first(sp.stage);
  return {
    mode,
    type,
    period: mode && p && /^[\w-]{1,40}$/.test(p) ? p : null,
    stage: mode && s && /^\d{1,2}$/.test(s) ? Number(s) : null,
    q: (first(sp.q) ?? "").slice(0, Q_MAX),
  };
}

/** 篩選 → 網址 (沒選的不寫, 網址不長出一串沒有意義的參數) */
export function serializeAxesFilter(f: AxesFilter): Record<AxesFilterKey, string | null> {
  return {
    mode: f.mode,
    type: f.type,
    period: f.mode ? f.period : null,
    stage: f.mode && f.stage != null ? String(f.stage) : null,
    q: f.q.trim().slice(0, Q_MAX) || null,
  };
}

export const hasAxesFilter = (f: AxesFilter) => !!(f.mode || f.type || f.q.trim());

/** 全形半形 / 大小寫都算同一個字 (拍組名早就統一半形, 打字的人不一定) */
export const normText = (s: string) => s.normalize("NFKC").toLowerCase();
const tokensOf = (q: string) => normText(q).split(/\s+/).filter(Boolean);

/** 搜尋比對的字: 三對的名字 (人名 & 寶可夢) + 標題 + 關卡字 + 誰的 (道館成員 / 頻道) */
export function cardText(c: AxisCardData, nameOf: (pairId: string) => string | null): string {
  const l = c.label;
  return normText(
    [c.title, l.modeLabel, l.period, l.stage, l.round, c.author?.displayName, c.author?.lineName, c.channel, c.gymName, ...c.faces.map((f) => nameOf(f.pairId))]
      .filter(Boolean)
      .join("\n"),
  );
}

type Facet = "mode" | "type" | "period" | "stage" | "q";
/** 每一份軸的搜尋字 (key → cardText), 呼叫端算一次留著 */
export type TextOf = ReadonlyMap<string, string>;

function passes(c: AxisCardData, f: AxesFilter, words: string[], text: TextOf, skip: ReadonlySet<Facet>): boolean {
  const l = c.label;
  if (!skip.has("mode") && f.mode && l.mode !== f.mode) return false;
  if (!skip.has("type") && f.type && typeOfId(l.weakId) !== f.type) return false;
  if (!skip.has("period") && f.mode && f.period && l.periodKey !== f.period) return false;
  if (!skip.has("stage") && f.mode && f.stage != null && l.stageKey !== f.stage) return false;
  if (!skip.has("q") && words.length) {
    const t = text.get(c.key) ?? "";
    if (!words.every((w) => t.includes(w))) return false;
  }
  return true;
}

const NONE: ReadonlySet<Facet> = new Set();
/** 篩過的 (順序照原本的) */
export function filterAxes<T extends AxisCardData>(cards: readonly T[], f: AxesFilter, text: TextOf): T[] {
  const words = tokensOf(f.q);
  return cards.filter((c) => passes(c, f, words, text, NONE));
}

export type PeriodOption = { key: string; label: string; n: number };
export type StageOption = { key: number; label: string; n: number };
export type AxesFacets = {
  /** 種類 (含「全部」) 改選它會剩幾份 */
  modes: Record<PickMode | "all", number>;
  /** 弱點屬性 (含「全部」) */
  types: Map<SyncPairType | "all", number>;
  /** 這個種類有的期別 (新的在前; 只有一期時畫面不畫這一排) */
  periods: PeriodOption[];
  /** 這一期 (或唯一的那一期) 有的關 */
  stages: StageOption[];
};

const SKIP_MODE: ReadonlySet<Facet> = new Set(["mode", "period", "stage"]);
const SKIP_TYPE: ReadonlySet<Facet> = new Set(["type"]);
const SKIP_PERIOD: ReadonlySet<Facet> = new Set(["period", "stage"]);
const SKIP_STAGE: ReadonlySet<Facet> = new Set(["stage"]);

/**
 * 每個選項的數字。選項本身只看種類 (期別) 底下有哪些 —— 不跟著屬性 / 搜尋增減, 打字時那一排不會跳來跳去; 數字才跟著變
 * 網址帶進來、清單裡已經沒有的期別 / 關也列出來 (n = 0), 不然沒有辦法把它取消
 */
export function axesFacets(cards: readonly AxisCardData[], f: AxesFilter, text: TextOf): AxesFacets {
  const words = tokensOf(f.q);
  const modes = { all: 0, gvg: 0, dc: 0, strong: 0 } as Record<PickMode | "all", number>;
  const types = new Map<SyncPairType | "all", number>([["all", 0], ...ALL_TYPES.map((t) => [t, 0] as const)]);
  const periods = new Map<string, { label: string; start: string | null; n: number }>();
  const stages = new Map<number, { labels: Set<string>; n: number }>();
  const no = (k: number) => (f.mode === "gvg" ? k : k + 1);

  for (const c of cards) {
    const l = c.label;
    if (passes(c, f, words, text, SKIP_MODE)) {
      modes.all++;
      if (l.mode in modes) modes[l.mode as PickMode]++;
    }
    if (passes(c, f, words, text, SKIP_TYPE)) {
      types.set("all", types.get("all")! + 1);
      const t = typeOfId(l.weakId);
      if (t) types.set(t, types.get(t)! + 1);
    }
    if (!f.mode || l.mode !== f.mode) continue;
    const p = periods.get(l.periodKey) ?? { label: l.period || l.periodKey, start: l.periodStart, n: 0 };
    if (!p.start && l.periodStart) p.start = l.periodStart;
    if (passes(c, f, words, text, SKIP_PERIOD)) p.n++;
    periods.set(l.periodKey, p);
  }
  if (f.mode && f.period && !periods.has(f.period)) periods.set(f.period, { label: f.period, start: null, n: 0 });

  // 第幾關: 選了期別 = 那一期的; 只有一期 = 那一期的; 好幾期又沒選 = 網址帶了關才列 (同一個號碼, 館主可能不一樣 → 只寫第幾關)
  const onlyPeriod = periods.size === 1 ? [...periods.keys()][0] : null;
  const showStages = f.mode && (f.period || onlyPeriod || f.stage != null);
  if (showStages) {
    for (const c of cards) {
      const l = c.label;
      if (l.mode !== f.mode || l.stageKey == null) continue;
      if (f.period && l.periodKey !== f.period) continue;
      const s = stages.get(l.stageKey) ?? { labels: new Set<string>(), n: 0 };
      s.labels.add(l.stage || `第 ${no(l.stageKey)} 關`);
      if (passes(c, f, words, text, SKIP_STAGE)) s.n++;
      stages.set(l.stageKey, s);
    }
    if (f.stage != null && !stages.has(f.stage)) stages.set(f.stage, { labels: new Set(), n: 0 });
  }

  return {
    modes,
    types,
    periods: [...periods.entries()]
      .sort(([ka, a], [kb, b]) => (b.start ?? "").localeCompare(a.start ?? "") || a.label.localeCompare(b.label, "zh-Hant") || ka.localeCompare(kb))
      .map(([key, p]) => ({ key, label: p.label, n: p.n })),
    stages: [...stages.entries()]
      .sort(([a], [b]) => a - b)
      .map(([key, s]) => ({ key, label: s.labels.size === 1 ? [...s.labels][0] : `第 ${no(key)} 關`, n: s.n })),
  };
}
