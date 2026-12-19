import { PageShell } from "@/components/page-shell";
import { PageHeadingSkeleton, Sk } from "@/components/skeletons";

/**
 * /axes 的載入骨架 (force-dynamic 的頁沒有 loading.tsx 就不會被 prefetch; AGENTS) —— 跟真的版面同構:
 *   components/axis/home/axes-filter-bar.tsx 的篩選 (2026-12-13): 種類分段 h-9 (手機整條) + 搜尋 h-9 / 觸控都是 h-11; 屬性一排 h-11 (全部 + 18 個 w-9)
 *     12/14 加: 排序分段 (同一列最右邊, h-9 / 觸控 h-11) + 拍組一排 (p-1 + 卡面 size-10 + 數字 = 61px; 觸控卡面 size-12 = 69px)
 *   components/axis/home/axes-home.tsx 的 Section (h-10 標題列 + 底線; 「新增軸」h-8 / 觸控 h-10) + List (一份軸一列, divide-y; 2026-12-12 起不是卡片格)
 *   components/axis/home/axis-card.tsx 的 AxisRow (py-2.5: 屬性 size-8 | 三對 size-16 卡 (手機 size-14, 在字底下 mt-2) | 標題 h-5 + 關卡 mt-0.5 h-4 | 誰的 | 分數 h-5 | 右邊的鈕)
 *   列數: 影片軸大家都看得到而且有十幾二十支, 內容一定比一個螢幕長 —— 骨架也要比螢幕長 (2560×1440 也是),
 *   不然頁尾先出現在畫面裡、內容長出來時被推下去 (2026-12-13 量到 1440×900 的 layout shift 0.067 就是這個)。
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
              <Sk className="ml-auto h-9 w-[5.75rem] rounded-[10px] pointer-coarse:h-11" delay={80} />
            </div>
            <div className="-mx-3 flex gap-0.5 overflow-hidden px-3 sm:mx-0 sm:px-0">
              <Sk className="h-11 w-11 shrink-0 rounded-xl" delay={100} />
              {Array.from({ length: 18 }, (_, i) => (
                <Sk key={i} className="h-11 w-9 shrink-0 rounded-xl" delay={100 + i * 20} />
              ))}
            </div>
            <div className="-mx-3 flex items-end gap-1 overflow-hidden px-3 sm:mx-0 sm:px-0">
              <Sk className="h-7 w-24 shrink-0 self-center rounded-full pointer-coarse:h-11" delay={150} />
              {Array.from({ length: 16 }, (_, i) => (
                <Sk key={i} className="h-[61px] w-12 shrink-0 rounded-xl pointer-coarse:h-[69px] pointer-coarse:w-14" delay={150 + i * 20} />
              ))}
            </div>
          </div>
          {/* 我的軸 / 影片軸 */}
          {[3, 10].map((rows, s) => (
            <section key={s}>
              <div className="flex h-10 items-center gap-2 border-b border-foreground/15">
                <Sk className="h-4 w-20" delay={s * 100} />
                {s === 0 ? <Sk className="ml-auto h-8 w-20 rounded-full pointer-coarse:h-10" /> : null}
              </div>
              <ul className="divide-y divide-(--ax-line)">
                {Array.from({ length: rows }, (_, i) => (
                  <RowSkeleton key={i} who={s > 0} delay={s * 50 + (i % 6) * 100} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      </PageShell>
    </main>
  );
}

/** 一份軸一列 (AxisRow 的格線照抄; 手機: 三對在字的底下, 分數在右上) */
function RowSkeleton({ who, delay }: { who: boolean; delay: number }) {
  return (
    <li className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-3 py-2.5 sm:grid-cols-[2rem_auto_minmax(0,1fr)_minmax(0,11rem)_9.5rem_auto] sm:gap-x-5">
      <Sk className="size-8 rounded-full" delay={delay} />
      <span className="flex shrink-0 items-center gap-1 max-sm:hidden">
        {[0, 1, 2].map((p) => (
          <Sk key={p} className="size-16 rounded-[18%]" delay={delay + p * 50} />
        ))}
      </span>
      <span className="min-w-0">
        <span className="flex h-5 items-center">
          <Sk className="h-3.5 w-64 max-w-full" delay={delay} />
        </span>
        <span className="mt-0.5 flex h-4 items-center">
          <Sk className="h-3 w-44 max-w-full" delay={delay} />
        </span>
        <span className="mt-2 flex items-center gap-1 sm:hidden">
          {[0, 1, 2].map((p) => (
            <Sk key={p} className="size-14 rounded-[18%]" delay={delay + p * 50} />
          ))}
        </span>
      </span>
      <span className="flex min-w-0 items-center max-sm:hidden">{who ? <Sk className="h-3 w-24" delay={delay} /> : null}</span>
      <span className="col-start-3 row-start-1 flex h-5 items-center justify-end self-start sm:col-start-auto sm:row-start-auto sm:self-center">
        <Sk className="h-4 w-16 sm:w-20" delay={delay} />
      </span>
      {/* 右邊的鈕 (權限 / 影片 / 更多): 不畫, 只佔一樣的寬 —— 手機在右下角, 跟分數同一欄 */}
      <span className="col-start-3 row-start-1 h-7 w-24 self-end pointer-coarse:h-10 sm:col-start-auto sm:row-start-auto sm:w-[4.5rem] sm:self-center" />
    </li>
  );
}
