"use client";

// 一對的練度畫成圖 (排軸頁的隊伍那一條 / 一對的設定 modal 標題底下; 2026-12-11 使用者:「不要靠文字要靠UI」)
//   寶數 = 站上的寶數 chip (GradeBadge) · 星數 = 官方的星星圖 (p5_N / pex_ex) · Lv · 拍檔石盤 = 官方的力量圖 (60 不畫, 跟卡牆一樣) · EX 體系 = 體系圖示
import { GradeBadge } from "@/components/gym/gym-ui";
import type { PairState } from "@/lib/axis/engine-types";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";
import { gridOf } from "./team-state";

export function StateIcons({ st, rec, className }: { st: PairState | null; rec: ClientPairRecord | undefined; className?: string }) {
  if (!st) return <span className={cn("skeleton mt-1 block h-5 w-28 rounded", className)} />;
  const stars = st.currentRarity >= 6 ? "pex_ex" : `p5_${Math.max(1, Math.min(5, st.currentRarity))}`;
  // 沒設過石盤 = 寶數允許的最高段 (跟引擎 / 匯出圖卡同一條: gridOf), 不是 60
  const grid = gridOf(st);
  return (
    <span className={cn("mt-1 flex h-5 items-center gap-1.5 [&_[data-slot=badge]]:h-5 [&_[data-slot=badge]]:px-1.5 [&_[data-slot=badge]]:text-[11px]", className)}>
      <GradeBadge grade={st.bonusLevel} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/reference/ui/${stars}.webp`} alt={st.currentRarity >= 6 ? "6★EX" : `${st.currentRarity}★`} title={st.currentRarity >= 6 ? "6★EX" : `${st.currentRarity}★`} className="h-[18px] w-auto" draggable={false} />
      <span className="text-[11px] font-semibold tabular-nums text-(--ax-sub)" title={`等級 ${st.level}`}>Lv{st.level}</span>
      {grid > 0 && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/reference/ui/grid_${60 + grid * 2}.webp`} alt={`拍檔石盤 ${60 + grid * 2}`} title={`拍檔石盤 ${60 + grid * 2}`} className="h-4 w-auto" draggable={false} />
      )}
      {st.exRoleEnabled && rec?.exRole && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/reference/ui/${rec.exRole}.webp`} alt="EX 體系" title="EX 體系" className="size-4" draggable={false} />
      )}
    </span>
  );
}
