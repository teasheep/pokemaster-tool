// 排軸: 引擎還在算的那一段時間, 畫面照樣是「現在這一份軸」的樣子 (2026-12-12 使用者:「點了招式以後…卡一下 然後所有東西動一下 畫面閃一下」)
//   量到的原因: 每點一招要等 ~1.2 秒才有新結果 (合併 300ms + 登入檢查 ~150ms + 引擎 ~650ms), 這段時間
//   出招鍵整塊淡到 70%、每一列的傷害淡到 40%, 結果回來再一起亮回來 = 閃一下 + 全部動一下;
//   插在中間的話, 後面每一列拿的還是「舊的第 i 招」的數字 (對錯列)
//   → 舊結果照「哪一招還是同一招」對到新的軸上 (前後相同的部分照舊, 中間新加 / 改過的那幾招 = 還沒算), 不淡也不閃;
//     出招鍵先照剛按的那幾招扣次數 / 計量槽 / 拍招 (樂觀), 引擎算完再換成真的
//   ⚠ 不可以標 "use client" (測試直接 import)
import type { AxisDoc } from "./doc";
import type { Avail, Cmd, EngineResult } from "./engine-types";

/** 新的軸每一招對到舊的第幾招 (null = 新加的 / 改過的, 還沒算): 前面相同的照舊、後面相同的照舊, 中間那一段沒有對應 */
export function alignScript(prev: readonly Cmd[], next: readonly Cmd[]): (number | null)[] {
  if (prev === next) return next.map((_, i) => i);
  const key = (c: Cmd) => JSON.stringify(c);
  const a = prev.map(key);
  const b = next.map(key);
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  return b.map((_, i) => (i < head ? i : i >= b.length - tail ? i - b.length + a.length : null));
}

/** 舊的結果換成「現在這一份軸」的編號: 對得到的列換成新的 i, 對不到的拿掉; 效果區間的頭尾跟著換 */
export function alignResult(result: EngineResult | null, prev: AxisDoc | null, next: AxisDoc): EngineResult | null {
  if (!result || !prev || prev.script === next.script) return result;
  const toOld = alignScript(prev.script, next.script);
  if (toOld.every((o, i) => o === i) && prev.script.length === next.script.length) return result;
  const toNew = new Map<number, number>();
  toOld.forEach((o, i) => o != null && toNew.set(o, i));
  const rows = result.rows.flatMap((r) => (toNew.has(r.i) ? [{ ...r, i: toNew.get(r.i)! }] : []));
  // 區間 [from, to]: 兩頭各自往新的編號找最近的一招 (中間夾的新招照樣算在區間裡)
  const near = (o: number, dir: 1 | -1) => {
    for (let k = o; k >= 0 && k < prev.script.length; k += dir) if (toNew.has(k)) return toNew.get(k)!;
    return null;
  };
  const spans = result.spans?.flatMap((s) => {
    const from = near(s.from, 1), to = near(s.to, -1);
    return from != null && to != null && from <= to ? [{ ...s, from, to }] : [];
  });
  return { ...result, rows, ...(spans ? { spans } : {}) };
}

/** 還沒算到的那幾招 (排在 at 前面、緊接著 at 的那一段): 先照它們扣掉次數 / 計量槽 / 拍招 —— 按下去那一刻出招鍵就對 */
export function pendingBefore(toOld: (number | null)[], at: number): number[] {
  const out: number[] = [];
  for (let i = at - 1; i >= 0 && toOld[i] == null; i--) out.unshift(i);
  return out;
}

export function optimisticAvail(avail: Avail | null, cmds: readonly Cmd[]): Avail | null {
  if (!avail || !cmds.length) return avail;
  const moves: Avail["moves"] = Object.fromEntries(Object.entries(avail.moves).map(([k, m]) => [k, { ...m }]));
  let gauge = avail.gauge;
  let sync = avail.sync;
  let syncWhy = avail.syncWhy;
  for (const c of cmds) {
    if (c.sync) {
      // 拍招放了 = 倒數重來 (幾格由引擎算; 這段時間三對都還不能放)
      sync = sync.map(() => false);
      syncWhy = syncWhy.map(() => "拍招剛放過");
      continue;
    }
    if (c.moveId == null) continue;
    const m = moves[c.actor]?.[c.moveId];
    if (!m) continue;
    const left = m.left == null ? null : Math.max(0, m.left - 1);
    moves[c.actor] = { ...moves[c.actor], [c.moveId]: { ...m, left, ...(left === 0 ? { ok: false, why: "次數 0" } : {}) } };
    gauge = Math.max(0, gauge - m.cost);
  }
  return { ...avail, moves, gauge, sync, syncWhy };
}
