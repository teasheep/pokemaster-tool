import { PageShell } from "@/components/page-shell";
import { PageHeadingSkeleton, Sk } from "@/components/skeletons";

/**
 * 資料連線的載入骨架 — 版面對照 page.tsx + connect-client.tsx (prose 寬度):
 *   標題 → 金鑰網址那一框 (按鈕 28px + p-2 → 46px) → 一行說明 (text-xs leading-relaxed,
 *   手機斷成兩行) → 道館徽章 → 三個分頁 (38px + 底線) + 指令框 (兩行) → 收起來的「回傳內容」。
 * 沒有這個檔的話吃的是根層那份寬版骨架, 標題會從左邊跳到中間。
 * 這頁的 page.tsx 自己包了 main + PageShell, fallback 跟著包同一層。
 */
export default function Loading() {
  return (
    <main className="flex-1">
      <PageShell width="prose">
        <span className="sr-only" role="status">
          載入中
        </span>
        <PageHeadingSkeleton width="w-24" />
        <div className="space-y-5">
          <div className="flex items-center gap-1.5 rounded-xl border bg-card p-2">
            <span className="flex h-7 min-w-0 flex-1 items-center px-1">
              <Sk className="h-3 w-80 max-w-full" />
            </span>
            {[0, 1, 2, 3].map((i) => (
              <Sk key={i} className="h-7 w-7 shrink-0 rounded-md" delay={i * 60} />
            ))}
          </div>
          <div className="-mt-3 px-1">
            <div className="flex h-[19.5px] items-center">
              <Sk className="h-3 w-full max-w-xl" delay={100} />
            </div>
            <div className="flex h-[19.5px] items-center sm:hidden">
              <Sk className="h-3 w-2/3" delay={150} />
            </div>
          </div>
          <div className="flex h-5 items-center">
            <Sk className="h-5 w-24 rounded-full" delay={150} />
          </div>
          <div>
            <div className="flex gap-1 border-b">
              {["w-14", "w-24", "w-28"].map((w, i) => (
                <span key={i} className="flex h-[38px] items-center px-3">
                  <Sk className={`h-3.5 ${w}`} delay={i * 60} />
                </span>
              ))}
            </div>
            <Sk className="mt-2 h-[65px] w-full rounded-lg" delay={200} />
          </div>
          <Sk className="h-[42px] w-full rounded-xl" delay={250} />
        </div>
      </PageShell>
    </main>
  );
}
