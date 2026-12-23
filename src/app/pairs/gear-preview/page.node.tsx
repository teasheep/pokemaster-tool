// 裝備 (0098) 的本機預覽 —— 只在本機存在 (`.node.tsx`, 線上建置不產生); 資料全是假的, 不讀寫資料庫
//   畫面是真的元件, 假的只有瀏覽器往資料庫的那一段 (gear-preview-client.tsx 的 fakeFetch)
import { notFound } from "next/navigation";

import { loadPairsForClient } from "@/lib/pairs/loader";
import { GearPreview, type PreviewTab } from "./gear-preview-client";

export const dynamic = "force-dynamic";

export default async function GearPreviewPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { tab } = await searchParams;
  const catalog = await loadPairsForClient();
  // 最新的 5★ 一批 (道館名單 / 每個人的持有都從這裡挑)
  const recent = [...catalog].filter((p) => p.basePotential >= 5 && p.releaseDate).sort((a, b) => (b.releaseDate ?? "").localeCompare(a.releaseDate ?? "")).slice(0, tab && tab !== "bag" ? 90 : 300);
  return <GearPreview key={tab} tab={(["bag", "compare", "plan", "panel"].includes(tab ?? "") ? tab : "bag") as PreviewTab} catalog={recent} />;
}
