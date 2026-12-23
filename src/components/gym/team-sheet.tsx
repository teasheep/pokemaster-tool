"use client";

// 挑戰隊伍庫 — 隊伍屬於「道館」而不是某一關:
//   TeamLibrary  = 完整管理介面 (屬性 chips 切換 + 五分類分區 + 新增/編輯/刪除)
//                  /gyms/[id]/teams 頁直接用; 關卡的 TeamSheet 也是同一份
//   TeamSheet    = TeamLibrary 包在右側 slideover, 給關卡「選隊伍」用
//                  (defaultType = 該關弱點屬性排最前, 但可切到任何屬性選隊 —
//                   超能關選電系隊也是合法需求)

import { useCallback, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { errText } from "@/lib/error-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { MemberAvatar, memberLabel, type MemberCardData } from "@/components/gym/member-card";
import {
  PairPicker,
  useCatalogWithFullFallback,
  type PickedPair,
} from "@/components/gym/pair-picker";
import { pairName } from "@/lib/pairs/name";
import { SyncPairCard } from "@/components/sync-pair-card";
import { TypeIcon } from "@/components/sync-pair-badges";
import { ALL_TYPES, TYPE_LABELS } from "@/data/sync-pairs";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { useCoalescedWrite } from "@/lib/pairs/use-coalesced-write";
import { TEAM_TAG_LABELS } from "@/lib/gym/types";
import type { ClientPairRecord } from "@/lib/pairs/types";
import type { Database, SyncPairType, TeamTag } from "@/lib/supabase/types";

// 只投影畫面真的會讀的欄位 — 呼叫端的 select 一律明列同一組 (select('*') 會白送
// gym_id 與兩個時間戳; gym_team_pairs 六十幾列就多 9KB)。加欄位時兩邊一起改。
export type TeamRow = Pick<
  Database["public"]["Tables"]["gym_teams"]["Row"],
  "id" | "type" | "name" | "tag" | "note" | "sort_order"
>;
export type TeamPairRow = Pick<
  Database["public"]["Tables"]["gym_team_pairs"]["Row"],
  "id" | "team_id" | "slot" | "pair_id" | "min_grade"
>;

/**
 * 可以新增 / 改成的分類 —— 順序 = 分區順序。降抗分成物降抗 / 特降抗 (0078, 2026-09-29 使用者指定)。
 * 舊的 `debuff` (沒分物特的「降抗」) 不在這裡: 不能新增, 只在那一館還有這種隊伍時排在最前面,
 * 等管理員點隊伍卡上的分類改掉 (那 17 支看不出是物降抗還是特降抗, **不替他們猜**)。
 */
export const TEAM_TAGS: TeamTag[] = ["debuff_physical", "debuff_special", "physical", "special", "closer"];
/** 畫面上的分區順序 (含舊的「降抗（未分）」) */
export const TEAM_TAG_ORDER: TeamTag[] = ["debuff", ...TEAM_TAGS];

export const TAG_STYLES: Record<TeamTag, { chip: string; bar: string; ring: string }> = {
  // 降抗一族同一個藍色系: 物降抗偏天藍、特降抗偏靛藍, 舊的「未分」是灰的 (提醒還沒分)
  debuff_physical: {
    chip: "bg-sky-500/20 text-sky-700 dark:text-sky-300",
    bar: "bg-sky-500",
    ring: "border-sky-500/60",
  },
  debuff_special: {
    chip: "bg-indigo-500/20 text-indigo-700 dark:text-indigo-300",
    bar: "bg-indigo-500",
    ring: "border-indigo-500/60",
  },
  debuff: {
    chip: "bg-slate-500/20 text-slate-700 dark:text-slate-300",
    bar: "bg-slate-400",
    ring: "border-slate-400/60",
  },
  physical: {
    chip: "bg-orange-500/20 text-orange-700 dark:text-orange-300",
    bar: "bg-orange-500",
    ring: "border-orange-500/60",
  },
  special: {
    chip: "bg-violet-500/20 text-violet-700 dark:text-violet-300",
    bar: "bg-violet-500",
    ring: "border-violet-500/60",
  },
  closer: {
    chip: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300",
    bar: "bg-emerald-500",
    ring: "border-emerald-500/60",
  },
};

/**
 * 管理員改隊伍分類 —— 分類徽章本身就是下拉 (不另外長一顆「編輯」)。
 * 主要是給舊的「降抗（未分）」改成物降抗 / 特降抗用, 放錯物攻/特攻也順便改得掉。
 */
function TagSelect({ value, onChange }: { value: TeamTag; onChange: (tag: TeamTag) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "inline-flex min-h-7 shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-semibold max-sm:min-h-11 max-sm:text-xs",
          TAG_STYLES[value].chip
        )}
        aria-label="改分類"
      >
        {TEAM_TAG_LABELS[value]}
        <ChevronDown className="h-3 w-3 opacity-70" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup value={value} onValueChange={(v) => v !== value && onChange(v as TeamTag)}>
          {TEAM_TAGS.map((tag) => (
            <DropdownMenuRadioItem key={tag} value={tag} className="pointer-coarse:min-h-11">
              {TEAM_TAG_LABELS[tag]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** 管理員改隊伍屬性 —— 屬性圖示本身就是下拉 (放錯屬性的隊伍以前建好就改不了) */
function TypeSelect({ value, onChange }: { value: SyncPairType; onChange: (type: SyncPairType) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="inline-flex shrink-0 items-center gap-0.5 rounded px-0.5 py-0.5 hover:bg-accent min-h-7 max-sm:min-h-11"
        aria-label={`改屬性 (目前: ${TYPE_LABELS[value]})`}
        title={TYPE_LABELS[value]}
      >
        <TypeIcon type={value} className="h-4 w-4" />
        <ChevronDown className="h-3 w-3 opacity-60" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
        <DropdownMenuRadioGroup value={value} onValueChange={(v) => v !== value && onChange(v as SyncPairType)}>
          {ALL_TYPES.map((ty) => (
            <DropdownMenuRadioItem key={ty} value={ty} className="pointer-coarse:min-h-11">
              <TypeIcon type={ty} className="h-4 w-4" />
              {TYPE_LABELS[ty]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function TeamTagBadge({ tag, className }: { tag: TeamTag; className?: string }) {
  return (
    <Badge variant="secondary" className={cn(TAG_STYLES[tag].chip, className)}>
      {TEAM_TAG_LABELS[tag]}
    </Badge>
  );
}

/** 隊伍的拍組卡 (唯讀展示; 卡片保持原比例不壓縮) */
export function TeamPairs({
  pairs,
  catalog,
  size = "sm",
  slots = 3,
}: {
  pairs: TeamPairRow[];
  catalog: ClientPairRecord[];
  size?: "sm" | "md";
  /**
   * 一隊有幾格 —— **沒選滿也把空格畫出來** (2026-09-10 使用者:「應該要是三隻寬,
   * 或保留另兩隻可以加入的虛線框」)。空格畫出來有兩個好處: 一眼看得出這隊只選了一隻,
   * 而且每一隊的寬度一樣, 卡片不會因為選的數量不同而左右跳。
   */
  slots?: number;
}) {
  const byId = useMemo(() => new Map(catalog.map((p) => [p.pairId, p])), [catalog]);
  /** 名稱欄寬 = 卡片寬 (sm=96px / md=128px), 兩行才會剛好包住卡片 */
  const colWidth = size === "sm" ? "w-24" : "w-32";
  const empty = Math.max(0, slots - pairs.length);
  return (
    // 窄螢幕 (360px) 放不下 3 張卡 → 橫向捲動, 不裁掉第三隻
    // 會捲的框會裁: 左右各留 4px (-mx-1 抵掉, 位置不動), 第一張卡的寶數六角才不會被切到
    // slots=0 (關卡的必要拍組, 最多 10 組) = 換行全部攤開 (12/23 L16: 右邊被切掉沒有提示)
    <div className={cn("flex gap-2", slots === 0 ? "min-w-0 flex-wrap" : "-mx-1 overflow-x-auto px-1")}>
      {[...pairs]
        .sort((a, b) => a.slot - b.slot)
        .map((tp) => {
          const rec = byId.get(tp.pair_id);
          const awaken = tp.min_grade >= 6; // 6-10 = 超覺醒1-5
          if (!rec) {
            return (
              <div key={tp.id} className={cn("truncate text-[10px] text-muted-foreground max-sm:text-xs", colWidth)}>
                {tp.pair_id}
              </div>
            );
          }
          return (
            <div key={tp.id} className={cn("flex shrink-0 flex-col items-center gap-0.5", colWidth)}>
              {/* 道館端顯示一律原始星級 (只管持有/寶數, 不套個人 EX 練度) */}
              <SyncPairCard
                pair={rec}
                size={size}
                showName={false}
                minimal
                eager /* 隊伍庫整頁通常 <40 張; 延遲只會讓 SSR 的 HTML 不帶圖, 要等 hydration */
                potential={awaken ? 5 : tp.min_grade}
                superAwakening={awaken ? Math.min(5, tp.min_grade - 5) : 0}
                awakenable={rec.hasAwakening}
              />
              <span
                // 手機字級下限 12px (卡寬 96px = 每行 8 字, 兩行放得下最長的拍組名);
                // 桌機維持 10px 的密集標籤
                className={cn("line-clamp-2 h-[2.5em] text-center text-[10px] leading-tight text-muted-foreground max-sm:text-xs", colWidth)}
                title={pairName(rec)}
              >
                {pairName(rec)}
              </span>
            </div>
          );
        })}
      {/* 還沒選的格子 —— 與 PairPicker 的空位同一個長相 (正方形虛線, 一張卡大小) */}
      {Array.from({ length: empty }).map((_, i) => (
        <div key={`empty-${i}`} className={cn("flex shrink-0 flex-col items-center gap-0.5", colWidth)}>
          <div
            className={cn(
              "flex aspect-square w-full items-center justify-center rounded-xl border-2 border-dashed text-muted-foreground/60",
              colWidth
            )}
            aria-hidden
          >
            <Plus className="h-4 w-4" />
          </div>
          <span className={cn("h-[2.5em] text-center text-[10px] leading-tight text-muted-foreground/60 max-sm:text-xs", colWidth)}>
            未選
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * 隊伍符合度兩列: 綠=符合 黃=拍組都有、寶數不足 (candy=可吃糖補的顆數)。
 * **沒有紅燈** (2026-11-08 使用者:「紅燈可以拿掉了」): 缺拍組的人本來就排不上這套,
 * 列出來只是一長串灰色頭像。隊伍與關卡的必要拍組 (0089/0090) 共用這兩列。
 */
export type TeamFitGroups = {
  green: { m: MemberCardData; candy?: number }[];
  yellow: { m: MemberCardData; candy?: number }[];
};

/**
 * 符合度成員列 — 看板與選隊側板共用同一個長相 (純檢視, 不觸發派遣)。
 * 人數列常駐; 滑過 (桌機) 或點一下 (手機) 往下長出完整名單 — 版面不跳、有高度動畫。
 */
export function TeamFitRows({
  groups,
  tooltipOf,
}: {
  groups: TeamFitGroups;
  /** 逐拍組寶數明細 (hover) */
  tooltipOf?: (memberId: string) => string;
}) {
  // hover = 滑鼠移入暫時打開 (移開就收); pinned = 點開的。分開記才不會「移入先打開, 點擊又把它關上」
  const [mode, setMode] = useState<"closed" | "hover" | "pinned">("closed");
  const open = mode !== "closed";
  const rows = [
    { key: "green", dot: "bg-emerald-500", label: "符合", hint: "符合需求", list: groups.green },
    { key: "yellow", dot: "bg-amber-400", label: "寶數不足", hint: "有拍組, 寶數不足 (🍬 = 吃幾顆糖可補)", list: groups.yellow },
  ] as const;
  const shown = rows.filter((r) => r.list.length > 0);
  if (shown.length === 0) return null;

  return (
    <div
      onPointerEnter={(e) => e.pointerType === "mouse" && setMode((m) => (m === "closed" ? "hover" : m))}
      onPointerLeave={(e) => e.pointerType === "mouse" && setMode((m) => (m === "hover" ? "closed" : m))}
    >
      {/* 人數列不消失 — 展開只是往下長出名單 */}
      <button
        type="button"
        onClick={() => setMode((m) => (m === "pinned" ? "closed" : "pinned"))}
        aria-expanded={open}
        title="符合 / 寶數不足"
        className="flex min-h-7 items-center gap-3 rounded-full border px-2.5 text-xs tabular-nums transition-colors hover:bg-accent pointer-coarse:min-h-11 pointer-coarse:px-3"
      >
        {shown.map((r) => (
          <span key={r.key} title={r.hint} className="inline-flex items-center gap-1">
            <span className={cn("h-2 w-2 rounded-full", r.dot)} />
            {r.list.length}
          </span>
        ))}
      </button>
      {/* 高度動畫: grid 0fr→1fr, auto 高度也能滑順展開 */}
      <div
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-200 ease-out",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        )}
      >
        <div className="overflow-hidden">
          {/* pb: 頭像右下角的 🍬 徽章往下凸 4px (-bottom-1), 不留底的話最後一列會被上面的
              overflow-hidden 切掉 (2026-11-08 使用者:「展開看名單有時候底部會被切掉」—— 「有時候」=
              最後一列是寶數不足、而且有人吃糖補得到的時候) */}
          <div className="space-y-1.5 pb-1.5 pt-1.5">
            {shown.map((r) => (
              <div key={r.key} className="flex items-start gap-1.5">
                <span className="inline-flex w-16 shrink-0 items-center gap-1 pt-1.5 text-[11px] text-muted-foreground max-sm:text-xs">
                  <span className={cn("h-2 w-2 shrink-0 rounded-full", r.dot)} />
                  {r.label}
                </span>
                <div className="flex flex-wrap gap-1">
                  {r.list.map((entry) => {
                    const { m, candy } = entry;
                    return (
                      <span
                        key={m.id}
                        title={`${memberLabel(m)} — ${r.hint}${
                          candy !== undefined ? `｜吃 ${candy} 顆糖可符合` : ""
                        }${tooltipOf ? `｜${tooltipOf(m.id)}` : ""}`}
                        className="relative rounded-full"
                      >
                        <MemberAvatar member={m} size="sm" className="h-7 w-7" />
                        {candy !== undefined ? (
                          <span className="absolute -bottom-1 -right-1 rounded-full bg-amber-400 px-0.5 text-[8px] font-bold leading-tight text-amber-950 max-sm:text-[10px]">
                            🍬{candy}
                          </span>
                        ) : null}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export type TeamLibraryProps = {
  gymId: string;
  /** 預設聚焦的屬性 (該屬性排最前); 不給則從「全部」開始 */
  defaultType?: SyncPairType;
  /** 一開始停在哪個屬性 (隊伍庫分頁從網址讀回來的); 與 defaultType 不同: 它不代表「這一關的屬性」 */
  initialScope?: SyncPairType | "all";
  onScopeChange?: (scope: SyncPairType | "all") => void;
  isAdmin: boolean;
  teams: TeamRow[];
  teamPairs: TeamPairRow[];
  /**
   * 拍組圖鑑 — 頁面只送子集 (道館名單 ∪ 已在隊伍裡), 不是整本 645 筆。
   * 名單外的拍組靠 fullCatalogUrl 現抓。
   */
  catalog: ClientPairRecord[];
  /** 「全圖鑑」按需載入的網址 (`/api/catalog?v=<指紋>`); 不給則只能用 catalog 內的 */
  fullCatalogUrl?: string;
  /** 道館拍組名單 — 隊伍編輯的候選池 */
  gymPairs?: { pairId: string; type: SyncPairType }[];
  onChanged: () => Promise<void>;
  /** 綁定/取消綁定隊伍到關卡 (只有從關卡開啟時才有) */
  onToggle?: (team: TeamRow, next: boolean) => void | Promise<void>;
  /** 此關已綁的隊伍 */
  appliedTeamIds?: string[];
  /** teamId → 三列符合度 (從關卡開啟時才有) */
  teamFit?: Map<string, TeamFitGroups>;
};

export function TeamLibrary({
  gymId,
  defaultType,
  initialScope,
  onScopeChange,
  isAdmin,
  teams,
  teamPairs,
  catalog,
  fullCatalogUrl,
  gymPairs,
  onChanged,
  onToggle,
  appliedTeamIds = [],
  teamFit,
}: TeamLibraryProps) {
  const supabase = useMemo(() => createClient(), []);
  /**
   * 子集 + PairPicker 勾「全圖鑑」抓回來的整本 — 隊伍卡要用這份才畫得出名單外的拍組。
   * 少了這一步: 從全圖鑑選了一隻不在道館名單的拍組, 存檔後重抓 teamPairs,
   * 子集裡查不到 → 卡片掉成灰字 pair_id (使用者眼中就是「圖鑑未收錄」)。
   */
  // needed: 別人在這個分頁開著的時候從全圖鑑加了名單外的拍組 → 自動補抓一次整本
  const neededPairIds = useMemo(() => teamPairs.map((p) => p.pair_id), [teamPairs]);
  const mergedCatalog = useCatalogWithFullFallback(catalog, {
    ids: neededPairIds,
    fullCatalogUrl,
  });
  const [scope, setScopeState] = useState<SyncPairType | "all">(initialScope ?? defaultType ?? "all");
  const setScope = (s: SyncPairType | "all") => {
    setScopeState(s);
    onScopeChange?.(s);
  };
  /** 等確認要刪的那一套 */
  const [removing, setRemoving] = useState<TeamRow | null>(null);
  /** 正在原地編輯拍組的隊伍 — 卡片寬度不變, 內部長出搜尋區 (compact PairPicker) */
  const [openPairs, setOpenPairs] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** 儲存佇列 — 同一隊連續兩個合併視窗還是可能重疊, 排隊才不會互相踩到 (unique 撞列) */
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  /**
   * 樂觀的隊伍拍組 (teamId → 已選的三格)。**點下去畫面就要動**, 網路那一段另外合併。
   *
   * 2026-09-10 使用者:「隊伍庫那邊加寶數還是會卡頓, 拍組那邊好一點, 你不是處理過了嗎?」
   * —— /pairs 那邊處理過了 (use-coalesced-write), 這裡沒有, 而且這裡更慢:
   * PairPicker 是**全受控**的 (picked 是 prop, 沒有本地鏡像), 所以按一下寶數要等
   * upsert → delete → 重抓整份 teams+team_pairs 三趟跨太平洋的往返回來, 數字才會動。
   * 按到寶5 就是五次那樣的等待, 而且它們還在 saveQueue 裡排隊。
   */
  const [draftPairs, setDraftPairs] = useState<Record<string, PickedPair[]>>({});

  /**
   * 這一隊現在該畫什麼 —— 有樂觀值就用樂觀值。
   * **id 沿用同一格的舊列**: React key 一換 SyncPairCard 就會重新掛載, 圖跟著重載閃一下。
   */
  const pairsOf = useCallback(
    (teamId: string): TeamPairRow[] => {
      const rows = teamPairs.filter((p) => p.team_id === teamId).sort((a, b) => a.slot - b.slot);
      const draft = draftPairs[teamId];
      if (!draft) return rows;
      return draft.map((d, i) => ({
        id: rows.find((r) => r.slot === i + 1)?.id ?? `draft-${teamId}-${i + 1}`,
        team_id: teamId,
        slot: i + 1,
        pair_id: d.pairId,
        min_grade: d.minGrade,
      }));
    },
    [teamPairs, draftPairs]
  );
  const applied = new Set(appliedTeamIds);

  /**
   * 隊伍編輯候選池 = 整份道館拍組名單 (該屬性排最前, 跨屬主力如 96皮 也選得到 —
   * 格鬥關常用電系跨屬), 非全圖鑑; 圖鑑外的用面板「全圖鑑」解鎖
   */
  const allowedForDraft = useMemo(
    () => (gymPairs ? gymPairs.map((g) => g.pairId) : null),
    [gymPairs]
  );

  /** 屬性 chips: 預設屬性排最前, 其餘按固定順序 */
  const typeChips = useMemo(() => {
    const rest = ALL_TYPES.filter((t) => t !== defaultType);
    return defaultType ? [defaultType, ...rest] : rest;
  }, [defaultType]);

  const visibleTeams = scope === "all" ? teams : teams.filter((t) => t.type === scope);

  // ── 就地編輯: 每個欄位各自寫回, 不再有「編輯模式」與儲存鈕 ──

  async function patchTeam(teamId: string, patch: Partial<TeamRow>) {
    const { error } = await supabase.from("gym_teams").update(patch).eq("id", teamId);
    if (error) {
      toast.error("更新失敗", { description: errText(error) });
      return;
    }
    await onChanged();
  }

  /**
   * 真正送出去的那一趟 (被 useCoalescedWrite 節流過, 同一隊 450ms 內只送最後一次)。
   *
   * 三格拍組 = 依 slot upsert + 刪掉多出來的格子。
   * 用 upsert 而不是「整組刪掉再寫入」: delete/insert 交錯會撞 unique(team_id, slot) —
   * upsert 天生冪等, 外加佇列保險。
   *
   * ⚠ **成功之後不要重抓** (與 members-client 的 writeGrade 同一條規矩):
   * 樂觀值已經是正確的答案, 每存一次就重抓整份 teams + team_pairs 等於再排一串往返。
   * 只有失敗才把樂觀值丟掉並重抓 —— 那時候畫面該退回伺服器的真相。
   */
  const flushTeamPairs = useCallback(
    async (teamId: string, payload: { picked: PickedPair[] }) => {
      const { picked } = payload;
      saveQueue.current = saveQueue.current.then(async () => {
        try {
          // 兩句**沒有重疊的列**: upsert 寫 slot 1..n, delete 砍 slot > n → 可以平行送,
          // 不必等第一趟回來 (省一趟往返)。
          // PostgrestFilterBuilder 是 thenable 不是 Promise → 型別寫 PromiseLike
          const jobs: PromiseLike<{ error: { message: string } | null }>[] = [];
          if (picked.length > 0) {
            jobs.push(
              supabase.from("gym_team_pairs").upsert(
                picked.map((p, i) => ({
                  team_id: teamId,
                  gym_id: gymId,
                  slot: i + 1,
                  pair_id: p.pairId,
                  min_grade: p.minGrade,
                })),
                { onConflict: "team_id,slot" }
              )
            );
          }
          jobs.push(
            supabase.from("gym_team_pairs").delete().eq("team_id", teamId).gt("slot", picked.length)
          );
          for (const r of await Promise.all(jobs)) if (r.error) throw r.error;
        } catch (e) {
          toast.error("儲存拍組失敗", { description: errText(e) });
          // 失敗 → 丟掉這一隊的樂觀值, 讓畫面退回伺服器的真相
          setDraftPairs((d) => {
            const next = { ...d };
            delete next[teamId];
            return next;
          });
          await onChanged();
        }
      });
      return saveQueue.current;
    },
    [gymId, onChanged, supabase]
  );

  /** 同一隊 450ms 內連點只送最後一次 (見 lib/pairs/use-coalesced-write.ts) */
  const scheduleTeamPairs = useCoalescedWrite<{ picked: PickedPair[] }>(
    flushTeamPairs,
    (_prev, next) => next
  );

  /** 畫面立刻動 (樂觀), 網路那一段合併之後才送 */
  function saveTeamPairs(teamId: string, picked: PickedPair[]) {
    setDraftPairs((d) => ({ ...d, [teamId]: picked }));
    scheduleTeamPairs(teamId, { picked });
  }

  /**
   * 新增 = 直接建一張空隊伍卡並展開拍組選擇 (不跳到另一個表單)。
   * 屬性: 看得到單一屬性時就是那個; 在「全部」底下由「新增」的下拉先選 ——
   * ⚠ 以前在「全部」按新增會默默建成**一般**屬性 (五宝春パン屋 8 支龍/格鬥/電/冰的隊伍就是這樣
   *   跑到一般底下, 而且建好就改不了屬性), 2026-09-29 修掉。
   */
  async function createTeam(tag: TeamTag, pickedType?: SyncPairType) {
    const type = pickedType ?? (scope === "all" ? (defaultType ?? "normal") : scope);
    setBusy(true);
    const { data, error } = await supabase
      .from("gym_teams")
      .insert({
        gym_id: gymId,
        type,
        tag,
        name: `${TYPE_LABELS[type]}${TEAM_TAG_LABELS[tag]}隊`,
        sort_order: teams.filter((t) => t.type === type).length,
      })
      .select("id")
      .single();
    setBusy(false);
    if (error || !data) {
      toast.error("新增失敗", { description: errText(error) });
      return;
    }
    await onChanged();
    setOpenPairs(data.id);
  }

  async function remove(t: TeamRow) {
    const { error } = await supabase.from("gym_teams").delete().eq("id", t.id);
    if (error) toast.error("刪除失敗", { description: errText(error) });
    else {
      toast.success("已刪除隊伍");
      await onChanged();
    }
  }

  return (
    <div className="space-y-3">
      <AlertDialog open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>刪除「{removing?.name}」?</AlertDialogTitle>
            <AlertDialogDescription>各關卡裡的這套隊伍也會一併移除, 無法復原。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>先不要</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (removing) void remove(removing);
                setRemoving(null);
              }}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              刪除隊伍
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {/* 屬性切換 chips — 本關屬性排最前, 也能切到其他屬性或全部。
          手機: 7 欄方格 (每格 ≥44px 的正方形), 20 個屬性 3 排全部看得到, 不用橫捲也不用縮成 26px 的小點;
          桌機: 維持一列一列自動換行的 icon + 屬性名 */}
      <div className="grid grid-cols-7 gap-1.5 sm:flex sm:flex-wrap sm:gap-1">
        <button
          onClick={() => setScope("all")}
          className={cn(
            "inline-flex min-h-11 items-center justify-center rounded-full border px-1 text-xs transition-all active:scale-95",
            "sm:min-h-7 sm:px-2.5 sm:py-1",
            scope === "all"
              ? "border-primary bg-accent font-medium shadow-sm"
              : "text-muted-foreground hover:bg-accent"
          )}
        >
          全部
        </button>
        {typeChips.map((t) => (
          <button
            key={t}
            onClick={() => setScope(t)}
            title={TYPE_LABELS[t]}
            aria-label={TYPE_LABELS[t]}
            className={cn(
              "inline-flex min-h-11 items-center justify-center gap-1 rounded-full border px-1 text-xs transition-all active:scale-95",
              "sm:min-h-7 sm:px-2 sm:py-1",
              scope === t
                ? "border-primary bg-accent font-medium shadow-sm"
                : "text-muted-foreground hover:bg-accent"
            )}
          >
            <TypeIcon type={t} className="h-6 w-6 sm:h-4 sm:w-4" />
            <span className="max-sm:hidden">{TYPE_LABELS[t]}</span>
          </button>
        ))}
      </div>

      {TEAM_TAG_ORDER.map((tag) => {
        const list = visibleTeams
          .filter((t) => t.tag === tag)
          .sort(
            (a, b) =>
              ALL_TYPES.indexOf(a.type) - ALL_TYPES.indexOf(b.type) || a.sort_order - b.sort_order
          );
        // 舊的「降抗（未分）」: 沒有這種隊伍就整區不畫 (連管理員也不畫 —— 它不能新增)
        const creatable = TEAM_TAGS.includes(tag);
        if (list.length === 0 && (!isAdmin || !creatable)) return null;
        return (
          <section key={tag}>
            <div className="mb-1.5 flex items-center gap-2">
              <span className={cn("h-4 w-1 rounded-full", TAG_STYLES[tag].bar)} />
              <span className="text-sm font-semibold">{TEAM_TAG_LABELS[tag]}</span>
              {/* 手機一次只看得到一兩張卡 — 標題就先講清楚這一區有幾套 */}
              {list.length > 0 ? (
                <span className="tabular-nums text-xs text-muted-foreground">{list.length} 套</span>
              ) : null}
              {isAdmin && creatable ? (
                scope === "all" && !defaultType ? (
                  // 「全部」底下不知道要建哪個屬性 → 新增先選屬性
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="sm" variant="outline" className="ml-auto h-7" disabled={busy}>
                        <Plus className="mr-0.5 h-3.5 w-3.5" />
                        新增
                        <ChevronDown className="ml-0.5 h-3 w-3 opacity-70" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="max-h-80 overflow-y-auto">
                      {ALL_TYPES.map((ty) => (
                        <DropdownMenuItem
                          key={ty}
                          onSelect={() => void createTeam(tag, ty)}
                          className="pointer-coarse:min-h-11"
                        >
                          <TypeIcon type={ty} className="h-4 w-4" />
                          {TYPE_LABELS[ty]}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    className="ml-auto h-7"
                    onClick={() => void createTeam(tag)}
                    disabled={busy}
                  >
                    <Plus className="mr-0.5 h-3.5 w-3.5" />
                    新增
                  </Button>
                )
              ) : null}
            </div>

            {list.length === 0 ? (
              <p className="pl-3 text-xs text-muted-foreground/70">還沒有這類隊伍</p>
            ) : (
              // auto-fill 等寬欄: 塞得下幾欄就幾欄、每列等寬對齊 —
              // 側板 (536px) 剛好一欄滿版, 寬頁面自動多欄, 不會有 ragged 右緣
              <div className="grid grid-cols-[repeat(auto-fill,minmax(19rem,1fr))] gap-2">
                {list.map((t) => {
                  const isOn = applied.has(t.id);
                  const editingPairs = openPairs === t.id;
                  return (
                    <div
                      key={t.id}
                      className={cn(
                        "rounded-xl border-2 p-2.5 transition-all",
                        isOn ? TAG_STYLES[tag].ring : "border-border"
                      )}
                    >
                      <div className="mb-2 flex flex-wrap items-center gap-1.5">
                        {isAdmin ? (
                          <TypeSelect
                            value={t.type}
                            onChange={(type) =>
                              void patchTeam(t.id, {
                                type,
                                // 排到新屬性的最後面 (沿用舊的 sort_order 會跟那邊的隊伍撞號)
                                sort_order: teams.filter((x) => x.type === type).length,
                              })
                            }
                          />
                        ) : (
                          <TypeIcon type={t.type} className="h-4 w-4 shrink-0" />
                        )}
                        {isAdmin ? (
                          <TagSelect value={t.tag} onChange={(tag) => void patchTeam(t.id, { tag })} />
                        ) : null}
                        {isAdmin ? (
                          // 名稱就地改 (離開輸入框存檔) — 不用先按編輯鈕
                          <textarea
                            key={`${t.id}-${t.name}`}
                            defaultValue={t.name}
                            maxLength={30}
                            rows={1}
                            aria-label="隊伍名稱"
                            onKeyDown={(e) => {
                              if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                              e.preventDefault();
                              e.currentTarget.blur();
                            }}
                            onBlur={(e) => {
                              const v = e.target.value.replace(/\s+/g, " ").trim();
                              if (v && v !== t.name) void patchTeam(t.id, { name: v });
                            }}
                            // 手機一律 16px + 44px 高: 小於 16px 的輸入框在 iOS 聚焦時會整頁放大
                            className="field-sizing-content min-w-0 flex-1 resize-none rounded border border-transparent bg-transparent px-1 py-0.5 font-medium outline-none transition-colors hover:border-border focus:border-primary focus:bg-background max-sm:min-h-11 max-sm:py-2 max-sm:text-base"
                          />
                        ) : (
                          <span className="line-clamp-2 min-w-0 flex-1 font-medium">{t.name}</span>
                        )}
                        {isOn ? (
                          <Badge variant="outline" className="gap-0.5 text-[10px] max-sm:text-xs">
                            <Check className="h-3 w-3" />
                            本關使用中
                          </Badge>
                        ) : null}
                        {onToggle ? (
                          <Button
                            size="sm"
                            variant={isOn ? "outline" : "default"}
                            className="h-7 px-2.5 text-xs"
                            onClick={() => void onToggle(t, !isOn)}
                          >
                            {isOn ? "移除" : "加入本關"}
                          </Button>
                        ) : null}
                        {isAdmin ? (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            onClick={() => setRemoving(t)}
                            title="刪除這套隊伍"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        ) : null}
                      </div>

                      {/* 拍組: 點一下原地變成編輯器 — 卡片寬度不變 (328px), 只往下長出搜尋區 */}
                      {editingPairs ? (
                        <div className="space-y-2">
                          <PairPicker
                            compact
                            slots={3}
                            picked={pairsOf(t.id).map((p) => ({
                              pairId: p.pair_id,
                              minGrade: p.min_grade,
                            }))}
                            catalog={mergedCatalog}
                            fullCatalogUrl={fullCatalogUrl}
                            filterType={t.type}
                            allowedPairIds={allowedForDraft}
                            onChange={(picked) => void saveTeamPairs(t.id, picked)}
                          />
                          <Button
                            size="sm"
                            className="max-sm:w-full"
                            onClick={() => setOpenPairs(null)}
                          >
                            完成
                          </Button>
                        </div>
                      ) : (
                        // 拍組在左、資訊欄 (可打/說明) 填右側 — 窄卡自動換行回到下方
                        <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
                          {/* 管理員才點得動 —— **不是管理員就不要渲染成 button**:
                              長得像可以點、按下去卻什麼都沒有, 使用者只會覺得站壞了
                              (2026-09-10 使用者:「隊伍那邊沒有側板, 使用者點了沒反應就覺得奇怪」)。
                              管理員那顆另外掛一行「換拍組」的字, 不要只靠 title —— 手機沒有 hover。 */}
                          {isAdmin ? (
                            <button
                              type="button"
                              onClick={() => setOpenPairs(t.id)}
                              title="點一下換拍組 / 改要求練度"
                              className={cn(
                                // 手機: 整條佔滿卡片寬 (三張卡本來就在裡面橫捲), 拇指按哪裡都算
                                // w-fit: 這顆按鈕包的是幾張卡就多寬 —— 不加的話裡面的
                                // overflow-x-auto 會撐滿整列, 只選一隻時 hover 的底色
                                // 會亮出兩張卡的空位 (2026-09-10 使用者抓到)。
                                // 手機仍然整條佔滿 (三張卡在裡面橫捲, 拇指按哪裡都算)。
                                "w-fit shrink-0 rounded-lg text-left transition-colors hover:bg-accent/40 max-sm:w-full"
                              )}
                            >
                              {pairsOf(t.id).length > 0 ? (
                                <TeamPairs pairs={pairsOf(t.id)} catalog={mergedCatalog} />
                              ) : (
                                <span className="block px-6 py-3 text-center text-xs text-muted-foreground max-sm:min-h-11 max-sm:py-3.5 max-sm:text-sm">
                                  選拍組
                                </span>
                              )}
                            </button>
                          ) : (
                            <div className="shrink-0 max-sm:w-full">
                              {pairsOf(t.id).length > 0 ? (
                                <TeamPairs pairs={pairsOf(t.id)} catalog={mergedCatalog} />
                              ) : (
                                <span className="block px-6 py-3 text-center text-xs text-muted-foreground max-sm:py-3.5 max-sm:text-sm">
                                  還沒選拍組
                                </span>
                              )}
                            </div>
                          )}

                          <div className="flex min-w-[10rem] flex-1 flex-col gap-1.5 py-0.5">
                            {/* 誰有誰沒有 — 與看板同一個三列元件 (只看符合度, 不看票) */}
                            {teamFit?.has(t.id) ? (
                              <TeamFitRows groups={teamFit.get(t.id)!} />
                            ) : null}

                            {/* 說明: 打法提醒 (卡片上的寶石已經表達要寶幾, 不需要另外標) */}
                            {isAdmin ? (
                              <input
                                key={`${t.id}-note-${t.note ?? ""}`}
                                defaultValue={t.note ?? ""}
                                maxLength={120}
                                placeholder="＋ 說明"
                                onBlur={(e) => {
                                  const v = e.target.value.trim() || null;
                                  if (v !== t.note) void patchTeam(t.id, { note: v });
                                }}
                                // 手機 16px (iOS 聚焦不放大) + 44px 高
                                className="w-full rounded border border-transparent bg-transparent px-1 py-1.5 text-xs text-muted-foreground outline-none transition-colors hover:border-border focus:border-primary focus:bg-background focus:text-foreground max-sm:min-h-11 max-sm:text-base"
                              />
                            ) : t.note ? (
                              <p className="px-1 text-xs text-muted-foreground">{t.note}</p>
                            ) : null}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** 關卡用的 slideover 外殼 — 內容就是 TeamLibrary */
export function TeamSheet({
  open,
  onOpenChange,
  ...props
}: TeamLibraryProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {/* 手機把 20px 內距收成 12px — 隊伍卡裡的三張拍組卡 (96px×3) 才不會被擠到要橫捲 */}
      <SheetContent className="max-w-xl max-sm:p-3">
        <SheetHeader>
          <SheetTitle>挑戰隊伍</SheetTitle>
        </SheetHeader>
        <TeamLibrary {...props} />
      </SheetContent>
    </Sheet>
  );
}
