import { PageShell } from "@/components/page-shell";
import { PageHeadingSkeleton, Sk } from "@/components/skeletons";

/**
 * /axes 的載入骨架 (force-dynamic 的頁沒有 loading.tsx 就不會被 prefetch; AGENTS) —— 跟真的版面同構:
 *   components/axis/home/axes-home.tsx 的 Section (色條 + 標題 mb-1.5) + Grid (minmax(20.5rem,1fr) / 手機一欄, gap-2)
 *   components/axis/home/axis-card.tsx 的 AxisCard (border-2 p-2.5 gap-2: 關卡列 h-6 / 標題 / 三張 96px 卡 + 兩行名 / 分數列 h-7)
 *   「新增軸」那一格: 手機 min-h-14 的一條, 桌機跟卡片一樣高 (min-h-60)
 */
export default function Loading() {
  return (
    <main className="flex-1">
      <PageShell width="wide">
        <span className="sr-only" role="status">
          載入中
        </span>
        <PageHeadingSkeleton width="w-24" />
        <div className="space-y-6">
          {[2, 2].map((cards, s) => (
            <section key={s}>
              <div className="mb-1.5 flex h-5 items-center gap-2">
                <Sk className="h-4 w-1 rounded-full" />
                <Sk className="h-4 w-20" delay={s * 100} />
              </div>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(20.5rem,1fr))] gap-2 max-sm:grid-cols-1">
                {s === 0 ? <Sk className="min-h-14 rounded-xl sm:min-h-60" /> : null}
                {Array.from({ length: cards }, (_, i) => (
                  <CardSkeleton key={i} delay={(s * 3 + i) * 100} />
                ))}
              </div>
            </section>
          ))}
        </div>
      </PageShell>
    </main>
  );
}

function CardSkeleton({ delay }: { delay: number }) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border-2 border-border p-2.5">
      <div className="flex h-6 items-center gap-1.5">
        <Sk className="size-4 rounded-full" delay={delay} />
        <Sk className="h-3.5 w-40" delay={delay} />
      </div>
      <Sk className="h-5 w-48" delay={delay} />
      <div className="flex gap-2">
        {[0, 1, 2].map((p) => (
          <div key={p} className="w-24 shrink-0">
            <Sk className="aspect-square w-full rounded-xl" delay={delay + p * 50} />
            <div className="mt-0.5 h-[2.5em] pt-1 text-[10px] max-sm:text-xs">
              <Sk className="mx-auto h-2 w-16" delay={delay + p * 50} />
            </div>
          </div>
        ))}
      </div>
      <div className="flex h-7 items-center">
        <Sk className="h-5 w-24" delay={delay} />
      </div>
    </div>
  );
}
