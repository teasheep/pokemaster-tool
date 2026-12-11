"use client";

// 道館戰的「開場狀態」modal (2026-12-11 使用者:「道館戰可以預先輸入敵人的狀態之類的」)
//   接力的時候上一位留下來的東西: 每一隻的 HP / 能力階段 / 屬性抵抗 / 異常·妨害·爆擊, 外加整場的「聲援」
//   入口 = 排軸頁最上面三條 HP 的右邊 (點敵人那一排就是在改敵人)
//   屬性抵抗只列「這一隊打得出來的屬性」+ 弱點屬性 + 已經設了的 (使用者:「很多效果如果拍組沒有不需要顯示讓他加」)
//   值域與洗法在 lib/axis/carry.ts (跟引擎的 cleanCarry 對齊)
import { useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";

import { DialogTitle } from "@/components/ui/dialog";
import { typeIconUrl, TYPE_LABELS } from "@/data/sync-pairs";
import { CARRY_AILMENTS, CARRY_CRIT, CARRY_HINDRANCES, CARRY_STATS, CARRY_TYPE_ZH, cleanFoeCarry, foeCarryParts, setFoeCarry, toggleStatus } from "@/lib/axis/carry";
import type { CarryStat, GymCarry } from "@/lib/axis/engine-types";
import { cn } from "@/lib/utils";
import { AxisDialog } from "../dialog";
import { typeOfId } from "../team/team-state";
import { chip, segItem, segTrack } from "../ui";

export type OpeningFoe = { pos: string; name: string };

export function OpeningDialog({ open, onOpenChange, foes, carry, cheer, types, editable, onChange }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** 這一關的敵人 (順序 = 引擎的 中 / 右 / 左) */
  foes: OpeningFoe[];
  carry: GymCarry[] | null | undefined;
  cheer: boolean;
  /** 屬性抵抗要列的屬性 (引擎編號 1..18) */
  types: number[];
  editable: boolean;
  onChange: (carry: GymCarry[] | null, cheer: boolean) => void;
}) {
  const [foe, setFoe] = useState(0);
  const n = Math.max(1, foes.length);
  const f = Math.min(foe, n - 1);
  const cur = cleanFoeCarry(carry?.[f]);
  const put = (next: GymCarry) => onChange(setFoeCarry(carry, n, f, next), cheer);
  const any = !!carry?.some((c) => Object.keys(cleanFoeCarry(c)).length) || cheer;
  // 已經設了抵抗的屬性就算不在隊伍裡也要列出來 (不然拿不掉)
  const setTypes = Object.keys(cur.rebuffs ?? {}).map((zh) => CARRY_TYPE_ZH.indexOf(zh as never)).filter((i) => i > 0);
  const typeList = [...new Set([...types, ...setTypes])].sort((a, b) => a - b);

  return (
    <AxisDialog
      open={open}
      onOpenChange={onOpenChange}
      title="開場狀態"
      head={
        <div className="flex items-center gap-2">
          <DialogTitle className="min-w-0 flex-1 text-base font-semibold">開場狀態</DialogTitle>
          {editable && any && (
            <button type="button" onClick={() => onChange(null, false)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground pointer-coarse:min-h-10">
              <RotateCcw className="size-3.5" />全部清掉
            </button>
          )}
        </div>
      }
      bar={
        <div className="space-y-2.5">
          <button type="button" disabled={!editable} aria-pressed={cheer} onClick={() => onChange(carry ?? null, !cheer)} className={cn(chip(cheer), "h-8 px-3 text-sm")}>
            聲援
          </button>
          {foes.length > 1 && (
            <div role="tablist" aria-label="哪一隻" className={segTrack}>
              {foes.map((x, i) => (
                <button key={i} type="button" role="tab" aria-selected={f === i} onClick={() => setFoe(i)} className={cn(segItem(f === i), "min-w-0")}>
                  <span className="text-xs text-muted-foreground">{x.pos}</span>
                  <span className="truncate">{x.name}</span>
                  {foeCarryParts(carry?.[i]).length > 0 && <span className="size-1.5 shrink-0 rounded-full bg-amber-500" aria-label="有設定" />}
                </button>
              ))}
            </div>
          )}
        </div>
      }
    >
      <fieldset disabled={!editable} className="space-y-5">
        <Block title="HP">
          <div className="flex items-center gap-3">
            <input
              type="range" min={0} max={100} step={1} value={Math.round(cur.hpPct ?? 100)}
              onChange={(e) => put({ ...cur, hpPct: Number(e.target.value) })}
              aria-label="HP 剩幾 %"
              className="h-2 min-w-0 flex-1 accent-foreground"
            />
            <span className="w-12 shrink-0 text-right text-sm font-semibold tabular-nums">{Math.round(cur.hpPct ?? 100) <= 0 ? "倒下" : `${Math.round(cur.hpPct ?? 100)}%`}</span>
          </div>
        </Block>

        <Block title="能力">
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3">
            {CARRY_STATS.map(([k, label]) => (
              <Stepper key={k} label={label} value={cur.ranks?.[k] ?? 0}
                onChange={(v) => put({ ...cur, ranks: { ...cur.ranks, [k]: v } as Partial<Record<CarryStat, number>> })} />
            ))}
          </div>
        </Block>

        {typeList.length > 0 && (
          <Block title="屬性抵抗">
            <div className="space-y-1.5">
              {typeList.map((id) => {
                const ty = typeOfId(id);
                const zh = CARRY_TYPE_ZH[id]!;
                const v = cur.rebuffs?.[zh] ?? 0;
                return (
                  <div key={id} className="flex items-center gap-2">
                    {ty && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={typeIconUrl(ty)} alt="" className="size-5 shrink-0" />
                    )}
                    <span className="w-12 shrink-0 text-sm">{ty ? TYPE_LABELS[ty] : zh}</span>
                    <div className={cn(segTrack, "min-w-0 flex-1")} role="radiogroup" aria-label={`${zh}屬性抵抗`}>
                      {[0, -1, -2, -3].map((x) => (
                        <button key={x} type="button" role="radio" aria-checked={v === x} onClick={() => put({ ...cur, rebuffs: { ...cur.rebuffs, [zh]: x } })}
                          className={cn(segItem(v === x), "tabular-nums")}>
                          {x === 0 ? "—" : `↓${-x}`}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </Block>
        )}

        <Block title="異常">
          <Chips list={CARRY_AILMENTS.map((s) => [s, s] as const)} on={cur.statuses} onToggle={(s) => put({ ...cur, statuses: toggleStatus(cur.statuses, s) })} />
        </Block>
        <Block title="妨害">
          <Chips list={CARRY_HINDRANCES.map((s) => [s, s] as const)} on={cur.statuses} onToggle={(s) => put({ ...cur, statuses: toggleStatus(cur.statuses, s) })} />
        </Block>
        <Block title="爆擊">
          <Chips list={CARRY_CRIT} on={cur.statuses} onToggle={(s) => put({ ...cur, statuses: toggleStatus(cur.statuses, s) })} />
        </Block>
      </fieldset>
    </AxisDialog>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

function Chips({ list, on, onToggle }: { list: readonly (readonly [string, string])[]; on: string[] | undefined; onToggle: (s: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {list.map(([k, label]) => (
        <button key={k} type="button" aria-pressed={!!on?.includes(k)} onClick={() => onToggle(k)} className={chip(!!on?.includes(k))}>
          {label}
        </button>
      ))}
    </div>
  );
}

function Stepper({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const btn = "grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-30 pointer-coarse:size-10";
  return (
    <div className="flex items-center gap-1">
      <span className="min-w-0 flex-1 text-sm">{label}</span>
      <button type="button" className={btn} disabled={value <= -6} onClick={() => onChange(value - 1)} aria-label={`${label} −1`}><Minus className="size-3.5" /></button>
      <span className={cn("w-7 text-center text-sm tabular-nums", value ? "font-semibold" : "text-muted-foreground")}>{value > 0 ? `+${value}` : value < 0 ? `−${-value}` : "0"}</span>
      <button type="button" className={btn} disabled={value >= 6} onClick={() => onChange(value + 1)} aria-label={`${label} +1`}><Plus className="size-3.5" /></button>
    </div>
  );
}
