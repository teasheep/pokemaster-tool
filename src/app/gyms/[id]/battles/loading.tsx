import { BattleListSkeleton, PageHeadingSkeleton } from "@/components/skeletons";

/**
 * 道館戰一覽的載入骨架 — 版面對照 battles-index-client.tsx:
 *   標題 → 賽事卡清單, 第一張展開 (真頁面也是進行中那場預設展開)。
 * 標題右邊的「建立賽事」只有管理員有, 骨架照一般成員畫 (不畫那顆)。
 * 五張卡 = 辦過幾場的道館 (手機上頁尾剛好在畫面外); 場數不一樣時頁尾的位置本來就會變。
 * 只回傳內容 — main / PageShell / 道館 tabs 都在 gyms/[id]/layout.tsx。
 */
export default function Loading() {
  return (
    <>
      <span className="sr-only" role="status">
        載入中
      </span>
      <PageHeadingSkeleton width="w-24" />
      <BattleListSkeleton />
    </>
  );
}
