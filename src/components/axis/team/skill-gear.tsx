"use client";

// 排軸工具 · 技能裝備 (三件: 手繩 / 領巾 / 胸針) —— 照遊戲「開放技能」那張清單的排法 (poma-sim research/emu/ui-ref/08-gear-skill.png):
//   一件一列: 左邊裝備圖, 右邊上面是主題 (最多 3 個), 下面左邊能力值 (白值, 最多 3 項)、右邊詞條 (最多 3 個, 最高階寫紅字)
//   2026-12-11 使用者:「裝備我要做詳細一點的版本 把效果詞條白質那些都做進去 篩選也是 然後UI也是去靠近遊戲」
//   「但顏色 框線 背景圖這些我們就可以弄得簡約一點」→ 長相照遊戲的位置, 顏色只留兩個有意思的: 紅字 = 最高階, 主題相符 = 實心
//   主題: 有一個跟這一對的主題相符, 這一件的能力值與詞條才生效 (引擎 resolveGear 判斷; 這裡只標出來); 沒設主題 = 當作相符
//   詞條: 搜尋 + 篩選 (作用 / 條件 / 只看最高階); 減傷的詞條照樣選得到, 但引擎只算傷害, 標「不影響傷害」
import { useEffect, useMemo, useState } from "react";
import { Check, Plus, Search, ShieldHalf, X } from "lucide-react";

import { TypeIcon } from "@/components/sync-pair-badges";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { TYPE_LABELS } from "@/data/sync-pairs";
import type { GearSlot, SkillPiece } from "@/lib/axis/engine-types";
import {
  GEAR_COND_ZH, GEAR_MAX, GEAR_ON_ZH, GEAR_SLOT_ZH, GEAR_STAT_ZH, loadSkillGear,
  type GearCond, type GearSkill, type GearTag, type SkillGearData,
} from "@/lib/axis/skill-gear";
import { snapStat } from "@/lib/pairs/gear-items";
import { cn } from "@/lib/utils";
import { typeOfId } from "./team-state";

/** 三對的資訊 (逐對判斷生不生效用): themes = 這一對的裝備主題 (skill-gear.json 的 pairs) */
export type GearPairInfo = { key: string; pairId: string; name: string; face: string | null; type: number | null; themes: number[] };

/** 技能裝備的資料 (118KB): enabled = false 時不載 (整隊都是一般裝備就用不到) */
export function useSkillGear(enabled = true): SkillGearData | null {
  const [d, setD] = useState<SkillGearData | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    loadSkillGear().then((x) => alive && setD(x)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [enabled]);
  return d;
}

type Picker = { kind: "tags" } | { kind: "skill"; k: number } | null;

/** 技能裝備的一件: 主題 (最多 3 個) / 白值 (最多 3 項) + 詞條 (最多 3 個) —— 圖與「對誰生效」在外面 (gear-set.tsx 那一列) */
export function SkillPieceEditor({ slot, piece, data, pairs, editable, onChange, real = false }: {
  slot: GearSlot; piece: SkillPiece; data: SkillGearData; pairs: GearPairInfo[]; editable: boolean; onChange: (p: SkillPiece) => void;
  /** 登記手上真的那一件 (我的資源): 沒有隊伍可以比主題; 白值只收遊戲裡可能的值; 詞條預設列全部的階級; 直的排 */
  real?: boolean;
}) {
  const [picker, setPicker] = useState<Picker>(null);
  const tagById = new Map(data.tags.map((t) => [t.id, t]));
  const skillById = new Map(data.skills.map((x) => [x.id, x]));
  const tags = piece.tags ?? [];
  const skills = piece.skills ?? [];
  const anyHas = (id: number) => pairs.some((p) => p.themes.includes(id));
  return (
    <div className="space-y-2">
      {/* 主題: 隊裡有一對有這個主題 = 實心打勾; 都沒有 = 外框 (這一件對誰都不生效) */}
      <div className="flex flex-wrap items-center gap-1">
        {tags.map((id) => (
          <TagChip key={id} tag={tagById.get(id)} mine={anyHas(id)} plain={real} onClick={editable ? () => setPicker({ kind: "tags" }) : undefined} />
        ))}
        {editable && tags.length < GEAR_MAX.tags && (
          <button type="button" onClick={() => setPicker({ kind: "tags" })}
            className="inline-flex h-7 items-center gap-0.5 rounded-full px-2 text-xs text-(--ax-sub) transition-colors hover:bg-(--ax-fill-2) hover:text-foreground pointer-coarse:h-9">
            <Plus className="size-3.5" />主題
          </button>
        )}
      </div>
      <div className={cn("grid gap-2", !real && "sm:grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)]")}>
        <Stats slot={slot} piece={piece} ranges={data.stats[slot]} editable={editable} onChange={onChange} real={real} />
        <div className="grid content-start gap-1">
          {Array.from({ length: GEAR_MAX.skills }, (_, k) => {
            const id = skills[k];
            const sk = id != null ? skillById.get(id) : undefined;
            if (id == null && (!editable || k > skills.length)) return null;
            return (
              <button
                key={k}
                type="button"
                disabled={!editable}
                onClick={() => setPicker({ kind: "skill", k })}
                title={sk?.desc}
                className={cn(
                  "flex min-h-8 items-center rounded-lg px-2.5 py-1 text-left text-xs transition-colors pointer-coarse:min-h-10",
                  id == null ? "text-(--ax-sub) hover:bg-(--ax-fill-2)" : "bg-(--ax-fill-2) hover:bg-(--ax-fill-3)",
                  !editable && "cursor-default hover:bg-(--ax-fill-2)",
                )}
              >
                {id == null ? <span className="inline-flex items-center gap-0.5"><Plus className="size-3.5" />詞條</span> : <SkillName s={sk} id={id} />}
              </button>
            );
          })}
          {!editable && !skills.length && <span className="text-xs text-(--ax-sub)">無詞條</span>}
        </div>
      </div>
      {picker?.kind === "tags" && (
        <TagPicker
          tags={data.tags}
          pairs={pairs}
          value={tags}
          slot={slot}
          onChange={(next) => {
            // 設了主題 = 照主題判斷 (舊的「主題不符」開關就不用了)
            const { match: _drop, ...rest } = piece;
            void _drop;
            onChange({ ...rest, tags: next });
          }}
          onClose={() => setPicker(null)}
        />
      )}
      {picker?.kind === "skill" && (
        <SkillPicker
          skills={data.skills}
          slot={slot}
          value={skills[picker.k] ?? null}
          bestOnly={!real}
          onPick={(id) => {
            const next = [...skills];
            if (id == null) next.splice(picker.k, 1);
            else next[picker.k] = id;
            onChange({ ...piece, skills: next.filter((x) => x != null).slice(0, GEAR_MAX.skills) });
            setPicker(null);
          }}
          onClose={() => setPicker(null)}
        />
      )}
    </div>
  );
}

function SkillName({ s, id }: { s: GearSkill | undefined; id: number }) {
  if (!s) return <span className="text-(--ax-sub)">詞條 {id}</span>;
  return (
    <span className="flex min-w-0 flex-1 items-center gap-1.5">
      <span className={cn("min-w-0 flex-1 truncate", s.best && "font-semibold text-rose-600 dark:text-rose-400")}>{s.name}</span>
      {s.on === "guard" && <ShieldHalf className="size-3.5 shrink-0 text-(--ax-sub)" aria-label="減傷" />}
    </span>
  );
}

function TagChip({ tag, mine, onClick, selected, plain }: { tag: GearTag | undefined; mine: boolean; onClick?: () => void; selected?: boolean; /** 不比主題 (沒有隊伍) */ plain?: boolean }) {
  const ty = tag?.kind === "type" ? typeOfId(tag.type ?? null) : null;
  const Comp = onClick ? "button" : "span";
  return (
    <Comp
      {...(onClick ? { type: "button" as const, onClick } : {})}
      className={cn(
        "inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs transition-colors pointer-coarse:h-9",
        selected ? "bg-foreground font-medium text-background" : mine || plain ? "bg-(--ax-fill-2) font-medium text-foreground" : "text-(--ax-sub) ring-1 ring-inset ring-border",
        onClick && !selected && "hover:bg-(--ax-fill-3)",
      )}
    >
      {ty && <TypeIcon type={ty} className="size-4" />}
      {tag?.name ?? "?"}
      {mine && !selected && <Check className="size-3" aria-label="相符" />}
    </Comp>
  );
}

/** 有這個主題的拍組: 小頭像疊在一起 */
function PairFaces({ pairs }: { pairs: GearPairInfo[] }) {
  if (!pairs.length) return null;
  return (
    <span className="-mr-1 flex -space-x-1.5" title={pairs.map((p) => p.name).join("、")}>
      {pairs.map((p) =>
        p.face ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={p.key} src={p.face} alt="" className="size-5 rounded-[5px] object-cover object-top ring-2 ring-background" draggable={false} />
        ) : (
          <span key={p.key} className="size-5 rounded-full bg-muted-foreground/30 ring-2 ring-background" />
        ),
      )}
    </span>
  );
}

/** 能力值 (白值): 這個部位抽得到的每一項一格, 空白 = 沒有這一項; 一件最多 3 項 */
function Stats({ slot, piece, ranges, editable, onChange, real }: { slot: GearSlot; piece: SkillPiece; ranges: { stat: string; min: number; max: number; guaranteed: boolean }[]; editable: boolean; onChange: (p: SkillPiece) => void; real: boolean }) {
  // 真的那一件: 必有的那一項還沒填也佔一格
  const have = ranges.filter((r) => (piece.stats?.[r.stat] ?? 0) > 0 || (real && r.guaranteed)).length;
  const shown = editable ? ranges : ranges.filter((r) => (piece.stats?.[r.stat] ?? 0) > 0);
  return (
    <div className={cn("grid content-start grid-cols-2 gap-1", !real && "sm:grid-cols-1")}>
      {shown.map((r) => {
        const v = piece.stats?.[r.stat] ?? 0;
        const full = !v && have >= GEAR_MAX.stats && !(real && r.guaranteed);
        return (
          <label
            key={r.stat}
            title={`${GEAR_STAT_ZH[r.stat] ?? r.stat} ${r.min}–${r.max}${full ? "\n最多 3 項" : ""}`}
            className={cn("flex h-8 items-center gap-1 rounded-lg px-2 text-xs pointer-coarse:h-10", v ? "bg-(--ax-fill-2)" : real ? "bg-(--ax-fill) text-(--ax-sub)" : "text-(--ax-sub)", full && "opacity-40")}
          >
            <span className="shrink-0">{GEAR_STAT_ZH[r.stat] ?? r.stat}</span>
            {r.guaranteed && <span className="size-1 shrink-0 rounded-full bg-foreground/40" aria-label="固定能力" />}
            <span className="ml-auto -mr-0.5 text-(--ax-sub)">+</span>
            <input
              type="text"
              inputMode="numeric"
              disabled={!editable || full}
              placeholder={real ? `${r.min}–${r.max}` : String(r.max)}
              key={`${slot}:${r.stat}:${v}`}
              defaultValue={v || ""}
              onFocus={(e) => e.currentTarget.select()}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              onBlur={(e) => {
                const raw = e.currentTarget.value.trim();
                const n = real ? snapStat(Number(raw), r) : raw ? Math.max(0, Math.min(r.max, Math.round(Number(raw)) || 0)) : 0;
                if (n !== v) onChange({ ...piece, stats: { ...piece.stats, [r.stat]: n } });
                else e.currentTarget.value = n ? String(n) : "";
              }}
              style={{ width: `${(real ? `${r.min}–${r.max}` : String(r.max)).length + 0.5}ch` }}
              className="min-w-0 bg-transparent text-right font-medium tabular-nums text-foreground outline-none placeholder:font-normal placeholder:text-(--ax-sub)/50 disabled:cursor-not-allowed"
              aria-label={`${GEAR_SLOT_ZH[slot]} ${GEAR_STAT_ZH[r.stat] ?? r.stat}`}
            />
          </label>
        );
      })}
    </div>
  );
}

/** 選主題: 屬性 / 地區 / 身分 三組, 最多 3 個; 隊裡哪幾對有這個主題 = 那幾對的小頭像 */
function TagPicker({ tags, pairs, value, slot, onChange, onClose }: {
  tags: GearTag[]; pairs: GearPairInfo[]; value: number[]; slot: GearSlot; onChange: (v: number[]) => void; onClose: () => void;
}) {
  const groups: [GearTag["kind"], string][] = [["type", "屬性"], ["region", "地區"], ["class", "身分"]];
  const toggle = (id: number) => onChange(value.includes(id) ? value.filter((x) => x !== id) : value.length >= GEAR_MAX.tags ? value : [...value, id]);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85dvh] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{GEAR_SLOT_ZH[slot]}的主題</DialogTitle>
          <DialogDescription className="sr-only">{GEAR_SLOT_ZH[slot]}的主題</DialogDescription>
        </DialogHeader>
        {groups.map(([kind, label]) => (
          <div key={kind} className="space-y-1.5">
            <p className="text-xs text-(--ax-sub)">{label}</p>
            <div className="flex flex-wrap gap-1">
              {tags.filter((t) => t.kind === kind).map((t) => {
                const on = value.includes(t.id);
                const ty = kind === "type" ? typeOfId(t.type ?? null) : null;
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={on}
                    disabled={!on && value.length >= GEAR_MAX.tags}
                    onClick={() => toggle(t.id)}
                    title={ty ? TYPE_LABELS[ty] : t.name}
                    className={cn(
                      "inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs transition-colors disabled:opacity-35 pointer-coarse:h-10",
                      on ? "bg-foreground font-medium text-background" : "bg-(--ax-fill-2) hover:bg-(--ax-fill-3)",
                    )}
                  >
                    {ty && <TypeIcon type={ty} className="size-4" />}
                    {t.name}
                    <PairFaces pairs={pairs.filter((p) => p.themes.includes(t.id))} />
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </DialogContent>
    </Dialog>
  );
}

const ON_FILTERS: ("all" | GearSkill["on"])[] = ["all", "move", "sync", "guard"];
const COND_FILTERS: ("any" | GearCond)[] = ["any", "type", "category", "crit", "status", "weather", "terrain", "zone", "field", "self", "all"];

/** 選詞條: 搜尋 + 作用 / 條件 / 只看最高階 */
function SkillPicker({ skills, slot, value, bestOnly, onPick, onClose }: {
  skills: GearSkill[]; slot: GearSlot; value: number | null; bestOnly: boolean; onPick: (id: number | null) => void; onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [on, setOn] = useState<(typeof ON_FILTERS)[number]>("all");
  const [cond, setCond] = useState<(typeof COND_FILTERS)[number]>("any");
  const [best, setBest] = useState(bestOnly);
  const list = useMemo(() => {
    const words = q.trim().split(/\s+/).filter(Boolean);
    return skills.filter(
      (s) =>
        (on === "all" || s.on === on) &&
        (cond === "any" || s.cond === cond) &&
        (!best || s.best || s.id === value) &&
        words.every((w) => s.name.includes(w) || s.desc.includes(w)),
    );
  }, [skills, q, on, cond, best, value]);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent ownLayout className="flex h-[min(40rem,88dvh)] flex-col gap-3 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{GEAR_SLOT_ZH[slot]}的詞條</DialogTitle>
          <DialogDescription className="sr-only">{GEAR_SLOT_ZH[slot]}的詞條</DialogDescription>
        </DialogHeader>
        <label className="relative block">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-(--ax-sub)" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜尋詞條" className="pl-8" aria-label="搜尋詞條" />
        </label>
        <div className="space-y-1.5">
          <FilterRow label="作用" items={ON_FILTERS.map((k) => [k, k === "all" ? "全部" : GEAR_ON_ZH[k]] as const)} value={on} onChange={setOn} />
          <FilterRow label="條件" items={COND_FILTERS.map((k) => [k, k === "any" ? "全部" : GEAR_COND_ZH[k]] as const)} value={cond} onChange={setCond} />
          <div className="flex items-center gap-2">
            <span className="w-8 shrink-0 text-xs text-(--ax-sub)">階級</span>
            <button type="button" aria-pressed={best} onClick={() => setBest((b) => !b)}
              className={cn("h-7 rounded-full px-2.5 text-xs pointer-coarse:h-9", best ? "bg-foreground font-medium text-background" : "bg-(--ax-fill-2) hover:bg-(--ax-fill-3)")}>
              僅顯示最高階
            </button>
            <span className="ml-auto text-xs tabular-nums text-(--ax-sub)">{list.length} 個</span>
          </div>
        </div>
        <ul className="scroll-fade -mx-1 min-h-0 flex-1 overflow-y-auto px-1" aria-label="詞條">
          {value != null && (
            <li>
              <button type="button" onClick={() => onPick(null)} className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-2 text-left text-sm text-(--ax-sub) hover:bg-(--ax-fill-2)">
                <X className="size-4" />移除詞條
              </button>
            </li>
          )}
          {list.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => onPick(s.id)} aria-pressed={s.id === value}
                className={cn("w-full rounded-lg px-2.5 py-2 text-left hover:bg-(--ax-fill-2)", s.id === value && "bg-(--ax-fill-2)")}>
                <span className="flex items-center gap-1.5 text-sm">
                  <span className={cn("min-w-0 flex-1", s.best && "font-semibold text-rose-600 dark:text-rose-400")}>{s.name}</span>
                  {s.on === "guard" && <ShieldHalf className="size-3.5 shrink-0 text-(--ax-sub)" aria-label="減傷" />}
                  {s.id === value && <Check className="size-4 shrink-0" />}
                </span>
                <span className="mt-0.5 block text-xs leading-snug text-(--ax-sub)">{s.desc}</span>
              </button>
            </li>
          ))}
          {!list.length && <li className="py-8 text-center text-sm text-(--ax-sub)">無符合的詞條</li>}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

function FilterRow<K extends string>({ label, items, value, onChange }: { label: string; items: readonly (readonly [K, string])[]; value: K; onChange: (k: K) => void }) {
  return (
    <div className="flex items-start gap-2">
      <span className="w-8 shrink-0 pt-1.5 text-xs text-(--ax-sub)">{label}</span>
      <div className="flex flex-wrap gap-1">
        {items.map(([k, text]) => (
          <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}
            className={cn("h-7 rounded-full px-2.5 text-xs pointer-coarse:h-9", value === k ? "bg-foreground font-medium text-background" : "bg-(--ax-fill-2) hover:bg-(--ax-fill-3)")}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
