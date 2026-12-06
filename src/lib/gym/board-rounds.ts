// 看板 (stage-board) 每一關列哪幾輪 —— 純函式, tests/board-rounds.test.ts 釘住。
// 不可以標 "use client" (測試要直接 import)。
import { roundLabel } from "./types";

/** 看板最多列到第幾輪 (= 「我要出刀」側板的輪次上限) */
export const MAX_BOARD_ROUND = 20;

/**
 * 一關要列的輪次: **R1 到「下一輪」每一輪都列**, 再加上其他有東西的輪次 (有紀錄 / 有敘述 / 模板規則)。
 *
 * ⚠ 目前輪以前的每一輪都要有一列, 沒有紀錄的也要 (2026-12-06 TWR 第五次道館戰):
 * 遊戲裡一輪要 8 關全部打過才進下一輪 (官方公告「每個回合有8場對戰，全部通過後即可進入下一個回合」),
 * 所以目前輪以前, 每一關的每一輪都打過、都要登記得到。舊版只列「有紀錄的輪」——
 * 補登記時有人先記了 Ex6, 還沒補的 Ex2–Ex5 就整列消失, 點開「已完成的輪次」也看不到,
 * 看板上沒有那幾輪的登記鈕 (使用者:「中間的還是要可以看跟登記阿」)。
 */
export function boardRounds(round: number, extra: Iterable<number> = []): number[] {
  const set = new Set<number>();
  const last = Math.min(MAX_BOARD_ROUND, Math.max(3, round + 1));
  for (let r = 1; r <= last; r++) set.add(r);
  for (const r of extra) set.add(r);
  return [...set].filter((r) => r >= 1 && r <= MAX_BOARD_ROUND).sort((a, b) => a - b);
}

/** 「Ex2、Ex4–Ex6」: 連續 3 輪以上縮成一段, 其餘用頓號隔開 */
export function roundListLabel(rounds: Iterable<number>): string {
  const rs = [...new Set(rounds)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < rs.length; ) {
    let j = i;
    while (j + 1 < rs.length && rs[j + 1] === rs[j] + 1) j++;
    if (j - i >= 2) parts.push(`${roundLabel(rs[i])}–${roundLabel(rs[j])}`);
    else for (let k = i; k <= j; k++) parts.push(roundLabel(rs[k]));
    i = j + 1;
  }
  return parts.join("、");
}
