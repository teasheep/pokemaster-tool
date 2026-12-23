// 「填數值」的一格: 名稱在上、數字在下 (排軸的裝備鈕 / 我的背包的裝備同一個長相)
import { cn } from "@/lib/utils";

export function FlatTile({ name, value, unit, sync, className }: { name: React.ReactNode; value: React.ReactNode; unit?: string; sync?: boolean; className?: string }) {
  return (
    <span className={cn("flex h-8 min-w-9 flex-col items-center justify-center rounded-lg bg-(--ax-fill-2) px-1 leading-none", className)}>
      {typeof name === "string" ? <span className="text-[9px] text-(--ax-sub)">{name}</span> : name}
      <span className={cn("mt-0.5 text-[11px] font-semibold tabular-nums", sync && "text-(--ax-sync)")}>
        {value}
        {unit && <span className="text-[9px] font-medium text-(--ax-sub)">{unit}</span>}
      </span>
    </span>
  );
}
