"use client";

// 首頁這一頁的列: 還沒有分數的補算, 引擎更新過的對一次 (2026-12-23 抓問題 W07 W08 N05)
//   這一頁看得到的先 (其他頁自己的軸排在後面, use-odds.ts 的 nextJob), 一次一份; 走 /api/axis/stats (自己的軸算完就存回去, 下次不用再算)
//   引擎換版後分數變了 = 自己的軸直接顯示新的 (12/23 使用者:「不用 直接換」)
import { useEffect, useRef } from "react";

import { readStats, type AxisStats } from "@/lib/axis/damage-split";
import { listGap } from "@/lib/axis/video-gap";

import type { AxisCardData } from "./card-data";

export type Scored = { score: number | null; stats: AxisStats | null; engine: string | null; error?: boolean };
export type ScoreMap = ReadonlyMap<string, Scored>;
export const NO_SCORES: ScoreMap = new Map();

/** 改過的軸 (updated_at 不同) 要重新算, 所以帶日期 */
export const scoreKey = (c: AxisCardData) => `${c.key}@${c.date ?? ""}`;
/** 缺分數: 沒算過; 道館戰還沒存「分」 */
export const lacksScore = (c: AxisCardData) => !c.empty && (c.score == null || (c.label.mode === "gvg" && c.kind !== "video" && c.stats?.pts == null));

export function withScore(c: AxisCardData, got: ScoreMap): AxisCardData {
  const g = got.get(scoreKey(c));
  if (!g || g.score == null) return c;
  const now = Math.round(g.score);
  const mine = c.kind === "mine";
  const score = mine ? now : (c.score ?? (c.kind === "video" ? (g.stats?.pts ?? now) : now));
  return { ...c, score, gap: c.videoScore ? listGap(c.videoScore, score) : c.gap, stats: mine || lacksScore(c) || !c.stats ? (g.stats ?? c.stats) : c.stats };
}

/** 下一份要算的: 缺分數的先; 知道現在的引擎是哪一版之後, 自己的軸裡版本不同的 (還不知道 = 拿第一份問) */
export function nextToScore(rows: readonly AxisCardData[], got: ScoreMap, engine: string | null = null): AxisCardData | null {
  const left = rows.filter((c) => !got.has(scoreKey(c)) && !c.empty && (c.id || c.videoId));
  const miss = left.find(lacksScore);
  if (miss) return miss;
  const old = left.find((c) => c.kind === "mine" && c.stats && !c.stats.ty); // 屬性是後來加的 (12/27): 舊的明細沒有, 補一次
  if (old) return old;
  const fp = engine ?? [...got.values()].find((g) => g.engine)?.engine ?? null;
  return left.find((c) => c.kind === "mine" && c.engine && c.engine !== fp) ?? null;
}

/** next = 現在要算哪一份 (nextJob 挑的) */
export function useScores(next: AxisCardData | null, setGot: React.Dispatch<React.SetStateAction<ScoreMap>>) {
  const busy = useRef<string | null>(null);
  const key = next ? scoreKey(next) : null;
  const qs = next ? (next.id ? `id=${encodeURIComponent(next.id)}` : `video=${encodeURIComponent(next.videoId!)}`) : null;
  useEffect(() => {
    if (!key || !qs || busy.current === key) return;
    busy.current = key;
    void fetch(`/api/axis/stats?${qs}`)
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        const j = (await r.json()) as { score?: number | null; stats?: unknown; engine?: string | null };
        return { score: j.score ?? null, stats: readStats(j.stats), engine: j.engine ?? null };
      })
      .catch((): Scored => ({ score: null, stats: null, engine: null, error: true }))
      .then((v) => {
        busy.current = null;
        setGot((m) => new Map(m).set(key, v));
      });
  }, [key, qs, setGot]);
}
