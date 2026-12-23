// 軸裡的一招是這一對的哪一招 (名字 / 威力 / 打誰都從這裡查)
//   formMoves = 換形態才有、引擎的招式清單裡沒有的那幾招 (12/23: 「榮耀之打雷」在圖卡與出招列表都寫成「招式 6180」)
import type { Cmd, EngineMove, EnginePair, Row } from "./engine-types";

export function moveIn(pair: EnginePair | undefined | null, id: number | null | undefined): EngineMove | undefined {
  if (id == null) return undefined;
  return pair?.moves.find((m) => m.moveId === +id) ?? pair?.formMoves?.find((m) => m.moveId === +id);
}

/** 這一列**實際放出**的那一招: 引擎的 release (跟按的不一樣時才有 —— 用過一次會變的 / 換形態 / 蓄力放出) → 軸裡存的那一招
 *  12/23 L73: 赤紅（1996）的「起始之打雷」用過一次變成「榮耀之打雷」, 軸裡存的還是前一招的編號, 畫面就寫錯名字
 *  r 的 moveId 跟軸對不上 = 剛改過、還是舊的結果 → 照軸 */
export function playedMove(pair: EnginePair | undefined | null, cmd: Pick<Cmd, "sync" | "moveId">, r: Row | null | undefined): EngineMove | undefined {
  if (cmd.sync) return undefined;
  const real = r?.release != null && r.moveId === cmd.moveId ? moveIn(pair, r.release) : undefined;
  return real ?? moveIn(pair, cmd.moveId);
}
