// 一對拍組的能力值 (拍組畫面上看到的數字; 不含裝備 / 主題 / 石盤): 等級內插 → 超覺醒 → 星數 → EX 體系
//   tests/game-data-engine.test.ts 全拍組跟計算引擎比對
import type { PairState } from "@/lib/axis/engine-types";
import type { GamePair } from "./data";

export const STAT_ZH = ["HP", "攻擊", "防禦", "特攻", "特防", "速度"];
const LEVELS = [1, 30, 45, 100, 120, 140, 200];
/** EX 體系解鎖的加成 (HP / 攻 / 防 / 特攻 / 特防 / 速), 照體系編號 */
const EX_ROLE = [[60, 40, 0, 40, 0, 0], [60, 40, 0, 40, 0, 0], [60, 0, 40, 0, 40, 0], [60, 20, 20, 20, 20, 0], [60, 20, 0, 20, 0, 40], [60, 0, 20, 0, 20, 40]];
const SUPPORT = 2;

export function pairStats(p: Pick<GamePair, "stats" | "rarity" | "role" | "exRole">, s: Pick<PairState, "level" | "bonusLevel" | "currentRarity" | "exRoleEnabled">): number[] {
  const lv = Math.max(1, Math.min(200, Math.floor(s.level)));
  const k = Math.max(0, LEVELS.findIndex((x) => lv <= x) - 1);
  return p.stats.map((row, i) => {
    let v = Math.floor(row[k] + ((row[k + 1] - row[k]) / (LEVELS[k + 1] - LEVELS[k])) * (lv - LEVELS[k]));
    // 超覺醒1 = 全部 ×1.1; 輔助的 超覺醒2 HP +50 / 超覺醒3 防禦特防 +20 / 超覺醒4 HP +100
    if (s.bonusLevel >= 6) v = Math.floor(v * 1.1);
    if (p.role === SUPPORT) v += i === 0 ? (s.bonusLevel >= 7 ? 50 : 0) + (s.bonusLevel >= 9 ? 100 : 0) : (i === 2 || i === 4) && s.bonusLevel >= 8 ? 20 : 0;
    // 每多一顆星: 5★ 的拍組 HP +100 / 其他 +40, 3–4★ 的拍組 HP +40 / 其他 +20
    v += (s.currentRarity - p.rarity) * (p.rarity === 5 ? (i === 0 ? 100 : 40) : i === 0 ? 40 : 20);
    return v + (s.exRoleEnabled && p.exRole != null ? (EX_ROLE[p.exRole]?.[i] ?? 0) : 0);
  });
}
