import { Sk, StageBoardSkeleton } from "@/components/skeletons";

/**
 * 單場看板的載入骨架 — 版面對照 page.tsx + battle-client.tsx (一般成員看到的樣子):
 *   「← 道館戰一覽」→ 頂部列 → 排刀表 (收起來的那一條) → 關卡看板。
 * 這頁要等十來個查詢, 是全站最有機會看到 fallback 的一頁。
 * 只回傳內容 — main / PageShell / 道館 tabs 都在 gyms/[id]/layout.tsx。
 *
 * 頂部列 (手機一組一整列, 桌機一列):
 *   賽事切換下拉 (h-7, 觸控 44px) + 狀態 badge │ 賽期 (text-xs) │ 規則 / 挑戰券 / 對戰紀錄 (h-7)。
 *   下拉照選好的那一項畫 (battle-client 的 BattleOptionText, SSR 就有字): 賽事名 (text-lg 粗體, 照「第五次道館戰」6 個字) + 狀態小字 + 箭頭。
 *   管理員那一版是日期輸入框與刪除鈕, 高度一樣。
 * 排刀表預設收著: 一條 min-h-9 (觸控 44px) 的標題。
 * 手機底下那條「我要出刀」是 fixed 的 (疊在底部分頁列上面), 骨架也放一條, 不然內容一到它才冒出來;
 *   版面那邊用 max-sm:pb-20 留位置, 這裡一起留。
 */
export default function Loading() {
  return (
    <>
      <span className="sr-only" role="status">
        載入中
      </span>
      <div className="mb-4 flex h-5 items-center">
        <Sk className="h-3.5 w-24" />
      </div>
      <div className="space-y-3 max-sm:pb-20">
        <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card px-3 py-2">
          <div className="flex min-w-0 basis-full items-center gap-1.5 sm:basis-auto sm:gap-2">
            <span className="flex h-7 min-w-0 flex-1 items-center px-1 pointer-coarse:h-11 sm:flex-none">
              <Sk className="h-5 w-[108px]" />
              <Sk className="ml-1 h-3 w-9" delay={50} />
              {/* 箭頭 (size-4, 前面 gap-2) */}
              <span className="ml-2 size-4 shrink-0" />
            </span>
            <Sk className="h-5 w-[54px] rounded-full" delay={100} />
          </div>
          <span className="mx-1 hidden h-4 w-px bg-border sm:block" />
          <span className="flex h-4 items-center">
            <Sk className="h-3 w-40" delay={150} />
          </span>
          <span className="flex basis-full items-center gap-1.5 sm:ml-auto sm:basis-auto">
            <Sk className="h-7 w-16 shrink-0" delay={200} />
            <Sk className="h-7 flex-1 sm:w-20 sm:flex-none" delay={250} />
            <Sk className="h-7 flex-1 sm:w-24 sm:flex-none" delay={300} />
          </span>
        </div>

        {/* 排刀表 (收起來) */}
        <section className="rounded-xl border bg-card">
          <div className="flex items-center gap-2 px-3 py-2">
            <span className="flex min-h-9 flex-1 items-center gap-1.5 pointer-coarse:min-h-11">
              <Sk className="h-4 w-4 rounded-full" />
              <Sk className="h-4 w-12" />
            </span>
          </div>
        </section>

        <StageBoardSkeleton />
      </div>

      {/* 手機底下的「我要出刀」(battle-client 的 fixed 那一條, 同一個位置與高度) */}
      <div
        aria-hidden
        className="fixed inset-x-0 bottom-[calc(3.5rem+1px+env(safe-area-inset-bottom))] z-30 border-t bg-background/95 px-3 py-2 backdrop-blur sm:hidden"
      >
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <span className="space-y-1">
            <Sk className="h-3 w-12" />
            <Sk className="h-3 w-24" />
          </span>
          <Sk className="ml-auto h-12 flex-1" />
        </div>
      </div>
    </>
  );
}
