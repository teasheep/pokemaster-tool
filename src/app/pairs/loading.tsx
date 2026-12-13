import { PageShell } from "@/components/page-shell";
import {
  FilterBarSkeleton,
  PageHeadingSkeleton,
  PairWallSkeleton,
  ScopeRowSkeleton,
} from "@/components/skeletons";

/**
 * /pairs 的載入骨架 — 版面對照 pairs-hub.tsx (登入且有道館的那一種, 20 位成員平常看到的):
 *   標題 (匯出 CSV size="sm" h-7 / 分享 預設尺寸 h-8) → 道館拍組 / 所有遊戲拍組 + 「顯示全部 / 只看我持有的」
 *   → 篩選列 (含「顯示」) → 卡片牆。
 * 這頁的 page.tsx 自己包了 main + PageShell (道館子頁才是 layout 包), fallback 要跟著包同一層,
 * 否則載入中與載入後的內容寬度會差一大截。
 * 卡牆給 min-h-dvh: 真的卡牆 (幾十到幾百張) 一定比螢幕長; 骨架比螢幕矮的話頁尾先出現在畫面裡,
 * 內容長出來時被推下去。灰卡數量照舊封頂, 多的是留白。
 */
export default function Loading() {
  return (
    <main className="flex-1">
      <PageShell>
        <span className="sr-only" role="status">
          載入中
        </span>
        <div className="space-y-4">
          <PageHeadingSkeleton width="w-20" actions={["h-7 w-[5.5rem]", "h-8 w-[4.5rem]"]} />
          <ScopeRowSkeleton />
          <FilterBarSkeleton show />
          <div className="min-h-dvh">
            <PairWallSkeleton sections={3} cards={8} />
          </div>
        </div>
      </PageShell>
    </main>
  );
}
