"use client";

// 排軸工具 · 裝備 = 整隊一套三件 (遊戲規則: 一隊共用 手繩 / 領巾 / 胸針; lib/axis/gear-set.ts)
//   2026-12-12 使用者:「裝備一隊只能裝一組 這種最基本的遊戲規則你都沒搞清楚」—— 12/11 那版每一對各自一套是錯的, 整個換掉
//   一件一列: 左邊那一件的圖 (一般裝備 = 遊戲裡那個屬性的那一件 (typeGearIcon), 技能裝備 = 詞條數的點, 沒穿 = 虛線框);
//   右邊: 一般 / 技能 / 不穿 → 一般 = 屬性 + 白值, 技能 = 主題 / 白值 / 詞條 (skill-gear.tsx);
//   最下面三個小頭像 = 這一件對三對各是全吃 / 白值一半 (屬性不同) / 不生效 (主題不符) —— 引擎也是逐對這樣判斷 (gear.js resolveGear)
//   預設 (沒改過) = 三件弱點屬性的一般裝備 ★3 (遊戲裡大部分人會穿的); 選回預設 = 存 undefined, 不算改過
//   改的是草稿, 按「儲存」才寫進軸 (2026-12-23 使用者:「不要切過去就直接改計算 加個確定或儲存比較合理」); 選裝備時下面有合計 (GearTotals)
//   最上面「選裝備 / 填數值」(2026-12-15 使用者:「裝備的地方再多一個直接填數值 … 白值 跟 招式加成 拍招加成 三個」「原本的功能還是要在」):
//   數值 = 白值 (攻擊 / 特攻各加多少, 0–100) + 招式 % + 拍招 % (合計 ≤ 45 —— 九格詞條, 一格最多 5%, 那一條細條就是九格);
//   三對吃一樣的, 不看屬性 / 主題; 選好的裝備照樣留著, 切回「選裝備」就回來
import { useState } from "react";
import { RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DialogTitle } from "@/components/ui/dialog";
import { ALL_TYPES, TYPE_LABELS } from "@/data/sync-pairs";
import type { FlatGear, FlatWhen, GearPiece, GearSet, GearSlot, SkillPiece } from "@/lib/axis/engine-types";
import { defaultGearSet, flatCells, FLAT_MAX, flatFromPieces, flatLoad, pairGearTotals, pieceEffect, SET_SLOTS, sameGearSet, typePieceStats, whenKey, whenText, type PieceEffect } from "@/lib/axis/gear-set";
import { GEAR_ICON, GEAR_SLOT_ZH, GEAR_STAT_ZH, typeGearIcon, type GearSkill } from "@/lib/axis/skill-gear";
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

const STAT_ORDER = ["atk", "spa", "hp", "def", "spd", "spe"];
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
type Pieces = Record<GearSlot, GearPiece | null>;
type Draft = { mode: "set" | "flat"; pieces: Pieces; flat?: FlatGear; isDefault: boolean };
const piecesOf = (s: GearSet | null): Pieces => ({ Bracelet: s?.Bracelet ?? null, Bandana: s?.Bandana ?? null, Pin: s?.Pin ?? null });

/** 選裝備時的合計: 每一對實際拿到的 (一樣的併成一列, 不一樣才分開) —— 2026-12-23 使用者:「會幫我總合一下數值」 */
function GearTotals({ pieces, pairs, skills }: { pieces: Pieces; pairs: GearPairInfo[]; skills: readonly GearSkill[] | null }) {
  const hasSkill = SET_SLOTS.some((s) => pieces[s]?.kind === "skill");
  const groups: { key: string; pairs: GearPairInfo[]; t: ReturnType<typeof pairGearTotals> }[] = [];
  for (const p of pairs) {
    const t = pairGearTotals(pieces, p, skills);
    const key = JSON.stringify([STAT_ORDER.map((k) => t.stats[k] ?? 0), t.move, t.sync]);
    const g = groups.find((x) => x.key === key);
    if (g) g.pairs.push(p);
    else groups.push({ key, pairs: [p], t });
  }
  if (hasSkill && !skills) return <div className="skeleton h-8 rounded-lg" />;
  return (
    <div data-axis="gear-totals">
      <div className="mb-1.5 text-xs font-medium text-(--ax-sub)">合計</div>
      <ul className="space-y-1.5">
        {groups.map((g) => {
          const stats = STAT_ORDER.filter((k) => g.t.stats[k]);
          return (
            <li key={g.key} className="flex items-center gap-2.5" title={g.t.names.join("\n") || undefined}>
              <span className="flex shrink-0 gap-0.5">
                {g.pairs.map((p) =>
                  p.face ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={p.key} src={p.face} alt={p.name} title={p.name} draggable={false} className="size-7 rounded-[7px] object-cover object-top" />
                  ) : (
                    <span key={p.key} title={p.name} className="size-7 rounded-[7px] bg-(--ax-fill-2)" />
                  ),
                )}
              </span>
              <span className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-xs text-(--ax-sub)">
                {stats.map((k) => (
                  <span key={k}>{GEAR_STAT_ZH[k]} <b className="font-semibold tabular-nums text-foreground">+{g.t.stats[k]}</b></span>
                ))}
                {g.t.move > 0 && <span>招式最多 <b className="font-semibold tabular-nums text-foreground">+{g.t.move}%</b></span>}
                {g.t.sync > 0 && <span>拍招最多 <b className="font-semibold tabular-nums text-(--ax-sync)">+{g.t.sync}%</b></span>}
                {!stats.length && !g.t.move && !g.t.sync && <span className="tabular-nums">0</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** 整隊的裝備 modal */
export function GearSetDialog({ open, onOpenChange, set, custom, weak, pairs, editable, onChange }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** 實際穿的那一套 (沒改過 = 預設那一套) */
  set: GearSet | null;
  /** 改過了 (不是預設) */
  custom: boolean;
  weak: number | null;
  pairs: GearPairInfo[];
  editable: boolean;
  /** undefined = 回到預設 */
  onChange: (set: GearSet | undefined) => void;
}) {
  const data = useSkillGear();
  // 視窗裡改的是草稿, 按「儲存」才寫進軸 (= 才重算)。null = 還沒動過
  const [draft, setDraft] = useState<Draft | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setDraft(null);
  }
  const cur: Draft = draft ?? { mode: set?.flat ? "flat" : "set", pieces: piecesOf(set), flat: set?.flat, isDefault: !custom };
  const def = defaultGearSet(weak);
  const next: GearSet = cur.mode === "flat" ? { ...cur.pieces, flat: cur.flat ?? flatFromPieces(cur.pieces) } : cur.pieces;
  const isDefault = cur.isDefault || (!!def && sameGearSet(next, def));
  const dirty = isDefault ? custom : !custom || !sameGearSet(next, set);
  const base = cur.pieces;
  const flat = next.flat;
  const change = (d: Partial<Draft>) => setDraft({ ...cur, isDefault: false, ...d });
  // 主題要等技能裝備的資料 (118KB, 用到才載)
  const withThemes = pairs.map((p) => ({ ...p, themes: data?.pairs[p.pairId] ?? p.themes }));
  const setPiece = (slot: GearSlot, p: GearPiece | null) => change({ pieces: { ...base, [slot]: p } });
  // 兩邊各自留著: 切過去再切回來, 填過的都還在 (儲存時只存選著的那一邊; 填數值照舊帶著原本的裝備)
  const toMode = (m: Draft["mode"]) => {
    if (cur.mode !== m) change({ mode: m, ...(m === "flat" && !cur.flat ? { flat: flatFromPieces(base) } : {}) });
  };
  const save = () => {
    if (dirty) onChange(isDefault ? undefined : next);
    onOpenChange(false);
  };
  const fallbackType = weak ?? pairs.find((p) => p.type)?.type ?? 1;
  const toKind = (slot: GearSlot, k: Kind) => {
    const cur = base[slot];
    if ((cur?.kind ?? "none") === k) return;
    if (k === "none") return setPiece(slot, null);
    if (k === "type") return setPiece(slot, { kind: "type", type: fallbackType });
    // 技能裝備的起點: 這個部位「一定會有」的那一項抽到上限, 沒有主題 (= 當作相符) 也沒有詞條
    const stats = Object.fromEntries((data?.stats[slot] ?? []).filter((r) => r.guaranteed).map((r) => [r.stat, r.max]));
    setPiece(slot, { kind: "skill", stats, tags: [], skills: [] });
  };
  return (
    <AxisDialog
      open={open}
      onOpenChange={onOpenChange}
      title="裝備"
      className="sm:max-w-xl"
      keepOpen={dirty}
      foot={(editable || !flat) && (
        <div className="space-y-3">
          {!flat && pairs.length > 0 && <GearTotals pieces={base} pairs={withThemes} skills={data?.skills ?? null} />}
          {editable && (
            <div className="flex justify-end gap-2">
              <Button variant="outline" className="pointer-coarse:min-h-11" onClick={() => onOpenChange(false)}>取消</Button>
              <Button className="pointer-coarse:min-h-11" disabled={!dirty} onClick={save} data-axis="gear-save">儲存</Button>
            </div>
          )}
        </div>
      )}
      head={
        <div className="flex items-center gap-2">
          <DialogTitle className="text-base font-semibold">裝備</DialogTitle>
          {editable && !isDefault && (
            <button type="button" onClick={() => setDraft({ mode: "set", pieces: piecesOf(def), isDefault: true })}
              className="ml-auto -my-1 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-(--ax-sub) transition-colors hover:bg-(--ax-fill-3) hover:text-foreground pointer-coarse:min-h-10">
              <RotateCcw className="size-3.5" />預設
            </button>
          )}
        </div>
      }
    >
      <div role="radiogroup" aria-label="裝備的填法" className={cn(segTrack, "mb-2 w-full max-w-[14rem]")}>
        {([["set", "選裝備"], ["flat", "填數值"]] as const).map(([m, label]) => (
          <button key={m} type="button" role="radio" aria-checked={(flat ? "flat" : "set") === m} disabled={!editable} onClick={() => toMode(m)} className={segItem((flat ? "flat" : "set") === m)}>
            {label}
          </button>
        ))}
      </div>
      {flat ? (
        <FlatEditor pairs={pairs} flat={flat} editable={editable} onChange={(f) => change({ flat: f })} />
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
  const total = flatLoad(flat);
  /** 改哪一個就夾哪一個 (其他的不動): 每一對各自吃到的 % 加起來 ≤ 45 (只有那一對的 = 看那一對) */
  const fit = (cur: number, v: number, who?: string) => {
    const l = who ? flatLoad(flat, who) : total;
    return Math.min(v, FLAT_MAX.pct - (l.move + l.sync - cur));
  };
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
      ...when.flatMap((w, i) => (w.on === k ? [{ key: whenKey(w), name: name as string, unit: unit as string, value: w.pct, max: FLAT_MAX.pct as number, sync: k === "sync", cond: w, title: whenText(w, nameOf), set: (v: number) => setWhen(i, { ...w, pct: fit(w.pct, v, w.who) }) }] : [])),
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
        <SlotMeter move={total.move} sync={total.sync} />
      </div>
    </div>
  );
}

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
