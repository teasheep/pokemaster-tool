"use client";

// 排軸工具 · 裝備 = 整隊一套三件 (遊戲規則: 一隊共用 手繩 / 領巾 / 胸針; lib/axis/gear-set.ts)
//   2026-12-12 使用者:「裝備一隊只能裝一組 這種最基本的遊戲規則你都沒搞清楚」—— 12/11 那版每一對各自一套是錯的, 整個換掉
//   一件一列: 左邊那一件的圖 (一般裝備 = 遊戲裡那個屬性的那一件 (typeGearIcon), 技能裝備 = 詞條數的點, 沒穿 = 虛線框);
//   右邊: 一般 / 技能 / 不穿 → 一般 = 屬性 + 白值, 技能 = 主題 / 白值 / 詞條 (skill-gear.tsx);
//   最下面三個小頭像 = 這一件對三對各是全吃 / 白值一半 (屬性不同) / 不生效 (主題不符) —— 引擎也是逐對這樣判斷 (gear.js resolveGear)
//   預設 (沒改過) = 三件弱點屬性的一般裝備 ★3 (遊戲裡大部分人會穿的); 選回預設 = 存 undefined, 不算改過
//   最上面「三件 / 數值」(2026-12-15 使用者:「裝備的地方再多一個直接填數值 … 白值 跟 招式加成 拍招加成 三個」「原本的功能還是要在」):
//   數值 = 白值 (攻擊 / 特攻各加多少, 0–100) + 招式 % + 拍招 % (合計 ≤ 45 —— 九格詞條, 一格最多 5%, 那一條細條就是九格);
//   三對吃一樣的, 不看屬性 / 主題; 三件照樣留著, 切回「三件」就回來
import { useState } from "react";
import { RotateCcw } from "lucide-react";

import { DialogTitle } from "@/components/ui/dialog";
import { ALL_TYPES, TYPE_LABELS } from "@/data/sync-pairs";
import type { FlatGear, FlatWhen, GearMeta, GearPiece, GearSet, GearSlot, SkillPiece } from "@/lib/axis/engine-types";
import { defaultGearSet, flatCells, FLAT_MAX, flatFromPieces, pieceEffect, SET_SLOTS, sameGearSet, typePieceStats, whenKey, whenText, type PieceEffect } from "@/lib/axis/gear-set";
import { GEAR_ICON, GEAR_SLOT_ZH, GEAR_STAT_ZH, typeGearIcon } from "@/lib/axis/skill-gear";
import { statusIconOf } from "@/lib/axis/status-icons";
import { cn } from "@/lib/utils";
import { AxisDialog } from "../dialog";
import { segItem, segTrack } from "../ui";
import { SkillPieceEditor, useSkillGear, type GearPairInfo } from "./skill-gear";
import { idOfType, typeOfId } from "./team-state";

export type { GearPairInfo };

const EFFECT_ZH: Record<PieceEffect, string> = { full: "生效", half: "白值 ½", off: "不生效", none: "未裝備" };

/** 這一件的圖: 一般 = 遊戲裡那個屬性的那一件 (每個屬性的圖都不一樣, 不加角落圖示); 技能 = 技能裝備的圖 + 下面詞條數的點; 沒穿 = 虛線框 */
export function PieceArt({ slot, piece, size = "md", className }: { slot: GearSlot; piece: GearPiece | null; size?: "sm" | "md"; className?: string }) {
  const ty = piece?.kind === "type" ? typeOfId(piece.type) : null;
  const n = piece?.kind === "skill" ? piece.skills?.length ?? 0 : 0;
  const box = size === "sm" ? "size-8 rounded-lg" : "size-12 rounded-xl";
  return (
    <span className={cn("relative grid shrink-0 place-items-center", box, piece ? "bg-(--ax-fill-2)" : "ring-1 ring-dashed ring-border ring-inset", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={ty ? typeGearIcon(ty, slot) : GEAR_ICON[slot]} alt="" draggable={false}
        className={cn(size === "sm" ? "size-6" : "size-9", !piece && "opacity-25 grayscale")} />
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
  if (!p) return `${GEAR_SLOT_ZH[slot]}: 未裝備`;
  if (p.kind === "type") {
    const t = typeOfId(p.type);
    return `${GEAR_SLOT_ZH[slot]}: ${t ? TYPE_LABELS[t] : ""} ★3`;
  }
  return `${GEAR_SLOT_ZH[slot]}: 技能裝備 · 詞條 ${p.skills?.length ?? 0}`;
}

const FLAT_ROWS = [["stat", "白值", ""], ["move", "招式", "%"], ["sync", "拍招", "%"]] as const;

/** 條件詞條的狀態圖 (對手麻痺 / 混亂 …): 遊戲的圖, 沒有的 (異常 / 妨害) 一個字的方塊 */
function WhenIcon({ name, className }: { name: string; className?: string }) {
  const ic = statusIconOf(name);
  return ic.kind === "img" ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={ic.src} alt={name} draggable={false} className={className} />
  ) : (
    <span className={cn("grid place-items-center rounded-[3px] bg-slate-500 text-[8px] font-bold leading-none text-white", className)}>{ic.short}</span>
  );
}

/** 條件詞條的記號: 只有那一對吃得到 = 牠的卡面, 對手的狀態 / 場地 = 狀態圖 (兩個都有就並排) */
function CondMarks({ when, who, pairs, className }: { when?: string; who?: string; pairs: readonly GearPairInfo[]; className?: string }) {
  const p = who ? pairs.find((x) => x.pairId === who) : undefined;
  return (
    <span className="flex items-center gap-px">
      {who &&
        (p?.face ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.face} alt={p.name} draggable={false} className={cn("rounded-[18%] object-contain", className)} />
        ) : (
          <span className={cn("rounded-[18%] bg-(--ax-fill-3)", className)} />
        ))}
      {when && <WhenIcon name={when} className={className} />}
    </span>
  );
}

/** 整隊的三件 (排軸頁最上面 / 手機的隊伍 modal): 點了開裝備; 直接填數值 = 一格一項 名稱 (條件詞條 = 狀態圖) / 數字 */
export function GearSetButton({ set, pairs, onClick, className }: { set: GearSet | null; pairs: readonly GearPairInfo[]; onClick: () => void; className?: string }) {
  const flat = set?.flat;
  if (flat) {
    const cells = flatCells(flat, (id) => pairs.find((p) => p.pairId === id)?.name);
    return (
      <button
        type="button"
        onClick={onClick}
        title={["裝備", ...cells.map((c) => c.title)].join("\n")}
        aria-label="裝備"
        className={cn("flex items-center gap-0.5 rounded-xl px-1 py-1 transition-colors hover:bg-(--ax-fill-2)", className)}
      >
        {cells.map((c) => (
          <span key={c.key} className="flex h-8 min-w-9 flex-col items-center justify-center rounded-lg bg-(--ax-fill-2) px-1 leading-none">
            {c.when || c.who ? <CondMarks when={c.when} who={c.who} pairs={pairs} className={c.who ? "size-3.5" : "size-3"} /> : <span className="text-[9px] text-(--ax-sub)">{c.name}</span>}
            <span className={cn("mt-0.5 text-[11px] font-semibold tabular-nums", c.sync && "text-(--ax-sync)")}>
              {c.value}
              {c.unit && <span className="text-[9px] font-medium text-(--ax-sub)">{c.unit}</span>}
            </span>
          </span>
        ))}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      title={["裝備", ...SET_SLOTS.map((s) => pieceText(s, set?.[s] ?? null))].join("\n")}
      aria-label="裝備"
      className={cn("group flex items-center gap-1.5 rounded-xl px-1.5 py-1.5 transition-colors hover:bg-(--ax-fill-2)", className)}
    >
      {SET_SLOTS.map((s) => (
        <PieceArt key={s} slot={s} piece={set?.[s] ?? null} size="sm" className="transition-transform duration-200 ease-out group-hover:-translate-y-px" />
      ))}
    </button>
  );
}

/** 一件對三對的效果: 三個小頭像 —— 「這件對誰有效」只在這裡標 (2026-12-12 使用者:「裝備是否對拍組生效放在裝備modal裡面就好」, 排軸頁每一對身上的三個小圖已拿掉) */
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
                className={cn("size-7 rounded-[7px] object-cover object-top transition-[opacity,filter] duration-300", e === "off" && !pending && "opacity-35 grayscale", e === "half" && "opacity-70")} />
            ) : (
              <span className="block size-7 rounded-[7px] bg-(--ax-fill-2)" />
            )}
            {!pending && e === "half" && (
              <span className="absolute -bottom-1 -right-1 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-amber-500 px-0.5 text-[9px] font-bold leading-none text-white ring-2 ring-background">½</span>
            )}
            {!pending && e === "off" && (
              <span className="absolute -bottom-1 -right-1 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-(--ax-sub) px-0.5 text-[9px] font-bold leading-none text-white ring-2 ring-background">0</span>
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
  const flat = base.flat;
  const toMode = (m: "set" | "flat") => {
    if ((flat ? "flat" : "set") === m) return;
    if (m === "flat") return commit({ ...base, flat: flatFromPieces(set) });
    const { flat: _f, ...pieces } = base;
    void _f;
    commit(pieces);
  };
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
          {editable && custom && (
            <button type="button" onClick={() => onChange(undefined)}
              className="ml-auto -my-1 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-(--ax-sub) transition-colors hover:bg-(--ax-fill-3) hover:text-foreground pointer-coarse:min-h-10">
              <RotateCcw className="size-3.5" />預設
            </button>
          )}
        </div>
      }
    >
      <div role="radiogroup" aria-label="裝備的填法" className={cn(segTrack, "mb-2 w-full max-w-[12rem]")}>
        {([["set", "三件"], ["flat", "數值"]] as const).map(([m, label]) => (
          <button key={m} type="button" role="radio" aria-checked={(flat ? "flat" : "set") === m} disabled={!editable} onClick={() => toMode(m)} className={segItem((flat ? "flat" : "set") === m)}>
            {label}
          </button>
        ))}
      </div>
      {flat ? (
        <FlatEditor pairs={pairs} flat={flat} editable={editable} onChange={(f) => commit({ ...base, flat: f })} />
      ) : (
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
      )}
    </AxisDialog>
  );
}

/** 直接填數值: 白值 / 招式 / 拍招 三列 (拉桿 + 數字), 招式與拍招下面一條九格的細條 (一格 = 一個詞條 5%; 金色 = 拍招)
 *  影片軸反推出來的才有的兩種 (有才畫): 攻擊 ≠ 特攻 = 白值拆成兩列 / 條件詞條 = 多一列, 名稱旁邊是對手的狀態圖 / 只有那一對吃得到 = 牠的卡面 */
function FlatEditor({ flat, pairs, editable, onChange }: { flat: FlatGear; pairs: readonly GearPairInfo[]; editable: boolean; onChange: (f: FlatGear) => void }) {
  const when = flat.when ?? [];
  const nameOf = (id: string) => pairs.find((p) => p.pairId === id)?.name;
  const used = flat.move + flat.sync + sumOn(when, "move") + sumOn(when, "sync");
  /** 改哪一個就夾哪一個 (其他的不動): 全部 % 加起來 ≤ 45 */
  const fit = (cur: number, v: number) => Math.min(v, FLAT_MAX.pct - (used - cur));
  const setWhen = (i: number, w: FlatWhen) => onChange({ ...flat, when: when.map((x, j) => (j === i ? w : x)) });
  const rows = FLAT_ROWS.flatMap(([k, name, unit]) => {
    if (k === "stat") {
      // 只有那一對吃到的白值 (反推出來的才有): 跟整隊的合起來 ≤ 100
      const own = when.flatMap((w, i) => (w.on === "stat" ? [{ key: whenKey(w), name: name as string, unit: unit as string, value: w.pct, max: FLAT_MAX.stat - Math.max(flat.stat, flat.spa ?? 0), sync: false, cond: w as FlatWhen | undefined, title: whenText(w, nameOf) as string | undefined, set: (v: number) => setWhen(i, { ...w, pct: v }) }] : []));
      if (flat.spa == null) return [{ key: k as string, name: name as string, unit: unit as string, value: flat.stat, max: FLAT_MAX.stat as number, sync: false, cond: undefined as FlatWhen | undefined, title: undefined as string | undefined, set: (v: number) => onChange({ ...flat, stat: v }) }, ...own];
      return [
        { key: "atk", name: "攻擊", unit: "", value: flat.stat, max: FLAT_MAX.stat as number, sync: false, cond: undefined, title: undefined, set: (v: number) => onChange({ ...flat, stat: v }) },
        { key: "spa", name: "特攻", unit: "", value: flat.spa, max: FLAT_MAX.stat as number, sync: false, cond: undefined, title: undefined, set: (v: number) => onChange({ ...flat, spa: v }) },
        ...own,
      ];
    }
    return [
      { key: k as string, name: name as string, unit: unit as string, value: flat[k], max: FLAT_MAX.pct as number, sync: k === "sync", cond: undefined, title: undefined, set: (v: number) => onChange({ ...flat, [k]: fit(flat[k], v) }) },
      ...when.flatMap((w, i) => (w.on === k ? [{ key: whenKey(w), name: name as string, unit: unit as string, value: w.pct, max: FLAT_MAX.pct as number, sync: k === "sync", cond: w, title: whenText(w, nameOf), set: (v: number) => setWhen(i, { ...w, pct: fit(w.pct, v) }) }] : [])),
    ];
  });
  return (
    <div className="space-y-1 py-2">
      {rows.map((r) => (
        <div key={r.key} className="grid grid-cols-[3.5rem_minmax(0,1fr)_4.5rem] items-center gap-3 py-1.5">
          <span className="flex items-center gap-1 text-sm font-medium" title={r.title ?? (r.key === "stat" ? "攻擊 / 特攻" : undefined)}>
            {r.name}
            {r.cond && <CondMarks when={r.cond.when} who={r.cond.who} pairs={pairs} className={r.cond.who ? "size-5 shrink-0" : "size-4 shrink-0"} />}
          </span>
          <input
            type="range"
            min={0}
            max={r.max}
            step={1}
            value={r.value}
            disabled={!editable}
            aria-label={r.title ?? r.name}
            onChange={(e) => r.set(Number(e.target.value))}
            className={cn("h-6 w-full cursor-pointer accent-foreground disabled:cursor-default", r.sync && "accent-(--ax-sync)")}
          />
          <NumField value={r.value} max={r.max} unit={r.unit} label={r.title ?? r.name} editable={editable} onChange={r.set} />
        </div>
      ))}
      <div className="grid grid-cols-[3.5rem_minmax(0,1fr)_4.5rem] gap-3 pt-1">
        <span />
        <SlotMeter move={flat.move + sumOn(when, "move")} sync={flat.sync + sumOn(when, "sync")} />
      </div>
    </div>
  );
}
const sumOn = (when: readonly FlatWhen[], on: FlatWhen["on"]) => when.reduce((a, w) => a + (w.on === on ? w.pct : 0), 0);

/** 九格 (招式 + 拍招 ≤ 45%, 一格 5%): 墨色 = 招式, 金色 = 拍招, 空的 = 還沒用的格子 */
function SlotMeter({ move, sync }: { move: number; sync: number }) {
  const n = FLAT_MAX.pct / FLAT_MAX.slotPct;
  return (
    <div className="flex gap-0.5" aria-hidden title={`招式 ${move}% / 拍招 ${sync}%`}>
      {Array.from({ length: n }, (_, i) => {
        const lo = i * FLAT_MAX.slotPct;
        const seg = (a: number, b: number) => Math.max(0, Math.min(b, lo + FLAT_MAX.slotPct) - Math.max(a, lo)) / FLAT_MAX.slotPct;
        const m = seg(0, move), s = seg(move, move + sync);
        return (
          <span key={i} className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-(--ax-fill-2)">
            <span className="absolute inset-y-0 left-0 bg-foreground/70 transition-[width] duration-200" style={{ width: `${m * 100}%` }} />
            <span className="absolute inset-y-0 bg-(--ax-sync) transition-[width,left] duration-200" style={{ left: `${m * 100}%`, width: `${s * 100}%` }} />
          </span>
        );
      })}
    </div>
  );
}

/** 數字欄: 手機叫數字鍵盤, 聚焦全選, 清空離開 = 回到原本的值 (背包的 CountInput 同一套) */
function NumField({ value, max, unit, label, editable, onChange }: { value: number; max: number; unit: string; label: string; editable: boolean; onChange: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="flex h-9 items-center justify-end gap-0.5 rounded-lg bg-(--ax-fill-2) px-2 focus-within:ring-1 focus-within:ring-foreground/40 pointer-coarse:h-10">
      <input
        type="text"
        inputMode="numeric"
        aria-label={label}
        disabled={!editable}
        value={draft ?? String(value)}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const t = e.target.value.replace(/\D/g, "").slice(0, 3);
          setDraft(t);
          if (t !== "") onChange(Math.min(max, Number(t)));
        }}
        onBlur={() => setDraft(null)}
        className="w-full min-w-0 bg-transparent text-right text-sm font-semibold tabular-nums outline-none"
      />
      {unit && <span className="text-xs text-(--ax-sub)">{unit}</span>}
    </label>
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
            {([["type", "一般"], ["skill", "技能"], ["none", "無"]] as const).map(([k, label]) => (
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
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {t && <img src={typeGearIcon(t, slot)} alt="" draggable={false} className="size-6" />}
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
                title={TYPE_LABELS[name]}
                onClick={() => {
                  onChange({ ...piece, type: ty });
                  setOpen(false);
                }}
                className={cn(
                  "relative grid aspect-square place-items-center rounded-lg transition-[background-color,transform] hover:bg-(--ax-fill-2) active:scale-90",
                  piece.type === ty && "bg-foreground/10 ring-1 ring-inset ring-foreground/40",
                  !mine && piece.type !== ty && "opacity-45",
                )}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={typeGearIcon(name, slot)} alt="" draggable={false} className="size-7" />
                {mine && <span className="absolute bottom-0.5 size-1 rounded-full bg-foreground/60" aria-label="隊裡有這個屬性" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
