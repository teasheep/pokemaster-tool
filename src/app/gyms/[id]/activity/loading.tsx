import { ActivityListSkeleton, PageHeadingSkeleton, Sk } from "@/components/skeletons";

/**
 * 道館紀錄的載入骨架 — 版面對照 activity-client.tsx:
 *   標題 → 篩選列 (類型 chips + 日期 chips) → 一組一列的清單。
 * 只回傳內容 — main / PageShell / 道館 tabs 都在 gyms/[id]/layout.tsx。
 *
 * 篩選列照一般成員畫 (管理員最前面多一個成員下拉)。chips 的寬度照字數抓
 * (text-sm 一個字 14px + px-3 + 邊框), 桌機全部一排 (30px), 日期那一組靠右; 手機是兩個並排的下拉 (44px)。
 * 清單跟 activity-client 第一次撈資料時畫的是同一個元件 (ActivityListSkeleton),
 * 這一頁的 server 端不撈紀錄, 所以骨架之後還有一段 client 的載入 —— 兩段長得一樣才不會跳兩次。
 *
 * `force-dynamic` 的路由**沒有 loading.tsx 就不會被 prefetch** (AGENTS 有這一條),
 * 少了它從分頁按過去就是整頁乾等、畫面零反應。
 */
const KIND_CHIPS = ["w-[82px]", "w-[54px]", "w-[68px]", "w-[82px]", "w-[82px]", "w-[54px]", "w-[54px]"];
const RANGE_CHIPS = ["w-[70px]", "w-[78px]", "w-[78px]", "w-[54px]", "w-[54px]"];

export default function Loading() {
  return (
    <>
      <span className="sr-only" role="status">
        載入中
      </span>
      <PageHeadingSkeleton width="w-24" />
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-1 gap-2 sm:hidden">
            <Sk className="h-11 flex-1 rounded-lg" />
            <Sk className="h-11 flex-1 rounded-lg" delay={60} />
          </div>
          <div className="hidden flex-wrap gap-1.5 sm:flex">
            {KIND_CHIPS.map((w, i) => (
              <Sk key={i} className={`h-11 rounded-full sm:h-[30px] ${w}`} delay={i * 60} />
            ))}
          </div>
          <div className="hidden flex-wrap gap-1.5 sm:ml-auto sm:flex">
            {RANGE_CHIPS.map((w, i) => (
              <Sk key={i} className={`h-11 rounded-full sm:h-[30px] ${w}`} delay={i * 60} />
            ))}
          </div>
        </div>
        <ActivityListSkeleton />
      </div>
    </>
  );
}
