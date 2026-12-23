"use client";

// 首頁這一頁的列: 還沒有分數的補算, 引擎更新過的對一次 (2026-12-23 抓問題 W07 W08 N05)
//   只算這一頁看得到的, 一次一份; 走 /api/axis/stats (自己的軸、分數沒變 = 順手存回去, 下次不用再算)
//   分數變了 = 存的不動, 那一列標差幾成 (排軸頁的「重算」由使用者按, 12/22)
import { useEffect, useRef } from "react";

import { readStats, type AxisStats } from "@/lib/axis/damage-split";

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
  const stale = c.score != null && c.kind !== "video" && c.score > 0 && c.score !== now ? now / c.score - 1 : null;
  return { ...c, score: c.score ?? (c.kind === "video" ? (g.stats?.pts ?? now) : now), stats: lacksScore(c) || !c.stats ? (g.stats ?? c.stats) : c.stats, stale };
}

/** 下一份要算的: 缺分數的先; 知道現在的引擎是哪一版之後, 自己的軸裡版本不同的 (還不知道 = 拿第一份問) */
export function nextToScore(rows: readonly AxisCardData[], got: ScoreMap, engine: string | null = null): AxisCardData | null {
  const left = rows.filter((c) => !got.has(scoreKey(c)) && !c.empty && (c.id || c.videoId));
  const miss = left.find(lacksScore);
  if (miss) return miss;
  const fp = engine ?? [...got.values()].find((g) => g.engine)?.engine ?? null;
  return left.find((c) => c.kind === "mine" && c.engine && c.engine !== fp) ?? null;
}

export function useScores(rows: readonly AxisCardData[], got: ScoreMap, setGot: React.Dispatch<React.SetStateAction<ScoreMap>>, on: boolean, engine: string | null = null) {
  const next = on ? nextToScore(rows, got, engine) : null;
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
