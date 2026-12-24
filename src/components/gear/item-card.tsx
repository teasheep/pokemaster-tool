// 裝備清單的一件 —— 照遊戲「開放技能」那張清單: 圖 | 主題 / 白值 / 詞條 (最高階紅字)
import { TypeIcon } from "@/components/sync-pair-badges";
import { typeOfId } from "@/components/axis/team/team-state";
import { GEAR_ICON, GEAR_SLOT_ZH, GEAR_STAT_ZH, type GearSkill, type GearTag } from "@/lib/axis/skill-gear";
import { ITEM_STATS, type GearItem } from "@/lib/pairs/gear-items";
import { cn } from "@/lib/utils";

export function ItemCard({ item, tagById, skillById, on, onPick }: {
  item: GearItem; tagById: ReadonlyMap<number, GearTag>; skillById: ReadonlyMap<number, GearSkill>; on: boolean; onPick: () => void;
}) {
  return (
    <button type="button" aria-pressed={on} onClick={onPick} data-gear-item={item.id} data-slot={item.slot}
      className={cn("flex w-full gap-2.5 rounded-xl border p-2.5 text-left transition-colors", on ? "border-foreground bg-(--ax-fill-2)" : "hover:bg-(--ax-fill)")}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={GEAR_ICON[item.slot]} alt={GEAR_SLOT_ZH[item.slot]} title={GEAR_SLOT_ZH[item.slot]} draggable={false} className="size-11 shrink-0" />
      <span className="min-w-0 flex-1 space-y-1 text-xs">
        {item.tags.length > 0 && (
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-medium">
            {item.tags.map((id) => {
              const t = tagById.get(id);
              const ty = t?.kind === "type" ? typeOfId(t.type ?? null) : null;
              return <span key={id} className="inline-flex items-center gap-1">{ty && <TypeIcon type={ty} className="size-4" />}{t?.name}</span>;
            })}
          </span>
        )}
        {ITEM_STATS.some((k) => item.stats[k]) && (
          <span className="flex flex-wrap gap-x-2.5 tabular-nums">
            {ITEM_STATS.map((k) => (item.stats[k] ? <span key={k}><span className="text-(--ax-sub)">{GEAR_STAT_ZH[k]}</span> +{item.stats[k]}</span> : null))}
          </span>
        )}
        {item.skills.map((id, i) => {
          const s = skillById.get(id);
          return <span key={i} title={s?.desc} className={cn("block truncate", s?.best ? "font-medium text-rose-600 dark:text-rose-400" : "text-foreground/85")}>{s?.name}</span>;
        })}
      </span>
    </button>
  );
}
