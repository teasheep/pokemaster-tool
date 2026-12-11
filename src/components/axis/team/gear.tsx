"use client";

// 排軸工具 · 裝備: 整隊一組 (teamGear) + 每一對自己的 (gear, null = 跟整隊)
//   一對自己的: 跟整隊 / 沒穿 / 一般裝備 (屬性 + 星數) / 技能裝備 (三件各自的主題 + 能力值 + 最多 3 個詞條; 長相在 skill-gear.tsx, 照遊戲的清單)
//   能力值上限、詞條清單由引擎給 (stage 的 gear); 引擎也會再夾一次
import { TypeIcon } from "@/components/sync-pair-badges";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ALL_TYPES, TYPE_LABELS } from "@/data/sync-pairs";
import type { GearMeta, GearSlot, PairGear, TeamGear } from "@/lib/axis/engine-types";
import { cn } from "@/lib/utils";
import { SkillGearEditor } from "./skill-gear";
import { idOfType, typeOfId } from "./team-state";

const SLOTS: GearSlot[] = ["Bracelet", "Bandana", "Pin"];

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

export function PairGearEditor({ value, onChange, meta, pairId, pairType, teamLabel, editable }: {
  value: PairGear | null; onChange: (g: PairGear | null) => void; meta?: GearMeta; pairId: string; pairType: number | null; teamLabel: string; editable: boolean;
}) {
  const mode: GearMode = value == null ? "team" : value.kind;
  const setMode = (m: GearMode) =>
    onChange(m === "team" ? null : m === "none" ? { kind: "none" } : m === "type" ? { kind: "type", type: "own", rarity: 3 } : meta ? skillDefault(meta) : { kind: "skill", slots: {} });
  return (
    <div className="space-y-2">
      <Seg label="裝備" value={mode} onChange={setMode} disabled={!editable}
        items={[["team", "跟整隊", teamLabel], ["none", "沒穿"], ["type", "屬性"], ["skill", "技能"]] as const} />
      {value?.kind === "type" ? <TypeGear value={value} onChange={onChange} pairType={pairType} editable={editable} /> : null}
      {value?.kind === "skill" ? (
        <SkillGearEditor pairId={pairId} slots={value.slots} editable={editable} onChange={(slots) => onChange({ kind: "skill", slots })} />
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
