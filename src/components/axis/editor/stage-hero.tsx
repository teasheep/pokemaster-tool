"use client";

// 排軸頁最上面: 這一關 (弱點屬性 / VS 誰 / 立繪) + 分數
//   2026-12-10 使用者:「醜 / 陽春」—— 改成像遊戲選關卡那張卡; 分數改了會「跑」到新的數字 (開了減少動態就直接換)
//   2026-12-11 使用者:「整個頁面不要那麼多資訊」「隨機RNG的部分要標清楚」→ 拿掉拍招順序那一串 (出招列表的拍招本來就有金色六角);
//   分數底下那一行 = 照機率會落在的範圍 (骰子), 道館戰另外寫打倒 / 沒打倒 + 分數
//   自己沒有框: 外面整塊「戰鬥畫面」是一張卡 (axis-editor), 這裡只用一條細線跟出招列表分開
//   右上角 = 這份軸的動作 (自己的: 分享 modal; 別人的: 存到我的軸) —— 2026-12-11 使用者:「分享權限這種就應該去右上角然後跳 modal」
//   道館戰: HP 那一排的右邊 = 開場狀態 (接力留下來的 HP / 能力 / 抵抗 / 異常 + 聲援), 點了開 modal
//   2026-12-12 使用者:「上面不重要的內容可以縮很小 放著就好」「整個畫面不需要再一層東西包著」→ 一條細的頂欄:
//     桌機一行 = 關卡 (立繪 + VS 誰) | 三對的練度 (below, 縮小) | 分數 | 圖卡 / 分享; 手機 = 關卡 + 分數一行, 開場狀態在下面一小行
//     分數照樣一眼看得到 (最大的字), 其他都是小字
//   2026-12-13 重排: 三對搬到出招鍵上面 (站在自己的招式上, 照遊戲), 提醒 (石盤不合練度 / 敵方照影片) 搬進最下面的資訊卡 (axis-info.tsx)
//     → 這一條只剩 關卡 | 分數 | 圖卡 / 分享 (使用者:「QA 排軸 / 看影片 傷害照影片 … 都可以藏進某個需要展開的資訊卡內 放最下面」)
import { useEffect, useRef, useState } from "react";
import { Dices, Loader2, TriangleAlert } from "lucide-react";

import { typeIconUrl, TYPE_LABELS } from "@/data/sync-pairs";
import { modeOf, type AxisDoc } from "@/lib/axis/doc";
import type { EngineResult } from "@/lib/axis/engine-types";
import { gapText, heroGap } from "@/lib/axis/video-gap";
import { cn } from "@/lib/utils";
import { typeOfId } from "../team/team-state";
import { scaleRange, wan, wanRange } from "./format";

/** 這一關 (page.tsx 從引擎的關卡清單算好) */
export type StageHeroData = {
  /** 激鬥訓練 · 12/12 第 2 關 */
  sub: string;
  /** VS 莎娜 */
  boss: string;
  weakId: number | null;
  /** 這一輪是推定的 (遊戲資料還沒到): 「沿用 Ex12」 */
  guess?: string;
  /** 頭目的訓練家立繪 (actorId); 沒有就不畫 */
  art: string | null;
  /** 每一隻對手的名字 (引擎的順序: 中 / 右 / 左) —— 關卡清單裡就有, 沒登入叫不了 /api/axis/stage 也畫得出來 */
  foes?: string[];
  /** 每一隻對手的臉 (訓練家立繪 actor + 寶可夢 actor) 與訓練家的名字 —— 對手那一排畫「臉 + 寶可夢」, 名字寫「訓練家 & 寶可夢」 */
  foeFaces?: { trainer: string | null; monster: string | null; trainerName: string | null }[];
};

export function StageHero({
  hero, title, result, error, computing, doc, action, corner, lead, opening, info, showHp = true, details,
}: {
  hero: StageHeroData;
  /** 使用者取的名字 (沒取 = 空字串) */
  title: string;
  result: EngineResult | null;
  error?: string;
  computing: boolean;
  doc: AxisDoc;
  /** 右上角 (自己的: 分享; 別人的: 存到我的軸) */
  action?: React.ReactNode;
  /** 手機第一行最右邊 (頭像選單) */
  corner?: React.ReactNode;
  /** 最左邊 (手機: 「‹」回排軸工具 —— 站名列在這一頁收起來了) */
  lead?: React.ReactNode;
  /** 道館戰: HP 那一排的右邊 (開場狀態) */
  opening?: React.ReactNode;
  /** 標題旁邊的 ⓘ (這份軸的資訊: 作者 / 影片 / 備註…, axis-info.tsx) */
  info?: React.ReactNode;
  /** 畫不畫最後剩多少 HP 的那幾條 (排軸頁: 不畫 —— 對手那一排已經有「這一刻」的 HP) */
  showHp?: boolean;
  /** 分數旁邊的「明細」(axis-details.tsx) */
  details?: React.ReactNode;
}) {
  const ty = typeOfId(hero.weakId);
  const g = result?.gym;
  // 影片軸: 影片分數不在引擎區間內 → 琥珀色 + 差幾 % (12/14 使用者:「這種跑完有落差的 要做出提示」); 道館戰比的是分數
  const range: [number, number] | null = result
    ? result.lo != null && result.hi != null ? [result.lo, result.hi] : scaleRange(result.score, result.rows)
    : null;
  const gap =
    !doc.videoScore || !result ? null
    : modeOf(doc.dcId) === "gvg" ? (g?.points != null ? heroGap(doc.videoScore, g.points, g.points) : null)
    : range ? heroGap(doc.videoScore, range[0], range[1]) : null;
  // 道館戰最大的字 = 分 (首頁、圖卡同一個單位; 12/23 W04), 傷害區間放小字
  const points = g?.points ?? null;
  const GAP = "text-amber-800 dark:text-amber-300";
  return (
    <header className="shrink-0 border-b border-(--ax-line) px-1 pb-2 lg:px-0 lg:pb-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 lg:flex-nowrap lg:gap-4">
        {lead}
        {/* 頭目立繪 + 弱點屬性 (像選關卡那張卡); 沒有立繪 (NPC) 就只放屬性 */}
        <span className="relative size-10 shrink-0">
          {hero.art ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/reference/trainer/${hero.art}_128.webp`} alt="" draggable={false} className="size-full rounded-2xl bg-(--ax-fill-2) object-cover object-top" />
          ) : (
            <span className="block size-full rounded-2xl bg-(--ax-fill-2)" />
          )}
          {ty && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={typeIconUrl(ty)}
              alt={`弱點 ${TYPE_LABELS[ty]}`}
              title={`弱點 ${TYPE_LABELS[ty]}`}
              className={cn("absolute rounded-full bg-background", hero.art ? "-bottom-1 -right-1 size-5 ring-2 ring-background" : "inset-0 m-auto size-7")}
            />
          )}
        </span>
        <div className="min-w-0 flex-1 lg:w-52 lg:flex-none xl:w-60">
          {/* 輪次與張數 (粗體那幾段) 一定看得到: 手機不寫賽事名 (第五次道館戰), 再擠就省略第幾關 */}
          <p className="flex min-w-0 gap-x-2 overflow-hidden whitespace-nowrap text-[11px] leading-tight text-(--ax-sub)">
            {hero.sub.split(" · ").map((part, i, all) => (
              <span
                key={i}
                title={part === "推定" ? hero.guess : undefined}
                className={cn(
                  /^(R\d|Ex\d|\d+ 張|推定)/.test(part) ? "shrink-0 font-semibold text-foreground" : "min-w-0 shrink truncate",
                  i === 0 && all.length > 2 && "max-sm:hidden",
                )}
              >
                {part}
              </span>
            ))}
          </p>
          <div className="flex min-w-0 items-center gap-1">
            <h1 className="truncate text-[15px] font-semibold leading-snug tracking-tight">{hero.boss}</h1>
            {info}
          </div>
          {title && <p className="line-clamp-2 text-[11px] leading-tight text-(--ax-sub) lg:truncate">{title}</p>}
        </div>
        {/* 手機: 這一塊排到最後、自己一行 (12/12 sim: 原本跟關卡 / 標題擠同一行, 360 寬只剩「1… 第…」「VS …」「TYJor…」) */}
        <div className="shrink-0 text-right max-lg:order-last max-lg:flex max-lg:items-end max-lg:justify-end max-lg:gap-3 max-sm:min-w-0 max-sm:flex-1 max-sm:flex-col max-sm:gap-0 sm:max-lg:basis-full lg:ml-auto lg:min-w-[8.5rem]">
          {error ? (
            <span className="flex max-w-[11rem] items-center text-balance sm:max-w-[16rem] gap-1 text-xs text-destructive"><TriangleAlert className="size-3.5 shrink-0" />{error}</span>
          ) : result && doc.script.length ? (
            <div className="ml-auto">
              {/* 算的期間: 分數照舊 (不淡), 旁邊一顆小轉圈 —— 絕對定位, 出現 / 消失時分數不會被推 (原本插在前面, 每點一招分數左右晃一下) */}
              <div className="flex items-center justify-end gap-2.5">
              <div className="relative flex items-center justify-end text-[1.35rem] font-medium tabular-nums leading-none tracking-tight lg:text-[1.75rem]">
                {computing && <Loader2 aria-label="計算中" className="absolute -left-5 top-1/2 size-3.5 -translate-y-1/2 animate-spin text-(--ax-faint)" />}
                {points != null ? <><Tween values={[points, points]} exact /><span className="ml-1 text-sm">分</span></> : <Tween values={range!} />}
              </div>
              {details}
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-end gap-x-2.5 whitespace-nowrap text-[11px] tabular-nums leading-tight text-(--ax-sub)">
                {points != null && <span>{wanRange(range![0], range![1])}</span>}
                {/* 骰子浮動 (2026-12-16 使用者:「骰子骰到降防的這種運氣事件 就是不影響軸 但會讓傷害浮動的 可以嘗試在UI裡面標註顯示」):
                    要害 / 降對手能力 / 隨機挑能力 全好 ~ 全壞時的總分 (引擎 diceRange); 改過的開關照使用者的 */}
                {result.dice && (
                  <span className="inline-flex items-center gap-0.5">
                    <Dices aria-label="骰子" className="size-3 shrink-0" />
                    <span className="font-semibold text-foreground">{wanRange(result.dice.lo, result.dice.hi)}</span>
                  </span>
                )}
                {/* 影片軸: 影片上的分數並排 (12/12 sim / gym: 標題寫 87.8M、這裡寫 4,359–4,843萬, 看不出差多少) */}
                {/* 道館戰的影片分數是「分」(100,000 = 三隻打光, 跟「打倒 X 分」同一個單位; sim 7elx), 傷害挑戰 / 激鬥是傷害 */}
                {doc.videoScore ? (
                  modeOf(doc.dcId) === "gvg" ? (
                    <span className={cn(gap != null && GAP)}>
                      影片 <span className={cn("font-semibold", gap == null && "text-foreground")}>{doc.videoScore.toLocaleString("en-US")}</span>
                      {points == null && " 分"}
                      {gap != null && <span className="ml-1 font-semibold">{gapText(gap)}</span>}
                    </span>
                  ) : (
                    <span className={cn(gap != null && GAP)} title={`影片 ${doc.videoScore.toLocaleString("en-US")}`}>
                      影片 <span className={cn("font-semibold", gap == null && "text-foreground")}>{wan(doc.videoScore)}</span>
                      {gap != null && <span className="ml-1 font-semibold">{gapText(gap)}</span>}
                    </span>
                  )
                ) : null}
                {g && (
                  <span>
                    <span className={g.cleared ? "font-medium text-[oklch(0.5_0.12_155)] dark:text-[oklch(0.78_0.13_155)]" : "font-medium text-(--ax-foe)"}>{g.cleared ? "打倒" : "未打倒"}</span>
                  </span>
                )}
              </div>
            </div>
          ) : (
            <span className="text-xs text-(--ax-sub)">{doc.team.length ? "尚未設定出招" : "選擇拍組"}</span>
          )}
        </div>
        {corner && <span className="flex shrink-0 sm:hidden">{corner}</span>}
        {/* 手機: 名字給滿第一行 (原本跟按鈕擠, 只剩「VS 小…」), 按鈕與分數在第二行 */}
        <span aria-hidden className="order-1 h-0 basis-full sm:hidden" />
        {action && <div className="shrink-0 max-sm:order-2">{action}</div>}
      </div>
      {g && showHp && (
        <div className="mt-2 flex items-center gap-1.5">
          {showHp && g?.hpMax.map((hp, f) =>
            hp > 0 ? (
              <span
                key={f}
                className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-(--ax-fill-2)"
                title={`${g.hpMax.length > 1 ? ["中", "右", "左"][f] : ""} 剩 ${wan(g.hpLeft[f])} / ${wan(hp)}`}
              >
                <span className="block h-full bg-rose-500 transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${Math.max(0, Math.min(100, (g.hpLeft[f] / hp) * 100))}%` }} />
              </span>
            ) : null,
          )}
        </div>
      )}
      {opening && <div className="mt-1 flex min-w-0 items-center gap-x-3 text-[11px] lg:pl-14">{opening}</div>}
    </header>
  );
}

/** 總分 (區間 低–高, 使用者 12/12:「傷害要是區間」) 跑到新的值 (0.5 秒, 先快後慢); 兩頭一起跑 */
function Tween({ values, exact = false }: { values: [number, number]; /** 寫完整的數字 (道館戰的分), 不寫「萬」 */ exact?: boolean }) {
  const [lo, hi] = values;
  const [shown, setShown] = useState<[number, number]>([lo, hi]);
  const from = useRef<[number, number]>([lo, hi]);
  useEffect(() => {
    const [s0, s1] = from.current;
    if (s0 === lo && s1 === hi) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      from.current = [lo, hi];
      const id = requestAnimationFrame(() => setShown([lo, hi]));
      return () => cancelAnimationFrame(id);
    }
    const t0 = performance.now();
    let id = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / 500);
      const e = 1 - Math.pow(1 - p, 3);
      const v: [number, number] = [s0 + (lo - s0) * e, s1 + (hi - s1) * e];
      from.current = v;
      setShown(v);
      if (p < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [lo, hi]);
  return <span className="whitespace-nowrap">{exact ? Math.round(shown[1]).toLocaleString("en-US") : wanRange(shown[0], shown[1])}</span>;
}
