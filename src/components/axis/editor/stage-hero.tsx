"use client";

// 排軸頁最上面: 這一關 (弱點屬性 / VS 誰 / 立繪) + 分數
//   2026-12-10 使用者:「醜 / 陽春」—— 改成像遊戲選關卡那張卡; 分數改了會「跑」到新的數字 (開了減少動態就直接換)
//   2026-12-11 使用者:「整個頁面不要那麼多資訊」「隨機RNG的部分要標清楚」→ 拿掉拍招順序那一串 (出招列表的拍招本來就有金色六角);
//   分數底下那一行 = 照機率會落在的範圍 (骰子), 道館戰另外寫打倒 / 沒打倒 + 分數
//   自己沒有框: 外面整塊「戰鬥畫面」是一張卡 (axis-editor), 這裡只用一條細線跟出招列表分開
//   右上角 = 這份軸的動作 (自己的: 分享 modal; 別人的: 複製一份) —— 2026-12-11 使用者:「分享權限這種就應該去右上角然後跳 modal」
//   道館戰: HP 那一排的右邊 = 開場狀態 (接力留下來的 HP / 能力 / 抵抗 / 異常 + 聲援), 點了開 modal
import { useEffect, useRef, useState } from "react";
import { Dices, Loader2, TriangleAlert } from "lucide-react";

import { typeIconUrl, TYPE_LABELS } from "@/data/sync-pairs";
import type { AxisDoc } from "@/lib/axis/doc";
import type { EngineResult } from "@/lib/axis/engine-types";
import { cn } from "@/lib/utils";
import { typeOfId } from "../team/team-state";
import { wan } from "./format";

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
  hero, title, result, error, computing, doc, action, opening,
}: {
  hero: StageHeroData;
  /** 使用者取的名字 (沒取 = 空字串) */
  title: string;
  result: EngineResult | null;
  error?: string;
  computing: boolean;
  doc: AxisDoc;
  /** 右上角 (自己的: 分享; 別人的: 複製一份) */
  action?: React.ReactNode;
  /** 道館戰: HP 那一排的右邊 (開場狀態) */
  opening?: React.ReactNode;
}) {
  const ty = typeOfId(hero.weakId);
  const g = result?.gym;
  const range = result?.range && result.range.p90 > result.range.p10 ? result.range : null;
  const notes = !!(result?.gridIssues?.length || doc.enemy?.length);
  return (
    <header className="shrink-0 border-b px-3 pb-2.5 pt-3">
      <div className="flex items-center gap-3">
        {/* 頭目立繪 + 弱點屬性 (像選關卡那張卡); 沒有立繪 (NPC) 就只放屬性 */}
        <span className="relative size-11 shrink-0">
          {hero.art ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/reference/trainer/${hero.art}_128.webp`} alt="" draggable={false} className="size-11 rounded-xl bg-muted object-cover object-top" />
          ) : (
            <span className="block size-11 rounded-xl bg-muted" />
          )}
          {ty && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={typeIconUrl(ty)}
              alt={`弱點 ${TYPE_LABELS[ty]}`}
              title={`弱點 ${TYPE_LABELS[ty]}`}
              className={cn("absolute rounded-full bg-card", hero.art ? "-bottom-1 -right-1 size-5 ring-2 ring-card" : "inset-0 m-auto size-7")}
            />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] leading-tight text-muted-foreground">{hero.sub}</p>
          <h1 className="truncate text-base font-semibold leading-snug tracking-tight sm:text-lg">{hero.boss}</h1>
          {title && <p className="truncate text-[11px] leading-tight text-muted-foreground">{title}</p>}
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
              <div className="mt-1 flex items-center justify-end gap-2 text-[11px] tabular-nums leading-tight text-muted-foreground">
                {g && (
                  <span>
                    <span className={g.cleared ? "text-emerald-700 dark:text-emerald-400" : undefined}>{g.cleared ? "打倒" : "沒打倒"}</span>
                    {g.points != null && <span className="ml-1 font-semibold text-foreground">{g.points.toLocaleString("en-US")} 分</span>}
                  </span>
                )}
                {range && (
                  <span className="inline-flex items-center gap-0.5" title="要害、追加效果這些照機率的: 十次裡有八次落在這個範圍">
                    <Dices className="size-3" aria-label="隨機" />
                    {wan(range.p10)}–{wan(range.p90)}
                  </span>
                )}
              </div>
            </>
          ) : (
            <span className="text-xs text-muted-foreground">{doc.team.length ? "點招式開始排" : "先挑拍組"}</span>
          )}
        </div>
        {action && <div className="-mr-1.5 -mt-1 shrink-0 self-start">{action}</div>}
      </div>
      {(g || opening) && (
        <div className="mt-2 flex items-center gap-1.5">
          {g?.hpMax.map((hp, f) =>
            hp > 0 ? (
              <span
                key={f}
                className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-muted"
                title={`${g.hpMax.length > 1 ? ["中", "右", "左"][f] : ""} 剩 ${wan(g.hpLeft[f])} / ${wan(hp)}`}
              >
                <span className="block h-full bg-rose-500 transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${Math.max(0, Math.min(100, (g.hpLeft[f] / hp) * 100))}%` }} />
              </span>
            ) : null,
          )}
          {!g && <span className="min-w-0 flex-1" />}
          {opening}
        </div>
      )}
      {notes && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
          {result?.gridIssues?.length ? (
            <span className="flex items-center gap-1 text-amber-800 dark:text-amber-300" title={result.gridIssues.map((x) => x.errors.join("\n")).join("\n")}>
              <TriangleAlert className="size-3.5" />石盤不合目前練度，分數偏高
            </span>
          ) : null}
          {doc.enemy?.length ? <span className="text-muted-foreground" title="改了出招之後, 敵方改照 AI">敵方出招照影片</span> : null}
        </div>
      )}
    </header>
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
