"use client";

// 排軸工具: 新增軸時選關卡 (道館戰 / 傷害挑戰 / 激鬥訓練) —— **mango 負責** (規格 C:\code\team\axis-tool\SPEC.md)
//   資料: GET /api/axis/stages (關卡清單) + /api/axis/index (期別的日期) + /api/axis/stage?dc=&s= (一關的細節)
//   道館戰的關卡代號 = gvg-<期>-<關 1..8>-<輪 1..>-<券 1..3> (輪 ≤ 3 時券一律 3); 傷害挑戰 = cyc-…; 激鬥 = 數字
export type PickedStage = { dcId: string; stage: number; title: string };

export function StagePicker(_props: { onPick: (s: PickedStage) => void; onClose?: () => void }) {
  return <div className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">選關卡 (施工中)</div>;
}
