"use client";

// 排軸頁: 「這一刻」的場上狀態 (2026-12-11 使用者:「UI 上應該即時顯示的是自己跟對手的屬性 降抗 天氣領域鬥陣那些」
//   → 同日:「降抗 降防增傷等等的圖示 icon 可以做到跟遊戲一樣嗎? 就是所有會掛在敵人頭上的狀態 還有場地領域 鬥陣那些」)
//   這一刻 = 出招鍵的那一刻 (下一招要接的位置; 選了某一招 = 那一招的後面) —— 跟出招鍵的亮 / 暗、倒數是同一個時間點
//   資料: 場地類 (天氣 / 場地 / 領域 / 鬥陣 / 我方全體) 與對手的異常 / 爆擊照 result.windows 切;
//         能力 ± / 屬性抵抗↓ / 有名字的狀態吃引擎的 avail.state (sim 438e5887; 沒有 = 舊引擎 → 只有前面那些)
//   圖全部是遊戲的 (public/reference/ui/battle/, scripts/fetch-battle-icons.mjs 從 pomatools 抓, 一律 64×64 同樣的留邊):
//     能力 = 上升棕橘 / 下降藍兩種圖 + 階數; 屬性抵抗 = 那個屬性的盾 + ▼ / ▲ + 階數; 異常 / 妨害 / 爆擊狀態 / 「>」下次… / 挺住;
//     天氣 / 場地 / 領域 / 鬥陣 (地區 × 物理特殊防禦) / 計量槽加速 / 減傷
//     EX 版沒有自己的圖 → 一般版 + 右上角「EX」; 還是沒有圖的 (薄霧場地 / 傷害場地…) = 一樣大的灰色方塊 + 一個字, 全名在 title 與桌機左欄
//   畫法照遊戲的戰鬥畫面 (2026-12-11 使用者:「圖示的數字 大小 邊距 呈現位置 … 細細雕琢 真的很醜」; 對照 poma-sim icons.mjs 檔頭量好的畫面規則):
//     一排固定 4 格、位置不動; 超過 4 個就換行, 全部攤開 (同日使用者:「不要用輪播的 就兩三行全部顯示出來」), 不要「+N」也不要輪播
//     數字 = 白字 + 升橘 / 降藍描邊, 一律在圖的右下角 (「>」下次… 的層數也是; 12/13 使用者:「統一一下」); 到頂 (能力 6 / 抵抗 3 / 要害 3) = 我方金字、對手青字
//     尺寸全部是 size 的比例 —— 要調大小只改 size, 不要在個別地方寫死 px
//   對照的 key 是引擎的名字 (sim fxName; windows 與 avail.state 共用), 鬥陣是「<地區>鬥陣 <物理|特殊|防禦>」
//   對手頭上一排圖 (FoeRow) / 我方在出招鍵那一對的頭像底下 (AllyStatus); 全名在每一顆的 title
//   (桌機原本左邊有一欄「場上」= 圖 + 全名, 2026-12-11 使用者:「左邊放的東西好像不是很重要」→ 拿掉, 空間給中間)
//   顏色: 只有遊戲本來的顏色 (圖本身 + 升橘降藍的數字), 外面不加任何「每一對一個顏色」
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Crosshair } from "lucide-react";
import type { AxisMode } from "@/lib/axis/doc";
import type { Avail, EffectWindow, EngineResult, GymCarry, StatKey } from "@/lib/axis/engine-types";
import { hpLeftShown, hpPctShown } from "@/lib/axis/hp";
import { ALL_TYPES, TYPE_LABELS } from "@/data/sync-pairs";
import type { SyncPairType } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";
import { wanRange } from "./format";
import { rebuffId } from "@/lib/axis/carry";
import { idOfType } from "../team/team-state";
import { battleIconSrc, iconFileOf, iconOf, statusIconOf, LAYER_NUM, type StatusIcon } from "@/lib/axis/status-icons";

export type { StatusIcon };
export { iconOf };
export type StatusItem = {
  key: string;
  /** 全名 (「攻擊 −4」「地面抵抗↓3」「EX 大地領域」) */
  name: string;
  icon: StatusIcon;
  /** 角落的數字 (能力階數 / 抵抗階數 / 層數); 正 = 橘框, 負 = 藍框 */
  n?: number;
  /** 到頂的值 (能力 6 / 抵抗 3 / 要害 3): 到了換成金字 / 青字 */
  cap?: number;
  /** 滑過去多看到的 (還剩多久) */
  title?: string;
};
/** hit = 上一招 (出招鍵前面那一招) 打掉的, prevPct = 打之前的 % —— 「血量變化」; 條照中間值畫
 *  hitLo / hitHi / leftLo / leftHi = 傷害亂數的區間 (數字一律寫區間, 使用者 12/12) */
/** inf = 傷害挑戰 (對手的 HP 是無限的: 條一直是滿的、% 的位置寫 ∞; 上一招打掉的照寫) */
export type FoeHp = { pct: number; fainted: boolean; left: number; full: number; hit: number; prevPct: number; hitLo: number; hitHi: number; leftLo: number; leftHi: number; inf?: true };
export type LiveState = {
  /** 戰鬥時間 (ms) */
  t: number;
  /** 遊戲畫面左上: 天氣 / 場地 / 領域 */
  field: StatusItem[];
  /** 遊戲畫面左下: 鬥陣 / 計量槽加速 / 減傷 (我方全體) */
  side: StatusItem[];
  /** 每一隻對手 (照 foe 編號 = 中 / 右 / 左) */
  foes: StatusItem[][];
  /** 對手這一刻的 HP (道館戰 = result.gym / 激鬥訓練、傷害挑戰 = 無限 (inf); 其他 = null) */
  foeHp: FoeHp[] | null;
  /** 我方每一對 (照 team 順序) */
  allies: StatusItem[][];
  /** 我方每一對的 HP % (引擎 allyHpAbs = 真的剩幾 %; 其他模式一律記 100, 見 liveStateAt 的說明) */
  allyHp: number[] | null;
  /** 引擎有沒有給能力 / 抵抗 (沒給 = 舊引擎, 那兩樣不畫也不說「沒有」) */
  detailed: boolean;
};

const STAT: Record<StatKey, string> = { atk: "攻擊", def: "防禦", spa: "特攻", spd: "特防", spe: "速度", acc: "命中", eva: "閃避" };
const STAT_ORDER: StatKey[] = ["atk", "spa", "def", "spd", "spe", "acc", "eva"];
const ICON = battleIconSrc;
const clockLeft = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const signed = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);

function named(name: string, key: string, n?: number, title?: string): StatusItem {
  const icon = statusIconOf(name);
  const layer = icon.kind === "img" && LAYER_NUM.has(iconFileOf(name) ?? "");
  // 「>」那一類 1 層也寫 (遊戲就是這樣); 其他的 (異常 / 場地…) 只有疊了好幾層才寫
  const num = layer ? n || 1 : n && n > 1 ? n : undefined;
  return {
    key,
    name: n && n > 1 ? `${name}×${n}` : name,
    icon,
    ...(num ? { n: num } : {}),
    ...(title ? { title } : {}),
  };
}

function windowItem(w: EffectWindow, t: number, prefix = ""): StatusItem {
  const name = w.ex && !/^EX/.test(w.name) ? `EX ${w.name}` : w.name;
  return named(name, `${prefix}${w.key}|${String(w.value)}`, undefined, w.end === "open" ? undefined : `剩餘 ${clockLeft(w.to - t)}`);
}

function rankItems(ranks: Partial<Record<StatKey, number>> | undefined, prefix: string): StatusItem[] {
  if (!ranks) return [];
  return STAT_ORDER.filter((k) => ranks[k]).map((k) => ({
    key: `${prefix}rank:${k}`,
    name: `${STAT[k]} ${signed(ranks[k]!)}`,
    icon: { kind: "img", src: ICON(`stat_${k}${ranks[k]! < 0 ? "_down" : ""}`) },
    n: ranks[k]!,
    cap: 6,
  }));
}

/** 一隻 / 一對身上的狀態照遊戲的順序排 (12/14 使用者:「順序也要參考遊戲中的 應該是異常妨礙會再前面 然後是能力上升下降 然後是其他」):
 *  異常 / 妨害 → 能力升降 (含要害) → 屬性抵抗 → 其他; 同一類照原本的順序 (穩定排序) */
const ABN_NAME = /中毒|劇毒|灼傷|麻痺|睡眠|冰凍|混亂|畏縮|束縛/;
function gameRank(it: StatusItem): number {
  const src = it.icon.kind === "img" ? it.icon.src : "";
  if (/\/(abnormal|hindrance)_/.test(src) || (!src && ABN_NAME.test(it.name))) return 0;
  if (/\/stat_/.test(src)) return 1;
  if (/\/rebuff_/.test(src)) return 2;
  return 3;
}
export const gameOrder = (items: StatusItem[]): StatusItem[] =>
  items.map((it, i) => [gameRank(it), i, it] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, , it]) => it);

/** 屬性抵抗: key 是屬性繁中名 (sim 438e5887; carry.rebuffs 同一套); 萬一是 typeId 也認得 */
function rebuffItem(prefix: string, ty: string, v: number): StatusItem {
  const type = /^\d+$/.test(ty) ? (ALL_TYPES[Number(ty) - 1] ?? null) : ((Object.entries(TYPE_LABELS).find(([, l]) => l === ty)?.[0] ?? null) as SyncPairType | null);
  const label = type ? TYPE_LABELS[type] : ty;
  const id = idOfType(type) ?? rebuffId(ty); // 星晶不在 18 屬性裡
  return {
    key: `${prefix}rebuff:${ty}`,
    name: `${label}抵抗${v < 0 ? "↓" : "↑"}${Math.abs(v)}`,
    icon: id ? { kind: "img", src: ICON(`rebuff_${v < 0 ? "down" : "up"}_${String(id).padStart(2, "0")}`) } : { kind: "text", short: label.slice(0, 1) },
    n: v,
    cap: 3,
  };
}

/** 一個名字 → 一顆圖 (出招列表 / 開場狀態 / 敵方沒動…; 2026-12-12 使用者「麻毒燒睡凍 那些 都用icon 不要文字」) */
export const statusItem = (name: string, n?: number, title?: string): StatusItem => named(name, name, n, title);

/** 道館戰的開場狀態 (接力留下來的) → 一排圖: 屬性抵抗 / 能力 / 要害 / 異常·妨害·爆擊 —— 跟場上狀態同一套畫法 */
export function carryItems(c: GymCarry | null | undefined, prefix = ""): StatusItem[] {
  if (!c) return [];
  const out: StatusItem[] = [];
  for (const [ty, v] of Object.entries(c.rebuffs ?? {})) if (v) out.push(rebuffItem(prefix, ty, v));
  const { ct, ...ranks } = c.ranks ?? {};
  out.push(...rankItems(ranks, prefix));
  if (ct) out.push(critItem(`${prefix}crit`, ct));
  for (const st of c.statuses ?? []) out.push(named(CARRY_CRIT_NAME[st] ?? st, `${prefix}st:${st}`));
  return gameOrder(out);
}
const CARRY_CRIT_NAME: Record<string, string> = { 物理爆傷: "物理爆擊", 特殊爆傷: "特殊爆擊", 拍招爆傷: "拍招爆擊" };

/** 要害等級 (上升棕橘 / 下降藍, 最多 3) */
const critItem = (key: string, n: number): StatusItem => ({ key, name: `要害 ${signed(n)}`, icon: { kind: "img", src: ICON(n < 0 ? "stat_crit_down" : "stat_crit") }, n, cap: 3 });

function tagItems(tags: { name: string; left?: number; n?: number }[] | undefined, prefix: string, seen: Set<string>): StatusItem[] {
  return (tags ?? [])
    .filter((g) => !seen.has(g.name))
    .map((g) => named(g.name, `${prefix}tag:${g.name}`, g.n, g.left != null ? `剩餘 ${clockLeft(g.left)}` : undefined));
}

/** 我方 HP 照引擎的 result.allyHpAbs (true = state.allies[i].hp 是真的剩幾 %, 沒給 = 100; 12/14 sim: 目前只有每週特訓 cyc-* 帶)。
 *  mode: 道館戰以外 (激鬥訓練 / 傷害挑戰 = 傷害排名) 對手的 HP 沒有上限 → 畫 ∞。
 *  道館戰 / 傷害挑戰是簡化模型 (sim params.js allyHpModel): 被敵方打到 = 99、回血 = 100, 只拿來判斷「HP 全滿時」那種條件 ——
 *  那個 99 不是血量, 畫成「HP 99%」會被當成真的 (2026-12-11 使用者:「HP99%是什麼意思」) ——
 *  12/14 使用者「你至少把血量條亮出來然後記為100%」: 沒有真血量的模式一律畫滿、寫 100% (sim k5o9: 真血量要先補減傷 / 敵人打誰, 還沒排)
 *  at = 出招鍵接在第幾招後面 (0 = 開場): 對手 HP = 引擎給的那一刻剩多少 (foes[].hpLeft, 含持續傷害);
 *  舊引擎沒有這一欄 = 開場的 HP − 前面這幾招打掉的 (被毒打倒的會停在 1%) */
export function liveStateAt(
  result: EngineResult | null, avail: Avail | null, t: number | null, at: number, nFoes: number, nAllies: number, mode: AxisMode | null = null,
): LiveState | null {
  if (!result || t == null) return null;
  const realHp = result.allyHpAbs === true;
  const on = (w: EffectWindow) => w.from <= t && t < w.to;
  const ws = (result.windows ?? []).filter(on);
  const st = avail?.state ?? null;
  const field: StatusItem[] = [];
  const side: StatusItem[] = [];
  const seenField = new Set<string>();
  for (const w of ws) {
    if (w.lane !== "field" && w.lane !== "circle" && w.lane !== "ally") continue;
    const it = windowItem(w, t);
    if (seenField.has(it.key)) continue;
    seenField.add(it.key);
    seenField.add(it.name);
    seenField.add(w.name);
    (w.lane === "field" ? field : side).push(it);
  }
  // 我方全體共用的 (計量槽加速 / 減傷…): windows 已經有的 (同一個名字) 不重複
  side.push(...tagItems(st?.team, "team", seenField));
  const n = Math.max(nFoes, st?.foes.length ?? 0, 1);
  const foes: StatusItem[][] = Array.from({ length: n }, (_, f) => {
    const fs = st?.foes[f];
    // 名字跟 windows 是同一支函式出來的 (EX 版前面有「EX 」) —— windows 先畫, tags 裡同名的跳過
    const seen = new Set<string>();
    const out: StatusItem[] = [];
    for (const [ty, v] of Object.entries(fs?.rebuffs ?? {})) if (v) out.push(rebuffItem(`f${f}`, ty, v));
    out.push(...rankItems(fs?.ranks, `f${f}`));
    if (fs?.crit) out.push(critItem(`f${f}crit`, fs.crit));
    for (const w of ws) {
      if (w.lane !== "foe" || (w.foe ?? 0) !== f) continue;
      const it = windowItem(w, t, `f${f}`);
      seen.add(w.name);
      seen.add(it.name);
      out.push(it);
    }
    out.push(...tagItems(fs?.tags, `f${f}`, seen));
    return gameOrder(out);
  });
  const allies: StatusItem[][] = Array.from({ length: nAllies }, (_, k) => {
    const a = st?.allies[k];
    if (!a) return [];
    const out: StatusItem[] = rankItems(a.ranks, `a${k}`);
    if (a.crit) out.push(critItem(`a${k}crit`, a.crit));
    out.push(...tagItems(a.tags, `a${k}`, new Set()));
    return gameOrder(out);
  });
  // 對手 HP: 引擎給的那一刻剩多少 (沒有 = 開場的 − 前面這幾招打掉的); 傷害挑戰 = 無限 (只算上一招打掉多少)
  // 12/14 使用者「對手也要血量 如果是傷害戰這種就寫個無限大記號」; sim: 激鬥訓練 (數字 id) 也是傷害排名、對手沒有 HP 上限 → 一樣 ∞
  const g = result.gym;
  const hpMax = g?.hpMax ?? null;
  const inf = !g && (mode === "strong" || mode === "dc");
  const foeHp: FoeHp[] | null = hpMax || inf
    ? Array.from({ length: n }, (_, f) => {
        const start = inf ? Infinity : (hpMax![f] ?? 0);
        const full = inf ? Infinity : g?.hpFull?.[f] || start;
        // 每一招打這一隻的 中間 / 低 / 高 (引擎沒給 perLo / perHi 的 = 沒有亂數)
        const of = (r: (typeof result.rows)[number]) => {
          const m = r.per?.[f] ?? 0;
          return [m, r.perLo?.[f] ?? m, r.perHi?.[f] ?? m] as const;
        };
        const last = at > 0 ? result.rows[at - 1] : null;
        const [lm, la, lb] = last ? of(last) : [0, 0, 0];
        if (inf) return { pct: 1, fainted: false, left: Infinity, full: Infinity, hit: lm, prevPct: 1, hitLo: la, hitHi: lb, leftLo: Infinity, leftHi: Infinity, inf: true };
        let dealt = 0, dLo = 0, dHi = 0;
        for (const r of result.rows.slice(0, at)) {
          const [m, a, b] = of(r);
          dealt += m;
          dLo += a;
          dHi += b;
        }
        const exact = st?.foes[f]?.hpLeft;
        const left = exact ?? Math.max(0, start - dealt);
        // 打掉的不會超過打之前剩的
        const was = exact != null ? last?.avail?.state?.foes[f]?.hpLeft : undefined;
        const hit = last ? Math.min(lm, was ?? Math.max(0, start - dealt + lm)) : 0;
        const hitLo = last ? Math.min(la, was ?? Math.max(0, start - dLo + la)) : 0;
        const hitHi = last ? Math.min(lb, was ?? Math.max(0, start - dHi + lb)) : 0;
        // 剩多少的區間: 以剩的那個數字為中間, 兩頭照傷害亂數張開
        const mid = exact ?? start - dealt;
        return {
          pct: full > 0 ? left / full : 0, fainted: left <= 0, left, full, hit, prevPct: full > 0 ? (left + hit) / full : 0,
          hitLo, hitHi, leftLo: Math.max(0, mid - (dHi - dealt)), leftHi: Math.max(0, mid + (dealt - dLo)),
        };
      })
    : null;
  const allyHp = Array.from({ length: nAllies }, (_, k) => (realHp && st ? Math.max(0, Math.min(100, st.allies[k]?.hp ?? 100)) : 100));
  return { t, field, side, foes, foeHp, allies, allyHp, detailed: !!st };
}

/** 一顆狀態圖 (照遊戲): 圖 + 右下角的數字 (能力 / 抵抗 / 要害 / 「>」下次… 的層數) + EX 版的「EX」
 *  比例是對著遊戲截圖量的 (圖 : 數字 ≈ 2 : 1, 數字往右下凸出圖外一點點)
 *  尺寸 = CSS 變數 --s (所有東西都是 calc(var(--s) × 比例)): 給了 size 就用 size; 沒給 = 吃外層 StatusSlots 設的 (手機 / 桌機可以不一樣大) */
export function StatusBadge({ it, size, plain = false, zero = false }: { it: StatusItem; size?: number; /** 不畫數字 (旁邊已經寫了全名) */ plain?: boolean; /** 0 也畫 (「抽到幾階」的 0) */ zero?: boolean }) {
  const tip = it.title ? `${it.name} · ${it.title}` : it.name;
  return (
    <span
      title={tip}
      aria-label={it.name}
      className="relative inline-block size-(--s) shrink-0 align-middle"
      style={size ? ({ "--s": `${size}px` } as CSSProperties) : undefined}
    >
      {it.icon.kind === "img" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={it.icon.src} alt="" draggable={false} className="size-full select-none object-contain" />
      ) : (
        <span
          aria-hidden
          className="grid size-full place-items-center rounded-[28%] bg-slate-500 text-[max(8px,calc(var(--s)*0.55))] font-bold leading-none text-white dark:bg-slate-400 dark:text-slate-950"
        >
          {it.icon.short}
        </span>
      )}
      {it.icon.ex && <ExMark />}
      {!plain && it.n != null && (zero || it.n !== 0) && <Num n={it.n} cap={it.cap} />}
    </span>
  );
}

/** EX 版: 右上角藍紫斜體「EX」+ 白描邊 (遊戲的領域圖就是這樣標) */
function ExMark() {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute -top-[calc(var(--s)*0.22)] -right-[calc(var(--s)*0.24)] text-[max(7px,calc(var(--s)*0.34))] font-black italic leading-none text-[#5646e0] [paint-order:stroke_fill] [-webkit-text-stroke:max(2px,calc(var(--s)*0.14))_#fff]"
    >
      EX
    </span>
  );
}

/** 數字 (右下角): 白字 + 升橘 / 降藍描邊; 到頂 = 升金字 / 降青字
 *  「>」下次… 的層數原本照遊戲在右上方、深色描邊 —— 12/13 使用者:「狀態有些數字在右下有些在右上 統一一下」→ 全部右下、同一套 */
function Num({ n, cap }: { n: number; cap?: number }) {
  const v = Math.abs(n);
  const maxed = cap != null && v >= cap;
  const stroke = n < 0 ? "#2f55a4" : "#bb5d1b";
  const fill = maxed ? (n < 0 ? "#a5f0ff" : "#ffd53d") : "#fff";
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute -bottom-[calc(var(--s)*0.1)] -right-[calc(var(--s)*0.12)] text-[max(7px,calc(var(--s)*0.4))] font-black tabular-nums leading-none tracking-tighter [paint-order:stroke_fill]"
      style={{ color: fill, WebkitTextStroke: `max(2px, calc(var(--s) * 0.13)) ${stroke}` }}
    >
      {v}
    </span>
  );
}

/** 狀態圖: 照順序排, 一排放幾個看寬度 (auto-fill), 多的往下換行 —— 全部攤開 (2026-12-11 使用者:「不要用輪播的 就兩三行全部顯示出來」)
 *  格寬 = 1.3 × 圖 (桌機: 一排固定 4 個 (12/14 使用者「定好 一排就是四個狀態 icon」「敵人跟我們都一樣」), 4 欄固定寬、每一排上下對齊成直欄, 整組置中往內縮 —— 不硬貼兩邊 (「不用硬對齊兩邊 會看起來跟旁邊拍組的太近」), 行距 = 欄距 (12/15 使用者圈圖:「主要就是狀態 icon 希望間距視覺上都是一致的」; 原本行距 0.85 ×, 手機 0.42 ×); 12/14 使用者「狀態icon那些都可以再縮小一點 然後彼此間距大一點」「icon彼此的間距 也包含上下」; 右下的數字 0.4 × —— 「數字太大」): 數字凸出圖外的那一點剛好落在格子的空隙裡; 行距留給右下的數字與右上的「EX」
 *  size = 手機, sizeLg = 桌機 (lg 以上); reserve = 沒有狀態也留一排的高度 (高度不跟著每一招跳) */
export function StatusSlots({ items, size = 18, sizeLg, reserve = false, className }: { items: StatusItem[]; size?: number; sizeLg?: number | string; reserve?: boolean; className?: string }) {
  if (!items.length && !reserve) return null;
  return (
    <span
      className={cn(
        "grid min-h-(--s) grid-cols-[repeat(auto-fill,calc(var(--s)*1.3))] items-end gap-y-[calc(var(--s)*0.3)] [--s:var(--s-base)] lg:grid-cols-[repeat(4,var(--s))] lg:justify-center lg:gap-x-[calc(var(--s)*0.95)] lg:gap-y-[calc(var(--s)*0.95)] lg:[--s:var(--s-lg)]",
        className,
      )}
      style={{ "--s-base": `${size}px`, "--s-lg": typeof sizeLg === "string" ? sizeLg : `${sizeLg ?? size}px` } as CSSProperties}
    >
      {/* 新出現的那一顆彈一下 (key 沒變的不會重播) */}
      {items.map((it) => (
        <span key={it.key} data-fx-key={it.key} className="ax-pop flex">
          <StatusBadge it={it} />
        </span>
      ))}
    </span>
  );
}

/** 場地那一排 (天氣 / 場地 / 領域; 鬥陣 / 我方全體): 遊戲的圖 + 還剩多久 —— 名字在 title (2026-12-12 使用者:「都用icon 不要文字」)
 *  iconsOnly = 連時間都不寫 (手機出招鍵上面那一條, 跟遊戲畫面一樣只有圖) */
export function FieldPills({ items, className, iconsOnly = false }: { items: StatusItem[]; className?: string; iconsOnly?: boolean }) {
  if (!items.length) return null;
  return (
    <span className={cn("flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5", iconsOnly && "flex-nowrap gap-x-1.5", className)}>
      {items.map((it) => (
        <span key={it.key} data-fx-key={it.key} title={it.title ? `${it.name} · ${it.title}` : it.name} className="ax-pop inline-flex shrink-0 items-center gap-1 text-[11px] leading-none tabular-nums text-(--ax-sub)">
          <StatusBadge it={it} size={iconsOnly ? 20 : 18} />
          {!iconsOnly && it.title && <span>{it.title.replace(/^剩餘 /, "")}</span>}
        </span>
      ))}
    </span>
  );
}

// 照遊戲: 綠 / 黃 / 紅 (稍微壓低彩度, 跟紙色的底放在一起不刺眼)
const hpColor = (pct: number) => (pct > 0.5 ? "bg-[oklch(0.72_0.17_142)]" : pct > 0.2 ? "bg-[oklch(0.8_0.15_85)]" : "bg-[oklch(0.64_0.2_22)]");

/** 手機對手狀態圖的大小; 一排放不下就縮一階 (FoeRow 的 dense) */
const FOE_S = 17;
const FOE_S_DENSE = 14;

/** 對手 (遊戲: 對手頭上 = HP 條 + 底下一排狀態圖)
 *  2026-12-11 使用者:「對面如果有三隻 那個狀態顯示要清楚 然後血量變化也想要清楚」:
 *    HP 條加粗, 上一招打掉的那一段留成淡紅色 (= 遊戲裡扣血那一下); 倒下的不畫狀態
 *    條底下的「−X萬」12/15 拿掉 (使用者:「有點看不太懂 反正右邊有傷害了」—— 出招列表每一列就有傷害), 打掉多少放條的 title; 道館戰 (有真 HP) 桌機照舊寫剩多少 */
export function FoeRow({ live, foes, aim = null, onAim, className }: {
  live: LiveState | null; foes: { pos: string; name: string; face?: FoeFaceIds | null }[];
  /** 目標 (照遊戲: 點一隻 = 之後的單體招式打牠; null = 不給選 —— 只有一隻 / 唯讀) */
  aim?: number | null; onAim?: (f: number) => void; className?: string;
}) {
  const three = foes.length === 3;
  // 遊戲畫面的位置 左 / 中 / 右 (foe 編號是 中 / 右 / 左)
  const order = three ? [2, 0, 1] : foes.map((_, i) => i);
  // 手機: 有一隻的狀態一排放不下 (會換行) = 三隻的圖一起縮一階 (17 → 14px; 12/13 gym: ea061b12 每隻 7-9 個 = 三排, 出招列表被擠到 4px)
  //   一排放幾個照「那一欄實際多寬」算 (手機寬度不同), 一律用原本的大小算 —— 縮了之後不會又放大回去來回跳
  const maxN = Math.max(0, ...order.map((f) => (live?.foeHp?.[f]?.fainted ? 0 : (live?.foes[f]?.length ?? 0))));
  const ref = useRef<HTMLDivElement>(null);
  const [dense, setDense] = useState(false);
  useEffect(() => {
    const root = ref.current;
    if (!root || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const w = root.querySelector<HTMLElement>("[data-foe-slots]")?.clientWidth ?? 0; // 桌機那一份是 display:none = 0
      setDense(w > 0 && maxN > Math.floor(w / (FOE_S * 1.3)));
    });
    ro.observe(root);
    return () => ro.disconnect();
  }, [maxN]);
  return (
    <div ref={ref} data-fx-arena className={cn("shrink-0 border-b border-(--ax-line) px-3 py-1.5 lg:border-b-0 lg:px-5 lg:pb-5 lg:pt-4", className)}>
      {/* 左上角 (桌機): 天氣 / 場地 / 領域 | 我方全體 (鬥陣…) 一橫排, 中間一條細線 —— 12/14 使用者「鬥陣不然跟場地領域那些放一起好了」→「上面那個放一橫排就好」; 手機併進出招鍵上面那一條 */}
      {live && live.field.length + live.side.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 max-lg:hidden">
          {live.field.length > 0 && <FieldPills items={live.field} />}
          {live.field.length > 0 && live.side.length > 0 && <span aria-hidden className="h-4 w-px bg-(--ax-line)" />}
          {live.side.length > 0 && <FieldPills items={live.side} />}
        </div>
      )}
      {/* 手機: 一隻一列 = 名字 | 狀態圖 (同一行, 多了往下換) | 短 HP 條 + % —— 2026-12-12 改: 原本狀態圖另起一行, 三隻就吃掉出招列表一半的高度;
          桌機: 三隻並排 (照遊戲的位置), 每一隻底下寫剩多少 */}
      {/* 桌機一律三欄、每一隻照位置擺 (左 中 右 = foe 2 / 0 / 1); 只有一隻 = 中間那 1/3 (12/14 使用者「對手只有一個人的時候也是佔1/3 不要佔滿」) */}
      <div className="grid gap-y-1 lg:grid-cols-3 lg:gap-x-6 lg:gap-y-3">
        {order.map((f) => {
          const hp = live?.foeHp?.[f] ?? null;
          const items = hp?.fainted ? [] : (live?.foes[f] ?? []);
          const name = foes[f]?.name ?? "";
          const dim = hp?.fainted && !hp.hit;
          // 選目標: 倒下的不給點; 瞄準的那隻 = 淡底 + 準星 (遊戲裡是目標頭上一個準星)
          const pickable = aim != null && !!onAim && !hp?.fainted;
          const aimed = aim === f && !hp?.fainted;
          const pickTitle = pickable ? (aimed ? `目標：${name}` : name) : undefined;
          return (
            <div
              key={f}
              className={cn(
                "relative min-w-0 rounded-lg transition-colors duration-150",
                f === 2 ? "lg:col-start-1" : f === 0 ? "lg:col-start-2" : "lg:col-start-3",
                aim != null && "-mx-1.5 px-1.5 lg:-mx-2 lg:px-2 lg:pt-1.5 lg:pb-3",
                pickable && "cursor-pointer outline-none hover:bg-(--ax-fill) focus-visible:ring-2 focus-visible:ring-foreground/30",
                aimed && "bg-(--ax-fill-2) hover:bg-(--ax-fill-2)",
              )}
              {...(pickable
                ? {
                    role: "button",
                    tabIndex: 0,
                    "aria-pressed": aimed,
                    title: pickTitle,
                    onClick: () => onAim!(f),
                    onKeyDown: (e: KeyboardEvent) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onAim!(f)),
                  }
                : {})}
            >
              {/* 手機 */}
              <div data-fx-foe={f} className={cn("flex min-h-6 items-center gap-2 leading-none lg:hidden", dim && "opacity-45")}>
                <span className={cn("flex shrink-0 items-center gap-1 text-xs font-semibold", aim != null ? "w-[6rem]" : "w-[5rem]")} title={pickTitle ?? name}>
                  {aim != null && <AimMark on={aimed} />}
                  <span className="truncate">{name}</span>
                </span>
                <span data-foe-slots className="min-w-0 flex-1">
                  <StatusSlots items={items} size={dense ? FOE_S_DENSE : FOE_S} className="py-0.5" />
                </span>
                {hp && (
                  <span data-fx-hit={f} className="flex w-[4.5rem] shrink-0 items-center" title={hp.hit > 0 ? `上一招傷害 ${wanRange(hp.hitLo, hp.hitHi)}` : undefined}>
                    <HpBar hp={hp} className="h-3.5 min-w-0 flex-1" />
                  </span>
                )}
              </div>
              {/* 桌機 */}
              <div data-fx-foe={f} className={cn("max-lg:hidden", dim && "opacity-45")}>
                {/* HP 在頭上, % / ∞ 寫在條的正中間 (12/14 使用者「敵人的血量放頭上 %數跟無限符號放血量中間」) */}
                {hp && (
                  <>
                    <span className="block" title={hp.hit > 0 ? `上一招傷害 ${wanRange(hp.hitLo, hp.hitHi)}` : undefined}>
                      <HpBar hp={hp} className="h-4" />
                    </span>
                    {!hp.fainted && !hp.inf && (
                      <span className="mt-1 block whitespace-nowrap text-[11px] leading-none tabular-nums text-(--ax-sub)">剩 {wanRange(hp.leftLo, hp.leftHi)}</span>
                    )}
                  </>
                )}
                <div className="mt-1.5 flex items-center gap-2.5 leading-tight">
                  {aim != null && <AimMark on={aimed} />}
                  {foes[f]?.face && <FoeFace face={foes[f]!.face!} />}
                  <span className="line-clamp-2 min-w-0 text-[13px] font-semibold leading-snug" title={pickTitle ?? name}>
                    {name}
                  </span>
                </div>
              </div>
              {/* 桌機: 倒下的不畫狀態也不留位置; 活著的留一排 (高度不跟著每一招跳) */}
              {!hp?.fainted && <StatusSlots items={items} size={18} sizeLg="clamp(14px, 1.9dvh, 18px)" reserve className="mt-[calc(var(--s)*0.95)] max-lg:hidden" />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** 對手的臉 = 訓練家立繪 + 右下角一圈寶可夢 (跟左上角頭目那一顆同一個長相; 12/14 使用者:「敵人也給個臉+寶可夢的組合」)
 *  NPC 沒有立繪 = 只畫寶可夢; 寶可夢的圖載不到就藏 (不留破圖) */
export type FoeFaceIds = { trainer: string | null; monster: string | null };
function FoeFace({ face }: { face: FoeFaceIds }) {
  const [tOk, setTOk] = useState(true);
  const [mOk, setMOk] = useState(true);
  const t = face.trainer && tOk ? `/reference/trainer/${face.trainer}_128.webp` : null;
  const m = face.monster && mOk ? `/reference/pokemon/${face.monster}_128.webp` : null;
  if (!t && !m) return null;
  return (
    <span aria-hidden className="relative size-10 shrink-0">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={(t ?? m)!} alt="" draggable={false} onError={() => (t ? setTOk(false) : setMOk(false))} className={cn("size-full rounded-xl bg-(--ax-fill-2)", t ? "object-cover object-top" : "object-contain")} />
      {t && m && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={m} alt="" draggable={false} onError={() => setMOk(false)} className="absolute -bottom-1 -right-1 size-6 rounded-full bg-background object-contain ring-2 ring-background" />
      )}
    </span>
  );
}

/** 準星: 瞄準的那隻 = 磚紅實心, 其他 = 淡淡的空心 (點得到的提示) */
function AimMark({ on, className }: { on: boolean; className?: string }) {
  return (
    <Crosshair
      aria-hidden
      strokeWidth={on ? 2.6 : 2}
      className={cn("size-3.5 shrink-0 transition-[color,opacity,scale] duration-150", on ? "text-(--ax-foe)" : "text-(--ax-faint) opacity-60", on && "ax-pop", className)}
    />
  );
}

const hpText = (hp: FoeHp) => (hp.inf ? "∞" : hp.fainted ? "倒下" : `${hpLeftShown(hp.left, hp.full)}%`);

/** 對手的 HP 條: 上一招打掉的那一段 (淡紅) 在底下, 現在的血量蓋在上面 —— 遊戲裡扣血那一下的樣子 */
function HpBar({ hp, className }: { hp: FoeHp; className?: string }) {
  return (
    <HpMeter
      pct={hp.pct}
      prevPct={hp.hit > 0 ? hp.prevPct : undefined}
      text={hpText(hp)}
      inf={hp.inf}
      faint={hp.fainted}
      className={className}
      title={hp.inf ? "HP 無限" : `剩 ${Math.round(hp.left).toLocaleString("en-US")} / ${Math.round(hp.full).toLocaleString("en-US")}`}
    />
  );
}

/** HP 條 + 數字 (% / ∞ / 倒下) 寫在條的正中間 —— 12/14 使用者「%數跟無限符號放血量中間」; 對手與我方同一條 */
function HpMeter({ pct, prevPct, text, inf, faint, className, title }: {
  pct: number; prevPct?: number; text: string; inf?: boolean; faint?: boolean; className?: string; title?: string;
}) {
  return (
    <span className={cn("relative grid place-items-center overflow-hidden rounded-full bg-(--ax-fill-2)", className)} title={title}>
      {prevPct != null && <span className="absolute inset-y-0 left-0 bg-(--ax-foe) opacity-25" style={{ width: `${Math.min(100, prevPct * 100)}%` }} />}
      <span
        className={cn("absolute inset-y-0 left-0 transition-[width] duration-500 ease-(--ax-ease) motion-reduce:transition-none", hpColor(pct))}
        style={{ width: `${Math.max(0, Math.min(100, pct * 100))}%` }}
      />
      <span className={cn("ax-hp-num relative font-bold tabular-nums leading-none", inf ? "text-[13px] lg:text-[15px]" : "text-[10px] lg:text-[11px]", faint && "opacity-75")}>{text}</span>
    </span>
  );
}

/** 出招鍵那一對頭像底下的狀態 (遊戲: 我方 HP 條上面那一排); HP 在那一對的上面 (AllyHp) */
export function AllyStatus({ live, k }: { live: LiveState | null; k: number }) {
  return <StatusSlots items={live?.allies[k] ?? []} size={17} sizeLg="clamp(14px, 1.9dvh, 18px)" reserve className="pl-0.5 lg:px-0.5" />;
}

/** 我方 HP = 那一對的上面一條 + %, 照遊戲 (12/14 使用者「血量移動到拍組上方加個%數」)
 *  引擎說是真血量 (result.allyHpAbs) 才照引擎; 其他模式一律 100% (99 是「被打過」的記號, 不是血量; 見 liveStateAt) */
export function AllyHp({ live, k }: { live: LiveState | null; k: number }) {
  const hp = live?.allyHp?.[k];
  if (hp == null) return null;
  return (
    <HpMeter pct={hp / 100} text={hp <= 0 ? "倒下" : `${hpPctShown(hp)}%`} faint={hp <= 0} className="mx-0.5 h-3.5 lg:h-4" title={`HP ${hpPctShown(hp)}%`} />
  );
}
