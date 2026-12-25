// 一隻拍組的裝備 (2026-12-23 使用者:「物攻白值 特攻白值 招式傷害 拍招傷害 不要簡寫但可以考慮 icon」)
//   GearLine   放不下字的地方 (比較的精簡表格 / 卡片表 · 排刀選人側板 · 選單): 圖 + 數字, 名稱在 title;
//              固定 2×2 —— 上 物攻白值 / 特攻白值, 下 招式傷害 / 拍招傷害, 位置不動, 0 的那一格空著 (直著掃對得齊)
//   GearValuesFull 放得下的地方 (拍組側板): 圖 + 全名 + 數字, 同一個 2×2
//   匯出圖 (compare-image) 畫的是同一個 2×2
//   招式傷害 / 拍招傷害在哪裡都帶 % (12/24 使用者); 小的那一種 % 小一號, 一隻的寬照舊 ≤ 64px
import { GEAR_VALUE_KEYS, GEAR_VALUES, type GearValueKey } from "@/lib/axis/gear-set";
import { gearEmpty, gearTitle, type GearValues } from "@/lib/pairs/gear";
import { cn } from "@/lib/utils";

function Icon({ k, className }: { k: GearValueKey; className: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={GEAR_VALUES[k].icon} alt="" draggable={false} className={cn("shrink-0 object-contain", className)} />;
}

export function GearLine({ gear, inline, big, className }: { gear: (GearValues & { note?: string }) | null | undefined; /** 選單裡一行排開, 只列有填的 */ inline?: boolean; /** 裝備頁左欄: 同一個 2×2, 大一號 */ big?: boolean; className?: string }) {
  if (!gear || gearEmpty(gear)) return null;
  const keys = inline ? GEAR_VALUE_KEYS.filter((k) => gear[k] > 0) : GEAR_VALUE_KEYS;
  return (
    <span data-gear-line title={gearTitle(gear)}
      className={cn("font-semibold leading-none tabular-nums text-foreground", big ? "text-xs" : "text-[10px]", inline ? "inline-flex gap-1.5" : big ? "inline-grid grid-cols-[repeat(2,2.5rem)] gap-x-2 gap-y-1" : "inline-grid grid-cols-[repeat(2,1.9375rem)] gap-x-0.5 gap-y-0.5", className)}>
      {keys.map((k) => (
        <span key={k} data-gear-value={k} className={cn("flex items-center", big ? "h-4 gap-1" : "h-[11px] gap-px")}>
          {gear[k] > 0 && <><Icon k={k} className={big ? "size-4" : "size-[11px]"} /><span className={cn(k === "sync" && "text-(--ax-sync-ink)")}>{gear[k]}{GEAR_VALUES[k].unit && <span className={big ? "text-[10px]" : "text-[8px]"}>{GEAR_VALUES[k].unit}</span>}</span></>}
        </span>
      ))}
    </span>
  );
}

/** 備註的顏色: 藍 —— 灰 = 比較表「不是最高」的數字、橘 = 寶數不夠, 都不能跟它們一樣 (2026-12-25 使用者:「會誤會」); 匯出圖用同一色 (compare-image 的 NOTE_INK) */
export const NOTE_COLOR = "text-sky-700 dark:text-sky-300";

/** 備註 (「麻痺時」): 放不下的地方只有這幾個字, 沒寫就不畫 */
export function GearNote({ note, className }: { note: string | undefined; className?: string }) {
  return note ? <span data-gear-note className={cn("whitespace-nowrap text-[9px] leading-none", NOTE_COLOR, className)}>{note}</span> : null;
}

export function GearValuesFull({ gear, className }: { gear: GearValues & { note?: string }; className?: string }) {
  return (
    <span className={cn("inline-grid grid-cols-[repeat(2,max-content)] gap-x-5 gap-y-1 text-xs", className)}>
      {GEAR_VALUE_KEYS.map((k) => (
        <span key={k} data-gear-value={k} className={cn("flex items-center gap-1.5 whitespace-nowrap", gear[k] <= 0 && "opacity-45")}>
          <Icon k={k} className="size-4" />
          <span className="text-muted-foreground">{GEAR_VALUES[k].name}</span>
          <span className="ml-auto min-w-7 text-right text-sm font-semibold tabular-nums">{gear[k]}{GEAR_VALUES[k].unit}</span>
        </span>
      ))}
      {gear.note && <span data-gear-note className="col-span-2 flex items-center gap-1.5"><span className="pl-[1.375rem] text-muted-foreground">備註</span><span className={cn("font-medium", NOTE_COLOR)}>{gear.note}</span></span>}
    </span>
  );
}
