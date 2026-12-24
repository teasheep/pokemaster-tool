"use client";

// 隊伍: 三對的練度 (桌機 = 排軸頁最上面那一條, 跟關卡同一塊; 手機 = 出招鍵上面「隊伍」那顆鈕的 modal)
//   2026-12-11 使用者:「一些不需要的像是標題阿 三隻拍組的練度那些 直接全部移到上面一塊」「不要靠文字要靠UI」
//   → 練度一律官方圖、疊在卡面上 (PairCard = 卡牆的 SyncPairCard: 寶數六角 / 超覺醒旋風 / 星數 / Lv / EX 體系; 12/12 使用者:「星6 LV200 蛋糕也都是 放在拍組的圖片上」),
//     拍檔石盤 = 官方的力量圖放在卡外 (60 不畫, 跟卡牆一樣);
//     底下一排 = 潛能 / 石盤能量 / 裝備三件 (點了開那一頁) · 迎擊
//   裝備 = 整隊一套三件 (2026-12-12 使用者:「裝備一隊只能裝一組」): 三對旁邊那一顆 (三件的圖) 開裝備;
//     那三件對哪一對有效只在裝備的 modal 裡標 (2026-12-12 使用者:「裝備是否對拍組生效放在裝備modal裡面就好」) —— 每一對身上不再掛三個小圖
//   2026-12-12 (第二輪, 使用者:「上面不重要的內容可以縮很小 放著就好」): 桌機那一條縮成兩行小字 —— 頭像 + 名字 (迎擊 / 石盤 ⚠ 在名字後面) / 練度圖 + 潛能 / 石盤能量
//   2026-12-12 (使用者:「AI 味很重」): 三格不再各墊一塊底色, 改用細線隔開
//   「打了全隊幾成」全站拿掉 (12/13 使用者:「不需要顯示傷害占比吧 沒什麼意義」) —— 不要再長回來
import { Plus, TriangleAlert } from "lucide-react";

import type { AxisPair } from "@/lib/axis/doc";
import type { EnginePair, GearSet, GridIssue, PotentialGroup, PotentialOpt } from "@/lib/axis/engine-types";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";
import { buildOf, GridPower, PairCard } from "../face";
import { GearSetButton, type GearPairInfo } from "../team/gear-set";
import type { PairTab } from "../team/pair-settings";
import { pairFullName } from "./battle-pad";
import { PairBar } from "./pair-bar";

type Props = {
  team: AxisPair[];
  catalogById: Map<string, ClientPairRecord>;
  enginePairs: EnginePair[] | null;
  /** 整隊的裝備 (實際穿的那一套) + 三對的屬性 / 主題 (判斷每一件對誰有效) */
  gearSet: GearSet | null;
  gearPairs: GearPairInfo[];
  themesReady: boolean;
  onGear: () => void;
  common: PotentialOpt[];
  general: PotentialGroup[] | null;
  orders: number[];
  gridIssues?: GridIssue[];
  editable: boolean;
  onOpenPair: (k: number, tab?: PairTab) => void;
  onOrder: (k: number) => void;
  onEmpty: (k: number) => void;
  className?: string;
};

export function TeamPanel({ team, catalogById, enginePairs, editable, onOpenPair, onEmpty, className, ...rest }: Props) {
  const gearBtn = team.length > 0 && <GearSetButton set={rest.gearSet} pairs={rest.gearPairs} onClick={rest.onGear} className="-ml-1.5" />;
  return (
    <section aria-label="隊伍" className={className}>
      {gearBtn && <div className="flex items-center gap-2 pb-2 text-xs text-(--ax-sub)">{gearBtn}裝備</div>}
      <ul className="divide-y divide-(--ax-line)">
        {[0, 1, 2].map((k) => {
          const p = team[k];
          if (!p)
            return editable && k === team.length ? (
              <li key={k} className="py-2">
                <button
                  type="button"
                  onClick={() => onEmpty(k)}
                  className="flex h-12 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-foreground/15 text-sm text-(--ax-sub) transition-colors duration-150 hover:bg-(--ax-fill) hover:text-foreground"
                >
                  <Plus className="size-4" />
                  新增拍組
                </button>
              </li>
            ) : null;
          return (
            <li key={k} className="min-w-0 py-2.5">
              <PairCell k={k} p={p} rec={catalogById.get(p.id)} e={enginePairs?.[k] ?? null} editable={editable} onOpenPair={onOpenPair} {...rest} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

type CellProps = Omit<Props, "team" | "catalogById" | "enginePairs" | "onEmpty" | "className"> & {
  k: number; p: AxisPair; rec: ClientPairRecord | undefined; e: EnginePair | null;
};

/** 桌機: 出招鍵上每一對的頭 (2026-12-13 重排, 使用者「還是就不要那個區塊」「重新設計一下layout」):
 *  三對從最上面那一條搬下來, 站在自己的招式上面 —— 照遊戲的戰鬥畫面: 對手在上 / 我方三對 / 招式鍵在下
 *  (pomatools #/team 也是三對各一欄、一欄一路到底)
 *  卡 = 欄寬與 --ax-cap (96px = 道館持有卡牆那一張, 不再更大) 取小的 (排版時這一格當作 --ax-cap 高, 擠的時候照實際剩下的高度縮 —— 不會捲), 貼著自己的名字, 練度疊在卡面上 (PairCard = 卡牆的 SyncPairCard)
 *  12/14 使用者:「既然有 modal 了 那點拍組就可以改那三樣練度 不需要底下的小icon也可以點 把它弄成一整個點了都會跳 modal」
 *    → 卡 + 名字整塊一顆鈕 (開那一對的 modal: 練度 / 石盤 / 潛能); 同日截圖把名字下面那一排 (石盤力量 / 潛能 / 石盤能量) 畫掉:「畫掉的也不要了 這個位置放迎擊順序」
 *    → 名字下面一行 = 迎擊順序 (自己一顆鈕, 點了 = 設為迎擊 1) */
export function PairHead({ k, team, catalogById, enginePairs, editable, onOpenPair, onOrder, orders, gridIssues }: Omit<Props, "onEmpty" | "className"> & { k: number }) {
  const p = team[k];
  if (!p) return null;
  const rec = catalogById.get(p.id);
  const e = enginePairs?.[k] ?? null;
  const st = p.state ?? e?.state ?? null;
  const order = orders[k] ?? k + 1;
  const issue = gridIssues?.find((g) => g.actor === k);
  return (
    <div className="group/pc flex h-full min-h-0 flex-col items-center gap-1">
      <button
        type="button"
        onClick={() => onOpenPair(k)}
        title={pairFullName(rec, e?.name, k)}
        className="flex min-h-0 w-full flex-1 flex-col items-center gap-1.5 rounded-xl px-1 pb-1 transition-colors duration-150 hover:bg-(--ax-fill) active:bg-(--ax-fill-2)"
      >
        <span className="flex min-h-0 w-full flex-1 items-end justify-center [contain-intrinsic-height:var(--ax-cap)] [container-type:size]">
          <span data-fx-ally={k} className="block size-[min(100cqmin,var(--ax-cap))] transition-transform duration-150 group-hover/pc:scale-[1.03] group-active/pc:scale-95">
            <PairCard rec={rec} build={buildOf(st)} eager className="size-full" />
          </span>
        </span>
        <span className="flex h-[18px] max-w-full min-w-0 shrink-0 items-center gap-1.5">
          <span className="min-w-0 truncate text-[13px] font-semibold leading-none">{pairFullName(rec, e?.name, k)}</span>
          {issue && <TriangleAlert aria-label="石盤超出練度" className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />}
        </span>
      </button>
      <button
        type="button"
        disabled={!editable || order === 1}
        onClick={() => onOrder(k)}
        title={order === 1 ? "迎擊 1" : "設為迎擊 1"}
        className={cn(
          "h-5 shrink-0 rounded-md px-1.5 text-[11px] leading-none tabular-nums transition-colors disabled:cursor-default",
          order === 1 ? "bg-(--ax-fill-3) font-semibold text-foreground" : "text-(--ax-sub) enabled:hover:bg-(--ax-fill-3) enabled:hover:text-foreground",
        )}
      >
        迎擊 {order}
      </button>
    </div>
  );
}

/** 桌機: 出招鍵上面那一條的右邊 —— 整隊裝備 (三件的圖)。「帶入我的練度」12/14 拿掉 (使用者:「不要做成下載的icon 再想想 或先不要這個按鈕」; useImportMine 留著) */
export function TeamTools({ team, gearSet, gearPairs, onGear, className }: Pick<Props, "team" | "gearSet" | "gearPairs" | "onGear" | "className">) {
  if (!team.length) return null;
  return (
    <span className={cn("flex items-center gap-0.5", className)}>
      <GearSetButton set={gearSet} pairs={gearPairs} onClick={onGear} />
    </span>
  );
}

function PairCell({
  k, p, rec, e, common, general, orders, gridIssues, editable, onOpenPair, onOrder,
}: CellProps) {
  const st = p.state ?? e?.state ?? null;
  return (
    <>
      <button
        type="button"
        onClick={() => onOpenPair(k)}
        title={e?.name ?? rec?.trainerNameZh ?? p.id}
        className="-mx-1.5 flex w-[calc(100%+0.75rem)] min-w-0 items-center gap-2.5 rounded-xl p-1.5 text-left transition-colors duration-150 hover:bg-(--ax-fill)"
      >
        <PairCard rec={rec} build={buildOf(st)} eager className="w-[4.5rem]" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold leading-tight">{pairFullName(rec, e?.name, k)}</span>
          <span className="mt-1.5 flex h-4 items-center"><GridPower st={st} /></span>
        </span>
      </button>
      <PairBar
        className="mb-0.5"
        rec={rec}
        axis={p}
        eng={e}
        common={common}
        general={general}
        order={orders[k] ?? k + 1}
        issue={gridIssues?.find((g) => g.actor === k)}
        editable={editable}
        onOpen={(tab) => onOpenPair(k, tab)}
        onOrder={() => onOrder(k)}
      />
    </>
  );
}
