// 排軸工具首頁的篩選 (mango, 2026-12-13; 使用者:「排軸工具進去的地方要做篩選」—— 影片軸會一支一支變多)
//   種類 / 屬性 / 期別 → 第幾關 / 搜尋 (拍組的名字 · 標題 · 誰的 · 關卡字); 我的軸 / 道館分享 / 影片軸三塊吃同一組
//   照 pomatools 的清單 (版本活動日程): 種類一排單選 + 一個搜尋框; 每個選項的數字 = 其他篩選不變、改選它會剩幾份 (0 的淡掉)
//   期別與第幾關跟著種類走 (同一個數字在道館戰是期別、在激鬥是關卡代號): 換種類就清掉, 換期別就清掉第幾關
//   2026-12-14 使用者:「排軸首頁的篩選要做得好一點 要可以搜尋 做更多類型的篩選等等 因為之後會有很~多的軸」→ 加:
//     拍組 (隊伍裡要有這幾對, 一排卡面 + 幾份) / 只看我有的 (三對我都有) / 道館戰的輪與券 / 排序 (最新 · 分數)
//   同一天:「道館賽分數不要跟傷害戰分數混在一起」→ 清單照種類分段 (groupByMode), 分數只在同一個種類裡比
//   2026-12-19 使用者:「讓物理特殊也變成可以篩選的狀態」「要可以按照傷害排序」「排序就看當下篩選什麼」→
//     傷害 (dmg) = 物理 / 特殊 / 混合 (axes.stats, lib/axis/damage-split.ts 的 damageClass); 選了物理 / 特殊時「分數」排序照那一類的傷害排
//     還沒算過明細的軸 (stats = null) 選了傷害就不列 (展開它一次就算好了)
//   2026-12-27 使用者:「這一塊的UI再重構一下 有人說很難找 跟其他地方的篩選邏輯也有差」→ 跟拍組頁同一條規則: 同一排可以選好幾個 (或), 不同排之間是且;
//     種類還是一次一種 (期別 / 關卡跟著它走), 拍組維持「都要有」。網址用逗號, 以前的單一值照樣讀得懂
//   2026-12-29 使用者:「日期想要可以篩範圍 拍組想要是比較的那種篩選樣式 然後多一個開關是只顯示我有的拍組 這樣就好 然後想要排序」→
//     日期 from / to (shownDay = 那一列寫的日期, 含頭尾); 排序 = 日期 / 分數兩個方向, 自己的與道館的多一個「最近編輯」(預設)
//   ⚠ 這個檔不可以標 "use client": server 的 app/axes/page.tsx 用 parseAxesFilter 讀網址的初始值
import { ALL_TYPES, TYPE_LABELS } from "@/data/sync-pairs";
import { DAMAGE_CLASS_LABELS, damageClass, DAMAGE_CLASSES, damageTypeIds, type DamageClass } from "@/lib/axis/damage-split";
import type { AxisMode } from "@/lib/axis/doc";
import { AXIS_TAGS, ODDS_BANDS, oddsBand, OP_TAGS, opTags, type AxisOpTag, type AxisTag, type OddsBand } from "@/lib/axis/odds";
import { formatTaipeiDate, formatTaipeiDateTime } from "@/lib/gym/pairs-updated";
import { roundLabel } from "@/lib/gym/types";
import { shortId } from "@/lib/url-params";
import type { SyncPairType } from "@/lib/supabase/types";

import { typeOfId } from "../team/team-state";
import type { AxisCardData } from "./card-data";
import { PICK_MODES, type PickMode } from "./stage-text";

export type AxesSort = "new" | "date" | "old" | "score" | "low";
const AXES_SORTS: readonly AxesSort[] = ["new", "date", "old", "score", "low"];
/** 這一份清單有的排序: 影片軸沒有「編輯」這回事, new 就是日期新到舊 */
export const sortsOf = (videos: boolean): readonly AxesSort[] => (videos ? AXES_SORTS.filter((k) => k !== "date") : AXES_SORTS);
/** 只選了一類傷害 = 「分數」照那一類的傷害排 (sortValue); 沒選 / 選了好幾類 = 照分數 */
export const soleDmg = (f: Pick<AxesFilter, "dmg">): DamageClass | null => (f.dmg.length === 1 ? f.dmg[0]! : null);
export const sortLabel = (k: AxesSort, f: Pick<AxesFilter, "dmg">, videos = false) => {
  if (k === "new" && !videos) return "最近編輯";
  if (k === "new" || k === "date") return "日期新到舊";
  if (k === "old") return "日期舊到新";
  const d = soleDmg(f);
  return `${d === "physical" || d === "special" ? `${DAMAGE_CLASS_LABELS[d]}傷害` : "分數"}${k === "score" ? "高到低" : "低到高"}`;
};

export type AxesFilter = {
  mode: PickMode | null;
  /** 打出來的傷害屬性 (axisTypes; 空的 = 全部; 下面每一排都一樣) */
  type: SyncPairType[];
  /** 關卡的弱點屬性 (道館找「這一關能怎麼打」時用) */
  weak: SyncPairType[];
  /** StageText.periodKey (只在選了種類時有意義) */
  period: string[];
  /** StageText.stageKey (道館戰 1..8 / 激鬥 0..) */
  stage: number[];
  q: string;
  /** 道館戰的輪 (1-3 = R1-R3, 4 = Ex1; 只在道館戰有意義) */
  round: number[];
  /** 道館戰 Ex 的券 (1-3 張) */
  tix: number[];
  /** 道館戰這一輪的被動 (AxisCardData.passive) */
  passive: string[];
  /** 隊伍裡要有這幾對 (都要有; 最多三對) */
  pairs: string[];
  /** 只看我有的: 三對我都有 */
  own: boolean;
  /** 傷害: 物理 / 特殊 / 混合 (少的那一邊 < 10% 算純的) */
  dmg: DamageClass[];
  /** 操作 (搶拍 / 壓秒) / 運氣 (照畫面上那個值分四級) / 標籤 (還沒算過的軸選了就不列) */
  op: AxisOpTag[];
  odds: OddsBand[];
  tag: AxisTag[];
  /** 日期範圍 (YYYY-MM-DD, 含頭尾; 只填一邊也可以) */
  from: string | null;
  to: string | null;
  /** 都只在同一個種類裡排; 分數: 選了物理 / 特殊 = 照那一類的傷害 */
  sort: AxesSort;
};

export const EMPTY_AXES_FILTER: AxesFilter = { mode: null, type: [], weak: [], period: [], stage: [], q: "", round: [], tix: [], passive: [], pairs: [], own: false, dmg: [], op: [], odds: [], tag: [], from: null, to: null, sort: "new" };
/** 網址上的參數名 (tests/url-state.test.ts 釘住 page.tsx 有讀) */
export const AXES_FILTER_KEYS = ["mode", "type", "weak", "period", "stage", "q", "round", "tix", "passive", "pairs", "own", "dmg", "op", "odds", "tag", "from", "to", "sort"] as const;
export type AxesFilterKey = (typeof AXES_FILTER_KEYS)[number];
/** 要放得下一條 YouTube 連結 (帶播放清單 / 時間的更長) */
const Q_MAX = 200;
export const MAX_FILTER_PAIRS = 3;

type Raw = string | string[] | undefined;
const first = (raw: Raw) => (Array.isArray(raw) ? raw[0] : raw);
/** 逗號分隔的好幾個 (去重, 最多 30 個) */
const many = (raw: Raw) => [...new Set((first(raw) ?? "").split(","))].slice(0, 30);
const nums = (raw: Raw, re: RegExp) => many(raw).filter((x) => re.test(x)).map(Number);

/** 真的有那一天才收 (2026-02-31 不收) */
const dayIn = (raw: Raw) => {
  const s = first(raw) ?? "";
  const t = /^20\d{2}-\d{2}-\d{2}$/.test(s) ? Date.parse(`${s}T00:00:00Z`) : NaN;
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s ? s : null;
};

const typesIn = (raw: Raw) => many(raw).filter((t): t is SyncPairType => (ALL_TYPES as readonly string[]).includes(t));

/** 網址 → 篩選 (手改網址塞垃圾 = 那一項不篩, 頁面照樣畫得出來) */
export function parseAxesFilter(sp: Partial<Record<AxesFilterKey, Raw>>): AxesFilter {
  const mode = PICK_MODES.find((m) => m === first(sp.mode)) ?? null;
  const gvg = mode === "gvg";
  const pairs = [...new Set((first(sp.pairs) ?? "").split(",").filter((id) => /^[\w-]{1,40}$/.test(id)))].slice(0, MAX_FILTER_PAIRS);
  return {
    mode,
    type: typesIn(sp.type),
    weak: typesIn(sp.weak),
    period: mode ? many(sp.period).filter((p) => /^[\w-]{1,40}$/.test(p)) : [],
    stage: mode ? nums(sp.stage, /^\d{1,2}$/) : [],
    q: (first(sp.q) ?? "").slice(0, Q_MAX),
    round: gvg ? nums(sp.round, /^[1-9]\d?$/) : [],
    tix: gvg ? nums(sp.tix, /^[123]$/) : [],
    passive: gvg ? many(sp.passive).filter((x) => /^[\p{L}\p{N}\-↑↓]{1,30}$/u.test(x)) : [],
    pairs,
    own: first(sp.own) === "1",
    dmg: many(sp.dmg).filter((k): k is DamageClass => (DAMAGE_CLASSES as readonly string[]).includes(k)),
    op: many(sp.op).filter((k): k is AxisOpTag => (OP_TAGS as readonly string[]).includes(k)),
    odds: many(sp.odds).filter((k): k is OddsBand => (ODDS_BANDS as readonly string[]).includes(k)),
    tag: many(sp.tag).filter((k): k is AxisTag => (AXIS_TAGS as readonly string[]).includes(k)),
    from: dayIn(sp.from),
    to: dayIn(sp.to),
    sort: AXES_SORTS.find((k) => k === first(sp.sort)) ?? "new",
  };
}

/** 篩選 → 網址 (沒選的不寫, 網址不長出一串沒有意義的參數) */
export function serializeAxesFilter(f: AxesFilter): Record<AxesFilterKey, string | null> {
  const gvg = f.mode === "gvg";
  const list = (xs: readonly (string | number)[]) => xs.join(",") || null;
  return {
    mode: f.mode,
    type: list(f.type),
    weak: list(f.weak),
    period: f.mode ? list(f.period) : null,
    stage: f.mode ? list(f.stage) : null,
    q: f.q.trim().slice(0, Q_MAX) || null,
    round: gvg ? list(f.round) : null,
    tix: gvg ? list(f.tix) : null,
    passive: gvg ? list(f.passive) : null,
    pairs: f.pairs.length ? f.pairs.slice(0, MAX_FILTER_PAIRS).join(",") : null,
    own: f.own ? "1" : null,
    dmg: list(f.dmg),
    op: list(f.op),
    odds: list(f.odds),
    tag: list(f.tag),
    from: f.from,
    to: f.to,
    sort: f.sort === "new" ? null : f.sort,
  };
}

/** 有沒有在篩 (排序不算: 清除之後排序照舊) */
export const hasAxesFilter = (f: AxesFilter) => !!(f.mode || f.type.length || f.weak.length || f.q.trim() || f.pairs.length || f.own || f.dmg.length || f.op.length || f.odds.length || f.tag.length || f.from || f.to);

/** 全形半形 / 大小寫都算同一個字 (拍組名早就統一半形, 打字的人不一定) */
export const normText = (s: string) => s.normalize("NFKC").toLowerCase();
/** 影片連結 → 影片編號 (YouTube / B 站 / X / Reddit, 後面帶什麼都不管): 貼哪一種寫法都找得到同一支 (2026-12-25, 12/27 補 B 站的 ?p= / X / Reddit)
 *  b23.tv 的短碼與 Reddit 的 /s/ 分享碼裡沒有編號, 認不出來 */
const VIDEO_LINKS = [
  /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^\s#]*&)?v=|shorts\/|live\/|embed\/))([\w-]{11})(?![\w-])/i,
  /(?:bilibili\.com|b23\.tv)\/[^\s#]*?(bv1[0-9a-z]{9})(?![0-9a-z])/i,
  /(?:twitter|\bx)\.com\/[^\s?#]*?status(?:es)?\/(\d{10,})/i,
  /(?:reddit\.com\/[^\s?#]*?comments\/|redd\.it\/)([0-9a-z]{5,10})(?![0-9a-z])/i,
];
const videoId = (s: string) => VIDEO_LINKS.map((re) => re.exec(s)?.[1]).find(Boolean) ?? null;
/** 有貼影片連結 = 只看連結 (App 複製出來的前面還有一串「【標題】」, 標題的字不一定跟站上的一樣) */
const tokensOf = (q: string) => {
  const w = normText(q).split(/\s+/).filter(Boolean);
  const ids = w.map(videoId).filter((x) => x != null);
  return ids.length ? ids : w;
};

/** 影片軸的標題 = 頻道 + 影片日期 (rows.ts 的 videoTitle); 存到我的軸沒改名的也是 */
export const AUTO_VIDEO = /(\d{4})\/(\d{1,2})\/(\d{1,2})(（第.+場）)?$/;
/** 清單上那一列寫的日期 (YYYY-MM-DD): 標題帶影片日期的 = 影片日期, 其他 = 最後編輯那一天 (台北); 日期篩選與日期排序都看這一個, 不然篩出來的跟寫的對不起來 */
export function shownDay(c: Pick<AxisCardData, "kind" | "title" | "date">): string | null {
  if (c.kind === "video") return c.date?.slice(0, 10) || null;
  const m = AUTO_VIDEO.exec(c.title.trim());
  if (m) return `${m[1]}-${m[2]!.padStart(2, "0")}-${m[3]!.padStart(2, "0")}`;
  const d = formatTaipeiDate(c.date);
  return d ? d.split("/").map((x) => x.padStart(2, "0")).join("-") : null;
}

/** 這份軸打的是什麼屬性 (12/27 使用者:「有些一般系可以跨屬打道館 … 主要還是看他打的是什麼屬性傷害」); 還沒算過 = 先當關卡弱點 */
export function axisTypes(c: Pick<AxisCardData, "stats" | "label">): SyncPairType[] {
  const got = damageTypeIds(c.stats).map(typeOfId).filter((t) => t != null);
  return got.length ? got : [typeOfId(c.label.weakId)].filter((t) => t != null);
}

/** 搜尋比對的字: 三對的名字 (人名 & 寶可夢) + 標題 + 關卡字 + 屬性 (打的 / 關卡弱點) + 誰的 (道館成員 / 頻道) + 資訊視窗的字 (影片原標題 / 影片編號 / 備註)
 *  空白拿掉的那一份也接在後面 —— 「2張」「第3關」也找得到「2 張」「第 3 關」 */
export function cardText(c: AxisCardData, nameOf: (pairId: string) => string | null): string {
  const l = c.label;
  const ty = [...new Set([...axisTypes(c), typeOfId(l.weakId)])];
  const t = normText(
    [c.title, l.modeLabel, l.period, l.stage, l.mode === "gvg" && `第 ${l.no} 關`, l.round, c.passive, ...ty.map((t) => t && `${TYPE_LABELS[t]}屬性`), c.author?.displayName, c.author?.lineName, c.channel, c.fromVideo, c.fromVideo != null ? "來自影片" : null, c.gymName, c.videoTitle, c.videoUrl && (videoId(c.videoUrl) ?? c.videoUrl), c.note, ...c.faces.map((f) => nameOf(f.pairId))]
      .filter(Boolean)
      .join("\n"),
  );
  return `${t}\n${t.replace(/[ \t]+/g, "")}`;
}

type Facet = "mode" | "type" | "weak" | "period" | "stage" | "q" | "round" | "tix" | "passive" | "pairs" | "own" | "dmg" | "op" | "odds" | "tag";
/** 每一份軸的搜尋字 (key → cardText), 呼叫端算一次留著 */
export type TextOf = ReadonlyMap<string, string>;
/** 我有的拍組 (pairId; 寶1 以上) */
export type Owned = ReadonlySet<string>;

type Ctx = { f: AxesFilter; words: string[]; text: TextOf; owned: Owned | null };
/** 三對我都有 (一對都沒有的軸不算) */
export const ownsAll = (c: AxisCardData, owned: Owned | null) => !!owned && c.faces.length > 0 && c.faces.every((x) => owned.has(x.pairId));

function passes(c: AxisCardData, { f, words, text, owned }: Ctx, skip: ReadonlySet<Facet>): boolean {
  const l = c.label;
  if (!skip.has("mode") && f.mode && l.mode !== f.mode) return false;
  // 同一排選了好幾個 = 或 (沒選 = 不篩)
  const miss = <T,>(row: Facet, picked: readonly T[], v: T | null | undefined) => !skip.has(row) && picked.length > 0 && (v == null || !picked.includes(v));
  if (!skip.has("type") && f.type.length && !axisTypes(c).some((t) => f.type.includes(t))) return false;
  if (miss("weak", f.weak, typeOfId(l.weakId))) return false;
  if (f.mode && (miss("period", f.period, l.periodKey) || miss("stage", f.stage, l.stageKey))) return false;
  if (f.mode === "gvg" && (miss("round", f.round, l.roundKey) || miss("tix", f.tix, l.tickets) || miss("passive", f.passive, c.passive))) return false;
  if (!skip.has("pairs") && f.pairs.length && !f.pairs.every((id) => c.faces.some((x) => x.pairId === id))) return false;
  // 我的收藏還沒到 (owned = null) 就先不篩 —— 不會整份清單先空掉再長回來
  if (!skip.has("own") && f.own && owned && !ownsAll(c, owned)) return false;
  if (f.from || f.to) {
    const d = shownDay(c);
    // 兩頭填反了 = 照樣是那一段
    const [lo, hi] = f.from && f.to && f.from > f.to ? [f.to, f.from] : [f.from, f.to];
    if (!d || (lo && d < lo) || (hi && d > hi)) return false;
  }
  if (miss("dmg", f.dmg, damageClass(c.stats))) return false;
  if (miss("odds", f.odds, c.odds && oddsBand(c.odds.p))) return false;
  if (!skip.has("op") && f.op.length && !(c.odds && opTags(c.odds.op).some((t) => f.op.includes(t)))) return false;
  if (!skip.has("tag") && f.tag.length && !f.tag.some((t) => c.odds?.tags.includes(t))) return false;
  if (!skip.has("q") && words.length) {
    const t = text.get(c.key) ?? "";
    if (!words.every((w) => t.includes(w))) return false;
  }
  return true;
}

const ctxOf = (f: AxesFilter, text: TextOf, owned: Owned | null = null): Ctx => ({ f, words: tokensOf(f.q), text, owned });
const NONE: ReadonlySet<Facet> = new Set();
/** 篩過的 (順序照原本的) */
export function filterAxes<T extends AxisCardData>(cards: readonly T[], f: AxesFilter, text: TextOf, owned: Owned | null = null): T[] {
  const ctx = ctxOf(f, text, owned);
  return cards.filter((c) => passes(c, ctx, NONE));
}

/** 「分數」排序看哪一個數字: 選了物理 / 特殊 = 那一類的傷害 (期望值; 「排序就看當下篩選什麼」), 其他 = 分數 */
export function sortValue(c: AxisCardData, dmg: DamageClass | null = null): number | null {
  if (dmg === "physical" || dmg === "special") {
    const v = c.stats?.all[dmg === "physical" ? "p" : "s"][2];
    return v == null ? null : v;
  }
  // 道館戰排「分」; 還沒算出分的排在後面 (彼此照傷害)
  if (c.label.mode === "gvg" && c.kind !== "video") return c.stats?.pts != null ? 1e12 + c.stats.pts : c.score;
  return c.score;
}

/** new = 最近編輯 (影片軸 = 影片日期) 的在前; date / old = 那一列寫的日期 新到舊 / 舊到新; score / low = 分數 高到低 / 低到高
 *  沒有日期 / 分數的一律放最後 (兩個方向都是), 再照分數 —— 穩定排序, 同分照原本的順序
 *  dmg = 篩選選了物理 / 特殊: 分數換成那一類的傷害 */
export function sortAxes<T extends AxisCardData>(cards: readonly T[], sort: AxesSort, dmg: DamageClass | null = null): T[] {
  const up = sort === "old" || sort === "low";
  // 沒有的放最後; 有的照方向
  const cmp = (a: string | number | null, b: string | number | null) => (a == null || b == null ? Number(a == null) - Number(b == null) : a === b ? 0 : a < b === up ? -1 : 1);
  return cards
    .map((c, i) => ({ c, i, day: sort === "date" || sort === "old" ? shownDay(c) : sort === "new" ? c.date || null : null, v: sortValue(c, dmg) }))
    .sort((a, b) => cmp(a.day, b.day) || (sort === "low" ? cmp(a.v, b.v) : (b.v ?? -Infinity) - (a.v ?? -Infinity) || 0) || a.i - b.i)
    .map((x) => x.c);
}

/** 照種類分段 (道館戰 → 傷害挑戰 → 激鬥訓練): 道館戰的分數是打倒分數、其他是傷害, 不放在同一條尺上比 */
const MODE_ORDER: readonly AxisMode[] = ["gvg", "dc", "strong", "custom"];
export function groupByMode<T extends AxisCardData>(cards: readonly T[]): { mode: AxisMode; cards: T[] }[] {
  return MODE_ORDER.map((mode) => ({ mode, cards: cards.filter((c) => c.label.mode === mode) })).filter((g) => g.cards.length);
}

/** 一條清單: 照種類排好 (groupByMode 的順序), 種類之間不混 —— 一份清單只有一組頁碼 */
export const orderByMode = <T extends AxisCardData>(cards: readonly T[]): T[] => groupByMode(cards).flatMap((g) => g.cards);

/** 篩選面板裡選了幾項 (種類 / 屬性 / 搜尋在外面看得到, 不算) */
export const panelCount = (f: AxesFilter) =>
  f.weak.length + f.dmg.length + f.op.length + f.odds.length + f.tag.length + (f.mode ? f.period.length + f.stage.length : 0) + (f.mode === "gvg" ? f.round.length + f.tix.length + f.passive.length : 0) + (f.own ? 1 : 0) + (f.from || f.to ? 1 : 0) + f.pairs.length;

export type PeriodOption = { key: string; label: string; n: number };
export type StageOption = { key: number; label: string; n: number };
export type PairOption = { pairId: string; n: number };
export type AxesFacets = {
  /** 種類 (含「全部」) 改選它會剩幾份 (選著的 = 清單現在的份數; 其他的不看次數 / 關卡 / 輪 / 券 —— 換過去就清掉了) */
  modes: Record<PickMode | "all", number>;
  /** 弱點屬性 (含「全部」) */
  types: Map<SyncPairType | "all", number>;
  /** 這個種類有的期別 (新的在前; 只有一期時畫面不畫這一排) */
  periods: PeriodOption[];
  /** 這一期 (或唯一的那一期) 有的關 */
  stages: StageOption[];
  /** 道館戰: 有的輪 (R1 → Ex 最後一輪) */
  rounds: StageOption[];
  /** 道館戰 Ex: 有的券數 */
  tix: StageOption[];
  /** 道館戰: 有的被動 */
  passives: { key: string; label: string; n: number }[];
  /** 拍組: 選了的在前 (照選的順序), 再照「加上它還剩幾份」多到少; 0 份的不列 */
  pairs: PairOption[];
  /** 只看我有的: 打開它會剩幾份 (收藏還沒到 = null) */
  own: number | null;
  /** 傷害: 物理 / 特殊 / 混合各剩幾份 (還沒算過明細的不算在任何一類) */
  dmg: Record<DamageClass, number>;
  /** 關卡的弱點: 有的才列 */
  weak: { key: SyncPairType; n: number }[];
  op: Record<AxisOpTag, number>;
  odds: Record<OddsBand, number>;
  tag: Record<AxisTag, number>;
};

const SKIP_MODE: ReadonlySet<Facet> = new Set(["mode", "period", "stage", "round", "tix"]);
const SKIP_TYPE: ReadonlySet<Facet> = new Set(["type"]);
const SKIP_WEAK: ReadonlySet<Facet> = new Set(["weak"]);
const SKIP_PERIOD: ReadonlySet<Facet> = new Set(["period", "stage", "round", "tix"]);
const SKIP_STAGE: ReadonlySet<Facet> = new Set(["stage"]);
const SKIP_ROUND: ReadonlySet<Facet> = new Set(["round", "tix"]);
const SKIP_TIX: ReadonlySet<Facet> = new Set(["tix"]);
const SKIP_OWN: ReadonlySet<Facet> = new Set(["own"]);
const SKIP_DMG: ReadonlySet<Facet> = new Set(["dmg"]);
const SKIP_PASSIVE: ReadonlySet<Facet> = new Set(["passive"]);
const SKIP_OP: ReadonlySet<Facet> = new Set(["op"]);
const SKIP_ODDS: ReadonlySet<Facet> = new Set(["odds"]);
const SKIP_TAG: ReadonlySet<Facet> = new Set(["tag"]);
/**
 * 每個選項的數字。選項本身只看種類 (期別) 底下有哪些 —— 不跟著屬性 / 搜尋增減, 打字時那一排不會跳來跳去; 數字才跟著變
 * 網址帶進來、清單裡已經沒有的期別 / 關 / 輪也列出來 (n = 0), 不然沒有辦法把它取消
 * 拍組那一排例外: 它是「這幾份軸裡有誰」, 本來就跟著篩選走
 */
export function axesFacets(cards: readonly AxisCardData[], f: AxesFilter, text: TextOf, owned: Owned | null = null): AxesFacets {
  const ctx = ctxOf(f, text, owned);
  const modes = { all: 0, gvg: 0, dc: 0, strong: 0 } as Record<PickMode | "all", number>;
  const types = new Map<SyncPairType | "all", number>([["all", 0], ...ALL_TYPES.map((t) => [t, 0] as const)]);
  const periods = new Map<string, { label: string; start: string | null; n: number }>();
  const stages = new Map<number, { labels: Set<string>; weak: Set<number>; n: number }>();
  const rounds = new Map<number, number>();
  const tix = new Map<number, number>();
  const passives = new Map<string, { n: number; all: number }>();
  const pairN = new Map<string, number>();
  const weak = new Map<SyncPairType, number>();
  let own = 0;
  const dmg: Record<DamageClass, number> = { physical: 0, special: 0, mixed: 0 };
  const op: Record<AxisOpTag, number> = { race: 0, tight: 0 };
  const odds: Record<OddsBand, number> = { sure: 0, high: 0, low: 0, rare: 0 };
  const tag: Record<AxisTag, number> = { restart: 0, status: 0, gear: 0, relay: 0, low: 0 };
  const no = (k: number) => (f.mode === "gvg" ? k : k + 1);
  const gvg = f.mode === "gvg";

  for (const c of cards) {
    const l = c.label;
    if (passes(c, ctx, SKIP_MODE)) {
      modes.all++;
      // 選著的那一種在下面算 (次數 / 關卡 / 輪 / 券都算進去, 跟清單的份數一樣)
      if (l.mode in modes && l.mode !== f.mode) modes[l.mode as PickMode]++;
    }
    if (passes(c, ctx, SKIP_TYPE)) {
      types.set("all", types.get("all")! + 1);
      for (const t of axisTypes(c)) types.set(t, types.get(t)! + 1); // 兩個屬性的兩邊都算
    }
    const wk = typeOfId(l.weakId);
    if (wk && passes(c, ctx, SKIP_WEAK)) weak.set(wk, (weak.get(wk) ?? 0) + 1);
    if (owned && ownsAll(c, owned) && passes(c, ctx, SKIP_OWN)) own++;
    const k = damageClass(c.stats);
    if (k && passes(c, ctx, SKIP_DMG)) dmg[k]++;
    if (c.odds) {
      const o = c.odds, b = oddsBand(o.p), ops = opTags(o.op);
      if (ops.length && passes(c, ctx, SKIP_OP)) for (const t of ops) op[t]++;
      if (passes(c, ctx, SKIP_ODDS)) odds[b]++;
      if (o.tags.length && passes(c, ctx, SKIP_TAG)) for (const t of o.tags) tag[t]++;
    }
    if (f.mode && passes(c, ctx, NONE)) modes[f.mode]++;
    if (passes(c, ctx, NONE)) for (const x of new Set(c.faces.map((y) => y.pairId))) pairN.set(x, (pairN.get(x) ?? 0) + 1);
    if (!f.mode || l.mode !== f.mode) continue;
    const p = periods.get(l.periodKey) ?? { label: l.period || l.periodKey, start: l.periodStart, n: 0 };
    if (!p.start && l.periodStart) p.start = l.periodStart;
    if (passes(c, ctx, SKIP_PERIOD)) p.n++;
    periods.set(l.periodKey, p);
    if (gvg && c.passive) {
      const p = passives.get(c.passive) ?? { n: 0, all: 0 };
      passives.set(c.passive, { n: p.n + (passes(c, ctx, SKIP_PASSIVE) ? 1 : 0), all: p.all + 1 });
    }
    // 輪 / 券: 這一期 (選了的話) 有的; 數字照其他篩選
    if (gvg && l.roundKey != null && (!f.period.length || f.period.includes(l.periodKey))) {
      rounds.set(l.roundKey, (rounds.get(l.roundKey) ?? 0) + (passes(c, ctx, SKIP_ROUND) ? 1 : 0));
      if (l.tickets != null) tix.set(l.tickets, (tix.get(l.tickets) ?? 0) + (passes(c, ctx, SKIP_TIX) ? 1 : 0));
    }
  }
  if (f.mode) for (const p of f.period) if (!periods.has(p)) periods.set(p, { label: p, start: null, n: 0 });
  if (gvg) {
    for (const r of f.round) if (!rounds.has(r)) rounds.set(r, 0);
    for (const t of f.tix) if (!tix.has(t)) tix.set(t, 0);
    for (const p of f.passive) if (!passives.has(p)) passives.set(p, { n: 0, all: 0 });
  }

  // 第幾關: 選了期別 = 那一期的; 只有一期 = 那一期的; 好幾期又沒選 = 網址帶了關才列 (同一個號碼, 館主可能不一樣 → 只寫第幾關)
  const onlyPeriod = periods.size === 1 ? [...periods.keys()][0] : null;
  const showStages = f.mode && (f.period.length > 0 || onlyPeriod || f.stage.length > 0);
  if (showStages) {
    for (const c of cards) {
      const l = c.label;
      if (l.mode !== f.mode || l.stageKey == null) continue;
      if (f.period.length && !f.period.includes(l.periodKey)) continue;
      const s = stages.get(l.stageKey) ?? { labels: new Set<string>(), weak: new Set<number>(), n: 0 };
      if (l.stage) s.labels.add(l.stage);
      if (l.weakId) s.weak.add(l.weakId);
      if (passes(c, ctx, SKIP_STAGE)) s.n++;
      stages.set(l.stageKey, s);
    }
    for (const k of f.stage) if (!stages.has(k)) stages.set(k, { labels: new Set(), weak: new Set(), n: 0 });
  }

  const picked = f.pairs.map((pairId) => ({ pairId, n: pairN.get(pairId) ?? 0 }));
  const rest = [...pairN.entries()]
    .filter(([id]) => !f.pairs.includes(id))
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .map(([pairId, n]) => ({ pairId, n }));

  return {
    modes,
    types,
    periods: [...periods.entries()]
      .sort(([ka, a], [kb, b]) => (b.start ?? "").localeCompare(a.start ?? "") || a.label.localeCompare(b.label, "zh-Hant") || ka.localeCompare(kb))
      .map(([key, p]) => ({ key, label: p.label, n: p.n })),
    stages: [...stages.entries()]
      .sort(([a], [b]) => a - b)
      // 道館對戰寫館主 (好幾次一起看 = 每一次的都寫), 不寫第幾關; 其他好幾個名字 = 只寫第幾關
      .map(([key, s]) => ({ key, label: f.mode === "gvg" ? [...s.labels].join("・") || "館主" : s.labels.size === 1 ? [...s.labels][0]! : `第 ${no(key)} 關`, n: s.n, ...(f.mode === "gvg" ? { types: [...s.weak].map(typeOfId).filter((t) => t != null) } : {}) })),
    rounds: [...rounds.entries()].sort(([a], [b]) => a - b).map(([key, n]) => ({ key, label: roundLabel(key), n })),
    tix: [...tix.entries()].sort(([a], [b]) => a - b).map(([key, n]) => ({ key, label: `${key} 張`, n })),
    // 多的在前 (照整份清單的份數, 不看篩選 —— 點了別的篩選順序不會跳)
    passives: [...passives.entries()].sort(([a, x], [b, y]) => y.all - x.all || a.localeCompare(b, "zh-Hant")).map(([key, { n }]) => ({ key, label: key, n })),
    pairs: [...picked, ...rest],
    own: owned ? own : null,
    dmg,
    weak: ALL_TYPES.map((key) => ({ key, n: weak.get(key) ?? 0 })),
    op,
    odds,
    tag,
  };
}

// ── 展開的那幾列 / 第幾頁 (2026-12-19; 也進網址: AGENTS「決定畫面長什麼樣的 client 狀態一律同步進網址」) ──
//   open = 展開的列 (軸 = id 前 8 碼, 影片軸 = v.<影片軸 id>), 逗號分隔
//   tab  = 哪一份清單 (沒寫 = 我的軸; 自己一份都沒有 = 影片軸, 12/27: 第一次來的人停在空的那一頁) / pg = 第幾頁 (第 1 頁不寫; 換篩選 / 換清單就回到第 1 頁) / fp = 篩選面板開著
export const PAGE_SIZE = 20;
const OPEN_MAX = 20;
export const openToken = (c: Pick<AxisCardData, "id" | "videoId">) => (c.id ? shortId(c.id) : `v.${c.videoId}`);
export function parseOpen(raw: Raw): string[] {
  return [...new Set((first(raw) ?? "").split(",").filter((x) => /^[\w.:-]{1,90}$/.test(x)))].slice(0, OPEN_MAX);
}
export const serializeOpen = (xs: readonly string[]) => (xs.length ? xs.slice(0, OPEN_MAX).join(",") : null);

export type HomeSection = "mine" | "shared" | "videos";
const SECTIONS: readonly HomeSection[] = ["mine", "shared", "videos"];
export const parseTab = (raw: Raw): HomeSection | null => SECTIONS.find((s) => s === first(raw)) ?? null;
/** 網址沒寫 tab 時停在哪 */
export const defaultTab = (mine: number): HomeSection => (mine > 0 ? "mine" : "videos");
export const parsePage = (raw: Raw): number => (/^[1-9]\d{0,2}$/.test(first(raw) ?? "") ? Number(first(raw)) : 1);
/** 一列的時間; 影片軸不寫 —— 日期已經在標題裡, 而且只有日期沒有時間 (硬寫會變成假的 08:00, 2026-12-25) */
export const versionTime = (c: Pick<AxisCardData, "kind" | "date">): string | null => (c.kind === "video" ? null : formatTaipeiDateTime(c.date));

/** 第幾頁 (超過最後一頁 = 最後一頁; 篩選變少時不會停在空白頁) */
export const clampPage = (n: number | undefined, total: number) => Math.min(Math.max(1, n ?? 1), Math.max(1, Math.ceil(total / PAGE_SIZE)));
