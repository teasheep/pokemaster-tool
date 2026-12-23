// 我的資源 / 裝備 (0098) 的本機預覽 —— 只在本機存在 (`.node.tsx`, 線上建置不產生); 資料全是假的, 不讀寫資料庫
//   畫面是真的元件, 假的只有瀏覽器往資料庫的那一段 (gear-preview-client.tsx 的 fake)
import { notFound } from "next/navigation";

import { parseResourceParams } from "@/app/resources/resource-tabs";
import { loadPairsForClient } from "@/lib/pairs/loader";
import { GearPreview, type PreviewView } from "./gear-preview-client";

export const dynamic = "force-dynamic";

export default async function GearPreviewPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const sp = await searchParams;
  const view = (["empty", "compare", "plan", "panel"].includes(sp.view ?? "") ? sp.view : "res") as PreviewView;
  const catalog = await loadPairsForClient();
  // 最新的 5★ 一批 (道館名單 / 每個人的持有都從這裡挑); 我的資源要持有 200 對以上
  const recent = [...catalog].filter((p) => p.basePotential >= 5 && p.releaseDate).sort((a, b) => (b.releaseDate ?? "").localeCompare(a.releaseDate ?? "")).slice(0, view === "res" || view === "empty" ? 380 : 90);
  return <GearPreview key={view} view={view} catalog={recent} params={parseResourceParams(sp)} />;
}
