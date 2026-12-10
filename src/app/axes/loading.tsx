import { PageShell } from "@/components/page-shell";
import { PageHeadingSkeleton } from "@/components/skeletons";

/** /axes 的載入骨架 (force-dynamic 的頁沒有 loading.tsx 就不會被 prefetch; AGENTS) —— 版面定了之後 mango 照真的版面改成同構 */
export default function Loading() {
  return (
    <main className="flex-1">
      <PageShell width="wide">
        <span className="sr-only" role="status">載入中</span>
        <PageHeadingSkeleton width="w-24" />
      </PageShell>
    </main>
  );
}
