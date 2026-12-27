"use client";

// 排軸工具的篩選零件 (mango 2026-12-13): 挑拍組 (team/pick-pair.tsx) 的「屬性那一排」與搜尋框, 同一份長相抽出來
//   首頁的軸清單 (home/axes-filter-bar.tsx) 用它; 不要再各刻一份 (12/12 使用者:「不要亂長」)
import { useEffect, useRef } from "react";
import { Search, X } from "lucide-react";

import { ALL_TYPES, TYPE_LABELS, typeIconUrl } from "@/data/sync-pairs";
import type { SyncPairType } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

/** 橫捲的那一排 (要是 position: relative —— 按鈕的 offsetLeft 才是照它算) 裡, 選好的那一顆露出來 (被邊緣切到也算):
 *  只捲剛好夠的距離 (點了右邊緣那一顆不會整排跳走), 只動那一排自己, 不動整頁 */
export function scrollPressedIntoView(row: HTMLElement | null) {
  const on = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
  if (!row || !on || row.scrollWidth <= row.clientWidth) return;
  const pad = 24; // scroll-fade-x 淡出的那一段
  const left = on.offsetLeft - pad;
  const right = on.offsetLeft + on.offsetWidth + pad;
  if (left < row.scrollLeft) row.scrollLeft = Math.max(0, left);
  else if (right > row.scrollLeft + row.clientWidth) row.scrollLeft = right - row.clientWidth;
}

/** 屬性: 一排圖 + 底下有幾個 (手機橫捲, 桌機換行); 0 的淡掉; mark = 右上角一個點 (挑拍組 = 這一關的弱點)
 *  選好的那一個一律捲進畫面 (網址帶進來 / 預設是弱點 / 按了清除回到「全部」時, 可能在看不到的地方) */
export function TypeCountRow({
  value,
  onChange,
  counts,
  unit,
  mark,
  lead,
  className,
}: {
  /** 一個 (挑拍組), 或好幾個 (首頁: 空的 = 全部) */
  value: SyncPairType | "all" | readonly SyncPairType[];
  onChange: (t: SyncPairType | "all") => void;
  counts: ReadonlyMap<SyncPairType | "all", number>;
  /** title / 讀屏的量詞: 拍組「對」/ 軸「份」 */
  unit: string;
  mark?: SyncPairType | null;
  /** 排在最前面、跟著一起橫捲的東西 (首頁手機: 排序) */
  lead?: React.ReactNode;
  /** 橫捲時要撐到螢幕邊 (-mx-* px-*), 照外面那一層的留白給 */
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const all = typeof value === "string" ? value === "all" : !value.length;
  const isOn = (t: SyncPairType) => (typeof value === "string" ? value === t : value.includes(t));
  const key = String(value);
  useEffect(() => scrollPressedIntoView(ref.current), [key]);
  return (
    <div ref={ref} className={cn("scroll-fade-x relative overflow-x-auto", className)}>
      <div className="flex w-max gap-0.5 sm:w-auto sm:flex-wrap">
        {lead}
        <button
          type="button"
          onClick={() => onChange("all")}
          aria-pressed={all}
          className={cn(
            "flex h-11 shrink-0 flex-col items-center justify-center rounded-xl px-2.5 text-xs leading-none transition-colors duration-150",
            all ? "bg-foreground font-medium text-background" : "text-(--ax-sub) hover:bg-(--ax-fill-2)",
          )}
        >
          全部
          <span className="mt-1 text-[10px] tabular-nums opacity-70">{counts.get("all") ?? 0}</span>
        </button>
        {ALL_TYPES.map((t) => {
          const n = counts.get(t) ?? 0;
          const on = isOn(t);
          return (
            <button
              key={t}
              type="button"
              onClick={() => onChange(t)}
              title={`${TYPE_LABELS[t]} · ${n} ${unit}`}
              aria-label={`${TYPE_LABELS[t]} ${n} ${unit}`}
              aria-pressed={on}
              className={cn(
                "group/type relative flex h-11 w-9 shrink-0 flex-col items-center justify-center rounded-xl transition-[background-color,opacity] duration-150",
                on ? "bg-foreground text-background" : "hover:bg-(--ax-fill-2)",
                !on && !n && "opacity-35",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={typeIconUrl(t)}
                alt=""
                draggable={false}
                className={cn("size-5 transition-[filter,opacity] duration-150", !on && "opacity-70 grayscale-[0.6] group-hover/type:opacity-100 group-hover/type:grayscale-0")}
              />
              <span className={cn("mt-1 text-[10px] leading-none tabular-nums", on ? "font-medium" : "text-(--ax-sub)")}>{n}</span>
              {t === mark && <span className={cn("absolute right-1 top-1 size-1.5 rounded-full", on ? "bg-background" : "bg-foreground")} aria-hidden />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** 搜尋框: 灰底、聚焦一圈墨色、有字時右邊一顆清掉 (觸控 44px) */
export function SearchBox({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  className?: string;
}) {
  return (
    <label className={cn("relative block", className)}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-(--ax-sub)" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        enterKeyHint="search"
        className="h-9 w-full rounded-lg bg-(--ax-fill-2) pl-8 pr-8 text-sm outline-none transition-shadow duration-150 placeholder:text-(--ax-faint) focus:shadow-[0_0_0_1.5px_var(--foreground)] pointer-coarse:h-11 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="清除"
          className="absolute right-1.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-(--ax-sub) hover:bg-(--ax-fill-3) pointer-coarse:size-9"
        >
          <X className="size-3.5" />
        </button>
      )}
    </label>
  );
}
