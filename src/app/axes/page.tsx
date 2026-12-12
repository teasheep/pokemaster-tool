import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AxesHome } from "@/components/axis/home/axes-home";
import { parseAxesFilter } from "@/components/axis/home/filter";
import { loadAxesHome } from "@/components/axis/home/load-home";
import { PageHeading, PageShell } from "@/components/page-shell";
import { NOINDEX } from "@/lib/site";
import { getSessionUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "排軸工具", ...NOINDEX };
export const dynamic = "force-dynamic";

/**
 * 排軸工具首頁 (2026-12-10 使用者定案, 規格 C:\code\team\axis-tool\SPEC.md) —— mango
 *   三塊: 我的軸 / 道館成員分享的軸 / 影片軸 + 「新增軸」(選關卡: 道館戰 / 傷害挑戰 / 激鬥訓練)
 *   新增 = 選好關卡 → 建一份只有自己看得到的軸 → 進 /axes/<id> (gym 的排軸頁)
 *   ?new=1 = 選關卡側板開著; ?demo=1 (只有本機 next dev) = 我的軸 / 道館的軸換成假資料看版面
 *   篩選 (2026-12-13): ?mode= 種類 / type= 弱點屬性 / period= 期別 / stage= 第幾關 / q= 搜尋 (home/filter.ts; 沒選的不寫)
 */
export default async function AxesPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string; demo?: string; mode?: string; type?: string; period?: string; stage?: string; q?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login?redirect=/axes");
  const sp = await searchParams;
  const demo = process.env.NODE_ENV !== "production" && sp.demo === "1";
  const data = await loadAxesHome(user.id, { demo });
  return (
    <main className="flex-1">
      <PageShell width="wide">
        <PageHeading title="排軸工具" />
        <AxesHome {...data} initialNew={sp.new === "1"} initialFilter={parseAxesFilter(sp)} demo={demo} />
      </PageShell>
    </main>
  );
}
