"use client";

// 排軸工具 · 一對的設定 = 一個 modal, 分三頁: 練度 / 石盤 / 潛能 (照遊戲拍組畫面的分頁)
//   裝備不在這裡: 遊戲是整隊共用一套三件 (2026-12-12 使用者抓到 12/11 做成每一對一套) → team/gear-set.tsx 的 GearSetDialog
//   2026-12-11 使用者:「裝備石盤潛能 感覺也能設計新的UI 新的 modal 去編輯」—— 以前攤在三張卡下面, 一整頁往下長
//   隊伍那一格下面的小圖示 (潛能 / 石盤 / 裝備) 點了直接開到那一頁; 點卡片開「練度」
//   練度的欄位與下拉照拍組側板 (components/pair-edit-panel.tsx) —— 寶數與超覺醒同一個下拉、星數從原始星級升到 6★EX、
//   等級 / 拍檔石盤 / EX 體系; 石盤格子沒改過 = 引擎的預設 (pairs[k].grid)
//   值一律「使用者改過的 > 引擎預設」; 改過的那一頁分頁上有一個點, 分頁那一排右邊的「預設」退回去
import { Repeat, RotateCcw, Trash2 } from "lucide-react";

import { Glide, TabPage } from "@/components/motion";
import { Sk } from "@/components/skeletons";
import { DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ROLE_LABELS, roleAssetToRole } from "@/data/sync-pairs";
import type { AxisPair } from "@/lib/axis/doc";
import type { EnginePair, PairState, PotentialGroup, PotentialOpt } from "@/lib/axis/engine-types";
import { pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";
import { AxisDialog } from "../dialog";
import { buildOf, GridPower, PairCard } from "../face";
import { segGlide, segItem, segTrack } from "../ui";
import { useGridBoard } from "./data";
import { GridBoardView } from "./grid-board";
import { gridCap, manualOf } from "./grid-state";
import { PotentialSelect } from "./potential-select";
import { effPotential, gradeOptions, gradeText, gridLabel, gridMaxOf, gridOf, levelOptions, nextState, starOptions } from "./team-state";

export type PairTab = "level" | "grid" | "potential";
export const PAIR_TABS: readonly (readonly [PairTab, string])[] = [["level", "練度"], ["grid", "石盤"], ["potential", "潛能"]];

export type PairSettingsProps = {
  rec: ClientPairRecord;
  axis: AxisPair;
  /** 引擎回的這一對 (預設練度 / 潛能 / 專屬潛能); 還在讀 = null */
  engine: EnginePair | null;
  common: PotentialOpt[];
  general: PotentialGroup[] | null;
  editable: boolean;
  onPair: (patch: Partial<Omit<AxisPair, "id">>) => void;
  onReplace: () => void;
  onRemove: () => void;
};

/** 練度一行字: 寶5 · 6★EX · Lv200 */
export function stateText(s: PairState | null): string {
  if (!s) return "";
  return [gradeText(s.bonusLevel), s.currentRarity >= 6 ? "6★EX" : `${s.currentRarity}★`, `Lv${s.level}`].join(" · ");
}

export function PairDialog({ open, onOpenChange, tab, onTab, ...p }: PairSettingsProps & {
  open: boolean; onOpenChange: (o: boolean) => void; tab: PairTab; onTab: (t: PairTab) => void;
}) {
  const { rec, axis, engine, editable } = p;
  const state = axis.state ?? engine?.state ?? null;
  const changed: Record<PairTab, boolean> = { level: !!axis.state, grid: !!axis.grid, potential: axis.potential !== undefined };
  // 「預設」(退回引擎的) 一律在分頁那一排的右邊: 沒改過 = 隱形但佔位 —— 改的那一下不會把下面整塊往下推 (原本是每一頁最上面多一行「照預設 (引擎給的練度)」)
  const reset = () => p.onPair(tab === "level" ? { state: null } : tab === "grid" ? { grid: null } : { potential: undefined });
  return (
    <AxisDialog
      open={open}
      onOpenChange={onOpenChange}
      title={pairName(rec)}
      head={
        <div className="flex items-center gap-3">
          {/* 練度疊在卡面上 (PairCard = 卡牆的 SyncPairCard); 改練度那一下卡面跟著變 */}
          <PairCard rec={rec} build={buildOf(state)} eager className="w-20" />
          <div className="min-w-0 flex-1">
            <DialogTitle className="line-clamp-2 text-base font-semibold leading-snug">{pairName(rec)}</DialogTitle>
            <span className="mt-1 flex h-4 items-center"><GridPower st={state} /></span>
            {editable && (
              <div className="-ml-2 mt-0.5 flex gap-0.5">
                <HeadAct onClick={p.onReplace}><Repeat className="size-3.5" />更換拍組</HeadAct>
                <HeadAct onClick={p.onRemove} danger><Trash2 className="size-3.5" />移除</HeadAct>
              </div>
            )}
          </div>
        </div>
      }
      bar={
        <div className="flex items-center gap-2">
        <div role="tablist" aria-label="設定" className={cn(segTrack, "min-w-0 flex-1")}>
          {PAIR_TABS.map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => onTab(k)} className={segItem(tab === k)}>
              {label}
              {changed[k] && <span className="size-1.5 rounded-full bg-amber-500" aria-label="已變更" title="已變更" />}
            </button>
          ))}
          <Glide className={segGlide} />
        </div>
          {editable && (
            <button type="button" onClick={reset} disabled={!changed[tab]} aria-hidden={!changed[tab]}
              className={cn("inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs text-(--ax-sub) hover:bg-(--ax-fill-3) hover:text-foreground pointer-coarse:min-h-10", !changed[tab] && "invisible")}>
              <RotateCcw className="size-3.5" />預設
            </button>
          )}
        </div>
      }
    >
      <TabPage at={PAIR_TABS.findIndex(([k]) => k === tab)}>
        {tab === "level" && <LevelPanel {...p} state={state} />}
        {tab === "grid" && <GridPanel {...p} state={state} />}
        {tab === "potential" && <PotentialPanel {...p} />}
      </TabPage>
    </AxisDialog>
  );
}

function HeadAct({ onClick, danger, children }: { onClick: () => void; danger?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick}
      className={cn("inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-(--ax-sub) transition-colors hover:bg-(--ax-fill-3) pointer-coarse:min-h-10", danger ? "hover:text-destructive" : "hover:text-foreground")}>
      {children}
    </button>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs text-(--ax-sub)">{label}</Label>
      {children}
    </div>
  );
}

function NumSelect({ value, options, onChange, disabled, label, text }: {
  value: number; options: number[]; onChange: (v: number) => void; disabled: boolean; label: string; text: (v: number) => string;
}) {
  return (
    <Select value={String(value)} onValueChange={(v) => onChange(Number(v))} disabled={disabled}>
      <SelectTrigger className="w-full pointer-coarse:min-h-11" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((n) => <SelectItem key={n} value={String(n)}>{text(n)}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function LevelPanel({ rec, engine, editable, onPair, state }: PairSettingsProps & { state: PairState | null }) {
  const setState = (change: Partial<PairState>) => state && onPair({ state: nextState(state, change, rec) });
  const exRoleKey = roleAssetToRole(rec.exRole);
  return (
    <>
      {state ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label="寶數 / 超覺醒">
            <NumSelect label="寶數 / 超覺醒" value={state.bonusLevel} options={gradeOptions(rec, state.bonusLevel)} text={gradeText} disabled={!editable}
              onChange={(v) => setState({ bonusLevel: v })} />
          </Field>
          <Field label="星數">
            <NumSelect label="星數" value={state.currentRarity} options={starOptions(rec, state.currentRarity)} text={(n) => (n >= 6 ? "6★ EX" : `${n}★`)} disabled={!editable}
              onChange={(v) => setState({ currentRarity: v })} />
          </Field>
          <Field label="等級">
            <NumSelect label="等級" value={state.level} options={levelOptions(state.level)} text={(n) => `Lv ${n}`} disabled={!editable}
              onChange={(v) => setState({ level: v })} />
          </Field>
          <Field label="拍檔石盤">
            <NumSelect label="拍檔石盤" value={gridOf(state)} options={Array.from({ length: gridMaxOf(state.bonusLevel) + 1 }, (_, i) => i)} text={gridLabel}
              disabled={!editable} onChange={(v) => setState({ syncGrid: v })} />
          </Field>
          {rec.hasExRole ? (
            <Field label="EX 體系">
              <button type="button" disabled={!editable || state.currentRarity < 6} aria-pressed={state.exRoleEnabled}
                title={state.currentRarity < 6 ? "需 6★EX" : undefined}
                onClick={() => setState({ exRoleEnabled: !state.exRoleEnabled })}
                className={cn(
                  "flex h-9 w-full items-center gap-2 rounded-md px-3 text-sm transition-all active:scale-[0.99] pointer-coarse:min-h-11 disabled:cursor-default disabled:opacity-50",
                  state.exRoleEnabled ? "bg-(--ax-fill-2) font-medium" : "text-(--ax-sub) ring-1 ring-inset ring-border hover:bg-(--ax-fill-3)"
                )}>
                {rec.exRole ? (
                  // eslint-disable-next-line @next/next/no-img-element -- 站內小圖一律原生 img
                  <img src={`/reference/ui/${rec.exRole}.webp`} alt={exRoleKey ? ROLE_LABELS[exRoleKey] : ""} title={exRoleKey ? ROLE_LABELS[exRoleKey] : undefined} className={cn("h-4 w-auto shrink-0", !state.exRoleEnabled && "opacity-50 grayscale")} />
                ) : null}
                <span>{state.exRoleEnabled ? "已解鎖" : "未解鎖"}</span>
              </button>
            </Field>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {Array.from({ length: 4 }, (_, i) => <Sk key={i} className="h-14 rounded-md" delay={i * 80} />)}
        </div>
      )}
      {/* 引擎沒有算的被動 (12/23 N33) */}
      {engine?.gaps?.length ? (
        <section className="mt-5">
          <h3 className="text-xs font-medium text-(--ax-sub)">未計算</h3>
          <ul className="mt-1 divide-y divide-(--ax-line)">
            {engine.gaps.map((g) => (
              <li key={g.name} className="py-2 text-sm">
                <p className="font-medium">{g.name}</p>
                <p className="text-xs leading-relaxed text-(--ax-sub)">{g.text}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

function GridPanel({ rec, axis, engine, editable, onPair, state }: PairSettingsProps & { state: PairState | null }) {
  const grid = useGridBoard(rec.pairId, state?.bonusLevel ?? null);
  return (
    <>
      {/* 「預設」在分頁那一排 (三頁同一個位置); 改過沒有看分頁上的點 */}
      {state && grid.board ? (
        <GridBoardView cells={grid.board.cells} bonusLevel={state.bonusLevel} cap={gridCap(gridOf(state))} editable={editable} sticky="dialog" academy={grid.board.academy}
          picked={manualOf(grid.board.cells, axis.grid ?? engine?.grid ?? [])}
          off={state.unlit}
          onChange={(g, off) => {
            const { unlit: old, ...rest } = state;
            // 關掉的自動格跟練度存在一起 (引擎 state.unlit); 沒動到就只存格子
            onPair((old ?? []).join() === off.join() ? { grid: g } : { grid: g, state: off.length ? { ...rest, unlit: off } : rest });
          }} />
      ) : grid.error ? (
        <p className="py-6 text-center text-sm text-(--ax-sub)">{grid.error}</p>
      ) : (
        <Sk className="mx-auto aspect-square w-full max-w-xs rounded-xl" />
      )}
    </>
  );
}

function PotentialPanel({ axis, engine, common, general, editable, onPair }: PairSettingsProps) {
  return (
    <>
      {engine ? (
        <PotentialSelect alwaysOpen value={effPotential(axis, engine)} common={common} special={engine.special} general={general} editable={editable}
          onChange={(v) => onPair({ potential: v })} />
      ) : (
        <Sk className="h-12 rounded-md" />
      )}
    </>
  );
}
