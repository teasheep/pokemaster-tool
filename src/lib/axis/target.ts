// 排軸工具: 單體招式打對面哪一隻 (2026-12-12 使用者:「攻擊招式要可以選打對面哪一隻欸」)
//   照遊戲: 先點對手選目標, 之後的單體招式都打牠; 目標倒下了引擎自己換成還活著的第一隻 (sim retarget)。
//   cmd.target = 0..2 (中 / 右 / 左, 跟 FOE_POS 同一套); 0 不存 (= 預設)。全體招式 / 給隊友的招不吃目標。
//   這個檔不可以標 "use client" (測試直接 import; 圖卡也可能用)
import type { Cmd, EnginePair, Row } from "./engine-types";
import { playedMove } from "./pair-move";

/** 遊戲畫面上由左到右 = 左 / 中 / 右 → foe 編號 (FOE_POS: 0 中 / 1 右 / 2 左) */
export const SCREEN_ORDER = [2, 0, 1] as const;

/** 這一招吃不吃目標 (= 對手單體)
 *  一般招式: 引擎的 target "2"; 拍招: 引擎有給 sync.target 就照它, 沒給 (舊引擎) 就看說明有沒有寫「全體」 */
export function aimable(cmd: Cmd, pair: EnginePair | undefined, r?: Row | null): boolean {
  if (!pair) return false;
  if (cmd.sync) {
    const t = pair.sync.target; // sim 06ffd53f: 跟 moves[].target 同格式 (359 個拍招 358 個 "2")
    if (t != null && t !== "") return Number(t) === 2;
    return !/(對手|敵方)全體|全體對手/.test(pair.sync.desc ?? "");
  }
  const m = playedMove(pair, cmd, r);
  return !!m && !m.ally && Number(m.target) === 2;
}

/** 第 at 招那一刻瞄準誰 = 前面最後一招單體招式打的那隻 (都沒有 = 0 中) —— 遊戲裡選了目標就一直是牠 */
export function aimAt(script: Cmd[], at: number, pairs: (EnginePair | undefined)[]): number {
  for (let i = Math.min(at, script.length) - 1; i >= 0; i--) {
    const c = script[i]!;
    if (aimable(c, pairs[c.actor])) return c.target ?? 0;
  }
  return 0;
}

/** 瞄準的那隻倒下了 → 還活著的第一隻 (跟引擎的 retarget 同一條: 編號小的先) */
export function liveAim(aim: number, fainted: readonly boolean[], nFoes: number): number {
  if (!fainted[aim]) return aim;
  for (let f = 0; f < nFoes; f++) if (!fainted[f]) return f;
  return aim;
}

/** 新的一招帶上目標 (單體才帶; 0 不存) */
export function withAim(cmd: Cmd, aim: number, pair: EnginePair | undefined): Cmd {
  if (!aimable(cmd, pair) || aim === 0) return cmd;
  return { ...cmd, target: aim };
}

/** 收著那一列點三個點 = 換下一隻 (畫面由左到右, 跳過倒下的; 已經選了的那隻照樣算) */
export function nextTarget(cur: number, nFoes: number, down: readonly number[]): number {
  const order = nFoes === 3 ? [...SCREEN_ORDER] : Array.from({ length: nFoes }, (_, f) => f);
  const ok = order.filter((f) => f === cur || !down.includes(f));
  const k = ok.indexOf(cur);
  return ok[(k + 1) % ok.length] ?? cur;
}
