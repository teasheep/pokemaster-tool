"use client";

// 隊伍: 三對的練度 (桌機 = 排軸頁最上面那一條, 跟關卡同一塊; 手機 = 出招鍵上面「隊伍」那顆鈕的 modal)
//   2026-12-11 使用者:「一些不需要的像是標題阿 三隻拍組的練度那些 直接全部移到上面一塊」「不要靠文字要靠UI」
//   → 練度一律畫成圖: 寶數 = 站上的寶數 chip、星數 = 官方的星星圖、拍檔石盤 = 官方的力量圖 (60 不畫, 跟卡牆一樣)、EX 體系 = 體系圖示;
//     底下一排 = 潛能 / 石盤能量 / 裝備三件 (點了開那一頁) · 迎擊 · 打了全隊幾成
//   裝備 = 整隊一套三件 (2026-12-12 使用者:「裝備一隊只能裝一組」): 三對旁邊那一顆 (三件的圖) 開裝備;
//     那三件對哪一對有效只在裝備的 modal 裡標 (2026-12-12 使用者:「裝備是否對拍組生效放在裝備modal裡面就好」) —— 每一對身上不再掛三個小圖
//   2026-12-12 (第二輪, 使用者:「上面不重要的內容可以縮很小 放著就好」): 桌機那一條縮成兩行小字 —— 頭像 + 名字 (迎擊 / 石盤 ⚠ 在名字後面) / 練度圖 + 潛能 / 石盤能量
//   2026-12-12 (使用者:「AI 味很重」): 三格不再各墊一塊底色, 改用細線隔開; 頭像 = 訓練家胸像 (圓);
//     「打了全隊幾成」桌機搬到右邊中間 (沒選招式時), 這一條只留設定 —— 手機的 modal 照舊列在每一對底下
import { CircleDashed, Download, Plus, TriangleAlert } from "lucide-react";

import type { AxisPair } from "@/lib/axis/doc";
import type { EnginePair, GearSet, GridIssue, PotentialGroup, PotentialOpt } from "@/lib/axis/engine-types";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";
import { PairFace } from "../face";
import { GearSetButton, type GearPairInfo } from "../team/gear-set";
import type { PairTab } from "../team/pair-settings";
import { StateIcons } from "../team/state-icons";
import { PairSpecs } from "../team/team-builder";
import { pairShortName } from "./battle-pad";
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
  share?: number[];
  gridIssues?: GridIssue[];
  editable: boolean;
  importing: boolean;
  onOpenPair: (k: number, tab?: PairTab) => void;
  onOrder: (k: number) => void;
  onEmpty: (k: number) => void;
  onImport: () => void;
  /** row = 三對橫排 (桌機最上面); list = 一對一列 (手機 modal) */
  layout?: "row" | "list";
  className?: string;
};

export function TeamPanel({ team, catalogById, enginePairs, editable, importing, onOpenPair, onEmpty, onImport, layout = "list", className, ...rest }: Props) {
  const row = layout === "row";
  const gearBtn = team.length > 0 && <GearSetButton set={rest.gearSet} onClick={rest.onGear} className={row ? "self-center" : "-ml-1.5"} />;
  return (
    <section aria-label="隊伍" className={cn(row ? "flex items-center gap-2" : "", className)}>
      {!row && gearBtn && <div className="flex items-center gap-2 pb-2 text-xs text-(--ax-sub)">{gearBtn}裝備 · 三對共用</div>}
      <ul className={cn(row ? "grid min-w-0 flex-1 grid-cols-3" : "divide-y divide-(--ax-line)")}>
        {[0, 1, 2].map((k) => {
          const p = team[k];
          if (!p)
            return editable && k === team.length ? (
              <li key={k} className={row ? "border-l border-(--ax-line) px-2.5 first:border-l-0 first:pl-0" : "py-2"}>
                <button
                  type="button"
                  onClick={() => onEmpty(k)}
                  className={cn("flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-foreground/15 text-sm text-(--ax-sub) transition-colors duration-150 hover:bg-(--ax-fill) hover:text-foreground", row ? "h-10 text-xs" : "h-12")}
                >
                  <Plus className="size-4" />
                  加拍組
                </button>
              </li>
            ) : (
              <li key={k} aria-hidden className={row ? "border-l border-(--ax-line) first:border-l-0" : undefined} />
            );
          return (
            <li key={k} className={cn("min-w-0", row ? "border-l border-(--ax-line) px-2.5 first:border-l-0 first:pl-0" : "py-2.5")}>
              {row ? (
                <PairChip k={k} p={p} rec={catalogById.get(p.id)} e={enginePairs?.[k] ?? null} editable={editable} onOpenPair={onOpenPair} {...rest} />
              ) : (
                <PairCell k={k} p={p} rec={catalogById.get(p.id)} e={enginePairs?.[k] ?? null} editable={editable} onOpenPair={onOpenPair} {...rest} />
              )}
            </li>
          );
        })}
      </ul>
      {row && gearBtn && <div className="flex items-center border-l border-(--ax-line) pl-1.5">{gearBtn}</div>}
      {editable && team.length > 0 && (
        <button
          type="button"
          disabled={importing}
          onClick={onImport}
          title="帶入我的練度 (照我在「拍組」頁記的寶數 / 星數 / 等級 / 石盤 / EX 體系 / 潛能)"
          aria-label="帶入我的練度"
          className={cn(
            "flex shrink-0 items-center justify-center gap-1.5 rounded-xl text-sm text-(--ax-sub) transition-colors duration-150 hover:bg-(--ax-fill-2) hover:text-foreground disabled:opacity-40",
            row ? "size-8 self-center" : "mt-2 h-11 w-full bg-(--ax-fill-2)",
          )}
        >
          <Download className={cn("size-4", importing && "animate-pulse")} />
          {!row && (importing ? "讀取中…" : "帶入我的練度")}
        </button>
      )}
    </section>
  );
}

type CellProps = Omit<Props, "team" | "catalogById" | "enginePairs" | "importing" | "onEmpty" | "onImport" | "layout" | "className"> & {
  k: number; p: AxisPair; rec: ClientPairRecord | undefined; e: EnginePair | null;
};

/** 桌機最上面那一條的一對: 兩行小字 (頭像點了開設定)
 *  第一行 = 名字 · 迎擊 (只有迎擊 1 常駐, 其他滑過去才出現) · 石盤 ⚠; 第二行 = 寶數 / 星 / Lv / 石盤力量 / EX 體系 + 潛能 / 石盤能量 (窄的時候右邊被切掉) */
function PairChip({ k, p, rec, e, common, general, orders, gridIssues, editable, onOpenPair, onOrder }: CellProps) {
  const st = p.state ?? e?.state ?? null;
  const order = orders[k] ?? k + 1;
  const issue = gridIssues?.find((g) => g.actor === k);
  return (
    <div className="group/pc flex min-w-0 items-center gap-2">
      <button type="button" onClick={() => onOpenPair(k)} title={`${e?.name ?? rec?.trainerNameZh ?? p.id} —— 練度 / 石盤 / 潛能`} className="shrink-0 rounded-[18%] transition-transform duration-150 hover:scale-105 active:scale-95">
        <PairFace rec={rec} rarity={st?.currentRarity} className="size-10" />
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex h-[18px] min-w-0 items-center gap-1.5">
          <button type="button" onClick={() => onOpenPair(k)} className="min-w-0 truncate text-[13px] font-semibold leading-none">
            {pairShortName(rec, e?.name, k)}
          </button>
          <button
            type="button"
            disabled={!editable || order === 1}
            onClick={() => onOrder(k)}
            title={order === 1 ? "敵方單體攻擊先打這一對" : "點一下設為迎擊 1"}
            className={cn(
              "shrink-0 rounded px-1 py-px text-[10px] leading-none tabular-nums transition-[opacity,background-color] disabled:cursor-default",
              order === 1 ? "bg-(--ax-fill-3) font-semibold text-foreground" : "text-(--ax-sub) opacity-0 hover:bg-(--ax-fill-3) group-hover/pc:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100",
            )}
          >
            迎擊 {order}
          </button>
          {issue && (
            <button type="button" onClick={() => onOpenPair(k, "grid")} title="石盤不合目前練度, 分數偏高 —— 點開看是哪幾格" aria-label="石盤不合目前練度" className="shrink-0 text-amber-600 dark:text-amber-400">
              <TriangleAlert className="size-3.5" />
            </button>
          )}
        </div>
        <div className="mt-1 flex h-5 min-w-0 items-center gap-1 overflow-hidden">
          {!p.state && <DefaultMark />}
          <StateIcons st={st} rec={rec} className="mt-0 h-4 shrink-0 gap-1 [&_[data-slot=badge]]:h-4 [&_[data-slot=badge]]:px-1 [&_[data-slot=badge]]:text-[10px] [&_img]:max-h-3.5 [&>span]:text-[10px]" />
          {rec && <PairSpecs compact rec={rec} axis={p} eng={e} common={common} general={general} onOpen={(tab) => onOpenPair(k, tab)} />}
        </div>
      </div>
    </div>
  );
}

/** 這一對的練度還是引擎預設 (= 最高練度; 沒設過也沒帶入) —— 不標的話「最高」跟「我的練度」看起來一模一樣 (2026-12-12 使用者:「帶入我的練度以後 其實還是會跳成最高練度」) */
function DefaultMark() {
  return (
    <span className="inline-flex shrink-0 text-(--ax-faint)" title="練度照預設 (最高練度) —— 按「帶入我的練度」或點頭像自己設" aria-label="練度照預設">
      <CircleDashed className="size-3.5" />
    </span>
  );
}

function PairCell({
  k, p, rec, e, common, general, orders, share, gridIssues, editable, onOpenPair, onOrder,
}: CellProps) {
  const st = p.state ?? e?.state ?? null;
  return (
    <>
      <button
        type="button"
        onClick={() => onOpenPair(k)}
        title={`${e?.name ?? rec?.trainerNameZh ?? p.id} —— 練度 / 石盤 / 潛能 / 裝備`}
        className="-mx-1.5 flex w-[calc(100%+0.75rem)] min-w-0 items-center gap-2.5 rounded-xl p-1.5 text-left transition-colors duration-150 hover:bg-(--ax-fill)"
      >
        <PairFace rec={rec} rarity={st?.currentRarity} className="size-11" />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1">
            <span className="truncate text-sm font-semibold leading-tight">{pairShortName(rec, e?.name, k)}</span>
            {!p.state && <DefaultMark />}
          </span>
          <StateIcons st={st} rec={rec} />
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
        share={share?.[k]}
        issue={gridIssues?.find((g) => g.actor === k)}
        editable={editable}
        onOpen={(tab) => onOpenPair(k, tab)}
        onOrder={() => onOrder(k)}
      />
    </>
  );
}
