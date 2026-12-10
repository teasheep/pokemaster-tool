// 排軸工具 · 隊伍的本機預覽 (lamb) —— 檔名 `.node.tsx`, cloudflare build 不會建出來 (AGENTS「`.node.*`」)
//   排軸頁 (gym) 接上 TeamBuilder 之前, 在這裡用真的引擎資料 (/api/axis/*) 試隊伍那一塊; 狀態只在這頁的記憶體裡, 不存檔
import { notFound, redirect } from "next/navigation";

import { PageHeading, PageShell } from "@/components/page-shell";
import { getSessionUser } from "@/lib/supabase/server";
import { AxisTeamPreview } from "./preview.node";

export const dynamic = "force-dynamic";

export default async function AxisTeamDevPage() {
  if (process.env.NODE_ENV === "production") notFound();
  if (!(await getSessionUser())) redirect("/login?redirect=/dev/axis-team");
  return (
    <main className="flex-1">
      <PageShell width="wide">
        <PageHeading title="隊伍 (預覽)" />
        <AxisTeamPreview />
      </PageShell>
    </main>
  );
}
