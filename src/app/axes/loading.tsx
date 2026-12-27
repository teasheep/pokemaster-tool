import { PageShell } from "@/components/page-shell";
import { PageHeadingSkeleton, Sk } from "@/components/skeletons";

/**
 * /axes 的載入骨架 (force-dynamic 的頁沒有 loading.tsx 就不會被 prefetch; AGENTS) —— 跟真的版面同構:
 *   components/axis/home/axes-home.tsx (2026-12-23 重排): 分頁籤一列 h-11 (右邊「新增軸」h-8 / 觸控 h-10) → 搜尋 / 排序 / 篩選 + 頁碼 py-1.5 → 種類 + 弱點 → 段頭 h-9 (手機跟頁碼同一行 h-10) → 清單
 *   components/axis/home/axes-filter-bar.tsx: 搜尋 w-72 / 排序 w-[118px] / 篩選 都是 h-8 (觸控 h-11); 種類分段 h-9 (觸控 h-11), 弱點 h-11; xl 起並排, 以下疊兩行; 面板預設收著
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
        <div>
          <div className="mb-1 flex h-11 items-center gap-6 border-b sm:mb-3 border-foreground/15">
            {[0, 1, 2].map((i) => (
              <Sk key={i} className="h-4 w-16" delay={i * 50} />
            ))}
            <Sk className="ml-auto h-8 w-20 rounded-full pointer-coarse:h-10 max-sm:w-10" />
          </div>
          <div className="flex items-center gap-2 py-1.5">
            <Sk className="h-8 w-72 pointer-coarse:h-11 max-sm:w-auto max-sm:flex-1" />
            <Sk className="h-8 w-[118px] pointer-coarse:h-11 max-sm:hidden" delay={50} />
            <Sk className="h-8 w-20 pointer-coarse:h-11" delay={80} />
            <Sk className="ml-auto h-8 w-36 rounded-lg max-sm:hidden" delay={100} />
          </div>
          <div className="mb-1 flex flex-col gap-2 sm:mb-2 sm:mt-1 xl:flex-row xl:items-center xl:gap-5">
            <Sk className="h-9 w-[25rem] rounded-[10px] max-sm:w-full pointer-coarse:h-11" delay={100} />
            <Sk className="h-11 w-full max-w-[45rem] rounded-xl" delay={150} />
          </div>
          <div className="h-9 border-t border-(--ax-line) max-sm:pointer-coarse:h-10" />
          <ul className="divide-y divide-(--ax-line)">
            {Array.from({ length: 16 }, (_, i) => (
              <RowSkeleton key={i} delay={(i % 6) * 100} />
            ))}
          </ul>
        </div>
      </PageShell>
    </main>
  );
}

/** 一份軸一列 (AxisRow 的格線照抄; 手機: 三對在字的底下, 分數在右上) */
function RowSkeleton({ delay }: { delay: number }) {
  return (
    <li className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-3 py-2.5 max-lg:gap-y-2 lg:grid-cols-[2rem_auto_minmax(0,1fr)_7.5rem_9.5rem_auto] lg:gap-x-5">
      <Sk className="size-8 rounded-full max-lg:row-span-2 max-lg:row-start-1" delay={delay} />
      <span className="flex shrink-0 items-center gap-1 max-lg:col-start-2 max-lg:row-start-2">
        {[0, 1, 2].map((p) => (
          <Sk key={p} className="size-14 rounded-[18%] sm:size-16" delay={delay + p * 50} />
        ))}
      </span>
      <span className="min-w-0 max-lg:col-span-2 max-lg:col-start-2 max-lg:row-start-1">
        <span className="flex h-5 items-center">
          <Sk className="h-3.5 w-64 max-w-full" delay={delay} />
        </span>
        <span className="mt-0.5 flex h-4 items-center">
          <Sk className="h-3 w-44 max-w-full" delay={delay} />
        </span>
      </span>
      {/* 機率 / 難易度那兩格 (我的軸可能還沒有): 只佔寬 */}
      <span className="max-lg:hidden" />
      <span className="col-start-3 row-start-2 flex h-5 items-center justify-end self-start lg:col-start-auto lg:row-start-auto lg:self-center">
        <Sk className="h-4 w-16 lg:w-20" delay={delay} />
      </span>
      {/* 右邊的鈕 (權限 / 影片 / 更多): 不畫, 只佔一樣的寬 —— 手機在右下角, 跟分數同一欄 */}
      <span className="col-start-3 row-start-2 h-[52px] w-24 self-end pointer-coarse:h-16 lg:col-start-auto lg:row-start-auto lg:h-7 lg:w-[4.5rem] lg:self-center" />
    </li>
  );
}
