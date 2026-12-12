"use client";

// 出招鍵上每一對的那一條 (2026-12-11 使用者:「拍組相關的 就放下面跟招式部分結合」):
//   潛能 / 石盤 / 裝備三個小圖示 (點了開那一頁) · 石盤 ⚠ · 迎擊順位 · 打了全隊幾成 —— 原本在隊伍那一塊 (team-builder), 現在跟招式放一起
//   這一刻的狀態圖不在這裡: 在頁籤裡名字底下 (三對一起看得到, 跟遊戲我方 HP 條上那一排一樣)
//   桌機右邊的「隊伍」那一欄也用這一條 (team-panel.tsx)
import { TriangleAlert } from "lucide-react";

import type { AxisPair } from "@/lib/axis/doc";
import type { EnginePair, GridIssue, PotentialGroup, PotentialOpt } from "@/lib/axis/engine-types";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";
import type { PairTab } from "../team/pair-settings";
import { PairSpecs } from "../team/team-builder";

export function PairBar({
  rec, axis, eng, gear, common, general, order, share, issue, editable, onOpen, onOrder, className,
}: {
  rec: ClientPairRecord | undefined;
  axis: AxisPair;
  eng: EnginePair | null;
  /** 裝備對這一對的效果 (整隊一套; team/gear-set.tsx 的 PairGearMarks) */
  gear?: React.ReactNode;
  common: PotentialOpt[];
  general: PotentialGroup[] | null;
  /** 迎擊順位 (1..3) */
  order: number;
  /** 打了全隊的幾成 (0..1); 還沒算出來 = undefined */
  share?: number;
  issue?: GridIssue;
  editable: boolean;
  onOpen: (tab: PairTab) => void;
  onOrder: () => void;
  className?: string;
}) {
  return (
    <div className={cn("mb-2", className)}>
      <div className="flex h-7 items-center gap-1 pointer-coarse:h-10">
        {rec ? <PairSpecs rec={rec} axis={axis} eng={eng} gear={gear} common={common} general={general} onOpen={onOpen} /> : <span className="skeleton h-6 w-24 rounded-md" />}
        {issue && (
          <button
            type="button"
            onClick={() => onOpen("grid")}
            title={`石盤不合目前練度, 分數偏高 —— 點開看是哪幾格${issue.used > issue.energy ? `\n能量 ${issue.used} / ${issue.energy}` : ""}`}
            aria-label="石盤不合目前練度"
            className="grid size-7 shrink-0 place-items-center rounded-md text-amber-600 hover:bg-(--ax-fill-2) dark:text-amber-400 pointer-coarse:size-10"
          >
            <TriangleAlert className="size-3.5" />
          </button>
        )}
        <button
          type="button"
          disabled={!editable || order === 1}
          onClick={onOrder}
          title={order === 1 ? "敵方單體攻擊先打這一對" : "點一下設為迎擊 1"}
          className={cn(
            "h-6 shrink-0 rounded-full px-2 text-[11px] tabular-nums transition-colors disabled:cursor-default pointer-coarse:h-9",
            order === 1 ? "bg-(--ax-fill-2) font-semibold text-foreground" : "text-(--ax-sub) hover:bg-(--ax-fill-3) hover:text-foreground",
          )}
        >
          迎擊 {order}
        </button>
        {/* 打了幾成 (還沒算出來也留著位置, 算好時才不會跳一下) */}
        <span className="flex min-w-0 flex-1 items-center gap-1.5 pl-1" title={share != null ? `這一對打了全隊的 ${Math.round(share * 100)}%` : undefined}>
          {share != null && (
            <>
              <span className="h-[3px] min-w-0 flex-1 overflow-hidden rounded-full bg-(--ax-fill-2)">
                <span
                  className="block h-full w-full origin-left rounded-full bg-foreground/70 transition-transform duration-500 motion-reduce:transition-none"
                  style={{ transform: `scaleX(${Math.max(0.02, Math.min(1, share))})` }}
                />
              </span>
              <span className="w-8 shrink-0 text-right text-[10px] tabular-nums text-(--ax-sub)">{Math.round(share * 100)}%</span>
            </>
          )}
        </span>
      </div>
    </div>
  );
}
