import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PageHeading, PageShell } from "@/components/page-shell";
import { NOINDEX } from "@/lib/site";
import { getSessionUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "排軸工具", ...NOINDEX };
export const dynamic = "force-dynamic";

/**
 * 排軸工具首頁 (2026-12-10 使用者定案, 規格 C:\code\team\axis-tool\SPEC.md) —— **mango 負責**
 *   三塊: 我的軸 / 道館成員分享的軸 / 公開影片的軸 + 「新增軸」(選關卡: 道館戰 / 傷害挑戰 / 激鬥訓練)
 *   新增 = 選好關卡 → 建一份只有自己看得到的軸 → 進 /axes/<id> (gym 的排軸頁)
 */
export default async function AxesPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?redirect=/axes");
  return (
    <main className="flex-1">
      <PageShell width="wide">
        <PageHeading title="排軸工具" />
        <p className="text-sm text-muted-foreground">施工中</p>
      </PageShell>
    </main>
  );
}
