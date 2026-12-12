import { PageShell } from "@/components/page-shell";
import { Sk } from "@/components/skeletons";

/**
 * 排軸頁的載入骨架 (force-dynamic 的頁沒有 loading.tsx 就不會被 prefetch; AGENTS) —— 跟 components/axis/editor/axis-editor.tsx 同構:
 *   標題列 (text-xl/2xl 標題 + 一行關卡) → 總傷害那一條 (rounded-xl border px-3 py-2) →
 *   隊伍 (整隊裝備 h-9 + 三格 96px 卡) → 出招表 (一列 h-12) | 桌機右邊 22rem 的出招鍵
 */
export default function Loading() {
  return (
    <main className="flex-1">
      <PageShell width="wide">
        <span className="sr-only" role="status">
          載入中
        </span>
        {/* 手機不畫站名列 (跟排軸頁同一個標記; 不然載入完那一刻整頁往上跳 57px) */}
        <span data-hide-site-header hidden />
        <div className="space-y-3 sm:space-y-4">
          <div className="space-y-1 px-1">
            <Sk className="h-7 w-56 sm:h-8" />
            <Sk className="h-4 w-40" delay={80} />
          </div>
          <Sk className="h-[4.25rem] rounded-xl" delay={120} />
          <div className="space-y-3">
            <div className="flex justify-between">
              <Sk className="h-9 w-44 rounded-lg" />
              <Sk className="h-9 w-28 rounded-lg" />
            </div>
            <div className="grid grid-cols-3 justify-items-center gap-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex flex-col items-center gap-1.5">
                  <Sk className="size-24 rounded-xl" delay={i * 100} />
                  <Sk className="h-3.5 w-20" delay={i * 100} />
                </div>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
            <div className="overflow-hidden rounded-xl border bg-card">
              <div className="h-24 border-b" />
              {Array.from({ length: 8 }, (_, i) => (
                <div key={i} className="flex h-12 items-center gap-2 border-b px-2 last:border-b-0">
                  <Sk className="h-4 w-4" delay={i * 60} />
                  <Sk className="size-9 rounded-md" delay={i * 60} />
                  <Sk className="h-4 w-32" delay={i * 60} />
                </div>
              ))}
            </div>
            <Sk className="hidden h-36 rounded-xl lg:block" delay={200} />
          </div>
        </div>
      </PageShell>
    </main>
  );
}
