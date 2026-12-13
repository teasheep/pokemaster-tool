import { PageShell } from "@/components/page-shell";
import { FilterBarSkeleton, PairWallSkeleton, Sk } from "@/components/skeletons";

/**
 * 分享頁的載入骨架 — 版面對照 shared-collection.tsx:
 *   擁有者頭像 (56px) + 標題 + 統計一行 → 篩選列 → 顯示筆數 → 卡片牆。
 * 這頁的 page.tsx 自己包了 main + PageShell, fallback 要跟著包同一層。
 * 訪客常常是第一次進站 (沒有快取), 這支被看到的機會其實最高。
 *
 * 標題那一塊: h1 是 text-2xl (行高 32px) + 統計 mt-0.5 text-sm (20px) = 54px。
 * 那一段字沒有 min-w-0, 寬度就是統計那一行的長度 (約 330px) —— 手機上放不下頭像旁邊,
 * 會整段換到頭像下面 (gap-3)。骨架的字塊給一樣的寬度 (22rem, 窄的時候 max-w-full),
 * 手機才會跟著換行, 不然內容一到整頁往下推 66px。
 * 卡片牆包 min-h-dvh: 骨架比螢幕短的話頁尾會先露出來, 內容一到再被推下去。
 */
export default function Loading() {
  return (
    <main className="flex-1">
      <PageShell>
        <span className="sr-only" role="status">
          載入中
        </span>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Sk className="h-14 w-14 shrink-0 rounded-full" />
            <div className="w-[22rem] max-w-full">
              <div className="flex h-8 items-center">
                <Sk className="h-7 w-56" delay={100} />
              </div>
              <div className="mt-0.5 flex h-5 items-center">
                <Sk className="h-4 w-72 max-w-full" delay={200} />
              </div>
            </div>
          </div>

          <FilterBarSkeleton />
          <Sk className="h-4 w-20" delay={300} />
          <div className="min-h-dvh">
            <PairWallSkeleton />
          </div>
        </div>
      </PageShell>
    </main>
  );
}
