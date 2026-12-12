import { PageShell } from "@/components/page-shell";
import { PageHeadingSkeleton, Sk } from "@/components/skeletons";

/**
 * /axes 的載入骨架 (force-dynamic 的頁沒有 loading.tsx 就不會被 prefetch; AGENTS) —— 跟真的版面同構:
 *   components/axis/home/axes-filter-bar.tsx 的篩選 (2026-12-13): 種類分段 h-9 (手機整條) + 搜尋 h-9 / 觸控都是 h-11; 屬性一排 h-11 (全部 + 18 個 w-9)
 *   components/axis/home/axes-home.tsx 的 Section (h-10 標題列 + 底線) + List (一份軸一列, divide-y; 2026-12-12 起不是卡片格)
 *   components/axis/home/axis-card.tsx 的 AxisRow (py-2.5: 屬性 size-8 | 三對 size-16 卡 (手機 size-14, 在字底下) | 標題 h-5 + 關卡 h-4 | 誰的 | 分數)
 */
export default function Loading() {
  return (
    <main className="flex-1">
      <PageShell width="wide">
        <span className="sr-only" role="status">
          載入中
        </span>
        <PageHeadingSkeleton width="w-24" />
        <div className="space-y-8">
          <div className="mb-5 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Sk className="h-9 w-[21.5rem] rounded-[10px] max-sm:w-full pointer-coarse:h-11" />
              <Sk className="h-9 min-w-0 flex-1 rounded-lg sm:max-w-72 pointer-coarse:h-11" delay={50} />
            </div>
            <div className="-mx-3 flex gap-0.5 overflow-hidden px-3 sm:mx-0 sm:px-0">
              <Sk className="h-11 w-11 shrink-0 rounded-xl" delay={100} />
              {Array.from({ length: 18 }, (_, i) => (
                <Sk key={i} className="h-11 w-9 shrink-0 rounded-xl" delay={100 + i * 20} />
              ))}
            </div>
          </div>
          {[3, 2].map((rows, s) => (
            <section key={s}>
              <div className="flex h-10 items-center gap-2 border-b border-foreground/15">
                <Sk className="h-4 w-20" delay={s * 100} />
                {s === 0 ? <Sk className="ml-auto h-8 w-20 rounded-full" /> : null}
              </div>
              <ul className="divide-y divide-(--ax-line)">
                {Array.from({ length: rows }, (_, i) => (
                  <RowSkeleton key={i} delay={(s * 3 + i) * 100} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      </PageShell>
    </main>
  );
}

function RowSkeleton({ delay }: { delay: number }) {
  return (
    <li className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-3 py-2.5 sm:grid-cols-[2rem_auto_minmax(0,1fr)_minmax(0,11rem)_8rem_auto] sm:gap-x-5">
      <Sk className="size-8 rounded-full" delay={delay} />
      <span className="flex gap-1 max-sm:hidden">
        {[0, 1, 2].map((p) => (
          <Sk key={p} className="size-16 rounded-[18%]" delay={delay + p * 50} />
        ))}
      </span>
      <span className="min-w-0">
        <Sk className="h-4 w-48 max-w-full" delay={delay} />
        <Sk className="mt-1.5 h-3 w-36 max-w-full" delay={delay} />
        <span className="mt-2 flex gap-1 sm:hidden">
          {[0, 1, 2].map((p) => (
            <Sk key={p} className="size-14 rounded-[18%]" delay={delay + p * 50} />
          ))}
        </span>
      </span>
      <Sk className="h-3 w-24 max-sm:hidden" delay={delay} />
      <Sk className="ml-auto h-4 w-20 self-start sm:self-center" delay={delay} />
      <span className="w-[4.5rem] max-sm:hidden" />
    </li>
  );
}
