"use client";

// 排軸工具 · 一對的設定: 練度 / 石盤 / 潛能 / 裝備 + 換掉 / 拿掉
//   兩個地方用: 側板 (預覽頁; 手機 = bottom sheet) / inline = 排軸頁直接攤在三張卡下面 (桌機 / 手機都是, 往下滑就是)
//   練度的欄位與下拉照拍組側板 (components/pair-edit-panel.tsx) —— 寶數與超覺醒同一個下拉、星數從原始星級升到 6★EX、
//   等級 / 拍檔石盤 / EX 體系; 石盤格子 (點了哪幾格) 在「石盤」那一段, 沒改過 = 引擎的預設 (pairs[k].grid)
//   值一律「使用者改過的 > 引擎預設」; 改過的那一段標題旁邊有「預設」可以退回去
//   石盤預設收著 (2026-12-11 使用者:「整個頁面不要那麼多資訊」; 盤在手機上比一個螢幕還高), 標題後面寫能量;
//   有點不到的格子 / 能量超過時一開始就攤開 (隊伍那一格的 ⚠ 點過來就是要看這個)
import { useState } from "react";
import { ChevronDown, Repeat, RotateCcw, Trash2 } from "lucide-react";

import { SyncPairCard } from "@/components/sync-pair-card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ROLE_LABELS, roleAssetToRole } from "@/data/sync-pairs";
import type { AxisPair } from "@/lib/axis/doc";
import type { EnginePair, GearMeta, PairState, PotentialGroup, PotentialOpt, TeamGear } from "@/lib/axis/engine-types";
import { pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";
import { PairGearEditor, pairGearLabel, teamGearLabel } from "./gear";
import { useGridBoard } from "./data";
import { GridBoardView } from "./grid-board";
import { gridCap, gridProblems, litOf, manualOf, usedEnergy, type GridCell } from "./grid-state";
import { PotentialSelect } from "./potential-select";
import { Sk } from "@/components/skeletons";
import { effPotential, gradeOptions, gradeText, gridLabel, gridMaxOf, gridOf, idOfType, levelOptions, nextState, starOptions } from "./team-state";

function Section({ title, aside, action, onReset, children }: {
  title: string; aside?: React.ReactNode; action?: React.ReactNode; onReset?: () => void; children?: React.ReactNode;
}) {
  return (
    <section className="space-y-2 border-t pt-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <span className="min-w-0 flex-1">
          {title}
          {aside ? <span className="ml-2 text-xs font-normal text-muted-foreground">{aside}</span> : null}
        </span>
        {onReset ? (
          <button type="button" onClick={onReset} title="退回引擎的預設值"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-normal text-muted-foreground hover:bg-accent hover:text-foreground pointer-coarse:min-h-11">
            <RotateCcw className="h-3.5 w-3.5" />預設
          </button>
        ) : null}
        {action}
      </h3>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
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

export function PairSettings({ rec, axis, engine, common, general, gearMeta, teamGear, firstType, editable, inline, onPair, onReplace, onRemove }: {
  rec: ClientPairRecord;
  axis: AxisPair;
  /** 引擎回的這一對 (預設練度 / 潛能 / 專屬潛能); 還在讀 = null */
  engine: EnginePair | null;
  common: PotentialOpt[];
  general: PotentialGroup[] | null;
  gearMeta?: GearMeta;
  teamGear: TeamGear;
  firstType: number | null;
  editable: boolean;
  /** 攤在頁面上 (不在側板裡) */
  inline?: boolean;
  onPair: (patch: Partial<Omit<AxisPair, "id">>) => void;
  onReplace: () => void;
  onRemove: () => void;
}) {
  const state: PairState | null = axis.state ?? engine?.state ?? null;
  const setState = (change: Partial<PairState>) => state && onPair({ state: nextState(state, change, rec) });
  const pairType = idOfType(rec.type);
  const exRoleKey = roleAssetToRole(rec.exRole);
  const teamLabel = teamGearLabel(teamGear, firstType);
  const grid = useGridBoard(rec.pairId, state?.bonusLevel ?? null);

  return (
    <div className="space-y-4">
      {inline ? (
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="min-w-0 flex-1 text-base font-semibold">{pairName(rec)}</h3>
          {editable ? (
            <>
              <Button variant="outline" size="sm" className="pointer-coarse:min-h-11" onClick={onReplace}>
                <Repeat className="h-4 w-4" />換一對
              </Button>
              <Button variant="outline" size="sm" className="text-muted-foreground hover:text-destructive pointer-coarse:min-h-11" onClick={onRemove}>
                <Trash2 className="h-4 w-4" />拿掉
              </Button>
            </>
          ) : null}
        </div>
      ) : (
      <div className="flex items-center gap-3">
        <SyncPairCard pair={rec} size="sm" showName={false} minimal eager
          promotion={state?.currentRarity}
          potential={state ? Math.min(5, state.bonusLevel) : undefined}
          superAwakening={state && state.bonusLevel > 5 ? state.bonusLevel - 5 : 0}
          awakenable={rec.hasAwakening} exRoleUnlocked={state?.exRoleEnabled} level={state?.level} />
        {editable ? (
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Button variant="outline" size="sm" className="justify-start pointer-coarse:min-h-11" onClick={onReplace}>
              <Repeat className="h-4 w-4" />換一對
            </Button>
            <Button variant="outline" size="sm" className="justify-start text-muted-foreground hover:text-destructive pointer-coarse:min-h-11" onClick={onRemove}>
              <Trash2 className="h-4 w-4" />拿掉
            </Button>
          </div>
        ) : null}
      </div>
      )}

      <Section title="練度" onReset={editable && axis.state ? () => onPair({ state: null }) : undefined}>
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
              <Field label={`EX 體系${exRoleKey ? `（${ROLE_LABELS[exRoleKey]}）` : ""}`}>
                <button type="button" disabled={!editable || state.currentRarity < 6} aria-pressed={state.exRoleEnabled}
                  title={state.currentRarity < 6 ? "要 6★EX 才能解鎖" : undefined}
                  onClick={() => setState({ exRoleEnabled: !state.exRoleEnabled })}
                  className={cn(
                    "flex h-9 w-full items-center gap-2 rounded-md px-3 text-sm transition-all active:scale-[0.99] pointer-coarse:min-h-11 disabled:cursor-default disabled:opacity-50",
                    state.exRoleEnabled ? "bg-muted font-medium" : "text-muted-foreground ring-1 ring-inset ring-border hover:bg-accent"
                  )}>
                  {rec.exRole ? (
                    // eslint-disable-next-line @next/next/no-img-element -- 站內小圖一律原生 img
                    <img src={`/reference/ui/${rec.exRole}.webp`} alt="" className={cn("h-4 w-auto shrink-0", !state.exRoleEnabled && "opacity-50 grayscale")} />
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
      </Section>

      {state && grid.board ? (
        <GridSection cells={grid.board.cells} bonusLevel={state.bonusLevel} cap={gridCap(gridOf(state))} editable={editable} sticky={inline ? "page" : "sheet"}
          academy={grid.board.academy} changed={!!axis.grid}
          picked={manualOf(grid.board.cells, axis.grid ?? engine?.grid ?? [])}
          onChange={(g) => onPair({ grid: g })}
          onReset={editable && axis.grid ? () => onPair({ grid: null }) : undefined} />
      ) : (
        <Section title="石盤" aside={grid.error ? undefined : <span aria-hidden className="skeleton inline-block h-3 w-20 rounded-md align-middle" />}>
          {grid.error ? <p className="text-xs text-muted-foreground">{grid.error}</p> : null}
        </Section>
      )}

      <Section title="潛能" onReset={editable && axis.potential !== undefined ? () => onPair({ potential: undefined }) : undefined}>
        {engine ? (
          <PotentialSelect value={effPotential(axis, engine)} common={common} special={engine.special} general={general} editable={editable}
            onChange={(v) => onPair({ potential: v })} />
        ) : (
          <Sk className="h-12 rounded-md" />
        )}
      </Section>

      <Section title={`裝備 · ${pairGearLabel(axis.gear, teamLabel, pairType)}`}>
        <PairGearEditor value={axis.gear} onChange={(g) => onPair({ gear: g })} meta={gearMeta} pairId={rec.pairId} pairType={pairType} teamLabel={teamLabel} editable={editable} />
      </Section>
    </div>
  );
}

/** 石盤: 收著時標題後面寫能量 (學院拍組寫點了幾格) + 有沒有改過; 攤開才畫盤 */
function GridSection({ cells, picked, bonusLevel, cap, editable, sticky, academy, changed, onChange, onReset }: {
  cells: GridCell[]; picked: string[]; bonusLevel: number; cap: number; editable: boolean; sticky: "page" | "sheet";
  academy?: boolean; changed: boolean; onChange: (g: string[]) => void; onReset?: () => void;
}) {
  const probs = gridProblems(cells, picked, { bonusLevel, cap });
  const bad = probs.locked.length + probs.cut.length;
  const [open, setOpen] = useState(bad > 0 || probs.over > 0);
  const used = usedEnergy(cells, litOf(cells, picked));
  const summary = (
    <span className="tabular-nums">
      {academy ? `點了 ${picked.length} 格` : <>能量 <b className={cn("font-semibold text-foreground", used > cap && "text-destructive")}>{used}</b> / {cap}</>}
      {" · "}{changed ? "自己點的" : "照預設"}
      {bad ? <span className="ml-1.5 text-destructive">{bad} 格點不到</span> : null}
    </span>
  );
  return (
    <Section title="石盤" aside={open ? undefined : summary} onReset={onReset}
      action={
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
          className="inline-flex items-center gap-0.5 rounded-md px-2 py-1 text-xs font-normal text-muted-foreground hover:bg-accent hover:text-foreground pointer-coarse:min-h-11">
          {open ? "收起" : "展開"}
          <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
        </button>
      }>
      {open ? (
        <GridBoardView cells={cells} bonusLevel={bonusLevel} cap={cap} editable={editable} sticky={sticky} academy={academy} picked={picked} onChange={onChange} />
      ) : null}
    </Section>
  );
}
