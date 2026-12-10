"use client";

// 排軸工具: 隊伍 (挑三對 + 每一對的練度 / 潛能 / 石盤 / 裝備 / 迎擊順位) —— **lamb 負責** (規格 C:\code\team\axis-tool\SPEC.md)
//   狀態不在這裡: 排軸頁 (gym) 持有 AxisDoc, 這裡只畫 + 把使用者的動作丟回去 (換掉 / 拿掉一對時, 那一對的出招由排軸頁處理)
//   挑拍組 = 站上的搜尋面板 (PairSearchPanel, 跟隊伍庫同一個), 候選是整本圖鑑, 預設篩這一關的弱點屬性
//   一對的設定 = 側板 (SidePanel, 手機 bottom sheet), 內容在 pair-settings.tsx
//   ⚠ onPair 可能在同一個 tick 對好幾對各呼叫一次 (「帶入我的練度」): 接的那一邊要用 functional setState
//   每一格上面寫位置 (左翼 / 中鋒 / 右翼, 遊戲編隊的叫法; 迎擊順位另外一顆), 下面一條這一對打了幾成 (share, 排軸頁算好給)
//   requestPick: 排軸頁的戰鬥畫面點了空的拍組格 → 這裡打開挑拍組並捲過來 (n 每次 +1 = 每點一次都要開)
//   inline (排軸頁): 選中那一對的設定直接攤在三張卡下面 (桌機 / 手機都是, 不開側板); 選哪一對 = active (跟戰鬥畫面的出招鍵同一個選擇)
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Download, Plus, TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import { PairSearchPanel } from "@/components/gym/pair-picker";
import { CookieIcon } from "@/components/potential-picker";
import { Sk } from "@/components/skeletons";
import { SyncPairCard } from "@/components/sync-pair-card";
import { Button } from "@/components/ui/button";
import { SidePanel } from "@/components/ui/side-panel";
import type { AxisPair } from "@/lib/axis/doc";
import type { EnginePair, EngineStageInfo, GridIssue, TeamGear } from "@/lib/axis/engine-types";
import { pairName } from "@/lib/pairs/name";
import { cn } from "@/lib/utils";
import { readMyCollection, useFullCatalog, useGeneralPotentials } from "./data";
import { TeamGearSelect, pairGearLabel, teamGearLabel } from "./gear";
import { PairSettings } from "./pair-settings";
import { potentialIndex } from "./potential-select";
import { effPotential, effState, idOfType, ordersOf, potentialFromCollection, stateFromCollection, typeOfId } from "./team-state";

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
  /** 設定直接攤在三張卡下面 (排軸頁; 桌機 / 手機都是), 不開側板 */
  inline?: boolean;
  /** 現在選哪一對 (戰鬥畫面的出招鍵同一個選擇); 沒給 = 自己管 */
  active?: number;
  /** 點了某一對的卡片 (或 ⚠) */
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

export function TeamBuilder({ info, team, orders, teamGear, pairs, readOnly, share, gridIssues, requestPick, inline, active, onActive, onPick, onRemove, onPair, onOrder, onTeamGear }: TeamBuilderProps) {
  const catalog = useFullCatalog();
  const byId = useMemo(() => new Map(catalog.map((p) => [p.pairId, p])), [catalog]);
  const general = useGeneralPotentials();
  /** 正在挑拍組: ADD = 加 (連選到滿); 0..2 = 換掉第 k 對; null = 沒在挑 */
  const [picking, setPicking] = useState<number | null>(null);
  /** 側板開著的那一對 */
  const [panel, setPanel] = useState<number | null>(null);
  const [importing, setImporting] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLElement>(null);
  /** 選中的那一對 (inline 時下面攤開的就是它): 排軸頁給了 active 就照它 */
  const [selOwn, setSelOwn] = useState(0);
  const shown = inline && team.length ? Math.max(0, Math.min(active ?? selOwn, team.length - 1)) : null;
  /** 點卡片: inline = 換下面攤開的那一對; 否則開側板 */
  function openPair(k: number, scroll = false) {
    onActive?.(k);
    if (!inline) return setPanel(k);
    setSelOwn(k);
    if (scroll) settingsRef.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }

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

  const panelPair = panel != null ? team[panel] : undefined;
  const panelRec = panelPair ? byId.get(panelPair.id) : undefined;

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
                    "hover:border-primary/60 hover:bg-accent/40 hover:text-foreground active:scale-95 disabled:pointer-events-none disabled:opacity-40",
                    adding && i === team.length && "border-primary bg-accent/50 text-foreground"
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
          const pot = eng ? effPotential(p, eng) : undefined;
          const potInfo = pot != null ? potentialIndex(common, eng?.special, general).get(pot) : null;
          const issue = gridIssues?.find((g) => g.actor === i);
          const sh = share?.[i];
          return (
            <div key={`${i}:${p.id}`} className="flex min-w-0 flex-col items-center gap-1">
              <SlotLabel i={i}>
                {issue ? (
                  <button type="button" onClick={() => openPair(i, true)}
                    title={`石盤不合目前練度, 分數偏高 —— 點開看是哪幾格${issue.used > issue.energy ? `\n能量 ${issue.used} / ${issue.energy}` : ""}`}
                    aria-label="石盤不合目前練度"
                    className="relative grid h-5 w-5 place-items-center rounded-full text-amber-600 after:absolute after:-inset-3 after:content-[''] hover:bg-accent dark:text-amber-400">
                    <TriangleAlert className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </SlotLabel>
              {rec ? (
                <button type="button" onClick={() => openPair(i)} title="練度 / 潛能 / 裝備" aria-pressed={inline ? shown === i : undefined}
                  className={cn("block rounded-xl transition-transform hover:-translate-y-0.5 active:scale-95", ((inline ? shown === i : panel === i) || picking === i) && "ring-2 ring-primary ring-offset-2 ring-offset-background")}>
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
              {/* 潛能 (一行); 這一對自己穿了裝備才多一行 */}
              <span className="flex h-4 w-full min-w-0 items-center justify-center gap-1 text-[10px] text-muted-foreground" title={potInfo?.o.desc}>
                {eng == null || (pot != null && !potInfo && general == null) ? (
                  <Sk className="h-2.5 w-16" />
                ) : potInfo ? (
                  <>
                    <CookieIcon src={potInfo.icon} className="h-4 w-4" />
                    <span className="truncate">{potInfo.o.name}</span>
                  </>
                ) : (
                  <span className="truncate">{pot != null ? `潛能 ${pot}` : "不帶潛能"}</span>
                )}
              </span>
              {p.gear ? (
                <span className="w-full truncate text-center text-[10px] text-muted-foreground">
                  {pairGearLabel(p.gear, teamGearLabel(teamGear, firstType), rec ? idOfType(rec.type) : null)}
                </span>
              ) : null}
              <button type="button" disabled={!editable || ord[i] === 1} onClick={() => onOrder(i)}
                title={ord[i] === 1 ? "敵方單體攻擊先打這一對" : "點一下設為迎擊 1"}
                className={cn(
                  // mt-auto: 有一對自己穿裝備時多一行, 三顆迎擊還是對齊在同一條線上
                  "mt-auto rounded-full border px-2.5 py-0.5 text-xs tabular-nums transition-colors pointer-coarse:min-h-11 disabled:cursor-default",
                  ord[i] === 1 ? "border-primary bg-primary/10 font-semibold" : "text-muted-foreground hover:bg-accent hover:text-foreground"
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

      {inline && shown != null && byId.get(team[shown]!.id) ? (
        <section ref={settingsRef} className="scroll-mt-16 rounded-xl border bg-background p-3 sm:p-4" aria-label="這一對的設定">
          <PairSettings key={`${shown}:${team[shown]!.id}`} inline rec={byId.get(team[shown]!.id)!} axis={team[shown]!} engine={enginePairs?.[shown] ?? null}
            common={common} general={general} gearMeta={info?.gear} teamGear={teamGear} firstType={firstType} editable={editable}
            onPair={(patch) => onPair(shown, patch)}
            onReplace={() => setPicking(shown)}
            onRemove={() => onRemove(shown)} />
        </section>
      ) : null}

      <SidePanel open={!inline && panel != null && !!panelPair && !!panelRec} onClose={() => setPanel(null)} title={panelRec ? pairName(panelRec) : undefined}>
        {panel != null && panelPair && panelRec ? (
          <PairSettings key={`${panel}:${panelPair.id}`} rec={panelRec} axis={panelPair} engine={enginePairs?.[panel] ?? null}
            common={common} general={general} gearMeta={info?.gear} teamGear={teamGear} firstType={firstType} editable={editable}
            onPair={(patch) => onPair(panel, patch)}
            onReplace={() => { setPanel(null); setPicking(panel); }}
            onRemove={() => { setPanel(null); onRemove(panel); }} />
        ) : null}
      </SidePanel>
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
