"use client";

// 隊伍: 三對的練度 (桌機 = 排軸頁最上面那一條, 跟關卡同一塊; 手機 = 出招鍵上面「隊伍」那顆鈕的 modal)
//   2026-12-11 使用者:「一些不需要的像是標題阿 三隻拍組的練度那些 直接全部移到上面一塊」「不要靠文字要靠UI」
//   → 練度一律畫成圖: 寶數 = 站上的寶數 chip、星數 = 官方的星星圖、拍檔石盤 = 官方的力量圖 (60 不畫, 跟卡牆一樣)、EX 體系 = 體系圖示;
//     底下一排 = 潛能 / 石盤能量 / 裝備三件 (點了開那一頁) · 迎擊 · 打了全隊幾成
//   裝備 = 整隊一套三件 (2026-12-12 使用者:「裝備一隊只能裝一組」): 三對旁邊那一顆 (三件的圖) 開裝備; 每一對身上的三個小圖 = 那三件對這一對有沒有效
//   2026-12-12 (使用者:「AI 味很重」): 三格不再各墊一塊底色, 改用細線隔開; 頭像 = 訓練家胸像 (圓);
//     「打了全隊幾成」桌機搬到右邊中間 (沒選招式時), 這一條只留設定 —— 手機的 modal 照舊列在每一對底下
import { Download, Plus } from "lucide-react";

import type { AxisPair } from "@/lib/axis/doc";
import type { EnginePair, GearSet, GridIssue, PotentialGroup, PotentialOpt } from "@/lib/axis/engine-types";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";
import { PairFace } from "../face";
import { GearSetButton, PairGearMarks, type GearPairInfo } from "../team/gear-set";
import type { PairTab } from "../team/pair-settings";
import { StateIcons } from "../team/state-icons";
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
    <section aria-label="隊伍" className={cn(row ? "flex items-stretch gap-3" : "", className)}>
      {!row && gearBtn && <div className="flex items-center gap-2 pb-2 text-xs text-(--ax-sub)">{gearBtn}裝備 · 三對共用</div>}
      <ul className={cn(row ? "grid min-w-0 flex-1 grid-cols-3" : "divide-y divide-(--ax-line)")}>
        {[0, 1, 2].map((k) => {
          const p = team[k];
          if (!p)
            return editable && k === team.length ? (
              <li key={k} className={row ? "border-l border-(--ax-line) px-3 first:border-l-0 first:pl-0" : "py-2"}>
                <button
                  type="button"
                  onClick={() => onEmpty(k)}
                  className={cn("flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-foreground/15 text-sm text-(--ax-sub) transition-colors duration-150 hover:bg-(--ax-fill) hover:text-foreground", row ? "h-full min-h-16" : "h-12")}
                >
                  <Plus className="size-4" />
                  加拍組
                </button>
              </li>
            ) : (
              <li key={k} aria-hidden className={row ? "border-l border-(--ax-line) first:border-l-0" : undefined} />
            );
          return (
            <li key={k} className={cn("min-w-0", row ? "border-l border-(--ax-line) px-3 first:border-l-0 first:pl-0" : "py-2.5")}>
              <PairCell k={k} p={p} rec={catalogById.get(p.id)} e={enginePairs?.[k] ?? null} editable={editable} onOpenPair={onOpenPair} {...rest} />
            </li>
          );
        })}
      </ul>
      {row && gearBtn && <div className="flex items-center border-l border-(--ax-line) pl-3">{gearBtn}</div>}
      {editable && team.length > 0 && (
        <button
          type="button"
          disabled={!enginePairs || importing}
          onClick={onImport}
          title="帶入我的練度 (照我在「拍組」頁記的寶數 / 星數 / 等級 / 石盤 / EX 體系 / 潛能)"
          aria-label="帶入我的練度"
          className={cn(
            "flex shrink-0 items-center justify-center gap-1.5 rounded-xl text-sm text-(--ax-sub) transition-colors duration-150 hover:bg-(--ax-fill-2) hover:text-foreground disabled:opacity-40",
            row ? "w-10 self-center py-3" : "mt-2 h-11 w-full bg-(--ax-fill-2)",
          )}
        >
          <Download className={cn("size-4", importing && "animate-pulse")} />
          {!row && (importing ? "讀取中…" : "帶入我的練度")}
        </button>
      )}
    </section>
  );
}

function PairCell({
  k, p, rec, e, gearSet, gearPairs, themesReady, onGear, common, general, orders, share, gridIssues, editable, onOpenPair, onOrder,
}: Omit<Props, "team" | "catalogById" | "enginePairs" | "importing" | "onEmpty" | "onImport" | "layout" | "className"> & {
  k: number; p: AxisPair; rec: ClientPairRecord | undefined; e: EnginePair | null;
}) {
  const st = p.state ?? e?.state ?? null;
  return (
    <>
      <button
        type="button"
        onClick={() => onOpenPair(k)}
        title={`${e?.name ?? rec?.trainerNameZh ?? p.id} —— 練度 / 石盤 / 潛能 / 裝備`}
        className="-mx-1.5 flex w-[calc(100%+0.75rem)] min-w-0 items-center gap-2.5 rounded-xl p-1.5 text-left transition-colors duration-150 hover:bg-(--ax-fill)"
      >
        <PairFace rec={rec} className="size-10 rounded-full" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold leading-tight">{pairShortName(rec, e?.name, k)}</span>
          <StateIcons st={st} rec={rec} />
        </span>
      </button>
      <PairBar
        className="mb-0.5"
        rec={rec}
        axis={p}
        eng={e}
        gear={gearPairs[k] ? <PairGearMarks set={gearSet} pair={gearPairs[k]} themesReady={themesReady} onClick={onGear} /> : null}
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
