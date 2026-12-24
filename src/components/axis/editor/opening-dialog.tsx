"use client";

// 道館戰的「開場狀態」modal (2026-12-11 使用者:「道館戰可以預先輸入敵人的狀態之類的」)
//   接力的時候上一位留下來的東西: 每一隻的 HP / 能力階段 / 屬性抵抗 / 異常·妨害·爆擊, 外加整場的「聲援」
//   入口 = 排軸頁最上面三條 HP 的右邊 (點敵人那一排就是在改敵人)
//   屬性抵抗只列「這一隊打得出來的屬性」+ 弱點屬性 + 已經設了的 (使用者:「很多效果如果拍組沒有不需要顯示讓他加」)
//   值域與洗法在 lib/axis/carry.ts (跟引擎的 cleanCarry 對齊)
//   2026-12-12 使用者:「麻毒燒睡凍 那些 都用icon 不要文字 文字真的好醜」→ 狀態 / 能力 / 抵抗一律畫遊戲的圖 (名字在 title):
//   modal 裡的開關 = 一顆一顆的圖 (選了 = 亮 + 底; 沒選 = 灰), 排軸頁最上面那一行 (CarrySummary) = 每一隻的 HP + 一排圖
import { useState } from "react";
import { Megaphone, Minus, Plus, RotateCcw } from "lucide-react";

import { Glide } from "@/components/motion";
import { DialogTitle } from "@/components/ui/dialog";
import { TYPE_LABELS } from "@/data/sync-pairs";
import { CARRY_AILMENTS, CARRY_CRIT, CARRY_HINDRANCES, CARRY_STATS, cleanFoeCarry, foeCarryParts, rebuffId, rebuffZh, setFoeCarry, toggleStatus } from "@/lib/axis/carry";
import { battleIconSrc } from "@/lib/axis/status-icons";
import type { CarryStat, GymCarry } from "@/lib/axis/engine-types";
import { hpPctShown } from "@/lib/axis/hp";
import { cn } from "@/lib/utils";
import { AxisDialog } from "../dialog";
import { typeOfId } from "../team/team-state";
import { chip, segGlide, segItem, segTrack } from "../ui";
import { carryItems, StatusBadge, statusItem } from "./live-state";

export type OpeningFoe = { pos: string; name: string };

export function OpeningDialog({ open, onOpenChange, foes, carry, cheer, types, editable, onChange }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** 這一關的敵人 (順序 = 引擎的 中 / 右 / 左) */
  foes: OpeningFoe[];
  carry: GymCarry[] | null | undefined;
  cheer: boolean;
  /** 屬性抵抗要列的屬性 (引擎編號 1..18, 99 = 星晶) */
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
  const setTypes = Object.keys(cur.rebuffs ?? {}).flatMap((zh) => rebuffId(zh) ?? []);
  const typeList = [...new Set([...types, ...setTypes])].sort((a, b) => a - b);

  return (
    <AxisDialog
      open={open}
      onOpenChange={onOpenChange}
      title="開場狀態"
      head={
        <div className="flex items-center gap-2">
          <DialogTitle className="min-w-0 flex-1 text-base font-semibold">開場狀態</DialogTitle>
          {editable && foes.length > 1 && Object.keys(cur).length > 0 && (
            <button type="button" onClick={() => onChange(foes.map(() => ({ ...cur })), cheer)}
              className="rounded-md px-2 py-1 text-xs text-(--ax-sub) hover:bg-(--ax-fill-3) hover:text-foreground pointer-coarse:min-h-11">
              套用至全體
            </button>
          )}
          {editable && any && (
            <button type="button" onClick={() => onChange(null, false)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-(--ax-sub) hover:bg-(--ax-fill-3) hover:text-foreground pointer-coarse:min-h-11">
              <RotateCcw className="size-3.5" />清除
            </button>
          )}
        </div>
      }
      bar={
        <div className="space-y-2.5">
          <button type="button" disabled={!editable} aria-pressed={cheer} onClick={() => onChange(carry ?? null, !cheer)} className={cn(chip(cheer), "h-8 px-3 text-sm")}>
            <Megaphone className="size-3.5" />
            聲援
          </button>
          {foes.length > 1 && (
            <div role="tablist" aria-label="哪一隻" className={segTrack}>
              {screenOrder(foes.length).map((i) => ({ x: foes[i]!, i })).map(({ x, i }) => (
                <button key={i} type="button" role="tab" aria-selected={f === i} onClick={() => setFoe(i)} className={cn(segItem(f === i), "min-w-0")}>
                  <span className="text-xs text-(--ax-sub)">{x.pos}</span>
                  <span className="truncate">{x.name}</span>
                  {foeCarryParts(carry?.[i]).length > 0 && <span className="size-1.5 shrink-0 rounded-full bg-foreground/70" aria-label="有設定" />}
                </button>
              ))}
              <Glide className={segGlide} />
            </div>
          )}
        </div>
      }
    >
      <fieldset disabled={!editable} className="space-y-5">
        <Block title="HP">
          <div className="flex items-center gap-3">
            <input
              type="range" min={0} max={100} step={1} value={hpPctShown(cur.hpPct ?? 100)}
              onChange={(e) => put({ ...cur, hpPct: Number(e.target.value) })}
              aria-label="HP %"
              className="h-2 min-w-0 flex-1 accent-foreground"
            />
            <span className="w-12 shrink-0 text-right text-sm font-semibold tabular-nums">{(cur.hpPct ?? 100) <= 0 ? "倒下" : `${hpPctShown(cur.hpPct ?? 100)}%`}</span>
          </div>
        </Block>

        <Block title="能力">
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-3 sm:gap-x-4">
            {CARRY_STATS.map(([k, label]) => (
              <Stepper key={k} stat={k} label={label} value={cur.ranks?.[k] ?? 0}
                onChange={(v) => put({ ...cur, ranks: { ...cur.ranks, [k]: v } as Partial<Record<CarryStat, number>> })} />
            ))}
          </div>
        </Block>

        {typeList.length > 0 && (
          <Block title="屬性抵抗">
            <div className="space-y-1.5">
              {typeList.map((id) => {
                const ty = typeOfId(id);
                const zh = rebuffZh(id) ?? "";
                const v = cur.rebuffs?.[zh] ?? 0;
                return (
                  <div key={id} className="flex items-center gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={battleIconSrc(`rebuff_down_${String(id).padStart(2, "0")}`)} alt="" className={cn("size-6 shrink-0 transition-[filter,opacity] duration-200", !v && "opacity-45 grayscale")} />
                    <span className="w-12 shrink-0 text-sm">{ty ? TYPE_LABELS[ty] : zh}</span>
                    <div className={cn(segTrack, "min-w-0 flex-1")} role="radiogroup" aria-label={`${zh}屬性抵抗`}>
                      {[0, -1, -2, -3].map((x) => (
                        <button key={x} type="button" role="radio" aria-checked={v === x} onClick={() => put({ ...cur, rebuffs: { ...cur.rebuffs, [zh]: x } })}
                          className={cn(segItem(v === x), "tabular-nums")}>
                          {x === 0 ? "—" : `↓${-x}`}
                        </button>
                      ))}
                      <Glide className={segGlide} />
                    </div>
                  </div>
                );
              })}
            </div>
          </Block>
        )}

        {/* 異常 (只能一種) | 妨害 | 爆擊: 三組圖, 中間一條細線隔開 */}
        <Block title="狀態">
          <div className="flex flex-wrap items-center gap-y-2">
            {[CARRY_AILMENTS.map((s) => [s, s] as const), CARRY_HINDRANCES.map((s) => [s, s] as const), CARRY_CRIT].map((list, g) => (
              <IconToggles key={g} list={list} on={cur.statuses} onToggle={(s) => put({ ...cur, statuses: toggleStatus(cur.statuses, s) })}
                className={cn(g > 0 && "ml-1.5 border-l border-(--ax-line) pl-1.5")} />
            ))}
          </div>
        </Block>
      </fieldset>
    </AxisDialog>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-medium text-(--ax-sub)">{title}</h3>
      {children}
    </section>
  );
}

/** 一組狀態開關: 一顆一顆遊戲的圖 (選了 = 亮 + 白底; 沒選 = 灰); 名字在 title / aria-label */
function IconToggles({ list, on, onToggle, className }: { list: readonly (readonly [string, string])[]; on: string[] | undefined; onToggle: (s: string) => void; className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-0.5", className)}>
      {list.map(([k, label]) => {
        const sel = !!on?.includes(k);
        return (
          <button
            key={k}
            type="button"
            aria-pressed={sel}
            aria-label={label}
            title={label}
            onClick={() => onToggle(k)}
            className={cn(
              "grid size-11 place-items-center rounded-xl transition-[background-color,box-shadow,scale] duration-150 ease-(--ax-ease) active:scale-[0.94]",
              sel ? "bg-card shadow-[0_0_0_1.5px_var(--foreground),0_2px_6px_-2px_rgb(0_0_0/0.25)]" : "hover:bg-(--ax-fill-2)",
            )}
          >
            <span className={cn("flex transition-[filter,opacity] duration-200", !sel && "opacity-40 grayscale")}>
              <StatusBadge it={statusItem(label)} size={28} />
            </span>
          </button>
        );
      })}
    </div>
  );
}

const rankText = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : "0");

/** 能力一格: 遊戲的能力圖 (升 / 降, 角落是階數) + 名字 + −/＋ */
function Stepper({ stat, label, value, onChange }: { stat: CarryStat; label: string; value: number; onChange: (v: number) => void }) {
  const btn = "grid size-7 place-items-center rounded-md text-(--ax-sub) transition-colors hover:bg-(--ax-fill-3) hover:text-foreground disabled:opacity-30 pointer-coarse:h-11 pointer-coarse:w-10";
  const it = carryItems({ ranks: { [stat]: value || 1 } })[0]!;
  return (
    <div className="flex items-center gap-0.5">
      <span className={cn("flex w-7 shrink-0 justify-center transition-[filter,opacity] duration-200", !value && "opacity-35 grayscale")}>
        <StatusBadge it={value ? it : { ...it, n: undefined }} size={20} />
      </span>
      <span className="min-w-0 flex-1 whitespace-nowrap text-sm">{label}</span>
      <button type="button" className={btn} disabled={value <= -6} onClick={() => onChange(value - 1)} aria-label={`${label} −1`}><Minus className="size-3.5" /></button>
      {/* 數字本身可以直接選 (0 → −6 不用按六下, 12/23 W31) */}
      <span className={cn("relative w-6 rounded-md text-center text-sm tabular-nums hover:bg-(--ax-fill-3) has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring", value ? "font-semibold" : "text-(--ax-sub)")}>
        {rankText(value)}
        <select aria-label={label} value={value} onChange={(e) => onChange(Number(e.target.value))} className="absolute -inset-y-3 inset-x-0 cursor-pointer opacity-0 disabled:cursor-default">
          {Array.from({ length: 13 }, (_, i) => 6 - i).map((v) => (
            <option key={v} value={v}>{rankText(v)}</option>
          ))}
        </select>
      </span>
      <button type="button" className={btn} disabled={value >= 6} onClick={() => onChange(value + 1)} aria-label={`${label} +1`}><Plus className="size-3.5" /></button>
    </div>
  );
}

/** 引擎的 中 / 右 / 左 → 畫面上的 左 中 右 */
const screenOrder = (n: number) => (n === 3 ? [2, 0, 1] : Array.from({ length: n }, (_, i) => i));

/** 排軸頁最上面那一行 (左 中 右; 三隻一樣只寫一次, 放不下就換行): 聲援 + 每一隻 (位置 · HP · 一排狀態圖); 倒下的 = 位置劃掉 + 紅色的 ✕ —— 全名在 title */
export function CarrySummary({ carry, cheer, foes, className }: { carry: GymCarry[] | null | undefined; cheer: boolean; foes: OpeningFoe[]; className?: string }) {
  const all = screenOrder(foes.length).map((i) => ({ x: foes[i]!, i, c: cleanFoeCarry(carry?.[i]) }));
  const same = all.length > 1 && all.every(({ c }) => Object.keys(c).length > 0 && JSON.stringify(c) === JSON.stringify(all[0]!.c));
  const list = same ? all.slice(0, 1) : all.filter(({ c }) => Object.keys(c).length > 0);
  // 有一隻寫 HP 就每一隻都寫 (沒設定 = 100%), 不然看起來像漏了
  const hp = list.some(({ c }) => c.hpPct != null);
  return (
    <span className={cn("flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1", className)}>
      {cheer && <Megaphone className="size-3.5 shrink-0" aria-label="聲援" />}
      {list.map(({ x, i, c }) => {
        const down = c.hpPct != null && c.hpPct <= 0;
        const items = down ? [] : carryItems(c, `o${i}`);
        return (
          <span key={i} className="inline-flex min-w-0 flex-wrap items-center gap-1.5">
            {foes.length > 1 && <span className={cn("text-(--ax-sub)", down && "text-(--ax-faint) line-through")}>{same ? all.map((a) => a.x.pos).join(" ") : x.pos}</span>}
            {down ? (
              <StatusBadge it={statusItem("倒下")} size={15} />
            ) : (
              hp && <span className="font-semibold tabular-nums">{hpPctShown(c.hpPct ?? 100)}%</span>
            )}
            {items.map((it) => (
              <StatusBadge key={it.key} it={it} size={16} />
            ))}
          </span>
        );
      })}
    </span>
  );
}
