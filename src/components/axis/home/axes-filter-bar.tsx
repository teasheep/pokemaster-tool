"use client";

// 排軸工具首頁的篩選列 (mango 2026-12-13; 使用者:「排軸工具進去的地方要做篩選」) —— 純邏輯在 filter.ts
//   照 pomatools 的清單 (版本活動日程: 種類一排單選 + 搜尋框), 長相用排軸頁既有的零件 (components/axis/ui.ts, filters.tsx):
//   12/23 使用者:「排軸首頁還是太亂了」→ 外面只留一行: 種類分段 + 搜尋 + 「篩選」鈕; 下面 2-5 收進面板 (按了才展開, 網址 fp=1), 收著時選了的列成一排可以拿掉的 chip。排序搬到清單上面那一條
//   1. 種類 = 分段 (全部 / 道館戰 / 傷害挑戰 / 激鬥訓練) + 搜尋 (拍組名字 · 標題 · 誰的 · 關卡 · 屬性)
//   2. 弱點屬性 = 挑拍組那一排 (圖 + 幾份, 0 的淡掉)
//   3. 拍組 = 「只看我持有的」+ 一排卡面 (這幾份軸裡有誰, 底下幾份; 點了 = 隊伍裡要有牠, 最多三對) —— 12/14 使用者「做更多類型的篩選」
//   4. 選了種類才有: 期別 (只有一期就不畫) → 第幾關 → 道館戰的輪 → 券, 都是 chip + 幾份
//   5. 傷害 = 物理 / 特殊 / 混合 (12/19 使用者:「讓物理特殊也變成可以篩選的狀態」; 還沒有明細的軸不算進任何一類, 三類都是 0 就不畫); 選了物理 / 特殊, 排序的「分數」換成那一類的傷害
//   手機: 分段整條、搜尋整條, 其他各一排橫捲 (撐到螢幕邊, PageShell 手機留白 px-3; 網址帶進來選好的那一顆捲進畫面)
import { useEffect, useRef } from "react";
import { SlidersHorizontal, X } from "lucide-react";

import { TYPE_LABELS } from "@/data/sync-pairs";
import { Collapse, Glide } from "@/components/motion";
import { pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";

import { AxisDialog } from "../dialog";
import { PairFace, useMedia } from "../face";
import { scrollPressedIntoView, SearchBox, TypeCountRow } from "../filters";
import { chip, segGlide, segItem, segTrack } from "../ui";
import { DAMAGE_CLASS_LABELS, DAMAGE_CLASSES } from "@/lib/axis/damage-split";

import { DamageClassIcon } from "./damage-class-icon";
import { EMPTY_AXES_FILTER, MAX_FILTER_PAIRS, panelCount, type AxesFacets, type AxesFilter } from "./filter";
import { MODE_LABEL, PICK_MODES, type PickMode } from "./stage-text";

const count = (on: boolean) => cn("text-[11px] tabular-nums", on ? "opacity-70" : "text-(--ax-sub)");
/** 期別 / 關 / 清除: 排軸頁的 chip; 觸控 44px 時字跟著放大 (跟站上 PairFilterBar 的 chip 一樣), 不然是一顆胖膠囊裝小字 */
const filterChip = (on: boolean, dim = false) => cn(chip(on), "shrink-0 pointer-coarse:h-11 pointer-coarse:px-3 pointer-coarse:text-sm", dim && "opacity-35");

export function AxesFilterBar({
  filter,
  onChange,
  facets,
  total,
  byId,
  panel,
  onPanel,
}: {
  filter: AxesFilter;
  onChange: (f: AxesFilter) => void;
  facets: AxesFacets;
  /** 現在這一份清單篩完剩幾份 */
  total: number;
  /** 拍組那一排的卡面 (首頁那一份圖鑑子集) */
  byId: ReadonlyMap<string, ClientPairRecord>;
  /** 篩選面板開著 */
  panel: boolean;
  onPanel: (open: boolean) => void;
}) {
  const set = (patch: Partial<AxesFilter>) => onChange({ ...filter, ...patch });
  const modes: (PickMode | null)[] = [null, ...PICK_MODES];
  const togglePair = (id: string) => {
    const on = filter.pairs.includes(id);
    if (!on && filter.pairs.length >= MAX_FILTER_PAIRS) return;
    set({ pairs: on ? filter.pairs.filter((x) => x !== id) : [...filter.pairs, id] });
  };
  const picked = panelCount(filter);
  const nameOf = (id: string) => {
    const rec = byId.get(id);
    return rec ? pairName(rec) : id;
  };
  const labelOf = (xs: readonly { key: string | number; label: string }[], k: string | number) => xs.find((x) => x.key === k)?.label ?? String(k);
  // 收著時: 選了什麼 (點了 = 拿掉)
  const active: { key: string; label: string; off: Partial<AxesFilter> }[] = [
    ...(filter.type ? [{ key: "type", label: TYPE_LABELS[filter.type], off: { type: null } }] : []),
    ...(filter.dmg ? [{ key: "dmg", label: DAMAGE_CLASS_LABELS[filter.dmg], off: { dmg: null } }] : []),
    ...(filter.own ? [{ key: "own", label: "僅顯示已持有", off: { own: false } }] : []),
    ...filter.pairs.map((id) => ({ key: id, label: nameOf(id), off: { pairs: filter.pairs.filter((x) => x !== id) } })),
    ...(filter.mode && filter.period ? [{ key: "period", label: labelOf(facets.periods, filter.period), off: { period: null, stage: null, round: null, tix: null } }] : []),
    ...(filter.mode && filter.stage != null ? [{ key: "stage", label: labelOf(facets.stages, filter.stage), off: { stage: null } }] : []),
    ...(filter.round != null ? [{ key: "round", label: labelOf(facets.rounds, filter.round), off: { round: null, tix: null } }] : []),
    ...(filter.tix != null ? [{ key: "tix", label: `${filter.tix} 張`, off: { tix: null } }] : []),
  ];
  const full = filter.pairs.length >= MAX_FILTER_PAIRS;

  const narrow = useMedia("(max-width: 639.98px)");
  const canClear = picked > 0 || !!filter.q.trim();
  // 清除不動排序
  const clear = () => onChange({ ...EMPTY_AXES_FILTER, sort: filter.sort });

  const fields = (
    <>

      <TypeCountRow
        value={filter.type ?? "all"}
        // 再點一次已選的那一個 = 回到全部
        onChange={(t) => set({ type: t === "all" || t === filter.type ? null : t })}
        counts={facets.types}
        unit="份"
        hideEmpty
        className="-mx-3 px-3 sm:mx-0 sm:px-0"
      />

      {(filter.dmg || DAMAGE_CLASSES.some((k) => facets.dmg[k] > 0)) && (
        <ChipRow label="傷害" active={filter.dmg}>
          {DAMAGE_CLASSES.filter((k) => facets.dmg[k] > 0 || filter.dmg === k).map((k) => {
            const on = filter.dmg === k;
            return (
              <button key={k} type="button" aria-pressed={on} onClick={() => set({ dmg: on ? null : k })} className={cn(filterChip(on, !on && !facets.dmg[k]), "gap-1.5")}>
                <DamageClassIcon cls={k} className="[&>img]:size-4" />
                {DAMAGE_CLASS_LABELS[k]}
                <span className={count(on)}>{facets.dmg[k]}</span>
              </button>
            );
          })}
        </ChipRow>
      )}

      {(facets.pairs.length > 0 || facets.own != null) && (
        <ChipRow label="拍組" active={filter.pairs.join(",") + (filter.own ? "+own" : "")} scroll>
          {facets.own != null && (
            <button type="button" aria-pressed={filter.own} onClick={() => set({ own: !filter.own })} className={cn(filterChip(filter.own, !filter.own && !facets.own), "self-center")}>
              僅顯示已持有
              <span className={count(filter.own)}>{facets.own}</span>
            </button>
          )}
          {facets.pairs.map((p) => {
            const on = filter.pairs.includes(p.pairId);
            const rec = byId.get(p.pairId);
            const name = rec ? pairName(rec) : p.pairId;
            return (
              <button
                key={p.pairId}
                type="button"
                aria-pressed={on}
                aria-label={name}
                title={`${name} · ${p.n} 份`}
                onClick={() => togglePair(p.pairId)}
                disabled={!on && full}
                className={cn(
                  "flex shrink-0 flex-col items-center gap-0.5 rounded-xl p-1 transition-[background-color,opacity] duration-150 disabled:opacity-35",
                  on ? "bg-foreground/10 ring-2 ring-foreground" : "hover:bg-(--ax-fill-2)",
                )}
              >
                <PairFace rec={rec} className="size-10 pointer-coarse:size-12" />
                <span className={cn("text-[11px] leading-none tabular-nums", on ? "font-medium" : "text-(--ax-sub)")}>{p.n}</span>
              </button>
            );
          })}
        </ChipRow>
      )}

      {filter.mode && facets.periods.length > 1 && (
        <ChipRow label="期別" active={filter.period}>
          {facets.periods.filter((p) => p.n > 0 || filter.period === p.key).map((p) => {
            const on = filter.period === p.key;
            return (
              <button key={p.key} type="button" aria-pressed={on} onClick={() => set({ period: on ? null : p.key, stage: null, round: null, tix: null })} className={filterChip(on, !on && !p.n)}>
                {p.label}
                <span className={count(on)}>{p.n}</span>
              </button>
            );
          })}
        </ChipRow>
      )}

      {filter.mode && facets.stages.length > 0 && (
        <ChipRow label="關卡" active={filter.stage}>
          {facets.stages.filter((s) => s.n > 0 || filter.stage === s.key).map((s) => {
            const on = filter.stage === s.key;
            return (
              <button key={s.key} type="button" aria-pressed={on} onClick={() => set({ stage: on ? null : s.key })} className={filterChip(on, !on && !s.n)}>
                {s.label}
                <span className={count(on)}>{s.n}</span>
              </button>
            );
          })}
        </ChipRow>
      )}

      {filter.mode === "gvg" && facets.rounds.length > 1 && (
        <ChipRow label="輪" active={filter.round}>
          {facets.rounds.filter((r) => r.n > 0 || filter.round === r.key).map((r) => {
            const on = filter.round === r.key;
            return (
              <button key={r.key} type="button" aria-pressed={on} onClick={() => set({ round: on ? null : r.key, tix: on || r.key <= 3 ? null : filter.tix })} className={filterChip(on, !on && !r.n)}>
                {r.label}
                <span className={count(on)}>{r.n}</span>
              </button>
            );
          })}
        </ChipRow>
      )}

      {filter.mode === "gvg" && facets.tix.length > 1 && (filter.round == null || filter.round > 3) && (
        <ChipRow label="券" active={filter.tix}>
          {facets.tix.filter((t) => t.n > 0 || filter.tix === t.key).map((t) => {
            const on = filter.tix === t.key;
            return (
              <button key={t.key} type="button" aria-pressed={on} onClick={() => set({ tix: on ? null : t.key })} className={filterChip(on, !on && !t.n)}>
                {t.label}
                <span className={count(on)}>{t.n}</span>
              </button>
            );
          })}
        </ChipRow>
      )}
    </>
  );

  return (
    <div className="mb-2 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label="種類" className={cn(segTrack, "max-sm:w-full")}>
          {modes.map((m) => {
            const on = filter.mode === m;
            return (
              <button
                key={m ?? "all"}
                type="button"
                role="radio"
                aria-checked={on}
                // 期別 / 第幾關 / 輪 / 券跟著種類走: 換種類就清掉
                onClick={() => set({ mode: m, period: null, stage: null, round: null, tix: null })}
                // 手機照字的長短分寬度 (四個一樣寬的話「傷害挑戰 12」在 360 寬擠不下); 留白只設下限, 有空位會自己長回來; 380 以下字小一號 (12/25: 數字到三位數, 最右邊那格超出灰底)
                className={cn(segItem(on), "whitespace-nowrap max-sm:flex-auto max-sm:gap-0.5 max-sm:px-1 max-[380px]:text-[13px] max-[340px]:text-xs sm:flex-none sm:px-3")}
              >
                {m ? MODE_LABEL[m] : "全部"}
                <span className={count(on)}>{facets.modes[m ?? "all"]}</span>
              </button>
            );
          })}
          <Glide className={segGlide} />
        </div>
        <SearchBox value={filter.q} onChange={(q) => set({ q })} placeholder="拍組、標題、作者、影片連結" className="min-w-0 flex-1 sm:max-w-72" />
        <button
          type="button"
          aria-expanded={panel}
          aria-controls="axes-filter-panel"
          onClick={() => onPanel(!panel)}
          className={cn(
            "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm transition-colors duration-150 pointer-coarse:h-11",
            panel ? "bg-foreground text-background" : "bg-(--ax-fill-2) hover:bg-(--ax-fill-3)",
          )}
        >
          <SlidersHorizontal className="size-4" />
          篩選
          {picked > 0 && <span className="text-xs font-semibold tabular-nums">{picked}</span>}
        </button>
        {canClear && <button type="button" onClick={clear} className={cn(filterChip(false), "max-sm:hidden")}>清除</button>}
      </div>

      {!panel && active.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          {active.map((a) => (
            <button key={a.key} type="button" aria-label={`移除 ${a.label}`} onClick={() => set(a.off)} className={cn(filterChip(true), "t-chip max-w-full")}>
              <span className="truncate">{a.label}</span>
              <X className="size-3.5 shrink-0" />
            </button>
          ))}
          <button type="button" onClick={clear} className={cn(filterChip(false), "sm:hidden")}>清除</button>
        </div>
      )}

      {/* 手機 = 底部抽屜 (攤在頁面上會佔滿一個螢幕, 看不到清單) */}
      {narrow ? (
        <AxisDialog
          open={panel}
          onOpenChange={onPanel}
          title="篩選"
          foot={
            <div className="flex gap-2">
              <button type="button" disabled={!canClear} onClick={clear} className="h-11 rounded-full bg-(--ax-fill-2) px-5 text-sm disabled:opacity-35">清除</button>
              <button type="button" onClick={() => onPanel(false)} className="h-11 flex-1 rounded-full bg-foreground text-sm font-medium text-background">
                顯示 {total} 份
              </button>
            </div>
          }
        >
          <div className="space-y-4">{fields}</div>
        </AxisDialog>
      ) : (
        // 上面那一列的間距 (space-y-2) 收著時由 -mt-2 抵掉, 收合到底才不會再跳一下
        <Collapse open={panel} className="-mt-2">
          <div id="axes-filter-panel" className="mt-2 space-y-3 rounded-xl bg-(--ax-fill) px-3 py-3">{fields}</div>
        </Collapse>
      )}
    </div>
  );
}

/** 一排 chip: 手機橫捲 (撐到螢幕邊), 桌機換行 (scroll = 桌機也橫捲: 拍組卡面一多會長好幾排);
 *  選好的那一顆一律捲進畫面 (網址帶進來的可能在右邊看不到的地方) */
function ChipRow({ label, active, scroll = false, children }: { label: string; active: string | number | null; scroll?: boolean; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => scrollPressedIntoView(ref.current), [active]);
  return (
    <div
      ref={ref}
      role="group"
      aria-label={label}
      className={cn("scroll-fade-x relative -mx-3 flex gap-1 overflow-x-auto px-3", scroll ? "items-end py-0.5 sm:mx-0 sm:px-0.5" : "sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0")}
    >
      {children}
    </div>
  );
}
