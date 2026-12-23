// 軸裡的一招是這一對的哪一招 (名字 / 威力 / 打誰都從這裡查)
//   formMoves = 換形態才有、引擎的招式清單裡沒有的那幾招 (12/23: 「榮耀之打雷」在圖卡與出招列表都寫成「招式 6180」)
import type { EngineMove, EnginePair } from "./engine-types";

export function moveIn(pair: EnginePair | undefined | null, id: number | null | undefined): EngineMove | undefined {
  if (id == null) return undefined;
  return pair?.moves.find((m) => m.moveId === +id) ?? pair?.formMoves?.find((m) => m.moveId === +id);
}
