"use client";

// 自己的軸: 機率 / 難易度在背景補算 (2026-12-27)
//   一次一份、一次一段 (/api/axis/odds, 算完一段就存)。順序 (nextJob): 這一頁的分數 → 這一頁的機率 → 其他頁自己的軸照清單順序, 一份算完分數接著算機率
//   (只算這一頁的話, 機率 / 難易度 / 標籤的篩選會漏掉沒翻到的頁)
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

/** 現在該算哪一份: 看得到的先; 引擎算不了機率 (ODDS_OFF) = 後面的頁不用算 */
export function nextJob(seen: readonly AxisCardData[], rest: readonly AxisCardData[], scored: ScoreMap, got: OddsMap, engine: string | null): { score: AxisCardData | null; odds: AxisCardData | null } {
  const score = nextToScore(seen, scored, engine);
  if (score) return { score, odds: null };
  const odds = nextForOdds(seen, got, scored);
  if (odds || got.has(ODDS_OFF)) return { score: null, odds };
  for (const c of rest) {
    if (c.kind !== "mine") continue;
    const s = nextToScore([c], scored, engine), o = s ? null : nextForOdds([c], got, scored);
    if (s || o) return { score: s, odds: o };
  }
  return { score: null, odds: null };
}

/** 最多幾段 (難易度 + 200 次 → 多擲 4 次 → 是哪幾件) + 等幾次 (上一段還沒算完 / 到了每分鐘上限) */
const STEPS = 7, WAITS = 15, WAIT_MS = 5000;
const sleep = (ms: number, sig: AbortSignal) => new Promise<void>((ok) => { const t = setTimeout(ok, ms); sig.addEventListener("abort", () => { clearTimeout(t); ok(); }); });

/** next = 現在要算哪一份 (nextJob 挑的) */
export function useOdds(next: AxisCardData | null, setGot: React.Dispatch<React.SetStateAction<OddsMap>>) {
  const key = next ? scoreKey(next) : null, id = next?.id ?? null;
  useEffect(() => {
    if (!key || !id) return;
    // 換頁 / 換篩選之後看得到的先 / 離開 = 停 (算到一半的存在資料庫, 下次接著算)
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
