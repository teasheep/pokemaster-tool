"use client";

// 自己的軸: 機率 / 難易度在背景補算 (2026-12-27)
//   只算這一頁看得到的, 一次一份、一次一段 (/api/axis/odds, 算完一段就存); 分數那邊 (use-scores.ts) 都算完才輪到這裡
//   別人的軸算不了 (存不進去), 作者那邊算好的才顯示
import { useEffect } from "react";

import { readOdds, type AxisOdds } from "@/lib/axis/odds";

import type { AxisCardData } from "./card-data";
import { nextToScore, scoreKey, type ScoreMap } from "./use-scores";

/** 算好的 (null = 不寫 / 算不出來, 這次不再試) */
export type OddsMap = ReadonlyMap<string, AxisOdds | null>;
export const NO_ODDS: OddsMap = new Map();
/** 引擎沒有這個方法 / 停著: 記這一把, 這次整頁都不再試 */
export const ODDS_OFF = "*";

export const withOdds = (c: AxisCardData, got: OddsMap): AxisCardData => (got.has(scoreKey(c)) ? { ...c, odds: got.get(scoreKey(c)) ?? c.odds } : c);

/** 下一份: 自己的、有傷害明細、還沒算完的; 分數剛換成新引擎的 (scored) 存著的機率已經清掉, 也要重算 */
export function nextForOdds(rows: readonly AxisCardData[], got: OddsMap, scored: ScoreMap): AxisCardData | null {
  if (got.has(ODDS_OFF)) return null;
  return rows.find((c) => c.kind === "mine" && !!c.id && !c.empty && !!c.stats && !got.has(scoreKey(c)) && (!c.oddsDone || !!scored.get(scoreKey(c))?.stats)) ?? null;
}

/** 最多幾段 (難易度 + 200 次 → 多擲 4 次 → 是哪幾件) + 等幾次 (上一段還沒算完 / 到了每分鐘上限) */
const STEPS = 7, WAITS = 15, WAIT_MS = 5000;
const sleep = (ms: number, sig: AbortSignal) => new Promise<void>((ok) => { const t = setTimeout(ok, ms); sig.addEventListener("abort", () => { clearTimeout(t); ok(); }); });

export function useOdds(rows: readonly AxisCardData[], got: OddsMap, setGot: React.Dispatch<React.SetStateAction<OddsMap>>, scored: ScoreMap, on: boolean, engine: string | null) {
  const next = on && !nextToScore(rows, scored, engine) ? nextForOdds(rows, got, scored) : null;
  const key = next ? scoreKey(next) : null, id = next?.id ?? null;
  useEffect(() => {
    if (!key || !id) return;
    // 換頁 / 換篩選 / 離開這一頁 = 停 (算到一半的存在資料庫, 下次接著算)
    const stop = new AbortController();
    void (async () => {
      let odds: AxisOdds | null = null, all = false;
      try {
        for (let step = 0, waits = 0; step < STEPS && waits < WAITS; ) {
          const r = await fetch(`/api/axis/odds?id=${encodeURIComponent(id)}`, { signal: stop.signal });
          const j = r.ok ? ((await r.json()) as { done?: boolean; odds?: unknown; wait?: boolean; off?: boolean; all?: boolean }) : { off: true };
          if (j.done) odds = readOdds(j.odds);
          if (j.all) all = true;
          if (j.done || j.off) break;
          if (j.wait) {
            waits++;
            await sleep(WAIT_MS, stop.signal);
          } else step++;
        }
      } catch {
        // 斷線: 這一份這次不再試
      }
      if (!stop.signal.aborted) setGot((m) => new Map(m).set(all ? ODDS_OFF : key, odds));
    })();
    return () => stop.abort();
  }, [key, id, setGot]);
}
