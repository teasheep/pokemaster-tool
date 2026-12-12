"use client";

// 排軸工具 · 裝備 = 整隊一套三件 (遊戲規則: 一隊共用 手繩 / 領巾 / 胸針; lib/axis/gear-set.ts)
//   2026-12-12 使用者:「裝備一隊只能裝一組 這種最基本的遊戲規則你都沒搞清楚」—— 12/11 那版每一對各自一套是錯的, 整個換掉
//   一件一列: 左邊那一件的圖 (一般裝備 = 角落的屬性圖示, 技能裝備 = 詞條數的紅點, 沒穿 = 虛線框);
//   右邊: 一般 / 技能 / 不穿 → 一般 = 屬性 + 白值, 技能 = 主題 / 白值 / 詞條 (skill-gear.tsx);
//   最下面三個小頭像 = 這一件對三對各是全吃 / 白值一半 (屬性不同) / 不生效 (主題不符) —— 引擎也是逐對這樣判斷 (gear.js resolveGear)
//   預設 (沒改過) = 三件弱點屬性的一般裝備 ★3 (遊戲裡大部分人會穿的); 選回預設 = 存 undefined, 不算改過
import { useState } from "react";
import { Ban, RotateCcw } from "lucide-react";

import { TypeIcon } from "@/components/sync-pair-badges";
import { DialogTitle } from "@/components/ui/dialog";
import { ALL_TYPES, TYPE_LABELS } from "@/data/sync-pairs";
import type { GearMeta, GearPiece, GearSet, GearSlot, SkillPiece } from "@/lib/axis/engine-types";
import { defaultGearSet, pieceEffect, SET_SLOTS, sameGearSet, typePieceStats, type PieceEffect } from "@/lib/axis/gear-set";
import { GEAR_ICON, GEAR_SLOT_ZH, GEAR_STAT_ZH } from "@/lib/axis/skill-gear";
import { cn } from "@/lib/utils";
import { AxisDialog } from "../dialog";
import { segItem, segTrack } from "../ui";
import { SkillPieceEditor, useSkillGear, type GearPairInfo } from "./skill-gear";
import { idOfType, typeOfId } from "./team-state";

export type { GearPairInfo };

const EFFECT_ZH: Record<PieceEffect, string> = { full: "全部生效", half: "屬性不同, 白值一半", off: "主題不符, 不生效", none: "沒穿" };

/** 這一件的圖: 一般 = 灰階的那一件 + 角落屬性圖示; 技能 = 彩色 + 下面詞條數的紅點; 沒穿 = 虛線框 */
export function PieceArt({ slot, piece, size = "md", className }: { slot: GearSlot; piece: GearPiece | null; size?: "sm" | "md"; className?: string }) {
  const ty = piece?.kind === "type" ? typeOfId(piece.type) : null;
  const n = piece?.kind === "skill" ? piece.skills?.length ?? 0 : 0;
  const box = size === "sm" ? "size-8 rounded-lg" : "size-12 rounded-xl";
  return (
    <span className={cn("relative grid shrink-0 place-items-center", box, piece ? "bg-(--ax-fill-2)" : "ring-1 ring-dashed ring-border ring-inset", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={GEAR_ICON[slot]} alt="" draggable={false}
        className={cn(size === "sm" ? "size-6" : "size-9", !piece && "opacity-25 grayscale", piece?.kind === "type" && "opacity-55 grayscale")} />
      {ty && <TypeIcon type={ty} className={cn("absolute drop-shadow-sm", size === "sm" ? "-bottom-0.5 -right-0.5 size-3.5" : "-bottom-1 -right-1 size-5")} />}
      {n > 0 && (
        <span className={cn("absolute inset-x-0 flex justify-center gap-px", size === "sm" ? "-bottom-1" : "-bottom-1.5")} aria-label={`${n} 個詞條`}>
          {Array.from({ length: n }, (_, i) => <span key={i} className={cn("rounded-full bg-foreground/55 ring-1 ring-background", size === "sm" ? "size-1" : "size-1.5")} />)}
        </span>
      )}
    </span>
  );
}

/** 一句話講這一件 (滑過去的 title) */
function pieceText(slot: GearSlot, p: GearPiece | null): string {
  if (!p) return `${GEAR_SLOT_ZH[slot]}: 沒穿`;
  if (p.kind === "type") {
    const t = typeOfId(p.type);
    return `${GEAR_SLOT_ZH[slot]}: ${t ? TYPE_LABELS[t] : ""} ★3`;
  }
  return `${GEAR_SLOT_ZH[slot]}: 技能裝備 · 詞條 ${p.skills?.length ?? 0}`;
}

/** 整隊的三件 (排軸頁最上面 / 手機的隊伍 modal): 點了開裝備 */
export function GearSetButton({ set, onClick, className }: { set: GearSet | null; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={["裝備 (整隊一套)", ...SET_SLOTS.map((s) => pieceText(s, set?.[s] ?? null))].join("\n")}
      aria-label="裝備"
      className={cn("group flex items-center gap-1.5 rounded-xl px-1.5 py-1.5 transition-colors hover:bg-(--ax-fill-2)", className)}
    >
      {SET_SLOTS.map((s) => (
        <PieceArt key={s} slot={s} piece={set?.[s] ?? null} size="sm" className="transition-transform duration-200 ease-out group-hover:-translate-y-px" />
      ))}
    </button>
  );
}

/** 一對身上: 三件各自對這一對有沒有效 (小圖; 一半 = 淡 + 琥珀點, 不生效 = 灰掉) */
export function PairGearMarks({ set, pair, themesReady, onClick }: { set: GearSet | null; pair: { type: number | null; themes: number[] }; themesReady: boolean; onClick: () => void }) {
  const eff = SET_SLOTS.map((s) => [s, set?.[s] ?? null, pieceEffect(set?.[s] ?? null, pair)] as const);
  return (
    <button type="button" onClick={onClick}
      title={eff.map(([s, p, e]) => `${GEAR_SLOT_ZH[s]}: ${p ? (themesReady || p.kind === "type" ? EFFECT_ZH[e] : "…") : "沒穿"}`).join("\n")}
      aria-label="裝備對這一對的效果"
      className="flex h-7 items-center gap-0.5 rounded-md px-1 transition-colors hover:bg-(--ax-fill-2) pointer-coarse:h-10">
      {eff.map(([s, p, e]) => (
        <span key={s} className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={GEAR_ICON[s]} alt="" draggable={false}
            className={cn("size-[18px] transition-[opacity,filter] duration-300", !p ? "opacity-20 grayscale" : e === "off" ? "opacity-25 grayscale" : e === "half" ? "opacity-60" : "")} />
          {e === "half" && <span className="absolute -bottom-px -right-px size-1.5 rounded-full bg-amber-500 ring-1 ring-background" />}
        </span>
      ))}
    </button>
  );
}

/** 一件對三對的效果: 三個小頭像 */
function EffectFaces({ piece, pairs, themesReady }: { piece: GearPiece | null; pairs: GearPairInfo[]; themesReady: boolean }) {
  if (!piece || !pairs.length) return null;
  return (
    <div className="flex items-center gap-1.5" aria-label="對三對的效果">
      {pairs.map((p) => {
        const e = pieceEffect(piece, p);
        const pending = piece.kind === "skill" && !themesReady;
        return (
          <span key={p.key} className="relative" title={`${p.name}: ${pending ? "…" : EFFECT_ZH[e]}`}>
            {p.face ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.face} alt="" draggable={false}
                className={cn("size-7 rounded-full object-cover object-top transition-[opacity,filter] duration-300", e === "off" && !pending && "opacity-35 grayscale", e === "half" && "opacity-70")} />
            ) : (
              <span className="block size-7 rounded-full bg-(--ax-fill-2)" />
            )}
            {!pending && e === "half" && (
              <span className="absolute -bottom-1 -right-1 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-amber-500 px-0.5 text-[9px] font-bold leading-none text-white ring-2 ring-background">½</span>
            )}
            {!pending && e === "off" && (
              <span className="absolute -bottom-1 -right-1 grid size-3.5 place-items-center rounded-full bg-background text-destructive">
                <Ban className="size-3" strokeWidth={2.5} />
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}

type Kind = "type" | "skill" | "none";

/** 整隊的裝備 modal */
export function GearSetDialog({ open, onOpenChange, set, custom, weak, pairs, meta, editable, onChange }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** 實際穿的那一套 (沒改過 = 預設那一套) */
  set: GearSet | null;
  /** 改過了 (不是預設) */
  custom: boolean;
  weak: number | null;
  pairs: GearPairInfo[];
  meta?: GearMeta;
  editable: boolean;
  /** undefined = 回到預設 */
  onChange: (set: GearSet | undefined) => void;
}) {
  const data = useSkillGear();
  const base = set ?? { Bracelet: null, Bandana: null, Pin: null };
  // 主題要等技能裝備的資料 (118KB, 用到才載)
  const withThemes = pairs.map((p) => ({ ...p, themes: data?.pairs[p.pairId] ?? p.themes }));
  const commit = (next: GearSet) => {
    const def = defaultGearSet(weak);
    onChange(def && sameGearSet(next, def) ? undefined : next);
  };
  const setPiece = (slot: GearSlot, p: GearPiece | null) => commit({ ...base, [slot]: p });
  const fallbackType = weak ?? pairs.find((p) => p.type)?.type ?? 1;
  const toKind = (slot: GearSlot, k: Kind) => {
    const cur = base[slot];
    if ((cur?.kind ?? "none") === k) return;
    if (k === "none") return setPiece(slot, null);
    if (k === "type") return setPiece(slot, { kind: "type", type: fallbackType });
    // 技能裝備的起點: 這個部位「一定會有」的那一項抽到上限, 沒有主題 (= 當作相符) 也沒有詞條
    const stats = Object.fromEntries((meta?.slots[slot] ?? []).filter((r) => r.guaranteed).map((r) => [r.stat, r.max]));
    setPiece(slot, { kind: "skill", stats, tags: [], skills: [] });
  };
  return (
    <AxisDialog
      open={open}
      onOpenChange={onOpenChange}
      title="裝備"
      className="sm:max-w-xl"
      head={
        <div className="flex items-center gap-2">
          <DialogTitle className="text-base font-semibold">裝備</DialogTitle>
          <span className="text-xs text-(--ax-sub)">三對共用一套</span>
          {editable && custom && (
            <button type="button" onClick={() => onChange(undefined)} title="回到預設: 三件都是弱點屬性 ★3"
              className="ml-auto -my-1 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-(--ax-sub) transition-colors hover:bg-(--ax-fill-3) hover:text-foreground pointer-coarse:min-h-10">
              <RotateCcw className="size-3.5" />預設
            </button>
          )}
        </div>
      }
    >
      <div className="divide-y">
        {SET_SLOTS.map((slot) => (
          <PieceRow
            key={slot}
            slot={slot}
            piece={base[slot]}
            pairs={withThemes}
            themesReady={!!data}
            editable={editable}
            onKind={(k) => toKind(slot, k)}
            onPiece={(p) => setPiece(slot, p)}
            skillEditor={(p) =>
              data ? (
                <SkillPieceEditor slot={slot} piece={p} data={data} pairs={withThemes} editable={editable}
                  onChange={(x: SkillPiece) => setPiece(slot, { ...x, kind: "skill" })} />
              ) : (
                <div className="skeleton h-24 rounded-xl" />
              )
            }
          />
        ))}
      </div>
    </AxisDialog>
  );
}

function PieceRow({ slot, piece, pairs, themesReady, editable, onKind, onPiece, skillEditor }: {
  slot: GearSlot; piece: GearPiece | null; pairs: GearPairInfo[]; themesReady: boolean; editable: boolean;
  onKind: (k: Kind) => void; onPiece: (p: GearPiece) => void; skillEditor: (p: Extract<GearPiece, { kind: "skill" }>) => React.ReactNode;
}) {
  const kind: Kind = piece?.kind ?? "none";
  return (
    <section className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-3 gap-y-2 py-4 first:pt-1 last:pb-1" aria-label={GEAR_SLOT_ZH[slot]}>
      <div className="flex flex-col items-center gap-1.5">
        <PieceArt slot={slot} piece={piece} />
        <span className="text-[11px] text-(--ax-sub)">{GEAR_SLOT_ZH[slot]}</span>
      </div>
      <div className="min-w-0 space-y-2.5">
        <div className="flex items-center gap-2">
          <div role="radiogroup" aria-label={`${GEAR_SLOT_ZH[slot]}的種類`} className={cn(segTrack, "w-full max-w-[15rem]")}>
            {([["type", "一般"], ["skill", "技能"], ["none", "不穿"]] as const).map(([k, label]) => (
              <button key={k} type="button" role="radio" aria-checked={kind === k} disabled={!editable} onClick={() => onKind(k)} className={segItem(kind === k)}>
                {label}
              </button>
            ))}
          </div>
          <span className="ml-auto"><EffectFaces piece={piece} pairs={pairs} themesReady={themesReady} /></span>
        </div>
        {piece?.kind === "type" && <TypePiece slot={slot} piece={piece} pairs={pairs} editable={editable} onChange={onPiece} />}
        {piece?.kind === "skill" && skillEditor(piece)}
      </div>
    </section>
  );
}

/** 一般裝備: 屬性 (點了攤開 18 個) + 白值 (屬性跟哪一對不同, 那一對只吃一半 —— 小頭像那邊標) */
function TypePiece({ slot, piece, pairs, editable, onChange }: {
  slot: GearSlot; piece: Extract<GearPiece, { kind: "type" }>; pairs: GearPairInfo[]; editable: boolean; onChange: (p: GearPiece) => void;
}) {
  const [open, setOpen] = useState(false);
  const t = typeOfId(piece.type);
  const teamTypes = new Set(pairs.map((p) => p.type).filter((x): x is number => x != null));
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" disabled={!editable} onClick={() => setOpen((o) => !o)} aria-expanded={open}
          className={cn("inline-flex h-8 items-center gap-1.5 rounded-lg bg-(--ax-fill-2) pl-1.5 pr-2.5 text-sm font-medium transition-colors pointer-coarse:h-10", editable && "hover:bg-(--ax-fill-3)")}>
          {t && <TypeIcon type={t} className="size-5" />}
          {t ? TYPE_LABELS[t] : "?"}
          <span className="text-[11px] font-normal text-(--ax-sub)">★3</span>
        </button>
        {typePieceStats(slot, piece, null).map(([k, v]) => (
          <span key={k} className="inline-flex h-8 items-center gap-1 px-1 text-xs text-(--ax-sub) pointer-coarse:h-10">
            {GEAR_STAT_ZH[k]}<span className="font-semibold tabular-nums text-foreground">+{v}</span>
          </span>
        ))}
      </div>
      {open && editable && (
        <div className="grid grid-cols-9 gap-1 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1" role="radiogroup" aria-label="屬性">
          {ALL_TYPES.map((name) => {
            const ty = idOfType(name)!;
            const mine = teamTypes.has(ty);
            return (
              <button key={name} type="button" role="radio" aria-checked={piece.type === ty}
                title={`${TYPE_LABELS[name]}${mine ? "" : " (隊裡沒有這個屬性: 三對都只吃一半)"}`}
                onClick={() => {
                  onChange({ ...piece, type: ty });
                  setOpen(false);
                }}
                className={cn(
                  "relative grid aspect-square place-items-center rounded-lg transition-[background-color,transform] hover:bg-(--ax-fill-2) active:scale-90",
                  piece.type === ty && "bg-foreground/10 ring-1 ring-inset ring-foreground/40",
                  !mine && piece.type !== ty && "opacity-45",
                )}>
                <TypeIcon type={name} className="size-5" />
                {mine && <span className="absolute bottom-0.5 size-1 rounded-full bg-foreground/60" aria-label="隊裡有這個屬性" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
