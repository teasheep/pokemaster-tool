"use client";

// 排軸工具: 隊伍 (挑三對 + 每一對的練度 / 潛能 / 石盤 / 裝備 / 迎擊順位) —— **lamb 負責** (規格 C:\code\team\axis-tool\SPEC.md)
//   狀態不在這裡: 排軸頁 (gym) 持有 AxisDoc, 這裡只畫 + 把使用者的動作丟回去 (換掉 / 拿掉一對時, 那一對的出招由排軸頁處理)
import type { AxisPair } from "@/lib/axis/doc";
import type { EnginePair, EngineStageInfo, TeamGear } from "@/lib/axis/engine-types";

export type TeamBuilderProps = {
  /** 引擎的關卡代號 + 第幾關 (候選拍組預設篩這一關的弱點屬性) */
  dcId: string;
  stage: number;
  /** 這一關的資訊 (潛能清單 / 裝備選項 / 弱點); 還沒讀到 = null */
  info: EngineStageInfo | null;
  /** 目前的隊伍 (0..3 對) */
  team: AxisPair[];
  /** 迎擊順位 (長度跟 team 不一樣 = 遊戲預設) */
  orders: number[];
  teamGear: TeamGear;
  /** 引擎回的這幾對 (招式 / 預設練度 / 預設潛能 / 預設石盤); 跟 team 對不上 (還在讀) = null */
  pairs: EnginePair[] | null;
  /** 別人的軸 / 影片軸: 只能看 */
  readOnly?: boolean;
  /** k >= team.length = 加一對; k < team.length = 換掉那一對 */
  onPick: (k: number, id: string) => void;
  onRemove: (k: number) => void;
  /** 練度 / 潛能 / 石盤 / 裝備 (只送改到的欄位) */
  onPair: (k: number, patch: Partial<Omit<AxisPair, "id">>) => void;
  /** 點的那一對變迎擊 1, 其他照原本的先後補 2、3 */
  onOrder: (k: number) => void;
  onTeamGear: (g: TeamGear) => void;
};

export function TeamBuilder(_props: TeamBuilderProps) {
  return <div className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">隊伍 (施工中)</div>;
}
