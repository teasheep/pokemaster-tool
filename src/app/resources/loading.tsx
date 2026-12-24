import { PageShell } from "@/components/page-shell";
import { CandyBarSkeleton, PageHeadingSkeleton, ScopeRowSkeleton } from "@/components/skeletons";

/**
 * /resources 的載入骨架 — 版面對照 page.tsx + resources-client.tsx: 標題 → 三個分頁 (「裝備」的入口先隱藏) → 道具 (預設的那一頁)。
 * 這頁的 page.tsx 自己包了 main + PageShell (道館子頁才是 layout 包), fallback 要跟著包同一層。
 *
 * **為什麼一定要有這個檔** (2026-09-07): `force-dynamic` 的路由**沒有 loading.tsx 就不會被
 * prefetch** (Next 文件「Dynamic Route: prefetching is skipped, or partially prefetched if
 * loading.tsx is present」)。少了它, 從導覽列或使用教學按過來就是整頁乾等伺服器回應,
 * 畫面上完全沒有反應。加上之後 = 骨架立刻出現 + 這條路由可以被預抓。
 *
 * 這頁不在「不要加 loading.tsx」那份名單裡 —— 那條講的是 `await` 完才 redirect 的頁
 * (/、/gyms、/gyms/[id]、/welcome)。/resources 對已登入的成員不轉導, 訪客則早在
 * middleware 就被擋掉, 根本走不到這裡。
 */
export default function Loading() {
  return (
    <main className="flex-1">
      <PageShell>
        <span className="sr-only" role="status">
          載入中
        </span>
        <PageHeadingSkeleton width="w-24" />
        <div className="space-y-4">
          <ScopeRowSkeleton pill={false} labels={["w-7", "w-14", "w-7"]} />
          <section className="rounded-xl border bg-card p-3 sm:p-4">
            <CandyBarSkeleton wide />
          </section>
        </div>
      </PageShell>
    </main>
  );
}
