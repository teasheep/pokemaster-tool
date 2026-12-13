import { PageShell } from "@/components/page-shell";
import { Sk } from "@/components/skeletons";
import { cn } from "@/lib/utils";

/**
 * 排軸頁的載入骨架 (force-dynamic 的頁沒有 loading.tsx 就不會被 prefetch; AGENTS) —— 跟 components/axis/editor/axis-editor.tsx 同構 (2026-12-13 照新版面重做):
 *   外框 = 同一個 section 的 class (手機 flex-col 剛好一個螢幕高 / 桌機 grid 左 2 右 3、xl 左邊 30rem; 四列 = 最上面一條 / 對手 / 中間 / 出招鍵)
 *   最上面一條 (stage-hero.tsx): 頭目 size-10 + 三行字 (11px / 15px / 11px) | 桌機 = 三對 (team-panel.tsx PairChip: 卡 w-16 xl:w-[4.5rem] + 名字 18px + 練度 h-5) + 裝備 + 帶入 | 分數 (1.35rem / lg 1.6rem + 一行 11px; 手機自己一行) | 右上角的鈕
 *     + 開場狀態那一行 (h-5, 觸控 32px; 道館戰才有, 骨架照道館戰畫)
 *   對手 (live-state.tsx FoeRow): 手機一隻一列 min-h-6; 桌機三隻並排 = 名字 + HP 條 h-2 + 剩多少 h-3.5 + 狀態一排 (reserve 21px)
 *   出招列表 (axis-list.tsx): 欄名 h-6 / lg:h-7 + 一列一招 (GRID 照抄)
 *   出招鍵 (battle-pad.tsx): 上面那一條 h-10 + 三對並排 (頭像列 h-8 / 觸控 h-10、狀態一排 17 / lg 19px、四招 2×2 = h-12 / 觸控 3.25rem / lg h-14) + 計量槽 mt-3 h-1.5
 *   桌機右邊中間 = 三對各打了幾成 (TeamShare)
 * 那幾個檔改版面, 這裡要跟著改 (量法: scratchpad 的 skel.mjs —— 骨架那一刻與內容長完各量一次)。
 */
// axis-list.tsx 的 GRID (那邊沒有 export; 欄寬改了這裡跟著改)
const GRID = "grid grid-cols-[2rem_1.5rem_minmax(0,1fr)_auto] items-center gap-x-2.5 lg:grid-cols-[2.5rem_1.75rem_minmax(0,1fr)_auto] lg:gap-x-3.5";

export default function Loading() {
  return (
    <main className="flex-1">
      <PageShell width="wide">
        <span className="sr-only" role="status">
          載入中
        </span>
        {/* 手機不畫站名列 (跟排軸頁同一個標記; 不然載入完那一刻整頁往上跳 57px) */}
        <span data-hide-site-header hidden />
        <section
          aria-hidden
          className="axis-ui -mt-1 flex h-[calc(100dvh-4rem-env(safe-area-inset-bottom))] min-h-[30rem] flex-col overflow-hidden sm:-mt-3 sm:h-[calc(100dvh-5.5rem)] lg:grid lg:h-[calc(100dvh-5rem)] lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:grid-rows-[auto_auto_minmax(0,1fr)_auto] xl:grid-cols-[30rem_minmax(0,1fr)]"
        >
          <Hero />
          <Foes />
          {/* 桌機右邊中間: 三對各打了幾成 */}
          <div className="relative min-h-0 max-lg:hidden lg:col-start-2 lg:row-start-3 lg:border-l lg:border-(--ax-line) lg:pl-1">
            <div className="mx-auto flex h-full w-full max-w-xl flex-col justify-center px-5 py-2">
              {[0, 1, 2].map((k) => (
                <div key={k} className="grid grid-cols-[2.25rem_5.5rem_minmax(0,1fr)_6.5rem] items-center gap-3 px-2 py-1">
                  <Sk className="size-9 rounded-[18%]" delay={300 + k * 100} />
                  <Sk className="h-3.5 w-14" delay={300 + k * 100} />
                  <Sk className="h-1.5 rounded-full" delay={300 + k * 100} />
                  <Sk className="h-3.5 w-10 justify-self-end" delay={300 + k * 100} />
                </div>
              ))}
            </div>
          </div>
          <List />
          <Pad />
        </section>
      </PageShell>
    </main>
  );
}

/** 最上面一條: 關卡 | (桌機) 三對 | 分數 | 右上角 + 開場狀態那一行 */
function Hero() {
  return (
    <div className="flex shrink-0 flex-col lg:col-span-2 lg:row-start-1">
      <header className="shrink-0 border-b border-(--ax-line) px-1 pb-2 lg:px-0 lg:pb-2.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 lg:flex-nowrap lg:gap-4">
          {/* 手機的「‹」 */}
          <span className="-ml-1.5 -mr-2 h-10 w-6 shrink-0 sm:hidden" />
          <Sk className="size-10 shrink-0 rounded-2xl" />
          <div className="min-w-0 flex-1 lg:w-52 lg:flex-none xl:w-60">
            <div className="flex h-3.5 items-center">
              <Sk className="h-2.5 w-28" />
            </div>
            <div className="flex h-[21px] items-center">
              <Sk className="h-4 w-20" delay={50} />
            </div>
            <div className="flex h-3.5 items-center">
              <Sk className="h-2.5 w-40 max-w-full" delay={100} />
            </div>
          </div>
          {/* 桌機: 三對 (卡 + 名字 + 練度) + 裝備 + 帶入我的練度 */}
          <div className="min-w-0 flex-1 max-lg:hidden">
            <div className="flex items-center gap-2">
              <ul className="grid min-w-0 flex-1 grid-cols-3">
                {[0, 1, 2].map((k) => (
                  <li key={k} className="flex min-w-0 items-center gap-2.5 border-l border-(--ax-line) px-2.5 first:border-l-0 first:pl-0">
                    <Sk className="aspect-square w-16 shrink-0 rounded-[18%] xl:w-[4.5rem]" delay={k * 100} />
                    <div className="min-w-0 flex-1">
                      <div className="flex h-[18px] items-center">
                        <Sk className="h-3 w-14" delay={k * 100} />
                      </div>
                      <div className="mt-1.5 flex h-5 items-center gap-1">
                        <Sk className="h-4 w-20" delay={k * 100 + 50} />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="flex items-center border-l border-(--ax-line) pl-1.5">
                <Sk className="h-11 w-[7.5rem] rounded-xl" delay={300} />
              </div>
              <Sk className="size-8 shrink-0 rounded-xl" delay={350} />
            </div>
          </div>
          {/* 分數 (手機: 排到最後、自己一行, 靠右) */}
          <div className="shrink-0 max-lg:order-last max-lg:flex max-lg:basis-full max-lg:justify-end lg:min-w-[8.5rem]">
            <div className="flex flex-col items-end">
              <div className="flex h-[1.35rem] items-center lg:h-[1.6rem]">
                <Sk className="h-5 w-36 lg:h-6 lg:w-40" delay={150} />
              </div>
              <div className="mt-1 flex h-3.5 items-center">
                <Sk className="h-2.5 w-24" delay={200} />
              </div>
            </div>
          </div>
          {/* 右上角: 匯出圖卡 / 分享 (+ 手機的頭像選單) */}
          <div className="-mr-1.5 flex shrink-0 items-center gap-0.5">
            <Sk className="size-8 rounded-lg" delay={250} />
            <Sk className="size-8 rounded-lg" delay={300} />
            <Sk className="ml-0.5 size-7 rounded-full sm:hidden" delay={350} />
          </div>
        </div>
        {/* 開場狀態 (道館戰) */}
        <div className="mt-1 flex h-5 items-center lg:pl-14 pointer-coarse:h-8">
          <Sk className="h-3 w-14" delay={250} />
        </div>
      </header>
    </div>
  );
}

/** 對手: 手機一隻一列 (名字 | 狀態 | HP); 桌機三隻並排 (名字 + HP 條 + 剩多少 + 一排狀態) */
function Foes() {
  return (
    <div className="shrink-0 border-b border-(--ax-line) px-3 py-1.5 lg:col-start-2 lg:row-start-2 lg:border-l lg:border-l-(--ax-line) lg:px-5 lg:pb-3 lg:pl-6 lg:pt-3">
      <div className="grid gap-y-1 lg:grid-cols-3 lg:gap-x-6 lg:gap-y-1.5">
        {[0, 1, 2].map((f) => (
          <div key={f} className="min-w-0">
            <div className="flex min-h-6 items-center gap-2 lg:hidden">
              <Sk className="h-3 w-16" delay={f * 80} />
              <span className="flex-1" />
              <span className="flex w-[7.25rem] shrink-0 flex-col items-end gap-1">
                <Sk className="h-2.5 w-10" delay={f * 80} />
                <Sk className="h-1 w-full rounded-full" delay={f * 80} />
              </span>
            </div>
            <div className="max-lg:hidden">
              <div className="flex h-[17.5px] items-center gap-1">
                <Sk className="h-3.5 w-20" delay={f * 80} />
                <Sk className="ml-auto h-3.5 w-10" delay={f * 80} />
              </div>
              <Sk className="mt-1.5 h-2 rounded-full" delay={f * 80 + 40} />
              <div className="mt-1 flex h-3.5 items-center">
                <Sk className="h-2.5 w-16" delay={f * 80 + 80} />
              </div>
              <div className="mt-2 h-[21px]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 出招列表: 欄名 + 一列一招 (桌機左邊, 從上到下) */
function List() {
  return (
    <div className="min-h-[9rem] flex-1 overflow-hidden lg:col-start-1 lg:row-span-3 lg:row-start-2 lg:min-h-0 lg:pr-3">
      <div className={cn(GRID, "h-6 border-b border-(--ax-line) px-2 lg:h-7")}>
        <Sk className="h-2 w-5 justify-self-end" />
        <span />
        <Sk className="h-2 w-9" />
        <Sk className="h-2 w-5 justify-self-end" />
      </div>
      <ol className="py-1.5">
        {Array.from({ length: 14 }, (_, i) => (
          <li key={i} className={cn(GRID, "min-h-11 px-2 py-1.5")}>
            <Sk className="h-3 w-7 justify-self-end" delay={i * 60} />
            <Sk className="size-6 rounded-[18%] lg:size-7" delay={i * 60} />
            <Sk className={cn("h-3.5", ["w-28", "w-20", "w-36", "w-24"][i % 4])} delay={i * 60} />
            <Sk className="h-3 w-14 justify-self-end" delay={i * 60} />
          </li>
        ))}
      </ol>
    </div>
  );
}

/** 出招鍵: 上面那一條 + 三對並排 (頭像列 / 狀態一排 / 四招 2×2) + 計量槽 */
function Pad() {
  return (
    <div className="shrink-0 border-t border-(--ax-line) px-1 pb-2 lg:col-start-2 lg:row-start-4 lg:border-l lg:pb-1 lg:pl-6 lg:pr-0">
      <div className="flex h-10 items-center gap-0.5">
        <Sk className="size-8 rounded-lg" />
        <Sk className="size-8 rounded-lg" delay={50} />
        <span className="mx-1.5 h-4 w-px shrink-0 bg-(--ax-line) lg:mx-3" />
        <span className="ml-auto flex items-center gap-0.5">
          <Sk className="h-8 w-14 rounded-lg lg:hidden" delay={100} />
          <Sk className="size-8 rounded-lg" delay={150} />
        </span>
      </div>
      <div className="grid grid-cols-3 gap-x-1.5 gap-y-1.5 sm:gap-x-2.5 lg:gap-x-5">
        {[0, 1, 2].map((k) => (
          <div key={k} className="grid min-w-0 gap-y-1.5">
            <div className="flex h-8 min-w-0 items-center gap-1 p-0.5 pointer-coarse:h-10">
              <Sk className="size-6 shrink-0 rounded-[18%] lg:size-7" delay={k * 100} />
              <Sk className="h-3 w-10" delay={k * 100} />
            </div>
            <div className="h-[17px] lg:h-[19px]" />
            <div className="grid grid-cols-2 gap-[3px] lg:gap-1.5">
              {[0, 1, 2, 3].map((m) => (
                <Sk key={m} className="h-12 rounded-[9px] pointer-coarse:h-[3.25rem] lg:h-14 lg:rounded-[11px]" delay={k * 100 + m * 40} />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex h-1.5 gap-1">
        {Array.from({ length: 6 }, (_, i) => (
          <Sk key={i} className="h-1.5 flex-1 rounded-full" delay={i * 60} />
        ))}
      </div>
    </div>
  );
}
