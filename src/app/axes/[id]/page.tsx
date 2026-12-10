import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PageHeading, PageShell } from "@/components/page-shell";
import { NOINDEX } from "@/lib/site";
import { getSessionUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "排軸", ...NOINDEX };
export const dynamic = "force-dynamic";

/** 一份軸的排軸頁 (自己的 = 編輯, 別人分享的 = 唯讀 + 複製一份) —— **gym 負責** */
export default async function AxisPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) redirect(`/login?redirect=/axes/${encodeURIComponent(id)}`);
  return (
    <main className="flex-1">
      <PageShell width="wide">
        <PageHeading title="排軸" />
        <p className="text-sm text-muted-foreground">施工中</p>
      </PageShell>
    </main>
  );
}
