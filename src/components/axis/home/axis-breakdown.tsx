"use client";

// 排軸清單展開那一列 = 這份軸的傷害明細 (2026-12-19 使用者:「在軸的UI上 分出哪些是物理傷害 哪些是特殊傷害 然後分別對三隻造成了多少傷害」
//   「還有我方的三隻分別出了多少傷害跟比例」「感覺可以是把軸展開 然後跟點進去 有一點分別的那種感覺」→ 選「排軸首頁清單那一列展開」)
//   一張小表: 列 = 我方三對 (小卡面) + 物理 + 特殊; 欄 = 對手 (左 中 右 = 三個點, 單體關不畫) + 合計 + 比例
//   數字一律區間「低–高」(wanRange, 跟排軸頁同一支); 比例照期望值; 沒打到寫 0, 整列都是 0 的物理 / 特殊不列; 手機合計與比例排在最前面 (12/23)
//   12/29 使用者:「點進去以後 找不到分數細節的地方」→ 排軸頁分數旁邊的「明細」也開這一份 (editor/axis-details.tsx); 出招鍵 / 隊伍 / 圖卡照舊不畫比例 (tests/axis-no-share.test.ts)
//   明細是存檔時算好的 (axes.stats / data/video-axis-stats.json); 沒有的第一次展開才叫 /api/axis/stats 現算 (自己的軸算完順手存回去)
import { useEffect, useState } from "react";

import { DAMAGE_CLASS_LABELS, damageClass, readStats, sum, type AxisStats, type Dmg3 } from "@/lib/axis/damage-split";
import { pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";

import { wanRange } from "../editor/format";
import { PairFace, useMedia } from "../face";
import type { AxisCardData } from "./card-data";
import { DamageClassIcon } from "./damage-class-icon";

/** 現算過的 (這個分頁裡收起來再展開不重算) */
const fetched = new Map<string, AxisStats | null>();

type Load = { stats: AxisStats | null; state: "ready" | "loading" | "error" };

/** 展開時才去拿 (open = false 不叫) */
export function useAxisStats(card: AxisCardData, open: boolean): Load {
  const known = card.stats ?? fetched.get(card.key);
  const [got, setGot] = useState<{ key: string; stats: AxisStats | null; error: boolean } | null>(null);
  const need = open && known === undefined && !(card.stats === null && fetched.has(card.key)) && !(got && got.key === card.key);
  useEffect(() => {
    if (!need) return;
    const qs = card.id ? `id=${encodeURIComponent(card.id)}` : card.videoId ? `video=${encodeURIComponent(card.videoId)}` : null;
    if (!qs) return;
    let alive = true;
    fetch(`/api/axis/stats?${qs}`)
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        const st = readStats(((await r.json()) as { stats?: unknown }).stats);
        fetched.set(card.key, st);
        if (alive) setGot({ key: card.key, stats: st, error: false });
      })
      .catch(() => alive && setGot({ key: card.key, stats: null, error: true }));
    return () => {
      alive = false;
    };
  }, [need, card.id, card.videoId, card.key]);
  if (known) return { stats: known, state: "ready" };
  if (got && got.key === card.key) return { stats: got.stats, state: got.error ? "error" : "ready" };
  if (fetched.has(card.key)) return { stats: fetched.get(card.key) ?? null, state: "ready" };
  return { stats: null, state: open ? "loading" : "ready" };
}

/** 對手照畫面左 中 右 (引擎的 foe index: 0 = 中, 1 = 右, 2 = 左) */
const SCREEN = [2, 0, 1];
const FOE_NAME = ["中", "右", "左"];

function FoeDots({ foe }: { foe: number }) {
  return (
    <span aria-hidden className="inline-flex items-center gap-[3px]">
      {SCREEN.map((f) => (
        <span key={f} className={cn("size-[5px] rounded-full", f === foe ? "bg-(--ax-foe)" : "bg-(--ax-line)")} />
      ))}
    </span>
  );
}

const pct = (part: number, total: number) => (total > 0 ? `${Math.round((part / total) * 100)}%` : "");
const has = (d: Dmg3) => d[1] > 0 || d[2] > 0;
const Num = ({ d, strong = false }: { d: Dmg3; strong?: boolean }) =>
  has(d) ? <span className={cn("whitespace-nowrap tabular-nums", strong && "font-semibold")}>{wanRange(d[0], d[1])}</span> : <span className="tabular-nums text-(--ax-faint)">0</span>;

/** 比例: 數字 + 一條細條 (照期望值) */
function Share({ part, total }: { part: number; total: number }) {
  if (!(part > 0) || !(total > 0)) return null;
  const w = Math.max(2, Math.round((part / total) * 100));
  return (
    <span className="flex items-center justify-end gap-2">
      <span className="h-1 w-10 overflow-hidden rounded-full bg-(--ax-fill-2) max-sm:hidden">
        <span className="block h-full rounded-full bg-foreground/55" style={{ width: `${w}%` }} />
      </span>
      <span className="w-9 text-right tabular-nums">{pct(part, total)}</span>
    </span>
  );
}

export function AxisBreakdown({ card, byId, load }: { card: Pick<AxisCardData, "faces" | "score">; byId: ReadonlyMap<string, ClientPairRecord>; load: Load }) {
  const { stats, state } = load;
  const narrow = useMedia("(max-width: 639.98px)");
  if (state === "loading") return <BreakdownSkeleton />;
  if (!stats) return <p className="py-3 text-center text-xs text-(--ax-sub)">{state === "error" ? "無法計算" : card.score != null ? "傷害 0" : "尚未設定出招"}</p>;

  const total = sum(stats.all);
  const foes = stats.foes.length > 1 ? (stats.foes.length === 3 ? SCREEN : stats.foes.map((_, k) => k)) : [];
  const nPairs = Math.max(card.faces.length, stats.pairs.findLastIndex((p) => has(sum(p))) + 1);
  const cls = damageClass(stats);
  const lines: { key: string; head: React.ReactNode; title: string; cells: Dmg3[]; tot: Dmg3; sep?: boolean }[] = [];
  for (let k = 0; k < nPairs; k++) {
    const p = stats.pairs[k];
    if (!p) continue;
    const f = card.faces[k];
    const rec = f ? byId.get(f.pairId) : undefined;
    const name = rec ? pairName(rec) : (f?.pairId ?? "");
    lines.push({
      key: `p${k}`,
      head: <PairFace rec={rec} rarity={f?.star ?? undefined} className="size-7" />,
      title: name,
      cells: foes.map((i) => sum(stats.pf[k]?.[i] ?? { p: [0, 0, 0], s: [0, 0, 0] })),
      tot: sum(p),
    });
  }
  // 物理 / 特殊 = 跟那一列展開鈕前面同一組圖 (damage-class-icon.tsx), 名字在 title
  for (const [key, c] of [["p", "physical"], ["s", "special"]] as const) {
    if (!has(stats.all[key])) continue;
    const label = DAMAGE_CLASS_LABELS[c];
    lines.push({ key, head: <DamageClassIcon cls={c} className="mx-auto" />, title: label, cells: foes.map((i) => stats.foes[i]?.[key] ?? [0, 0, 0]), tot: stats.all[key], sep: !lines.some((l) => l.sep) });
  }

  return (
    <div className="scroll-fade-x -mx-2 overflow-x-auto px-2 pb-1" title={cls ? DAMAGE_CLASS_LABELS[cls] : undefined}>
      <div role="table" className="grid min-w-max items-center text-xs [&>[role=row]>*+*]:pl-4" style={{ gridTemplateColumns: narrow ? `1.75rem max-content auto ${foes.map(() => "minmax(max-content,1fr)").join(" ")}` : `1.75rem ${foes.map(() => "minmax(max-content,1fr)").join(" ")} minmax(max-content,1fr) auto` }}>
        <div role="row" className="contents">
          <span role="columnheader" />
          {(() => {
            const each = foes.map((i) => (
              <span key={i} role="columnheader" title={FOE_NAME[i]} className="flex h-6 items-center justify-end">
                <FoeDots foe={i} />
              </span>
            ));
            const tot = [
              <span key="tot" role="columnheader" className="flex h-6 items-center justify-end text-[11px] text-(--ax-sub)">合計</span>,
              <span key="pct" role="columnheader" />,
            ];
            return narrow ? [...tot, ...each] : [...each, ...tot];
          })()}
        </div>
        {lines.map((l) => (
          <div key={l.key} role="row" className={cn("contents", l.sep && "[&>*]:border-t [&>*]:border-(--ax-line) [&>*]:pt-1.5")}>
            <span role="rowheader" title={l.title} className="flex min-h-8 items-center">{l.head}</span>
            {(() => {
              const each = l.cells.map((d, j) => (
                <span key={j} role="cell" className="flex min-h-8 items-center justify-end text-foreground/85">
                  <Num d={d} />
                </span>
              ));
              const tot = [
                <span key="tot" role="cell" className="flex min-h-8 items-center justify-end">
                  <Num d={l.tot} strong />
                </span>,
                <span key="pct" role="cell" className="flex min-h-8 items-center justify-end text-(--ax-sub)">
                  <Share part={l.tot[2]} total={total[2]} />
                </span>,
              ];
              return narrow ? [...tot, ...each] : [...each, ...tot];
            })()}
          </div>
        ))}
      </div>
    </div>
  );
}

function BreakdownSkeleton() {
  return (
    <div aria-busy className="space-y-1.5 py-1">
      {[0, 1, 2, 3].map((k) => (
        <div key={k} className="flex items-center gap-4">
          <span className="skeleton size-7 rounded-[18%]" />
          <span className="skeleton h-3 flex-1 rounded" />
          <span className="skeleton h-3 w-20 rounded" />
        </div>
      ))}
    </div>
  );
}
