"use client";

// 排軸工具 · 隊伍的兩個零件 (原本整塊 TeamBuilder 已拆掉, 2026-12-12):
//   PairSpecs = 一對身上的潛能 / 石盤能量 (點了開那一頁的 modal); 裝備對誰有效只在整隊裝備的 modal 裡標 (2026-12-12 使用者)
//   useImportMine = 「帶入我的練度」(照 /pairs 的收藏)
//   ⚠ onPair 可能在同一個 tick 對好幾對各呼叫一次 (「帶入我的練度」): 接的那一邊要用 functional setState
//   挑拍組在 pick-pair.tsx; 一對的設定在 pair-settings.tsx; 整隊裝備在 gear-set.tsx
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { CookieIcon } from "@/components/potential-picker";
import { Sk } from "@/components/skeletons";
import type { AxisPair } from "@/lib/axis/doc";
import type { EnginePair, PotentialGroup, PotentialOpt } from "@/lib/axis/engine-types";
import { pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";
import { readMyCollection, useGridBoard } from "./data";
import { gridCap, litOf, manualOf, usedEnergy } from "./grid-state";
import type { PairTab } from "./pair-settings";
import { potentialIndex } from "./potential-select";
import { effPotential, effState, gridOf, potentialFromCollection, stateFromCollection } from "./team-state";

/** 一對身上的三個小東西: 潛能 / 石盤能量 / 裝備 (裝備是整隊一套, 這裡畫「對這一對有沒有效」, 由呼叫端給) —— 點了開那一頁 */
export function PairSpecs({ rec, axis, eng, common, general, onOpen, compact = false }: {
  rec: ClientPairRecord; axis: AxisPair; eng: EnginePair | null;
  common: PotentialOpt[]; general: PotentialGroup[] | null;
  /** 點了開那一頁; 不給 = 只是顯示 (桌機出招鍵上的那一對整塊是一顆鈕, 12/14) */
  onOpen?: (tab: PairTab) => void;
  /** 排軸頁最上面那一條: 縮小 */
  compact?: boolean;
}) {
  const st = effState(axis, eng);
  const pot = eng ? effPotential(axis, eng) : undefined;
  const potInfo = pot != null && eng ? potentialIndex(common, eng.special, general).get(pot) : null;
  const grid = useGridBoard(rec.pairId, st?.bonusLevel ?? null);
  const picked = grid.board ? manualOf(grid.board.cells, axis.grid ?? eng?.grid ?? []) : null;
  const used = grid.board && picked ? usedEnergy(grid.board.cells, litOf(grid.board.cells, picked)) : null;
  const cap = st ? gridCap(gridOf(st)) : null;
  return (
    <span className={cn("flex items-center justify-center gap-0.5", compact && "gap-0")}>
      <Spec compact={compact} title={potInfo ? `潛能: ${potInfo.o.name}` : pot === null ? "潛能: 不帶" : "潛能"} onClick={onOpen && (() => onOpen("potential"))}>
        {eng == null ? <Sk className={cn("rounded-full", compact ? "size-4" : "size-5")} /> : potInfo ? <CookieIcon src={potInfo.icon} className={compact ? "size-4" : "size-5"} /> : <span className={cn("rounded-full bg-(--ax-fill-2)", compact ? "size-4" : "size-5")} />}
      </Spec>
      <Spec compact={compact} title={grid.board?.academy ? `石盤: 點了 ${picked?.length ?? 0} 格` : used != null && cap != null ? `石盤: 能量 ${used} / ${cap}` : "石盤"} onClick={onOpen && (() => onOpen("grid"))}>
        <svg viewBox="0 0 20 22" className={cn("shrink-0 text-(--ax-sub)", compact ? "size-3" : "size-3.5")} aria-hidden>
          <polygon points="10,1 19,6 19,16 10,21 1,16 1,6" fill="currentColor" opacity="0.35" />
        </svg>
        <span className={cn("tabular-nums", compact ? "text-[10px]" : "text-[11px]", used != null && cap != null && used > cap && "text-destructive")}>{grid.board?.academy ? picked?.length : used ?? "–"}</span>
      </Spec>
    </span>
  );
}

function Spec({ title, onClick, children, compact }: { title: string; onClick?: () => void; children: ReactNode; compact?: boolean }) {
  const cls = cn("flex items-center justify-center gap-0.5 rounded-md px-1", compact ? "h-5 min-w-5" : "h-7 min-w-7 pointer-coarse:h-10 pointer-coarse:min-w-9");
  if (!onClick) return <span title={title} className={cls}>{children}</span>;
  return (
    <button type="button" title={title} aria-label={title} onClick={onClick} className={cn(cls, "transition-colors hover:bg-(--ax-fill-2)")}>
      {children}
    </button>
  );
}

/** 「帶入我的練度」: 照我在「拍組」頁記的寶數 / 星數 / 等級 / 石盤 / EX 體系 / 潛能, 一次改三對 (排軸頁的出招鍵與這裡共用) */
/** 收藏的等級沒設定 (Lv1) / 引擎還沒回來時的等級: 照 Lv200 (引擎的預設也是這個) */
const DEFAULT_STATE = { level: 200, bonusLevel: 5, currentRarity: 5, exRoleEnabled: false };

export function useImportMine({ team, enginePairs, byId, common, general, onPair }: {
  team: AxisPair[];
  /** 跟 team 對得上的引擎資料; 還在讀 = null */
  enginePairs: EnginePair[] | null;
  byId: Map<string, ClientPairRecord>;
  common: PotentialOpt[];
  general: PotentialGroup[] | null;
  onPair: (k: number, patch: Partial<Omit<AxisPair, "id">>) => void;
}) {
  const [importing, setImporting] = useState(false);
  // 2026-12-12 使用者:「帶入我的練度以後 其實還是會跳成最高練度」(軸 d45622ee: 兩對都是 state null, 收藏裡明明有 寶3 / 超覺醒5)
  //   前科 1: 引擎資料還在讀 (換了拍組、還沒算回來) 時按下去 = 靜靜 return, 畫面什麼都沒發生, 練度照舊是引擎預設 (= 最高)
  //           → 不再等引擎: 練度只要收藏 + 圖鑑就算得出來; 潛能要引擎的清單, 引擎還沒回來就先不帶潛能 (照講)
  //   前科 2: 收藏的等級沒設定 (Lv1) 時照引擎預設 Lv200, 一個字都沒講 → 看起來就是「還是最高」; 現在 toast 講出來是哪幾對
  async function importMine() {
    if (!team.length) return;
    setImporting(true);
    try {
      const mine = await readMyCollection(team.map((p) => p.id));
      const missing: string[] = [];
      const noLevel: string[] = [];
      let noPot = false;
      let n = 0;
      team.forEach((p, k) => {
        const rec = byId.get(p.id);
        const eng = enginePairs?.[k] ?? null;
        const e = mine.get(p.id);
        const name = rec ? pairName(rec) : p.id;
        const st = e && rec ? stateFromCollection(e, rec, eng?.state ?? DEFAULT_STATE) : null;
        if (!e || !st) {
          missing.push(name);
          return;
        }
        if (!(e.level > 1)) noLevel.push(name);
        let pot: number | undefined;
        if (eng) pot = potentialFromCollection(e.luckySkills, eng.potential, new Set(potentialIndex(common, eng.special, general).keys()));
        else if (e.luckySkills.length) noPot = true;
        onPair(k, { state: st, ...(pot !== undefined ? { potential: pot } : {}) });
        n++;
      });
      const notes = [
        missing.length ? `照預設：${missing.join("、")}` : "",
        noLevel.length ? `照 Lv${DEFAULT_STATE.level}：${noLevel.join("、")}` : "",
        noPot ? "潛能還沒帶入" : "",
      ].filter(Boolean);
      if (n) toast.success(`帶入 ${n} 對的練度`, notes.length ? { description: notes.join("\n") } : undefined);
      else toast.info("收藏裡沒有這幾對");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      toast.error("帶入失敗", { description: /[一-鿿]/.test(msg) ? msg : "連線失敗" });
    } finally {
      setImporting(false);
    }
  }
  return { importing, importMine };
}
