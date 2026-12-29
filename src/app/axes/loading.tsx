import { PageShell } from "@/components/page-shell";
import { PageHeadingSkeleton, Sk } from "@/components/skeletons";

/**
 * /axes 的載入骨架 (force-dynamic 的頁沒有 loading.tsx 就不會被 prefetch; AGENTS) —— 跟真的版面同構:
 *   components/axis/home/axes-home.tsx (2026-12-23 重排, 12/27 第二輪): 標題右邊「新增軸」h-8 → 分頁籤一列 h-11 → 搜尋 / 排序 / 篩選 + 頁碼 py-1.5 → 種類 + 弱點 → 段頭 h-9 (手機跟排序同一行 h-11) → 清單
 *   components/axis/home/axes-filter-bar.tsx: 搜尋 w-72 / 排序 w-36 / 篩選 都是 h-8 (觸控 h-11); 種類分段 h-9 (觸控 h-11), 弱點 h-11; xl 起並排, 以下疊兩行; 面板預設收著
 *   components/axis/home/axis-card.tsx 的 AxisRow (py-3: 屬性 size-10 | 小字 h-4 + 主標 h-6 + 作者 h-5 | 三對 size-16 卡 (手機 size-14) | 標籤 h-6 (觸控 h-7) | 分數 h-9 | 操作 h-8 (觸控 h-9))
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
        {/* 手機沒有標題那一行, 新增軸在分頁籤右邊 (12/29) */}
        <div className="max-sm:hidden">
          <PageHeadingSkeleton width="w-24" actions={["h-8 w-[5.25rem]"]} />
        </div>
        <div>
          <div className="mb-1 flex h-11 items-center gap-6 border-b sm:mb-3 border-foreground/15 max-sm:-mt-2">
            {[0, 1, 2].map((i) => (
              <Sk key={i} className="h-4 w-16 sm:w-24" delay={i * 50} />
            ))}
            <Sk className="ml-auto size-9 rounded-full sm:hidden" delay={150} />
          </div>
          <div className="flex items-center gap-2 py-1.5">
            <Sk className="h-8 w-72 pointer-coarse:h-11 max-sm:w-auto max-sm:flex-1" />
            <Sk className="h-8 w-36 pointer-coarse:h-11 max-sm:hidden" delay={50} />
            <Sk className="h-8 w-20 pointer-coarse:h-11" delay={80} />
            <Sk className="ml-auto h-8 w-36 rounded-lg max-sm:hidden" delay={100} />
          </div>
          <div className="mb-1 flex flex-col gap-2 sm:mb-2 sm:mt-1 xl:flex-row xl:items-center xl:gap-5">
            <Sk className="h-9 w-[25rem] rounded-[10px] max-sm:w-full pointer-coarse:h-11" delay={100} />
            <Sk className="h-11 w-full max-w-[45rem] rounded-xl max-sm:hidden" delay={150} />
          </div>
          <div className="h-9 border-t border-(--ax-line) max-sm:h-11" />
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

/** 一份軸一列 (AxisRow 的格線照抄) */
function RowSkeleton({ delay }: { delay: number }) {
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-3 md:grid-cols-[auto_minmax(0,1fr)_auto_auto] xl:grid-cols-[auto_16.5rem_auto_minmax(0,1fr)_12rem_12.5rem] xl:gap-x-4">
      <Sk className="size-10 rounded-full" delay={delay} />
      <span className="min-w-0 max-md:col-span-2">
        <span className="flex h-4 items-center">
          <Sk className="h-3 w-36 max-w-full" delay={delay} />
        </span>
        <span className="flex h-6 items-center">
          <Sk className="h-4 w-44 max-w-full" delay={delay} />
        </span>
        <span className="flex h-5 items-center">
          <Sk className="h-3 w-28 max-w-full" delay={delay} />
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1 max-md:col-span-2">
        {[0, 1, 2].map((p) => (
          <Sk key={p} className="size-14 rounded-[18%] sm:size-16" delay={delay + p * 50} />
        ))}
      </span>
      <span className="flex min-w-0 gap-1.5 max-xl:order-1 max-md:col-span-2 max-xl:self-start md:max-xl:col-span-2 md:max-xl:col-start-2 xl:pl-2">
        <Sk className="h-6 w-14 rounded-md pointer-coarse:h-7" delay={delay} />
        <Sk className="h-6 w-[4.5rem] rounded-md pointer-coarse:h-7" delay={delay + 50} />
      </span>
      <span className="flex h-8 items-center justify-end gap-2.5 pointer-coarse:h-11">
        <Sk className="h-5 w-20" delay={delay} />
        <Sk className="h-8 w-[3.4rem] rounded-lg pointer-coarse:h-9" delay={delay} />
      </span>
      <span className="flex justify-end max-xl:order-1 max-xl:self-start">
        <Sk className="h-8 w-16 sm:w-24 pointer-coarse:h-9" delay={delay} />
      </span>
    </li>
  );
}
