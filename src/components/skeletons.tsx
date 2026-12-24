// 載入骨架零件 — 等待時的畫面要跟真實版面「同構」(位置/高度對得上),
// 換頁時內容長出來才不會整片重排。轉圈圈做不到這件事, 所以全站不再用它。
//
// 沒有 "use client": 純 JSX 不帶互動 → server (loading.tsx) 與 client 兩邊都能 import。
//
// ── 尺寸來源 (每個數字都對著實際檔案量過; 那邊改版面, 這裡要跟著改) ──
//   卡片 96×96、卡格 w-24 ........ components/sync-pair-card.tsx `dim = { sm: 96 }`
//     卡片是 inline-block (坐在基線上, 底下多一截字型下緣: 16px 字 7px / text-sm 5px) —— 骨架卡也是,
//     而且要放在跟真卡一樣的字級裡 (例: 道館成員頁的 TabsContent 是 text-sm)
//   卡名 h-[2.5em] @10px、卡間 gap-2.5、屬性段 space-y-7
//                                .. components/gym/pair-type-grid.tsx
//   持有率長條 h-1 + 數字列 ...... app/gyms/[id]/pairs/pairs-client.tsx CoverageBar
//   PageHeading mb-5 / h1 text-xl sm:text-2xl (28→32px), 動作鈕 size="sm" = h-7
//                                .. components/page-shell.tsx
//   成員頭像 md = 44px (h-11) .... components/gym/member-card.tsx SIZES
//   名冊一列 min-h-14 + 透明外框 = 58px .. app/gyms/[id]/members/members-client.tsx Roster
//   分頁 + 藥丸 (ScopeRowSkeleton) 桌機 39 / 手機 103
//                                .. app/pairs/pairs-hub.tsx、gyms/[id]/members/members-client.tsx PairsPanel
//   搜尋 w-56 / 排序 w-[118px] / 高度 h-8 (觸控 44px)、列間 space-y-2.5、「顯示」h-9
//                                .. components/pair-filter-bar.tsx + ui/input.tsx, ui/select.tsx,
//                                   components/gym/card-info-select.tsx
//   Button 預設 h-8、sm = h-7 .... components/ui/button.tsx
//   道館 tabs px-3 py-2 text-sm .. app/gyms/[id]/gym-tabs.tsx
//   賽事卡 px-4 py-3 + 關卡格 .... app/gyms/[id]/battles-index-client.tsx
//   看板 lg:grid-cols-2、關卡卡 .. app/gyms/[id]/battles/[battleId]/stage-board.tsx
//   隊伍格 minmax(19rem,1fr) ..... components/gym/team-sheet.tsx
//   糖果圖標 56px + 兩側 ± 鈕 h-7  components/gym/candy.tsx
//   屬性格 min-h-11 / 4-6-9 欄 ..... components/gym/type-focus.tsx TypeToggle
//
// 骨架卡一律是 rounded-xl 灰塊 — **不要**去仿 SyncPairCard 的 SVG:
// 那等於多出第二份卡片規格, 之後必然走鐘 (卡片外觀是照遊戲重現的, 一像素都不能歪)。
// 數量也一律封頂 (3 段 × 13 張), 不為了填滿真實高度鋪一整牆。

import { ShellRow } from "@/components/page-shell";
import { CANDY_WIDE_GROUP, candyWideGrid } from "@/lib/gym/candy-grid";
import { cn } from "@/lib/utils";

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** 波浪延遲 — 一整牆同時明滅比不動還吵, 錯開 100ms 才會像水波掃過 */
const wave = (i: number) => (i % 12) * 100;

/**
 * 骨架灰塊 (最小單位)。底色與掃光動畫在 globals.css 的 `skeleton` utility,
 * 這裡只給尺寸; delay 用來錯開一整牆的節奏。
 */
export function Sk({ className, delay }: { className?: string; delay?: number }) {
  return (
    <div
      aria-hidden
      className={cn("skeleton rounded-md", className)}
      style={delay ? ({ "--skeleton-delay": `${delay}ms` } as React.CSSProperties) : undefined}
    />
  );
}

/** 頁面標題列 (PageHeading 的骨架): 標題 + 右側動作鈕 */
export function PageHeadingSkeleton({
  width = "w-40",
  actions = 0,
}: {
  /** 標題寬度的 Tailwind class (依真實標題字數挑, 例 "w-32") */
  width?: string;
  /**
   * 右側動作鈕: 顆數 (一律 size="sm" = h-7), 或每一顆自己的尺寸 class (例 /pairs 的「分享」是預設尺寸 h-8)。
   * 高度要照真的鈕 —— 手機上標題只有 28px, 動作鈕比它高就是整列跟著長高。
   */
  actions?: number | string[];
}) {
  const list = typeof actions === "number" ? range(actions).map(() => "h-7 w-24") : actions;
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-2 sm:mb-5">
      <Sk className={cn("h-7 sm:h-8", width)} />
      {list.length > 0 ? (
        <div className="flex items-center gap-2">
          {list.map((c, i) => (
            <Sk key={i} className={c} delay={wave(i)} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * 「看哪一批 + 看多少」那一列 (道館拍組 / 所有遊戲拍組 + 顯示全部 / 只看持有的):
 * 桌機 /pairs 與道館成員頁一樣; 手機成員頁把兩樣併成一排 (oneRow, 45px)。
 * 手機: 兩個分頁各 44px + 底線 (45) → 間距 8 → 藥丸 50 (外框 + p-0.5 + 44); 桌機同一列 39 (分頁 38 + 底線)。
 */
export function ScopeRowSkeleton({ pill = true, oneRow = false, labels = ["w-14", "w-20"] }: { pill?: boolean; oneRow?: boolean; /** 每個分頁的字多寬 */ labels?: string[] }) {
  if (oneRow)
    return (
      <div className="flex items-center gap-2 border-b sm:gap-3">
        <div className="flex flex-1 sm:flex-none sm:gap-1">
          {["w-14", "w-20"].map((w, i) => (
            <div key={i} className="inline-flex min-h-11 items-center justify-center border-b-2 border-transparent px-1.5 sm:min-h-0 sm:px-4 sm:py-2">
              <Sk className={cn("h-5", w)} delay={wave(i)} />
            </div>
          ))}
        </div>
        <Sk className="h-[2.875rem] w-36 shrink-0 rounded-full sm:mb-1 sm:ml-auto sm:h-[2.125rem]" delay={wave(2)} />
      </div>
    );
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3 sm:border-b">
      <div className="flex gap-1 border-b sm:border-b-0">
        {labels.map((w, i) => (
          <div
            key={i}
            className="inline-flex min-h-11 flex-1 items-center justify-center border-b-2 border-transparent px-2 sm:min-h-0 sm:flex-none sm:px-4 sm:py-2"
          >
            <Sk className={cn("h-5", w)} delay={wave(i)} />
          </div>
        ))}
      </div>
      {pill ? (
        <div className="flex rounded-full border p-0.5 sm:mb-1 sm:ml-auto">
          {["w-12", "w-14"].map((w, i) => (
            <div
              key={i}
              className="flex min-h-11 flex-1 items-center justify-center rounded-full px-2.5 py-1 sm:min-h-7 sm:flex-none"
            >
              <Sk className={cn("h-4", w)} delay={wave(i + 2)} />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * 共用篩選列 (PairFilterBar 收合狀態): 搜尋 + 排序 + 篩選鈕 (+ 卡牆的「顯示」h-9, show)。
 * 手機多一條常駐的屬性 chips 橫捲列 (pair-filter-bar.tsx 的 sm:hidden 那段),
 * 而且控制項在觸控裝置是 44px 不是 32px — 少畫這兩者, 卡牆會在資料到位時被往下推。
 * 列與列的間距是 space-y-2.5, 跟真的一樣。
 */
export function FilterBarSkeleton({ show = false }: { show?: boolean }) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2 sm:flex-wrap">
        <Sk className="h-8 w-56 pointer-coarse:h-11 max-sm:w-auto max-sm:flex-1" />
        <Sk className="h-8 w-[118px] pointer-coarse:h-11 max-sm:hidden" delay={100} />
        <Sk className="h-8 w-20 pointer-coarse:h-11" delay={200} />
        {/* components/gym/card-info-select.tsx: size="sm" 但 h-9 (觸控不加高, 只有命中區) */}
        {show ? <Sk className="h-9 w-9 max-sm:hidden" delay={300} /> : null}
      </div>
      {/* 手機常駐屬性列 (單列橫捲, 不換行) */}
      <div className="flex gap-1.5 overflow-hidden pb-1 sm:hidden" aria-hidden>
        <Sk className="h-11 w-[118px] shrink-0" />
        {range(6).map((i) => (
          <Sk key={i} className="h-11 w-11 shrink-0 rounded-full" delay={wave(i)} />
        ))}
      </div>
    </div>
  );
}

/**
 * 拍組卡牆 (PairTypeGrid 的骨架): 屬性分段 + 卡 + 兩行卡名。
 * footer = 卡下方還有東西 (全館視角的持有率長條)。
 */
export function PairWallSkeleton({
  // 2026-09-10 使用者:「初始骨架好像有點太多了, 可以簡化一點, 不然看起來很怪」——
  // 骨架要傳達的是「等一下這裡會有一面卡牆」, 不是把 654 張灰塊先鋪出來。
  // 兩段 × 8 張已經足夠讀出那個意思, 又不會整個首屏都是灰色。
  sections = 2,
  cards = 8,
  footer = false,
}: {
  sections?: number;
  cards?: number;
  footer?: boolean;
}) {
  return (
    <div className="space-y-7">
      {range(sections).map((s) => (
        <section key={s}>
          {/* 屬性徽章那一列 */}
          <div className="mb-2.5 flex items-center gap-2 border-b border-border/60 pb-1.5">
            <Sk className="h-5 w-16 rounded-full" delay={wave(s)} />
          </div>
          {/* 手機一列四張 / gap 4px / 置中, 桌機左對齊 gap 10px —— 與 pair-type-grid.tsx
              的卡牆逐字相同, 不然真卡長出來時整片會重排 */}
          <div className="flex flex-wrap justify-center gap-1 sm:justify-start sm:gap-2.5">
            {range(cards).map((i) => {
              const d = wave(s * cards + i);
              return (
                <div key={i} className="w-[24%] max-w-24 sm:w-24">
                  {/* inline-block 跟真卡一樣 (SyncPairCard 外層是 inline-block 的 button / div):
                      卡片坐在行框的基線上, 底下多一截字型的下緣 (16px 字 ≈ 7px、text-sm ≈ 5px)。
                      畫成 block 的話每一列矮那一截, 一面牆十幾列就差上百 px。 */}
                  <Sk className="inline-block aspect-square w-full rounded-xl" delay={d} />
                  {/* 卡名**固定兩行高**但只畫一條灰條 —— 高度要與真卡一致 (h-[2.5em] @10px = 25px)
                      才不會重排, 但畫兩條會讓整面牆看起來像一堆條碼 (使用者說「很怪」的就是這個)。 */}
                  <div className="mt-0.5 h-[2.5em] w-full pt-1 text-[10px]">
                    <Sk className="mx-auto h-2 w-16" delay={d} />
                  </div>
                  {footer ? (
                    <div className="w-full">
                      <Sk className="h-1 w-full rounded-full" delay={d} />
                      <Sk className="mt-0.5 h-3 w-8" delay={d} />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

/**
 * 成員名冊 (members-client.tsx 的 Roster): 最上面「全館拍組」「比較」兩列 (圓圈圖示 + 一行字),
 * 下面每位成員一列 (44px 頭像 + 名字 + 「N 天前更新」)。一列 = min-h-14 + 透明外框 = 58px。
 */
export function MemberRosterSkeleton({ rows = 12 }: { rows?: number }) {
  return (
    <div className="space-y-0.5">
      {range(rows + 2).map((i) => (
        <div
          key={i}
          className="flex min-h-14 items-center gap-2.5 rounded-lg border border-transparent px-2 py-1.5"
        >
          <Sk className="h-11 w-11 shrink-0 rounded-full" delay={wave(i)} />
          {i < 2 ? (
            <Sk className="h-4 w-16" delay={wave(i)} />
          ) : (
            <div className="min-w-0 flex-1 space-y-1.5">
              <Sk className="h-3.5 w-28" delay={wave(i)} />
              <Sk className="h-2.5 w-16" delay={wave(i) + 50} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/**
 * 賽事一覽 — battles-index-client.tsx (第一張展開: 真頁面是進行中那場預設展開, 都打完了就展開最新那場)。
 * 收合列 = 賽事名 text-base (24px 行高) + py-3 → 48px, 名字一行放得下 (手機也是);
 * 展開的 8 關: 手機 4 欄兩排 / xl 8 欄一排, 一格 = icon 24 + 屬性名 text-xs 16 + 張數
 *   (text-[10px] 行高 15px, 手機 text-xs 16px) + py-2 → 77/78px;
 * 「進入看板」手機整列 44px, 下面一行「N 人參戰 ・ 使用 N 張」(桌機那一行在收合列右邊)。
 */
export function BattleListSkeleton({ items = 5 }: { items?: number }) {
  return (
    <div className="space-y-3">
      {range(items).map((i) => (
        <div key={i} className="overflow-hidden rounded-xl border bg-card">
          {/* 收合列: 狀態 badge / 賽事名 / 賽期 / (桌機) 參戰統計 + 展開鈕 */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 pointer-coarse:min-h-11">
            <Sk className="h-5 w-13 rounded-full" delay={wave(i)} />
            <span className="flex h-6 items-center">
              <Sk className="h-5 w-24" delay={wave(i)} />
            </span>
            <span className="flex h-5 items-center">
              <Sk className="h-4 w-20" delay={wave(i) + 50} />
            </span>
            <span className="ml-auto flex items-center gap-3">
              <Sk className="hidden h-3 w-28 sm:block" delay={wave(i) + 50} />
              <Sk className="h-4 w-4 rounded-full" delay={wave(i)} />
            </span>
          </div>
          {i === 0 ? (
            <div className="space-y-3 border-t px-4 py-3">
              {/* 每關一格 (屬性 icon + 屬性名 + 出刀張數) */}
              <div className="grid grid-cols-4 gap-1.5 xl:grid-cols-8">
                {range(8).map((s) => (
                  <div
                    key={s}
                    className="flex flex-col items-center gap-0.5 rounded-lg border bg-background px-1 py-2"
                  >
                    <Sk className="h-6 w-6 rounded-full" delay={wave(s)} />
                    <span className="flex h-4 items-center">
                      <Sk className="h-3 w-8" delay={wave(s)} />
                    </span>
                    <span className="flex h-[15px] items-center max-sm:h-4">
                      <Sk className="h-2.5 w-10" delay={wave(s) + 50} />
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Sk className="h-7 w-24 rounded-md max-sm:h-11 max-sm:w-full" />
                <span className="flex h-4 items-center sm:hidden">
                  <Sk className="h-3 w-32" delay={100} />
                </span>
              </div>
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

/**
 * 單場看板 (stage-board.tsx), 照一般成員看到的樣子 (管理員多一顆弱點下拉與幾個編輯框):
 *   手機才有的 8 關摘要 (一行小字 + 4×2 格, 每格 44px) → 關卡卡片 (桌機兩欄)。
 * 關卡卡片:
 *   標題列 36px = badge / 弱點 / 館主 (text-sm 20px) / 本輪進度 (20px) / 收合鈕 (-my-1 只佔 16px);
 *     手機 (認得出是哪一回 = 有館主名) 第一行放不下收合鈕, 它掉到第二行 → 60px
 *   「挑戰隊伍」那一行: 桌機 22px (右邊那顆 py-0.5 的小鈕), 觸控 44px
 *   一套隊伍 (手機預設收起, 只有桌機畫): 分類 + 隊名一行 (19px) + 三張 96px 卡 + 兩行名 (25px)
 *   輪次: 「前 N 輪已完成」或「展開 R3」那一行 (24px) + 本輪 + 下一輪 (一列 42px; 觸控都是 44 / 52px)
 */
export function StageBoardSkeleton({ stages = 4 }: { stages?: number }) {
  return (
    <div className="space-y-3">
      {/* 手機的 8 關摘要: 「本輪 R2 — 點屬性跳到該關」+ 4×2 格 */}
      <div className="sm:hidden">
        <div className="mb-1 flex h-4 items-center">
          <Sk className="h-3 w-48" />
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {range(8).map((s) => (
            <Sk key={s} className="h-11 rounded-lg" delay={wave(s)} />
          ))}
        </div>
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-2">
        {range(stages).map((i) => (
          <div key={i} className="overflow-hidden rounded-xl border">
            <div className="flex flex-wrap items-center gap-2 bg-muted/40 px-3 py-2">
              <Sk className="h-5 w-12 rounded-full" delay={wave(i)} />
              <span className="flex h-5 items-center">
                <Sk className="h-3.5 w-12" delay={wave(i)} />
              </span>
              <span className="flex h-5 items-center">
                <Sk className="h-3.5 w-20" delay={wave(i) + 50} />
              </span>
              <Sk className="ml-auto h-5 w-24 rounded-full" delay={wave(i)} />
              {/* 收合鈕: 手機上館主名一出現, 第一行就放不下它, 自己掉到第二行 (只佔 16px) */}
              <span className="flex max-sm:basis-full">
                <Sk className="h-4 w-4 rounded-full" delay={wave(i)} />
              </span>
            </div>
            <div className="space-y-3 p-3">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="flex items-center pointer-coarse:min-h-11">
                    <Sk className="h-3 w-14" delay={wave(i)} />
                  </span>
                  <Sk className="ml-auto h-[22px] w-20 rounded-full pointer-coarse:h-11" delay={wave(i)} />
                </div>
                <div className="flex gap-2 max-sm:hidden">
                  <Sk className="w-1 shrink-0 rounded-full" delay={wave(i)} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex h-[19px] items-center gap-1.5">
                      <Sk className="h-[15px] w-10 rounded" delay={wave(i)} />
                      <Sk className="h-3 w-16" delay={wave(i)} />
                    </div>
                    <div className="flex gap-2">
                      {range(3).map((p) => (
                        <div key={p} className="flex w-24 shrink-0 flex-col items-center gap-0.5">
                          <Sk className="h-24 w-24 rounded-xl" delay={wave(i * 3 + p)} />
                          <span className="flex h-[25px] items-start pt-0.5">
                            <Sk className="h-2 w-20" delay={wave(i * 3 + p)} />
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              <div className="space-y-1 border-t pt-2">
                <div className="flex items-center px-1.5 py-1 pointer-coarse:min-h-11">
                  <span className="flex h-4 items-center">
                    <Sk className="h-3 w-40" delay={wave(i)} />
                  </span>
                </div>
                {range(2).map((r) => (
                  <div key={r} className="flex items-center gap-1.5 rounded-md px-1.5 py-1">
                    <span className="flex w-10 shrink-0 items-center">
                      <Sk className="h-3 w-6" delay={wave(r)} />
                    </span>
                    <Sk className="h-[34px] w-12 rounded-full pointer-coarse:h-11" delay={wave(r) + 50} />
                    <Sk
                      className="ml-auto h-[34px] w-[34px] rounded-full pointer-coarse:h-11 pointer-coarse:w-11"
                      delay={wave(r)}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * 隊伍庫 — team-sheet.tsx 的 TeamLibrary, 照一般成員看到的樣子 (管理員多幾個下拉與「新增」):
 *   屬性 chips: 手機 7 欄方格 (19 顆 × 44px = 三排), 桌機一列 (26px 高的小藥丸)
 *   每個分類: 標題一行 (text-sm 20px) + mb-1.5, 隊伍卡等寬 auto-fill (19rem)
 *   隊伍卡: border-2 + p-2.5 / 屬性 + 隊名一行 (24px) + mb-2 /
 *     三張 96px 卡 + 兩行名 (h-[2.5em]: 桌機 10px 字 = 25px, 手機 12px 字 = 30px) /
 *     右邊的說明欄擠不下 (min-w-[10rem]) 一定換到下一行, 空的也佔 gap-y-1 + py-0.5 = 8px
 *   → 一張卡 187px (桌機) / 192px (手機)。
 * tags = 分類數 (物降抗/特降抗/物攻/特攻/磨隊, 見 team-sheet.tsx 的 TEAM_TAGS)
 */
export function TeamGridSkeleton({ tags = 5 }: { tags?: number }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-7 gap-1.5 sm:flex sm:flex-wrap sm:gap-1">
        {range(19).map((i) => (
          <Sk
            key={i}
            className={cn("h-11 rounded-full sm:h-[26px]", i === 0 ? "sm:w-[46px]" : "sm:w-[62px]")}
            delay={wave(i)}
          />
        ))}
      </div>
      {range(tags).map((t) => (
        <section key={t}>
          <div className="mb-1.5 flex h-5 items-center gap-2">
            <Sk className="h-4 w-1 rounded-full" delay={wave(t)} />
            <Sk className="h-3.5 w-12" delay={wave(t)} />
            <Sk className="h-3 w-8" delay={wave(t) + 50} />
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(19rem,1fr))] gap-2">
            {range(2).map((c) => (
              <div key={c} className="rounded-xl border-2 border-border p-2.5">
                <div className="mb-2 flex h-6 items-center gap-1.5">
                  <Sk className="h-4 w-4 rounded-full" delay={wave(t * 2 + c)} />
                  <Sk className="h-4 w-28" delay={wave(t * 2 + c)} />
                </div>
                <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
                  <div className="flex shrink-0 gap-2 max-sm:w-full">
                    {range(3).map((p) => (
                      <div key={p} className="flex w-24 shrink-0 flex-col items-center gap-0.5">
                        <Sk className="h-24 w-24 rounded-xl" delay={wave(t * 3 + p)} />
                        <span className="flex h-[2.5em] items-start pt-0.5 text-[10px] leading-tight max-sm:text-xs">
                          <Sk className="h-2 w-20" delay={wave(t * 3 + p)} />
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="min-w-[10rem] flex-1 py-0.5" />
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/**
 * 道館紀錄的清單 — activity-client.tsx 的第一層 (一組一列), route 的 loading.tsx
 * 與 activity-client 自己第一次撈資料的那一段共用同一份, 兩段之間才不會跳。
 *   一列 = border + py-2 + 一行 (頭像 24px) → 桌機 42px;
 *   手機放不下時間, 時間 + 展開鈕自己掉到第二行 (靠右, text-xs 16px): 24 + gap-y-1 + 16 → 62px。
 *   照最常見的「誰 改了自己的 + 類型 + 件數」畫 (第一行的灰條總寬要塞得進 360 寬的手機);
 *   管理員改別人的那種多一顆頭像與名字, 類型會跟著掉下去 (66px), 那是少數。
 * 預設看「近 30 天的拍組練度」, 二十個人的道館一定比一個螢幕長 —— rows 要畫到超過一屏,
 * 不然頁尾會先露出來。
 */
export function ActivityListSkeleton({ rows = 16 }: { rows?: number }) {
  return (
    <div className="space-y-2">
      {range(rows).map((i) => (
        <div key={i} className="overflow-hidden rounded-xl border bg-card">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2">
            {/* 頭像 / 誰 / 改了自己的 / 類型 / 件數 */}
            <span className="flex items-center gap-2">
              <Sk className="h-6 w-6 shrink-0 rounded-full" delay={wave(i)} />
              <span className="flex h-5 items-center">
                <Sk className="h-3.5 w-20" delay={wave(i)} />
              </span>
              <span className="flex h-5 items-center">
                <Sk className="h-3.5 w-14" delay={wave(i) + 50} />
              </span>
              <Sk className="h-5 w-12 rounded" delay={wave(i)} />
              <span className="flex h-4 items-center">
                <Sk className="h-3 w-8" delay={wave(i) + 50} />
              </span>
            </span>
            {/* 時間 + 展開鈕 (桌機同一行靠右, 手機自己一行靠右) */}
            <span className="ml-auto flex items-center justify-end gap-1 max-sm:basis-full">
              <Sk className="h-3 w-24" delay={wave(i) + 100} />
              <Sk className="h-4 w-4 rounded-full" delay={wave(i)} />
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * 道具 (糖果 7 + 體系與潛力 6 + 突破界限 2 + 其他 3) — candy.tsx 的 CandyBar
 * 手機/桌機是兩套版面, 骨架也要兩套,
 * 否則資料一到手機整排重排:
 *   手機 (sm 以下): 每種各佔滿一列 = 48px 圓盤 + 名稱 + 兩顆 44px 的 −/＋ + 數量框
 *     (py-1.5 + 邊框 → 62px/列)
 *   桌機: 原本的橫排小卡 (± 鈕平常隱形, 只留位置) = 60px 圓盤 + 22.5px 數量 → 96.5px/格
 * ⚠ 這裡的格數與組名那一行是照 candy.tsx 的 CANDY_GROUPS 手抄的 (那邊是 "use client",
 *   這個檔沒有 —— loading.tsx 是 server 元件, import 過來會拿到 client reference)。
 *   加糖或改分組時要回來一起改, 不然資料一到就重排。
 */
export function CandyBarSkeleton({ wide = false }: { /** /resources 的寬版 (七欄) */ wide?: boolean }) {
  return (
    <div className={wide ? "grid gap-x-2 gap-y-3 xl:grid-cols-7" : "space-y-3"}>
      {[7, 6, 2, 4].map((n, gi) => (
        <div key={gi} className={cn("min-w-0 space-y-1.5", wide && CANDY_WIDE_GROUP[gi])}>
          {/* 組名 (text-xs = 16px 行高) */}
          <Sk className="h-4 w-14" delay={wave(gi)} />
          {/* 兩套版面外面包一層, 跟 CandyBar 一樣: 直接放進 space-y-1.5 的話, 手機那一套
              不是最後一個子節點 → 多一段 margin-bottom, 最後一組會把卡片撐高 6px */}
          <div>
            <div className="flex flex-col gap-2 sm:hidden">
              {range(n).map((i) => (
                <div
                  key={i}
                  className="flex w-full items-center gap-2 rounded-xl border py-1.5 pl-2.5 pr-1.5"
                >
                  {/* 道具圓盤 48px (CandyPlate size={48}) 決定這一列的高度 → 62px */}
                  <Sk className="h-12 w-12 shrink-0 rounded-full" delay={wave(i)} />
                  <Sk className="h-5 min-w-0 flex-1" delay={wave(i)} />
                  <span className="h-11 w-11 shrink-0" />
                  {/* 數量輸入框 (CountInput h-11 w-16) */}
                  <span className="w-16 shrink-0" />
                  <span className="h-11 w-11 shrink-0" />
                </div>
              ))}
            </div>
            <div className={cn("flex flex-wrap items-center gap-2 max-sm:hidden", wide && candyWideGrid(n))}>
              {range(n).map((i) => (
                <div
                  key={i}
                  className={cn("flex w-36 flex-col items-center gap-1 rounded-xl border px-1.5 py-1.5", wide && "xl:w-auto")}
                >
                  <div className="flex items-center gap-1">
                  {/* −/＋ 鈕平常隱形但佔位 (h-7, 觸控裝置 h-11) */}
                  <span className="h-7 w-7 pointer-coarse:h-11 pointer-coarse:w-11" />
                  <span className="flex flex-col items-center px-0.5">
                    {/* 道具圓盤 60px + 數量 (CountInput: text-lg leading-tight = 22.5px 高) */}
                    <Sk className="h-15 w-15 rounded-full" delay={wave(i)} />
                    <span className="flex h-[1.25em] items-center text-lg">
                      <Sk className="h-4 w-6" delay={wave(i)} />
                    </span>
                  </span>
                  <span className="h-7 w-7 pointer-coarse:h-11 pointer-coarse:w-11" />
                  </div>
                  {/* 名稱: 固定兩行高 */}
                  <span className="flex h-[2.5em] items-center text-xs">
                    <Sk className="h-3 w-24" delay={wave(i)} />
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** 裝備頁 (gear-page.tsx) 讀取中: 左欄一套一列 56px + 右欄; 手機只有左欄那一塊 */
/** 我的資源 · 裝備 (components/gear/item-page.tsx): 左邊清單 + 右欄填寫 */
export function ItemPageSkeleton() {
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="space-y-3 rounded-xl border bg-card p-3 sm:p-4">
        <Sk className="h-9 w-full rounded-lg pointer-coarse:h-11" />
        <div className="grid gap-2 sm:grid-cols-[repeat(auto-fill,minmax(17rem,1fr))]">
          {range(6).map((i) => <Sk key={i} className="h-28 w-full rounded-xl" delay={wave(i + 1)} />)}
        </div>
      </div>
      <Sk className="h-72 w-full rounded-xl max-lg:hidden" delay={100} />
    </div>
  );
}

export function GearPageSkeleton() {
  return (
    <div className="lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-4 xl:grid-cols-[20rem_minmax(0,1fr)]">
      <div className="space-y-2 rounded-xl border bg-card p-2">
        <Sk className="h-9 w-full rounded-lg pointer-coarse:h-11" />
        {range(4).map((i) => <Sk key={i} className="h-14 w-full rounded-lg" delay={wave(i + 1)} />)}
      </div>
      <div className="space-y-4 rounded-xl border bg-card p-4 max-lg:hidden">
        <Sk className="h-24 w-full max-w-3xl rounded-lg" />
        <Sk className="h-96 w-full rounded-xl" delay={100} />
      </div>
    </div>
  );
}

/**
 * 屬性資源方向的 18 格 (type-focus.tsx 的 TypeToggle): min-h-11, 手機 4 欄 / sm 6 欄 / lg 9 欄。
 * 每格是等寬的圓角格子 — 格數與欄數要跟著那邊改, 否則資料一到整片重排。
 */
export function TypeFocusGridSkeleton({ half = false }: { /** 兩塊並排 (/resources): 桌機也是 6 欄 */ half?: boolean }) {
  return (
    <div className={cn("grid grid-cols-4 gap-1.5 sm:grid-cols-6", !half && "lg:grid-cols-9")}>
      {range(18).map((i) => (
        <Sk key={i} className="h-11 w-full rounded-lg" delay={wave(i)} />
      ))}
    </div>
  );
}

/**
 * 道館子導覽那一條 (道館切換器 + 四個分頁: 成員與拍組 / 道館戰 / 隊伍庫 / 道館紀錄, gym-tabs.tsx)。
 * 位置與 gyms/[id]/layout.tsx 的 sticky 列一致, 換館時上面那條才不會塌掉。
 * 分頁的灰條照字數抓寬 (text-sm 一個字 14px), 分頁數跟著 gym-tabs.tsx 的 tabs 改。
 */
const GYM_TAB_WIDTHS = ["w-[70px]", "w-[42px]", "w-[42px]", "w-[56px]"];

export function GymNavSkeleton() {
  return (
    <div className="sticky top-14 z-30 border-b border-border/60 bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      {/* 版面必須與 gym-nav.tsx 逐項對齊 (flex-col → sm:flex-row):
          桌機 = 單列 38px, 高度由 tab 決定 (border-b-2 + py-2 + text-sm = 2+8+20+8);
          手機 = 兩列 (切換器整列 + 四格等寬分頁), 觸控裝置各 44px = 共 88px。
          骨架的 tab 佔位要連 border-b-2 與 pointer-coarse:min-h-11 一起帶, 少哪一項
          資料到位時整頁就往下彈 (抽 GymNav 出來就是為了避免這個)。 */}
      <ShellRow className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3">
        <div className="flex w-full items-center py-2 pr-1.5 pointer-coarse:min-h-11 sm:w-auto sm:shrink-0">
          <Sk className="h-5 w-32" />
        </div>
        <div className="grid grid-cols-4 sm:flex sm:flex-1 sm:gap-1">
          {GYM_TAB_WIDTHS.map((w, i) => (
            <div
              key={i}
              className="flex items-center justify-center border-b-2 border-transparent px-2 py-2 pointer-coarse:min-h-11 sm:shrink-0 sm:px-3"
            >
              {/* 字的行高 20px 撐出分頁高度 (桌機 38px), 灰條本身照字高 */}
              <span className="flex h-5 items-center">
                <Sk className={cn("h-3.5", w)} delay={wave(i)} />
              </span>
            </div>
          ))}
        </div>
      </ShellRow>
    </div>
  );
}
