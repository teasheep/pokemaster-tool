"use client";

// 裝備標籤三排 (屬性 / 地區 / 身分, 可以多選): 選拍組 / 裝備清單的篩選 (數字 = 還有幾個) / 填一件裝備的主題 (沒有數字, 圖示下面寫名稱) 共用
import { typeOfId } from "@/components/axis/team/team-state";
import { chip } from "@/components/axis/ui";
import { typeIconUrl } from "@/data/sync-pairs";
import type { GearTag } from "@/lib/axis/skill-gear";
import { TAG_KINDS, type TagPick } from "@/lib/pairs/gear-tags";
import { cn } from "@/lib/utils";

export function GearTagRows({ tags, pick, counts, unit = "", full = false, narrow = false, onFlip }: {
  /** 要列哪幾個 (空的那一排整排不畫) */
  tags: readonly GearTag[]; pick: TagPick; counts?: ReadonlyMap<number, number>; unit?: string;
  /** 選滿了: 沒選的按不下去 */
  full?: boolean;
  /** 放在窄欄裡: 桌機也是九格一排 */
  narrow?: boolean; onFlip: (id: number) => void;
}) {
  const list = tags;
  // 窄欄與填主題: 地區 / 身分換行全部攤開 (橫捲的話選到後面的看不見)
  const wrap = narrow || !counts;
  return (
    <>
      {TAG_KINDS.filter(({ key }) => list.some((t) => t.kind === key)).map(({ key, label }) => (
        <div key={key} role="group" aria-label={label}
          className={key === "type" ? cn("grid grid-cols-9 gap-0.5", !narrow && "sm:flex sm:flex-wrap") : wrap ? undefined : "scroll-fade-x -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0"}>
          {key === "type" ? (
            list.filter((t) => t.kind === key).map((t) => {
              const on = pick.has(t.id), n = counts?.get(t.id) ?? 0;
              return (
                <button key={t.id} type="button" aria-pressed={on} aria-label={counts ? `${t.name} ${n} ${unit}` : t.name} title={counts ? `${t.name} · ${n} ${unit}` : t.name} disabled={full && !on} onClick={() => onFlip(t.id)} data-tag={t.name}
                  className={cn("flex h-11 flex-col items-center justify-center rounded-xl transition-[background-color,opacity] duration-150", !narrow && (counts ? "sm:w-8 xl:w-9" : "sm:w-10"), on ? "bg-foreground text-background" : "enabled:hover:bg-(--ax-fill-2)", !on && (counts ? !n : full) && "opacity-35")}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={typeIconUrl(typeOfId(t.type!)!)} alt="" draggable={false} className="size-5" />
                  <span className={cn("mt-1 whitespace-nowrap text-[10px] leading-none tabular-nums", on ? "font-medium" : "text-(--ax-sub)")}>{counts ? n : t.name}</span>
                </button>
              );
            })
          ) : (
            <div className={cn("flex gap-1", wrap ? "flex-wrap" : "w-max sm:w-auto sm:flex-wrap")}>
              {list.filter((t) => t.kind === key).map((t) => {
                const on = pick.has(t.id), n = counts?.get(t.id) ?? 0;
                return (
                  <button key={t.id} type="button" aria-pressed={on} disabled={full && !on} onClick={() => onFlip(t.id)} data-tag={t.name} className={cn(chip(on), "shrink-0 whitespace-nowrap", !on && (counts ? !n : full) && "opacity-40")}>
                    {t.name}
                    {counts && <span className="text-[10px] tabular-nums opacity-60">{n}</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ))}
    </>
  );
}
