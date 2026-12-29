"use client";

// 排軸頁的「明細」(2026-12-29 使用者:「反而點進去以後 找不到分數細節的地方」): 分數旁邊一顆, 打開 = 清單展開的那一份 (傷害 / 操作 / 運氣 / 裝備 / 開場)
//   傷害 / 裝備 / 開場照畫面上這一刻的軸 (改了出招跟著變); 操作與運氣是存著的那一份算的 —— 改過就不畫, 不拿舊的配新的
//   ⚠ 每一對的比例只有這裡與清單展開那一份 (tests/axis-no-share.test.ts); 出招鍵 / 隊伍 / 圖卡照舊沒有
import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";

import type { AxisStats } from "@/lib/axis/damage-split";
import type { AxisDetail } from "@/lib/axis/detail";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";

import { AxisDialog } from "../dialog";
import { AxisBreakdown } from "../home/axis-breakdown";
import type { AxisCardData } from "../home/card-data";
import { Part, partId, RowDetails } from "../home/row-tags";
import { textBtn } from "../ui";

export function AxisDetailsButton({ faces, stats, score, odds, detail, byId, className }: {
  faces: AxisCardData["faces"];
  stats: AxisStats | null;
  score: number | null;
  odds: AxisCardData["odds"];
  detail: AxisDetail;
  byId: Map<string, ClientPairRecord>;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const card = useMemo(() => ({ key: "page", faces, score, odds }), [faces, score, odds]);
  // 手機的負 margin: 鈕比分數高, 不要把下面的出招列表往下推 (360 寬量過 15px)
  return (
    <>
      <button type="button" data-axis="details" onClick={() => setOpen(true)} className={cn(textBtn, "hover:bg-(--ax-fill-2) max-lg:-my-1 pointer-coarse:h-7 pointer-coarse:after:-inset-y-2", className)}>
        明細
        <ChevronRight className="size-3.5" />
      </button>
      <AxisDialog open={open} onOpenChange={setOpen} title="明細" className="sm:max-w-2xl">
        <div className="-mx-2">
          <Part id={partId(card.key, "damage")} label="傷害" on={false}>
            <AxisBreakdown card={card} byId={byId} load={{ stats, state: "ready" }} />
          </Part>
          <RowDetails card={card} byId={byId} detail={detail} loading={false} part={null} />
        </div>
      </AxisDialog>
    </>
  );
}
