"use client";

// 裝備標籤三排 (屬性 / 地區 / 身分, 可以多選; 數字 = 還有幾個): 選拍組與裝備清單共用
import { typeOfId } from "@/components/axis/team/team-state";
import { chip } from "@/components/axis/ui";
import { typeIconUrl } from "@/data/sync-pairs";
import type { GearTag } from "@/lib/axis/skill-gear";
import { TAG_KINDS, type TagPick } from "@/lib/pairs/gear-tags";
import { cn } from "@/lib/utils";

export function GearTagRows({ tags, pick, counts, unit, onFlip }: {
  /** 要列哪幾個 (空的那一排整排不畫) */
  tags: readonly GearTag[]; pick: TagPick; counts: ReadonlyMap<number, number>; unit: string; onFlip: (id: number) => void;
}) {
  const list = tags;
  return (
    <>
      {TAG_KINDS.filter(({ key }) => list.some((t) => t.kind === key)).map(({ key, label }) => (
        <div key={key} role="group" aria-label={label}
          className={key === "type" ? "grid grid-cols-9 gap-0.5 sm:flex sm:flex-wrap" : "scroll-fade-x -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0"}>
          {key === "type" ? (
            list.filter((t) => t.kind === key).map((t) => {
              const on = pick.has(t.id), n = counts.get(t.id) ?? 0;
              return (
                <button key={t.id} type="button" aria-pressed={on} aria-label={`${t.name} ${n} ${unit}`} title={`${t.name} · ${n} ${unit}`} onClick={() => onFlip(t.id)} data-tag={t.name}
                  className={cn("flex h-11 flex-col items-center justify-center rounded-xl transition-[background-color,opacity] duration-150 sm:w-8 xl:w-9", on ? "bg-foreground text-background" : "hover:bg-(--ax-fill-2)", !on && !n && "opacity-35")}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={typeIconUrl(typeOfId(t.type!)!)} alt="" draggable={false} className="size-5" />
                  <span className={cn("mt-1 text-[10px] leading-none tabular-nums", on ? "font-medium" : "text-(--ax-sub)")}>{n}</span>
                </button>
              );
            })
          ) : (
            <div className="flex w-max gap-1 sm:w-auto sm:flex-wrap">
              {list.filter((t) => t.kind === key).map((t) => {
                const on = pick.has(t.id), n = counts.get(t.id) ?? 0;
                return (
                  <button key={t.id} type="button" aria-pressed={on} onClick={() => onFlip(t.id)} data-tag={t.name} className={cn(chip(on), "shrink-0 whitespace-nowrap", !on && !n && "opacity-40")}>
                    {t.name}
                    <span className="text-[10px] tabular-nums opacity-60">{n}</span>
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
