"use client";

// 出招鍵上每一對的那一條 (2026-12-11 使用者:「拍組相關的 就放下面跟招式部分結合」):
//   潛能 / 石盤兩個小圖示 (點了開那一頁) · 石盤 ⚠ · 迎擊順位 (裝備對誰有效: 只在整隊裝備的 modal 裡, 2026-12-12 使用者) —— 原本在隊伍那一塊 (team-builder), 現在跟招式放一起
//   「打了全隊幾成」拿掉了 (12/13 使用者:「不需要顯示傷害占比吧 沒什麼意義」)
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
  rec, axis, eng, common, general, order, issue, editable, onOpen, onOrder, className,
}: {
  rec: ClientPairRecord | undefined;
  axis: AxisPair;
  eng: EnginePair | null;
  common: PotentialOpt[];
  general: PotentialGroup[] | null;
  /** 迎擊順位 (1..3) */
  order: number;
  issue?: GridIssue;
  editable: boolean;
  onOpen: (tab: PairTab) => void;
  onOrder: () => void;
  className?: string;
}) {
  return (
    <div className={cn("mb-2", className)}>
      <div className="flex h-7 items-center gap-1 pointer-coarse:h-10">
        {rec ? <PairSpecs rec={rec} axis={axis} eng={eng} common={common} general={general} onOpen={onOpen} /> : <span className="skeleton h-6 w-24 rounded-md" />}
        {issue && (
          <button
            type="button"
            onClick={() => onOpen("grid")}
            title={`石盤不合練度${issue.used > issue.energy ? `\n能量 ${issue.used} / ${issue.energy}` : ""}`}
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
          title={order === 1 ? "迎擊 1" : "設為迎擊 1"}
          className={cn(
            "h-6 shrink-0 rounded-full px-2 text-[11px] tabular-nums transition-colors disabled:cursor-default pointer-coarse:h-9",
            order === 1 ? "bg-(--ax-fill-2) font-semibold text-foreground" : "text-(--ax-sub) hover:bg-(--ax-fill-3) hover:text-foreground",
          )}
        >
          迎擊 {order}
        </button>
      </div>
    </div>
  );
}
