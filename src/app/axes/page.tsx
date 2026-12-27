import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AxesHome } from "@/components/axis/home/axes-home";
import { parseAxesFilter, parseOpen, parsePage, parseTab } from "@/components/axis/home/filter";
import { loadAxesHome } from "@/components/axis/home/load-home";
import { PageHeading, PageShell } from "@/components/page-shell";
import { importPath } from "@/lib/axis/import-link";
import { NOINDEX } from "@/lib/site";
import { getSessionUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "排軸工具", ...NOINDEX };
export const dynamic = "force-dynamic";

/**
 * 排軸工具首頁 (2026-12-10 使用者定案, 規格 C:\code\team\axis-tool\SPEC.md) —— mango
 *   三個分頁籤: 我的軸 / 道館分享 / 影片軸 + 「新增軸」(選關卡: 道館戰 / 傷害挑戰 / 激鬥訓練)
 *   新增 = 選好關卡 → /axes/new , 按儲存才建檔 (只有自己看得到)
 *   ?new=1 = 選關卡側板開著; ?demo=1 (只有本機 next dev) = 我的軸 / 道館的軸換成假資料看版面
 *   篩選 (2026-12-13): ?mode= 種類 / type= 弱點屬性 / period= 期別 / stage= 第幾關 / q= 搜尋 (home/filter.ts; 沒選的不寫)
 *     12/14 加: round= 道館戰的輪 / tix= 券 / pairs= 隊伍裡要有的拍組 (逗號) / own=1 只看我有的 / sort=score 分數排序
 *   12/19 加: dmg= 物理 / 特殊 / 混合 / open= 展開的列 (軸 id 前 8 碼 · v.<影片軸>) / pg= 第幾頁; 12/23: tab= 哪一份清單 (我的軸 / 道館分享 / 影片軸) / fp=1 篩選面板開著 / ver= 攤開其他版本的列 / trash=1 最近刪除開著; 12/27: ease= 難易度 / odds= 機率 / tag= 標籤
 *   ?import=<…> = 一份軸整份在網址裡 (MCP 給 AI 的「在排軸工具打開」, lib/axis/import-link.ts): 轉到排軸頁 (/axes/new?import=), 按儲存才存成自己的軸
 */
export default async function AxesPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string; demo?: string; mode?: string; type?: string; period?: string; stage?: string; q?: string; round?: string; tix?: string; pairs?: string; own?: string; dmg?: string; ease?: string; odds?: string; tag?: string; sort?: string; open?: string; ver?: string; tab?: string; pg?: string; fp?: string; trash?: string; import?: string }>;
}) {
  const [user, sp] = await Promise.all([getSessionUser(), searchParams]);
  if (!user) redirect(`/login?redirect=${encodeURIComponent(sp.import ? importPath(sp.import) : "/axes")}`);
  if (sp.import) redirect(importPath(sp.import)); // AI 給的連結: 直接打開成還沒存的一份
  const demo = process.env.NODE_ENV !== "production" && sp.demo === "1";
  const data = await loadAxesHome(user.id, { demo });
  return (
    <main className="flex-1">
      <PageShell width="wide">
        <PageHeading title="排軸工具" />
        <AxesHome {...data} initialNew={sp.new === "1"} initialFilter={parseAxesFilter(sp)} initialOpen={parseOpen(sp.open)} initialVersions={parseOpen(sp.ver)} initialTab={parseTab(sp.tab)} initialPage={parsePage(sp.pg)} initialPanel={sp.fp === "1"} initialTrash={sp.trash === "1"} demo={demo} />
      </PageShell>
    </main>
  );
}
