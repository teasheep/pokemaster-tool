import { PageShell } from "@/components/page-shell";
import { Sk } from "@/components/skeletons";

/**
 * 個人設定的載入骨架 — 版面對照 page.tsx + profile-client.tsx:
 *   標題 (text-2xl, 32px 行高) + 一行說明 (text-sm 20px) → 頭貼 80px + 上傳鈕 → 三個欄位 → 一行小字。
 * 這頁是 form 寬度 (置中的窄欄); 沒有這個檔的話吃的是根層那份寬版骨架, 標題會從左邊跳到中間。
 * 欄位 = 標籤 (16px: Label 自帶 leading-none, 但頁面給的 text-xs 在 tailwind-merge 裡會把它蓋掉,
 *   行高回到 text-xs 的 16px) + 1.5 + 輸入框 (h-8, 觸控 44px)。
 * 這頁的 page.tsx 自己包了 main + PageShell, fallback 跟著包同一層。
 */
export default function Loading() {
  return (
    <main className="flex-1">
      <PageShell width="form">
        <span className="sr-only" role="status">
          載入中
        </span>
        <div className="flex h-8 items-center">
          <Sk className="h-7 w-28" />
        </div>
        <div className="mt-1 flex h-5 items-center">
          <Sk className="h-3.5 w-72 max-w-full" delay={100} />
        </div>
        <div className="mt-6 space-y-6">
          <div className="flex items-center gap-4">
            <Sk className="h-20 w-20 shrink-0 rounded-full" />
            <div className="space-y-1">
              <Sk className="h-7 w-24" delay={100} />
              <div className="flex h-4 items-center">
                <Sk className="h-3 w-52" delay={150} />
              </div>
            </div>
          </div>
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-1.5">
              <div className="flex h-4 items-center">
                <Sk className="h-3 w-24" delay={i * 80} />
              </div>
              <Sk className="h-8 w-full rounded-lg pointer-coarse:h-11" delay={i * 80} />
            </div>
          ))}
          <div className="flex h-4 items-center">
            <Sk className="h-3 w-40" delay={300} />
          </div>
        </div>
      </PageShell>
    </main>
  );
}
