"use client";

// 排軸工具: 隊伍 (挑三對 + 每一對的練度 / 潛能 / 石盤 / 裝備 / 迎擊順位) —— **lamb 負責** (規格 C:\code\team\axis-tool\SPEC.md)
//   狀態不在這裡: 排軸頁 (gym) 持有 AxisDoc, 這裡只畫 + 把使用者的動作丟回去 (換掉 / 拿掉一對時, 那一對的出招由排軸頁處理)
//   挑拍組 = 站上的搜尋面板 (PairSearchPanel, 跟隊伍庫同一個), 候選是整本圖鑑, 預設篩這一關的弱點屬性
//   一對的設定 = modal (pair-settings.tsx 的 PairDialog, 分頁 練度 / 石盤 / 潛能 / 裝備; 手機從下面滑上來)
//     點卡片 = 開「練度」; 卡片下面三個小圖示 (潛能 / 石盤能量 / 裝備) = 直接開那一頁 (2026-12-11 使用者:「裝備石盤潛能 … 新的 modal 去編輯」)
//   ⚠ onPair 可能在同一個 tick 對好幾對各呼叫一次 (「帶入我的練度」): 接的那一邊要用 functional setState
//   每一格上面寫位置 (左翼 / 中鋒 / 右翼, 遊戲編隊的叫法; 迎擊順位另外一顆), 下面一條這一對打了幾成 (share, 排軸頁算好給)
//   requestPick: 排軸頁的戰鬥畫面點了空的拍組格 → 這裡打開挑拍組並捲過來 (n 每次 +1 = 每點一次都要開)
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Download, Plus, TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import { PairSearchPanel } from "@/components/gym/pair-picker";
import { Sk } from "@/components/skeletons";
import { SyncPairCard } from "@/components/sync-pair-card";
import { Button } from "@/components/ui/button";
import type { AxisPair } from "@/lib/axis/doc";
import type { EnginePair, EngineStageInfo, GridIssue, TeamGear } from "@/lib/axis/engine-types";
import { pairName } from "@/lib/pairs/name";
import { cn } from "@/lib/utils";
import { readMyCollection, useFullCatalog, useGeneralPotentials } from "./data";
import { CookieIcon } from "@/components/potential-picker";
import { TypeIcon } from "@/components/sync-pair-badges";
import { GEAR_ICON } from "@/lib/axis/skill-gear";
import type { ClientPairRecord } from "@/lib/pairs/types";
import type { PotentialGroup, PotentialOpt } from "@/lib/axis/engine-types";
import { useGridBoard } from "./data";
import { TeamGearSelect, pairGearLabel, teamGearLabel } from "./gear";
import { gridCap, litOf, manualOf, usedEnergy } from "./grid-state";
import { PairDialog, type PairTab } from "./pair-settings";
import { potentialIndex } from "./potential-select";
import { effPotential, effState, gridOf, idOfType, ordersOf, potentialFromCollection, stateFromCollection, typeOfId } from "./team-state";

export type TeamBuilderProps = {
  /** 引擎的關卡代號 + 第幾關 (候選拍組預設篩這一關的弱點屬性) */
  dcId: string;
  stage: number;
  /** 這一關的資訊 (潛能清單 / 裝備選項 / 弱點); 還沒讀到 = null */
  info: EngineStageInfo | null;
  /** 目前的隊伍 (0..3 對) */
  team: AxisPair[];
  /** 迎擊順位 (長度跟 team 不一樣 = 遊戲預設) */
  orders: number[];
  teamGear: TeamGear;
  /** 引擎回的這幾對 (招式 / 預設練度 / 預設潛能 / 預設石盤); 跟 team 對不上 (還在讀) = null */
  pairs: EnginePair[] | null;
  /** 別人的軸 / 影片軸: 只能看 */
  readOnly?: boolean;
  /** 每一對打出幾成傷害 (0..1, 索引 = team 的順序); 還沒算出來 = 不給 */
  share?: number[];
  /** 引擎回的「石盤不合目前練度」(result.gridIssues): 那一對標 ⚠, 點了開側板 (盤上會標是哪幾格) */
  gridIssues?: GridIssue[];
  /** 排軸頁要求打開挑拍組 (戰鬥畫面上點了空的拍組格): k = 第幾格 (>= team.length = 加一對), n 每次 +1 */
  requestPick?: { k: number; n: number };
  /** 點了某一對的卡片 (或 ⚠): 排軸頁的出招鍵跟著切到那一對 */
  onActive?: (k: number) => void;
  /** k >= team.length = 加一對; k < team.length = 換掉那一對 */
  onPick: (k: number, id: string) => void;
  onRemove: (k: number) => void;
  /** 練度 / 潛能 / 石盤 / 裝備 (只送改到的欄位) */
  onPair: (k: number, patch: Partial<Omit<AxisPair, "id">>) => void;
  /** 點的那一對變迎擊 1, 其他照原本的先後補 2、3 */
  onOrder: (k: number) => void;
  onTeamGear: (g: TeamGear) => void;
};

const MAX = 3;
/** 位置 (遊戲編隊的叫法, 跟 sim 的 SLOT_ZH 同一套) */
const SLOT = ["左翼", "中鋒", "右翼"] as const;
/** picking 的「加拍組」(不是某一格: 加完一對之後 team.length 會變, 存索引會變成「換掉那一對」) */
const ADD = -1;

export function TeamBuilder({ info, team, orders, teamGear, pairs, readOnly, share, gridIssues, requestPick, onActive, onPick, onRemove, onPair, onOrder, onTeamGear }: TeamBuilderProps) {
  const catalog = useFullCatalog();
  const byId = useMemo(() => new Map(catalog.map((p) => [p.pairId, p])), [catalog]);
  const general = useGeneralPotentials();
  /** 正在挑拍組: ADD = 加 (連選到滿); 0..2 = 換掉第 k 對; null = 沒在挑 */
  const [picking, setPicking] = useState<number | null>(null);
  /** modal 開著的那一對 + 哪一頁 (關起來時 open = false, 內容留著讓關閉的動畫有東西畫) */
  const [dlg, setDlg] = useState<{ k: number; tab: PairTab; open: boolean } | null>(null);
  const [importing, setImporting] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  function openPair(k: number, tab: PairTab = "level") {
    onActive?.(k);
    setDlg({ k, tab, open: true });
  }
  const closeDlg = () => setDlg((d) => (d ? { ...d, open: false } : d));

  // 排軸頁要求挑拍組: n 變了才開 (掛上來那一下不開); 「上一次的 props」那個寫法, 不在 effect 裡 setState
  const [seenReq, setSeenReq] = useState(requestPick?.n);
  if (requestPick && requestPick.n !== seenReq) {
    setSeenReq(requestPick.n);
    if (!readOnly) setPicking(requestPick.k < team.length ? requestPick.k : ADD);
  }
  const scrolledReq = useRef(requestPick?.n);
  useEffect(() => {
    if (!requestPick || requestPick.n === scrolledReq.current) return;
    scrolledReq.current = requestPick.n;
    if (readOnly) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    rootRef.current?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
  }, [requestPick, readOnly]);

  /** 引擎回的跟現在的隊伍對得上才用 (換拍組後還在重讀的那一下 = 當作還沒讀到) */
  const enginePairs = pairs && pairs.length === team.length && pairs.every((e, k) => e.id === team[k]!.id) ? pairs : null;
  const common = info?.potentials ?? [];
  const weakType = typeOfId(info?.weak);
  const firstType = team[0] ? idOfType(byId.get(team[0].id)?.type) : null;
  const ord = ordersOf(orders, team.length);
  const chosen = useMemo(() => new Set(team.map((p) => p.id)), [team]);
  const editable = !readOnly;

  const adding = picking === ADD;
  function togglePick(id: string) {
    if (picking == null) return;
    if (adding) {
      const at = team.findIndex((p) => p.id === id);
      if (at >= 0) {
        onRemove(at); // 搜尋面板的手勢: 再點一次 = 拿掉
        return;
      }
      if (team.length >= MAX) return;
      onPick(team.length, id);
      if (team.length + 1 >= MAX) setPicking(null); // 選滿就收起
      return;
    }
    if (team[picking]?.id !== id) {
      if (chosen.has(id)) {
        toast.info("這一對已經在隊伍裡了");
        return;
      }
      onPick(picking, id);
    }
    setPicking(null);
  }

  async function importMine() {
    if (!enginePairs || !team.length) return;
    setImporting(true);
    try {
      const mine = await readMyCollection(team.map((p) => p.id));
      const missing: string[] = [];
      let n = 0;
      team.forEach((p, k) => {
        const rec = byId.get(p.id);
        const eng = enginePairs[k]!;
        const e = mine.get(p.id);
        const st = e && rec ? stateFromCollection(e, rec, eng.state) : null;
        if (!e || !st) {
          missing.push(rec ? pairName(rec) : p.id);
          return;
        }
        const known = new Set(potentialIndex(common, eng.special, general).keys());
        const pot = potentialFromCollection(e.luckySkills, eng.potential, known);
        onPair(k, { state: st, ...(pot !== undefined ? { potential: pot } : {}) });
        n++;
      });
      if (n) toast.success(`帶入 ${n} 對的練度`, missing.length ? { description: `收藏裡沒有：${missing.join("、")}` } : undefined);
      else toast.info("收藏裡沒有這幾對");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      toast.error("帶入失敗", { description: /[\u4e00-\u9fff]/.test(msg) ? msg : "網路或連線問題, 請再試一次" });
    } finally {
      setImporting(false);
    }
  }

  const dlgPair = dlg ? team[dlg.k] : undefined;
  const dlgRec = dlgPair ? byId.get(dlgPair.id) : undefined;

  return (
    // 桌機的排軸頁是整頁寬: 三對拉滿會散成三個角落, 收成一塊置中 (像遊戲的編隊畫面)
    <div ref={rootRef} className="scroll-mt-4 space-y-3 sm:mx-auto sm:max-w-xl">
      <div className="flex flex-wrap items-center gap-2">
        <TeamGearSelect value={teamGear} onChange={onTeamGear} firstType={firstType} disabled={!editable} />
        {editable ? (
          <Button variant="outline" size="sm" className="ml-auto h-9 pointer-coarse:min-h-11" disabled={!enginePairs || !team.length || importing}
            title="照我在「拍組」頁記的寶數 / 星數 / 等級 / 石盤 / EX 體系 / 潛能" onClick={importMine}>
            <Download className="h-4 w-4" />
            {importing ? "讀取中…" : "帶入我的練度"}
          </Button>
        ) : null}
      </div>

      <div className="grid grid-cols-3 gap-3">
        {Array.from({ length: MAX }, (_, i) => {
          const p = team[i];
          if (!p) {
            return (
              <div key={i} className="flex min-w-0 flex-col items-center gap-1">
                <SlotLabel i={i} />
                <button type="button" disabled={!editable} onClick={() => setPicking(ADD)}
                  className={cn(
                    "flex aspect-square w-24 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed text-muted-foreground transition-all",
                    "hover:border-foreground/40 hover:bg-accent/40 hover:text-foreground active:scale-95 disabled:pointer-events-none disabled:opacity-40",
                    adding && i === team.length && "border-foreground/50 bg-accent/50 text-foreground"
                  )}>
                  <Plus className="h-5 w-5" />
                  <span className="text-[11px]">加拍組</span>
                </button>
              </div>
            );
          }
          const rec = byId.get(p.id);
          const eng = enginePairs?.[i] ?? null;
          const st = effState(p, eng);
          const issue = gridIssues?.find((g) => g.actor === i);
          const sh = share?.[i];
          return (
            <div key={`${i}:${p.id}`} className="flex min-w-0 flex-col items-center gap-1">
              <SlotLabel i={i}>
                {issue ? (
                  <button type="button" onClick={() => openPair(i, "grid")}
                    title={`石盤不合目前練度, 分數偏高 —— 點開看是哪幾格${issue.used > issue.energy ? `\n能量 ${issue.used} / ${issue.energy}` : ""}`}
                    aria-label="石盤不合目前練度"
                    className="relative grid h-5 w-5 place-items-center rounded-full text-amber-600 after:absolute after:-inset-3 after:content-[''] hover:bg-accent dark:text-amber-400">
                    <TriangleAlert className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </SlotLabel>
              {rec ? (
                <button type="button" onClick={() => openPair(i)} title="練度 / 石盤 / 潛能 / 裝備"
                  className={cn("block rounded-xl transition-transform hover:-translate-y-0.5 active:scale-95", picking === i && "ring-2 ring-foreground/70 ring-offset-2 ring-offset-background")}>
                  <SyncPairCard pair={rec} size="sm" showName={false} minimal eager
                    promotion={st?.currentRarity}
                    potential={st ? Math.min(5, st.bonusLevel) : undefined}
                    superAwakening={st && st.bonusLevel > 5 ? st.bonusLevel - 5 : 0}
                    awakenable={rec.hasAwakening} exRoleUnlocked={st?.exRoleEnabled} level={st?.level} />
                </button>
              ) : (
                <Sk className="h-24 w-24 rounded-xl" />
              )}
              <span className="line-clamp-2 h-[2.5em] w-full text-center text-[11px] leading-tight">{rec ? pairName(rec) : ""}</span>
              {rec ? (
                <PairSpecs rec={rec} axis={p} eng={eng} teamGear={teamGear} firstType={firstType} common={common} general={general} onOpen={(tab) => openPair(i, tab)} />
              ) : (
                <Sk className="h-7 w-20" />
              )}
              <button type="button" disabled={!editable || ord[i] === 1} onClick={() => onOrder(i)}
                title={ord[i] === 1 ? "敵方單體攻擊先打這一對" : "點一下設為迎擊 1"}
                className={cn(
                  "mt-auto rounded-full px-2.5 py-0.5 text-xs tabular-nums transition-colors pointer-coarse:min-h-11 disabled:cursor-default",
                  ord[i] === 1 ? "bg-muted font-semibold text-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}>
                迎擊 {ord[i]}
              </button>
              {/* 打了幾成 (還沒算出來也留著這一行, 算好時底下才不會跳一下) */}
              <div className="flex h-4 w-full items-center gap-1.5 px-1" title={sh != null ? `這一對打了全隊的 ${Math.round(sh * 100)}%` : undefined}>
                {sh != null ? (
                  <>
                    <div className="h-[3px] min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                      <div className="h-full w-full origin-left rounded-full bg-foreground/70 transition-transform duration-500 motion-reduce:transition-none"
                        style={{ transform: `scaleX(${Math.max(0.02, Math.min(1, sh))})` }} />
                    </div>
                    <span className="w-8 shrink-0 text-right text-[10px] tabular-nums text-muted-foreground">{Math.round(sh * 100)}%</span>
                  </>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      {picking != null && editable ? (
        catalog.length ? (
          <PairSearchPanel
            key={`${picking}:${weakType ?? "all"}`}
            className="bg-muted/30"
            catalog={catalog}
            chosen={chosen}
            full={adding && team.length >= MAX}
            countLabel={adding ? `已選 ${team.length}/${MAX}` : "換一對"}
            onToggle={togglePick}
            onClose={() => setPicking(null)}
            filterType={weakType ?? undefined}
          />
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-2 rounded-xl border p-2.5" aria-busy>
            {Array.from({ length: 12 }, (_, i) => (
              <div key={i} className="flex flex-col items-center gap-0.5 p-1">
                <Sk className="h-24 w-24 rounded-xl" delay={i * 100} />
                <Sk className="mt-0.5 h-2 w-20" delay={i * 100} />
              </div>
            ))}
          </div>
        )
      ) : null}

      {dlg && dlgPair && dlgRec ? (
        <PairDialog
          key={`${dlg.k}:${dlgPair.id}`}
          open={dlg.open}
          onOpenChange={(o) => (o ? setDlg({ ...dlg, open: true }) : closeDlg())}
          tab={dlg.tab}
          onTab={(tab) => setDlg({ ...dlg, tab })}
          rec={dlgRec} axis={dlgPair} engine={enginePairs?.[dlg.k] ?? null}
          common={common} general={general} gearMeta={info?.gear} teamGear={teamGear} firstType={firstType} editable={editable}
          onPair={(patch) => onPair(dlg.k, patch)}
          onReplace={() => { closeDlg(); setPicking(dlg.k); }}
          onRemove={() => { closeDlg(); onRemove(dlg.k); }} />
      ) : null}
    </div>
  );
}

/** 一格上面的位置 (左翼 / 中鋒 / 右翼); children = 右邊的小標記 (石盤 ⚠) */
function SlotLabel({ i, children }: { i: number; children?: ReactNode }) {
  return (
    <div className="relative flex h-5 w-full items-center justify-center">
      <span className="text-[11px] font-medium tracking-widest text-muted-foreground">{SLOT[i]}</span>
      {children ? <span className="absolute right-0 top-0">{children}</span> : null}
    </div>
  );
}

/** 卡片下面三個小圖示: 潛能 (餅乾) / 石盤 (能量) / 裝備 —— 點了開那一頁 */
function PairSpecs({ rec, axis, eng, teamGear, firstType, common, general, onOpen }: {
  rec: ClientPairRecord; axis: AxisPair; eng: EnginePair | null; teamGear: TeamGear; firstType: number | null;
  common: PotentialOpt[]; general: PotentialGroup[] | null; onOpen: (tab: PairTab) => void;
}) {
  const st = effState(axis, eng);
  const pot = eng ? effPotential(axis, eng) : undefined;
  const potInfo = pot != null && eng ? potentialIndex(common, eng.special, general).get(pot) : null;
  const grid = useGridBoard(rec.pairId, st?.bonusLevel ?? null);
  const picked = grid.board ? manualOf(grid.board.cells, axis.grid ?? eng?.grid ?? []) : null;
  const used = grid.board && picked ? usedEnergy(grid.board.cells, litOf(grid.board.cells, picked)) : null;
  const cap = st ? gridCap(gridOf(st)) : null;
  const pairType = idOfType(rec.type);
  const g = axis.gear;
  const gearLabel = pairGearLabel(g, teamGearLabel(teamGear, firstType), pairType);
  // 這一對實際穿的: 跟整隊 → 整隊的那一組
  const gearType = g == null ? (teamGear === "none" ? null : typeOfId(teamGear === "type" ? firstType : Number(teamGear.slice(5)))) : g.kind === "type" ? typeOfId(g.type === "own" ? pairType : g.type) : null;
  return (
    <div className="flex items-center justify-center gap-0.5">
      <Spec title={potInfo ? `潛能: ${potInfo.o.name}` : pot === null ? "潛能: 不帶" : "潛能"} onClick={() => onOpen("potential")}>
        {eng == null ? <Sk className="size-5 rounded-full" /> : potInfo ? <CookieIcon src={potInfo.icon} className="size-5" /> : <span className="size-5 rounded-full bg-muted" />}
      </Spec>
      <Spec title={grid.board?.academy ? `石盤: 點了 ${picked?.length ?? 0} 格` : used != null && cap != null ? `石盤: 能量 ${used} / ${cap}` : "石盤"} onClick={() => onOpen("grid")}>
        <svg viewBox="0 0 20 22" className="size-3.5 shrink-0 text-muted-foreground" aria-hidden>
          <polygon points="10,1 19,6 19,16 10,21 1,16 1,6" fill="currentColor" opacity="0.35" />
        </svg>
        <span className={cn("text-[11px] tabular-nums", used != null && cap != null && used > cap && "text-destructive")}>{grid.board?.academy ? picked?.length : used ?? "–"}</span>
      </Spec>
      <Spec title={`裝備: ${gearLabel}`} onClick={() => onOpen("gear")}>
        {g?.kind === "skill" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={GEAR_ICON.Bracelet} alt="" className="size-5" />
        ) : gearType ? (
          <TypeIcon type={gearType} className="size-4" />
        ) : (
          <span className="text-[11px] text-muted-foreground">無</span>
        )}
      </Spec>
    </div>
  );
}

function Spec({ title, onClick, children }: { title: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" title={title} aria-label={title} onClick={onClick}
      className="flex h-7 min-w-7 items-center justify-center gap-0.5 rounded-md px-1 transition-colors hover:bg-muted pointer-coarse:h-10 pointer-coarse:min-w-9">
      {children}
    </button>
  );
}
