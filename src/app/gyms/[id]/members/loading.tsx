import {
  FilterBarSkeleton,
  MemberRosterSkeleton,
  PageHeadingSkeleton,
  PairWallSkeleton,
  ScopeRowSkeleton,
  Sk,
} from "@/components/skeletons";

/**
 * 成員與拍組的載入骨架 (道館子頁: main / PageShell / tabs 都在 gyms/[id]/layout.tsx, 這裡只回傳內容)。
 * 預設畫面是**自己**的明細 (沒有 ?member= 時選的是看的人自己, 不是「全館拍組」), 照 members-client.tsx 同構:
 *   PageHeading: h1 + 匯出 CSV (size="sm" = h-7)。管理員在 h1 旁邊多一排邀請碼 (手機會多一列), 骨架照一般成員畫。
 *   手機: 選成員那一顆 (min-h-14 rounded-xl border px-3 py-2 + 44px 頭像 = 62px); 桌機: 左欄名冊 (MemberRosterSkeleton)。
 *   明細標題列: 桌機 = 名字 (h2 text-lg = 28px) + 「拍組最後更新」(text-xs = 16px), 右邊 持有拍組 / 資源 (TabsList h-8);
 *     手機只有那一行小字, 分頁整條 (44 + p-[3px] = 50px)。下面是 mb-3 lg:mb-4 再加 Tabs 自己的 gap-2。
 *   持有拍組 (TabsContent 是 text-sm, 卡片底下那一截字型下緣跟著它): 分頁 + 藥丸 → 篩選列 (含「顯示」) → 卡牆。
 *   卡牆給 min-h-dvh: 真的卡牆 (道館名單幾十張) 一定比螢幕長; 骨架比螢幕矮的話頁尾先出現在畫面裡,
 *   內容長出來時被推下去 (2026-12-13 量到桌機換頁的 layout shift 0.091 就是這個)。灰卡數量照舊封頂, 多的是留白。
 */
export default function Loading() {
  return (
    <>
      <span className="sr-only" role="status">
        載入中
      </span>
      <PageHeadingSkeleton width="w-32" actions={["h-7 w-10 sm:w-[5.5rem]"]} />
      <div className="grid gap-4 lg:grid-cols-[260px_1fr] lg:gap-6">
        {/* 手機: 選成員 (頭像 + 名字 + 身分) */}
        <div className="min-w-0 lg:hidden">
          <div className="flex min-h-14 items-center gap-2.5 rounded-xl border px-3 py-2">
            <Sk className="h-11 w-11 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <Sk className="h-3.5 w-28" />
              <Sk className="h-2.5 w-10" delay={50} />
            </div>
          </div>
        </div>
        {/* 桌機: 名冊 */}
        <div className="hidden h-fit lg:block">
          <MemberRosterSkeleton />
        </div>
        {/* 明細 (Tabs = flex-col gap-2) */}
        <div className="min-w-0">
          <div className="flex flex-col gap-2">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 lg:mb-4">
              <div className="min-w-0">
                <div className="hidden h-7 items-center lg:flex">
                  <Sk className="h-5 w-40" />
                </div>
                <div className="flex h-4 items-center">
                  <Sk className="h-3 w-44" delay={50} />
                </div>
              </div>
              <div className="flex w-full items-center gap-2 lg:w-auto">
                <Sk className="h-[3.125rem] w-full rounded-lg lg:h-8 lg:w-[7.5rem]" delay={100} />
              </div>
            </div>
            <div className="space-y-3 text-sm">
              <ScopeRowSkeleton oneRow />
              <FilterBarSkeleton show />
              <div className="min-h-dvh">
                <PairWallSkeleton sections={3} cards={8} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
