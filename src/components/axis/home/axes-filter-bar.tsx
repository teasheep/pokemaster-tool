"use client";

// 排軸工具首頁的篩選列 (mango 2026-12-13; 使用者:「排軸工具進去的地方要做篩選」) —— 純邏輯在 filter.ts
//   照 pomatools 的清單 (版本活動日程: 種類一排單選 + 搜尋框), 長相用排軸頁既有的零件 (components/axis/ui.ts, filters.tsx):
//   1. 種類 = 分段 (全部 / 道館戰 / 傷害挑戰 / 激鬥訓練) + 搜尋 (拍組名字 · 標題 · 誰的)
//   2. 弱點屬性 = 挑拍組那一排 (圖 + 幾份, 0 的淡掉)
//   3. 選了種類才有: 期別 (只有一期就不畫) → 第幾關, 都是 chip + 幾份
//   手機: 分段整條、搜尋整條, 屬性 / 期別 / 關各一排橫捲 (撐到螢幕邊, PageShell 手機留白 px-3; 網址帶進來選好的那一顆捲進畫面)
import { useEffect, useRef } from "react";
import { X } from "lucide-react";

import { cn } from "@/lib/utils";

import { scrollPressedIntoView, SearchBox, TypeCountRow } from "../filters";
import { chip, segItem, segTrack } from "../ui";
import { EMPTY_AXES_FILTER, hasAxesFilter, type AxesFacets, type AxesFilter } from "./filter";
import { MODE_LABEL, PICK_MODES, type PickMode } from "./stage-text";

const count = (on: boolean) => cn("text-[11px] tabular-nums", on ? "opacity-70" : "text-(--ax-sub)");
/** 期別 / 關 / 清除: 排軸頁的 chip; 觸控 44px 時字跟著放大 (跟站上 PairFilterBar 的 chip 一樣), 不然是一顆胖膠囊裝小字 */
const filterChip = (on: boolean, dim = false) => cn(chip(on), "shrink-0 pointer-coarse:h-11 pointer-coarse:px-3 pointer-coarse:text-sm", dim && "opacity-35");

export function AxesFilterBar({
  filter,
  onChange,
  facets,
  className,
}: {
  filter: AxesFilter;
  onChange: (f: AxesFilter) => void;
  facets: AxesFacets;
  className?: string;
}) {
  const set = (patch: Partial<AxesFilter>) => onChange({ ...filter, ...patch });
  const modes: (PickMode | null)[] = [null, ...PICK_MODES];

  return (
    <div className={cn("space-y-2", className)}>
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
                // 期別 / 第幾關跟著種類走: 換種類就清掉
                onClick={() => set({ mode: m, period: null, stage: null })}
                // 手機照字的長短分寬度 (四個一樣寬的話「傷害挑戰 12」在 360 寬擠不下)
                className={cn(segItem(on), "whitespace-nowrap max-sm:flex-auto max-sm:px-1.5 sm:flex-none sm:px-3")}
              >
                {m ? MODE_LABEL[m] : "全部"}
                <span className={count(on)}>{facets.modes[m ?? "all"]}</span>
              </button>
            );
          })}
        </div>
        <SearchBox value={filter.q} onChange={(q) => set({ q })} placeholder="拍組、標題" className="min-w-0 flex-1 sm:max-w-72" />
        {hasAxesFilter(filter) && (
          <button type="button" onClick={() => onChange(EMPTY_AXES_FILTER)} className={cn(filterChip(false), "pl-2 pointer-coarse:pl-2.5")}>
            <X className="size-3.5" />
            清除
          </button>
        )}
      </div>

      <TypeCountRow
        value={filter.type ?? "all"}
        // 再點一次已選的那一個 = 回到全部
        onChange={(t) => set({ type: t === "all" || t === filter.type ? null : t })}
        counts={facets.types}
        unit="份"
        className="-mx-3 px-3 sm:mx-0 sm:px-0"
      />

      {filter.mode && facets.periods.length > 1 && (
        <ChipRow label="期別" active={filter.period}>
          {facets.periods.map((p) => {
            const on = filter.period === p.key;
            return (
              <button key={p.key} type="button" aria-pressed={on} onClick={() => set({ period: on ? null : p.key, stage: null })} className={filterChip(on, !on && !p.n)}>
                {p.label}
                <span className={count(on)}>{p.n}</span>
              </button>
            );
          })}
        </ChipRow>
      )}

      {filter.mode && facets.stages.length > 0 && (
        <ChipRow label="第幾關" active={filter.stage}>
          {facets.stages.map((s) => {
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
    </div>
  );
}

/** 一排 chip: 手機橫捲 (撐到螢幕邊), 桌機換行; 選好的那一顆一律捲進畫面 (網址帶進來的可能在右邊看不到的地方) */
function ChipRow({ label, active, children }: { label: string; active: string | number | null; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => scrollPressedIntoView(ref.current), [active]);
  return (
    <div ref={ref} role="group" aria-label={label} className="scroll-fade-x relative -mx-3 flex gap-1 overflow-x-auto px-3 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
      {children}
    </div>
  );
}
