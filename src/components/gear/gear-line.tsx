// 一隻拍組的裝備 = 寶數下面一行小字「招 9  拍 36  物攻 100」, 只寫有填的 (2026-12-23 使用者:「要判斷的時候 只需要知道最簡資訊就好」)
//   比較表 (精簡 / 卡片) · 排刀選人側板 · 拍組側板的選單共用; 匯出圖畫的是同一份 gearParts
//   一格一格不折斷, 放不下才換行 —— 窄欄 (手機的精簡表格) 就是兩行
import { gearParts, gearTitle, type GearValues } from "@/lib/pairs/gear";
import { cn } from "@/lib/utils";

export function GearLine({ gear, className }: { gear: GearValues | null | undefined; className?: string }) {
  const parts = gear ? gearParts(gear) : [];
  if (!gear || !parts.length) return null;
  return (
    <span data-gear-line title={gearTitle(gear)} className={cn("inline-flex flex-wrap items-baseline justify-center gap-x-1 text-[10px] leading-[1.2] tabular-nums text-muted-foreground", className)}>
      {parts.map((p) => (
        <span key={p.key} className="whitespace-nowrap">
          {p.short} <b className={cn("font-semibold text-foreground", p.key === "sync" && "text-(--ax-sync-ink)")}>{p.value}</b>
        </span>
      ))}
    </span>
  );
}
