"use client";

// 排軸工具 · 裝備: 整隊一組 (teamGear) + 每一對自己的 (gear, null = 跟整隊)
//   一對自己的: 跟整隊 / 沒穿 / 一般裝備 (屬性 + 星數) / 技能裝備 (三件各自的能力值 + 最多 3 個詞條 + 主題相不相符)
//   能力值上限、詞條清單由引擎給 (stage 的 gear); 引擎也會再夾一次
import { TypeIcon } from "@/components/sync-pair-badges";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ALL_TYPES, TYPE_LABELS } from "@/data/sync-pairs";
import type { GearMeta, GearSlot, PairGear, SkillPiece, TeamGear } from "@/lib/axis/engine-types";
import { cn } from "@/lib/utils";
import { idOfType, typeOfId } from "./team-state";

const SLOTS: GearSlot[] = ["Bracelet", "Bandana", "Pin"];
const SLOT_ZH: Record<GearSlot, string> = { Bracelet: "手環", Bandana: "頭巾", Pin: "胸針" };
const STAT_ZH: Record<string, string> = { hp: "HP", atk: "攻擊", def: "防禦", spa: "特攻", spd: "特防", spe: "速度" };

/** 分段按鈕 (與潛能的特殊 / 一般分頁同一個長相) */
export function Seg<K extends string>({ items, value, onChange, disabled, label }: {
  items: readonly (readonly [K, React.ReactNode, string?])[]; value: K; onChange: (k: K) => void; disabled?: boolean; label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1">
      {items.map(([k, text, title]) => (
        <button key={k} type="button" role="radio" aria-checked={value === k} disabled={disabled} title={title} onClick={() => onChange(k)}
          className={cn(
            "flex h-9 flex-1 items-center justify-center gap-1 rounded-md px-2 text-sm transition-colors pointer-coarse:min-h-11 disabled:opacity-40",
            value === k ? "bg-primary font-medium text-primary-foreground" : "border hover:bg-accent"
          )}>
          {text}
        </button>
      ))}
    </div>
  );
}

/** 整隊裝備的短名字 (第一對的屬性 = 「跟第一對同屬性」那個選項實際是什麼屬性) */
export function teamGearLabel(g: TeamGear, firstType: number | null): string {
  if (g === "none") return "沒穿裝備";
  const t = g === "type" ? firstType : Number(g.slice(5));
  const name = typeOfId(t);
  return `${name ? TYPE_LABELS[name] : "同屬性"}裝備 ★3`;
}
/** 一對自己的裝備的短名字; null = 跟整隊 */
export function pairGearLabel(g: PairGear | null, teamLabel: string, pairType: number | null): string {
  if (!g) return teamLabel;
  if (g.kind === "none") return "沒穿裝備";
  if (g.kind === "type") {
    const name = typeOfId(g.type === "own" ? pairType : g.type);
    return `${name ? TYPE_LABELS[name] : ""}裝備 ${"★".repeat(g.rarity ?? 3)}`;
  }
  return "技能裝備";
}

/** 整隊的裝備: 沒穿 / 跟第一對同屬性 ★3 / 指定屬性 ★3 */
export function TeamGearSelect({ value, onChange, firstType, disabled }: {
  value: TeamGear; onChange: (g: TeamGear) => void; firstType: number | null; disabled?: boolean;
}) {
  const first = typeOfId(firstType);
  return (
    <Select value={value} onValueChange={(v) => onChange(v as TeamGear)} disabled={disabled}>
      <SelectTrigger className="h-9 w-auto min-w-40 pointer-coarse:min-h-11" aria-label="整隊裝備">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="none">沒穿裝備</SelectItem>
        <SelectItem value="type">
          {first ? <TypeIcon type={first} className="h-4 w-4" /> : null}
          跟第一對同屬性 ★3
        </SelectItem>
        {ALL_TYPES.map((t) => (
          <SelectItem key={t} value={`type:${idOfType(t)}`}>
            <TypeIcon type={t} className="h-4 w-4" />
            {TYPE_LABELS[t]}裝備 ★3
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** 技能裝備的起點: 每件「一定會有」的那項能力值抽到上限, 沒有詞條 */
const skillDefault = (meta: GearMeta): PairGear => ({
  kind: "skill",
  slots: Object.fromEntries(SLOTS.map((s) => [s, { stats: Object.fromEntries(meta.slots[s].filter((r) => r.guaranteed).map((r) => [r.stat, r.max])), skills: [] }])),
});

type GearMode = "team" | "none" | "type" | "skill";

export function PairGearEditor({ value, onChange, meta, pairType, teamLabel, editable }: {
  value: PairGear | null; onChange: (g: PairGear | null) => void; meta?: GearMeta; pairType: number | null; teamLabel: string; editable: boolean;
}) {
  const mode: GearMode = value == null ? "team" : value.kind;
  const setMode = (m: GearMode) =>
    onChange(m === "team" ? null : m === "none" ? { kind: "none" } : m === "type" ? { kind: "type", type: "own", rarity: 3 } : meta ? skillDefault(meta) : null);
  return (
    <div className="space-y-2">
      <Seg label="裝備" value={mode} onChange={setMode} disabled={!editable}
        items={[["team", "跟整隊", teamLabel], ["none", "沒穿"], ["type", "一般"], ["skill", "技能"]] as const} />
      {value?.kind === "type" ? <TypeGear value={value} onChange={onChange} pairType={pairType} editable={editable} /> : null}
      {value?.kind === "skill" && meta ? (
        <div className="space-y-2">
          {SLOTS.map((s) => (
            <SkillPieceEditor key={s} slot={s} piece={value.slots[s] ?? {}} meta={meta} editable={editable}
              onChange={(p) => onChange({ kind: "skill", slots: { ...value.slots, [s]: p } })} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function TypeGear({ value, onChange, pairType, editable }: {
  value: Extract<PairGear, { kind: "type" }>; onChange: (g: PairGear) => void; pairType: number | null; editable: boolean;
}) {
  const t = value.type === "own" ? pairType : value.type;
  const rarity = value.rarity ?? 3;
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-9 gap-1">
        {ALL_TYPES.map((name) => {
          const ty = idOfType(name)!;
          return (
            <button key={name} type="button" disabled={!editable} aria-pressed={t === ty}
              title={`${TYPE_LABELS[name]}${ty === pairType ? "（同屬性）" : "（不同屬性只有一半）"}`}
              onClick={() => onChange({ ...value, type: ty === pairType ? "own" : ty })}
              className={cn(
                "grid aspect-square place-items-center rounded-md border transition-colors hover:bg-accent disabled:opacity-40",
                t === ty ? "border-primary bg-primary/10" : ty !== pairType ? "border-transparent grayscale-[60%]" : "border-transparent"
              )}>
              <TypeIcon type={name} className="h-5 w-5" />
            </button>
          );
        })}
      </div>
      <Seg label="裝備星數" value={String(rarity) as "1" | "2" | "3"} onChange={(r) => onChange({ ...value, rarity: Number(r) })} disabled={!editable}
        items={[["1", "★"], ["2", "★★"], ["3", "★★★"]] as const} />
    </div>
  );
}

function SkillPieceEditor({ slot, piece, meta, onChange, editable }: {
  slot: GearSlot; piece: SkillPiece; meta: GearMeta; onChange: (p: SkillPiece) => void; editable: boolean;
}) {
  const match = piece.match !== false;
  const skills = [...(piece.skills ?? []), null, null, null].slice(0, 3);
  return (
    <div className={cn("space-y-1.5 rounded-lg border p-2", !match && "opacity-60")}>
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium">{SLOT_ZH[slot]}</span>
        <button type="button" disabled={!editable} aria-pressed={match} onClick={() => onChange({ ...piece, match: !match })}
          title="穿的人的隊伍技能主題有一個相符, 能力值與詞條才生效"
          className={cn("ml-auto rounded-md border px-2 py-0.5 text-xs transition-colors pointer-coarse:min-h-11 disabled:opacity-40",
            match ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent")}>
          {match ? "主題相符" : "主題不符"}
        </button>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {meta.slots[slot].map((r) => (
          <label key={r.stat} className="flex h-9 min-w-0 items-center gap-1 rounded-md border px-2 text-sm focus-within:ring-2 focus-within:ring-ring/50 pointer-coarse:min-h-11"
            title={`${STAT_ZH[r.stat] ?? r.stat} 0–${r.max}`}>
            <span className="shrink-0 text-xs text-muted-foreground">{STAT_ZH[r.stat] ?? r.stat}</span>
            <Input type="text" inputMode="numeric" disabled={!editable} placeholder="0"
              key={`${r.stat}:${piece.stats?.[r.stat] ?? 0}`} defaultValue={piece.stats?.[r.stat] || ""}
              onFocus={(e) => e.currentTarget.select()}
              onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
              onBlur={(e) => {
                const v = Math.max(0, Math.min(r.max, Math.round(Number(e.currentTarget.value)) || 0));
                if (v !== (piece.stats?.[r.stat] ?? 0)) onChange({ ...piece, stats: { ...piece.stats, [r.stat]: v } });
                else e.currentTarget.value = v ? String(v) : "";
              }}
              className="h-full min-w-0 border-0 bg-transparent px-0 text-right tabular-nums shadow-none focus-visible:ring-0" />
          </label>
        ))}
      </div>
      <div className="grid gap-1.5">
        {skills.map((id, k) => (
          <Select key={k} disabled={!editable} value={id == null ? "" : String(id)}
            onValueChange={(v) => {
              const next = [...skills];
              next[k] = v === "-" ? null : Number(v);
              onChange({ ...piece, skills: next.filter((x): x is number => x != null) });
            }}>
            <SelectTrigger className={cn("h-9 w-full text-xs pointer-coarse:min-h-11", id == null && "text-muted-foreground")} aria-label={`${SLOT_ZH[slot]} 詞條 ${k + 1}`}>
              <SelectValue placeholder={`詞條 ${k + 1}`} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="-">（不要）</SelectItem>
              {meta.skills.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
        ))}
      </div>
    </div>
  );
}
