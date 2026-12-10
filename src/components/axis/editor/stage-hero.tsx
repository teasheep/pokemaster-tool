"use client";

// 排軸頁最上面: 這一關 (弱點屬性 / VS 誰 / 立繪) + 分數 + 拍招順序
//   2026-12-10 使用者:「醜 / 陽春」—— 原本是一行標題 + 一行重複的關卡名; 改成像遊戲選關卡那張卡
//   分數改了會「跑」到新的數字 (遊戲結算的感覺; 開了減少動態就直接換)
//   拍招順序 = 研究所那種「誰 → 誰」: 頭像 + 時間 + 傷害 (排軸的人最常對照的就是這一串)
import { useEffect, useRef, useState } from "react";
import { Loader2, TriangleAlert } from "lucide-react";

import { cardImageUrl } from "@/components/sync-pair-card";
import { typeIconUrl, TYPE_LABELS } from "@/data/sync-pairs";
import type { AxisDoc } from "@/lib/axis/doc";
import type { EngineResult } from "@/lib/axis/engine-types";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";
import { typeOfId } from "../team/team-state";
import { ACTOR_BAR, clock, wan } from "./format";

/** 這一關 (page.tsx 從引擎的關卡清單算好) */
export type StageHeroData = {
  /** 激鬥訓練 · 12/12 第 2 關 */
  sub: string;
  /** VS 莎娜 */
  boss: string;
  weakId: number | null;
  /** 頭目的訓練家立繪 (actorId); 沒有就不畫 */
  art: string | null;
};

export function StageHero({
  hero, title, result, error, computing, doc, catalogById, children,
}: {
  hero: StageHeroData;
  /** 使用者取的名字 (沒取 = 空字串) */
  title: string;
  result: EngineResult | null;
  error?: string;
  computing: boolean;
  doc: AxisDoc;
  catalogById: Map<string, ClientPairRecord>;
  /** 右上角 (別人的軸: 複製一份) */
  children?: React.ReactNode;
}) {
  const ty = typeOfId(hero.weakId);
  const g = result?.gym;
  return (
    <section className="shrink-0 overflow-hidden rounded-2xl border bg-card">
      <div className="flex items-center gap-2.5 p-2.5">
        {/* 頭目立繪 + 弱點屬性 (像選關卡那張卡); 沒有立繪 (NPC) 就只放屬性 */}
        <span className="relative size-12 shrink-0">
          {hero.art ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/reference/trainer/${hero.art}_128.webp`} alt="" draggable={false} className="size-12 rounded-xl bg-muted object-cover object-top" />
          ) : (
            <span className="block size-12 rounded-xl bg-muted" />
          )}
          {ty && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={typeIconUrl(ty)}
              alt={`弱點 ${TYPE_LABELS[ty]}`}
              title={`弱點 ${TYPE_LABELS[ty]}`}
              className={cn("absolute rounded-full bg-card", hero.art ? "-bottom-1 -right-1 size-5 ring-2 ring-card" : "inset-0 m-auto size-8")}
            />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[10px] text-muted-foreground sm:text-[11px]">{hero.sub}</p>
          <h1 className="truncate text-base font-semibold leading-tight tracking-tight sm:text-lg">{hero.boss}</h1>
          {title && <p className="truncate text-[11px] text-muted-foreground">{title}</p>}
          {g && (
            <div className="mt-1 flex items-center gap-2">
              {g.hpMax.map((hp, f) =>
                hp > 0 ? (
                  <span key={f} className="flex min-w-0 flex-1 items-center gap-1" title={`${g.hpMax.length > 1 ? ["中", "右", "左"][f] : ""} 剩 ${wan(g.hpLeft[f])} / ${wan(hp)}`}>
                    <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                      <span className="block h-full bg-rose-500 transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${Math.max(0, Math.min(100, (g.hpLeft[f] / hp) * 100))}%` }} />
                    </span>
                  </span>
                ) : null,
              )}
            </div>
          )}
        </div>
        <div className="shrink-0 text-right">
          {error ? (
            <span className="flex max-w-[11rem] items-center gap-1 text-xs text-destructive"><TriangleAlert className="size-3.5 shrink-0" />{error}</span>
          ) : result && doc.script.length ? (
            <>
              <div className={cn("flex items-center justify-end gap-1 text-xl font-bold tabular-nums leading-none transition-opacity sm:text-2xl", computing && "opacity-50")}>
                {computing && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
                <Tween value={result.score} />
              </div>
              <div className="mt-1 text-[10px] tabular-nums leading-tight text-muted-foreground">
                {g ? (
                  <>
                    <span className={g.cleared ? "text-emerald-600 dark:text-emerald-400" : undefined}>{g.cleared ? "打倒" : "沒打倒"}</span>
                    {g.points != null && <span className="ml-1 font-semibold text-foreground">{g.points.toLocaleString("en-US")} 分</span>}
                  </>
                ) : result.range ? (
                  <span title="機率事件 (要害 / 追加效果) 的區間: 十次裡有八次落在這裡">{wan(result.range.p10)}–{wan(result.range.p90)}</span>
                ) : null}
              </div>
            </>
          ) : (
            <span className="text-xs text-muted-foreground">{doc.team.length ? "點招式開始排" : "先挑拍組"}</span>
          )}
        </div>
      </div>
      {(result?.gridIssues?.length || doc.enemy?.length || children) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t px-2.5 py-1.5 text-[11px]">
          {result?.gridIssues?.length ? (
            <span className="flex items-center gap-1 text-amber-700 dark:text-amber-400" title={result.gridIssues.map((x) => x.errors.join("\n")).join("\n")}>
              <TriangleAlert className="size-3.5" />石盤不合目前練度，分數偏高
            </span>
          ) : null}
          {doc.enemy?.length ? <span className="text-muted-foreground" title="改了出招之後, 敵方改照 AI">敵方出招照影片</span> : null}
          {children && <span className="ml-auto">{children}</span>}
        </div>
      )}
      <SyncOrder result={result} doc={doc} catalogById={catalogById} />
    </section>
  );
}

/** 拍招順序: 頭像 時間 傷害 → … (研究所的排法) */
function SyncOrder({ result, doc, catalogById }: { result: EngineResult | null; doc: AxisDoc; catalogById: Map<string, ClientPairRecord> }) {
  const syncs = (result?.rows ?? []).filter((r) => r.sync && !r.skip);
  if (!syncs.length || !result) return null;
  return (
    <ol className="flex items-center gap-1 overflow-x-auto border-t px-2.5 py-1 [scrollbar-width:none]" aria-label="拍招順序">
      {syncs.map((r, k) => {
        const rec = catalogById.get(doc.team[r.actor]?.id ?? "");
        return (
          <li key={r.i} className="flex shrink-0 items-center gap-1">
            {k > 0 && <span className="text-muted-foreground/60" aria-hidden>→</span>}
            <span className="relative">
              {rec ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={cardImageUrl(rec)} alt="" className="size-5 rounded object-cover object-top" draggable={false} />
              ) : (
                <span className="block size-5 rounded bg-muted" />
              )}
              <span className={cn("absolute inset-x-0.5 -bottom-0.5 h-0.5 rounded-full", ACTOR_BAR[r.actor])} />
            </span>
            <span className="text-[10px] tabular-nums leading-none">
              {clock(result.limit, r.t)}
              {r.dmg > 0 && <span className="ml-1 text-muted-foreground">{wan(r.dmg)}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** 數字跑到新的值 (0.5 秒, 先快後慢) */
function Tween({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      from.current = value;
      const id = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(id);
    }
    const t0 = performance.now();
    let id = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / 500);
      const v = start + (value - start) * (1 - Math.pow(1 - p, 3));
      from.current = v;
      setShown(v);
      if (p < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [value]);
  return <>{wan(shown)}</>;
}
