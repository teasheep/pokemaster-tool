"use client";

// 排軸工具 · 一對的潛能 (遊戲裡一對只帶一個) —— 長相照拍組側板的「潛能」(components/potential-picker.tsx):
//   特殊 / 一般兩個分頁、一般潛能依餅乾分五組 + 搜尋、同一效果的各級排同一列 (級數按鈕在名稱下面另起一行)
//   清單是引擎給的 (引擎認得的才算得出來): 常用 (stage 的 potentials) + 一般 (/api/axis/potentials) + 這一對的專屬 (team 的 special)
import { useMemo, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";

import { CookieIcon } from "@/components/potential-picker";
import { Input } from "@/components/ui/input";
import type { PotentialGroup, PotentialOpt, SpecialPotentials } from "@/lib/axis/engine-types";
import { cookieIcon, splitTier, type GeneralCookieKey, type PotentialCookieKind } from "@/lib/pairs/potentials";
import { cn } from "@/lib/utils";

const COOKIE_KINDS = new Set(["exclusive", "tower1", "tower2", "gym"]);
const GENERAL_KEYS = new Set(["red", "blue", "yellow", "pink", "purple"]);
const iconOf = (k: string | undefined) =>
  cookieIcon((k && (COOKIE_KINDS.has(k) || GENERAL_KEYS.has(k)) ? k : "purple") as GeneralCookieKey | PotentialCookieKind);

/** 特殊潛能餅乾的分組標題 (與 lib/pairs/potentials.ts 的 cookieHeading 同一套說法) */
function specialHeading(g: SpecialPotentials[number]): string {
  switch (g.kind) {
    case "exclusive":
      return g.label.replace(/^.*?(專用)/, "$1");
    case "tower1":
      return "塔潛能餅乾1";
    case "tower2":
      return "塔潛能餅乾2";
    case "gym":
      return "道館對戰潛能餅乾";
    default:
      return g.label;
  }
}

/** id → 名稱 / 說明 / 餅乾圖 (專屬優先: 同一個潛能也在一般餅乾裡時, 以這一對的餅乾為準) */
export function potentialIndex(common: PotentialOpt[], special: SpecialPotentials | undefined, general: PotentialGroup[] | null) {
  const m = new Map<number, { o: PotentialOpt; icon: string }>();
  for (const g of special ?? []) for (const o of g.options) if (!m.has(o.id)) m.set(o.id, { o, icon: iconOf(g.kind) });
  for (const g of general ?? []) for (const o of g.options) if (!m.has(o.id)) m.set(o.id, { o, icon: iconOf(g.cookie) });
  for (const o of common) if (!m.has(o.id)) m.set(o.id, { o, icon: iconOf(undefined) });
  return m;
}

type Family = { family: string; desc: string; tiers: { id: number; tier: string }[] };

export function PotentialSelect({ value, common, special, general, onChange, editable }: {
  value: number | null;
  common: PotentialOpt[];
  special: SpecialPotentials | undefined;
  general: PotentialGroup[] | null;
  onChange: (v: number | null) => void;
  editable: boolean;
}) {
  const [open, setOpen] = useState(false);
  const specials = useMemo(() => (special ?? []).filter((g) => g.options.length), [special]);
  const [tab, setTab] = useState<"special" | "general">("special");
  const activeTab = specials.length ? tab : "general";
  const [group, setGroup] = useState<string>("red");
  const [query, setQuery] = useState("");
  const index = useMemo(() => potentialIndex(common, special, general), [common, special, general]);
  const cur = value != null ? index.get(value) : null;

  const groups = useMemo(
    () =>
      (general ?? []).map((g) => {
        const fam = new Map<string, Family>();
        for (const o of g.options) {
          const [family, tier] = splitTier(o.name);
          if (!fam.has(family)) fam.set(family, { family, desc: o.desc, tiers: [] });
          fam.get(family)!.tiers.push({ id: o.id, tier });
        }
        return { ...g, families: [...fam.values()] };
      }),
    [general]
  );
  const q = query.trim();
  const shownGroups = q
    ? groups.map((g) => ({ ...g, families: g.families.filter((f) => f.family.includes(q) || f.desc.includes(q)) })).filter((g) => g.families.length)
    : groups.filter((g) => g.key === group);
  const pick = (id: number | null) => {
    onChange(id);
    setOpen(false);
  };

  return (
    <div className="space-y-1.5">
      {/* 現在帶的那一個 */}
      <div className="flex items-start gap-2 rounded-md border px-2.5 py-2">
        {cur ? <CookieIcon src={cur.icon} className="mt-0.5 h-6 w-6" /> : <span className="mt-0.5 h-6 w-6 shrink-0 rounded-full border border-dashed" />}
        <span className="min-w-0 flex-1">
          <span className="block text-sm">{cur ? cur.o.name : value == null ? "不帶潛能" : `潛能 ${value}`}</span>
          {cur?.o.desc ? <span className="block text-xs text-muted-foreground">{cur.o.desc}</span> : null}
        </span>
      </div>

      {editable ? (
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
          className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-dashed px-3 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground pointer-coarse:min-h-11">
          <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
          {open ? "收起" : "換潛能"}
        </button>
      ) : null}

      {open && editable ? (
        <div className="space-y-2 rounded-lg border p-2">
          {/* 不帶 + 常用 (要害2 / 計數加速 那幾個, 引擎 stage 給的) */}
          <div className="space-y-1">
            <OptionRow name="不帶潛能" desc="" icon={null} selected={value == null} onClick={() => pick(null)} />
            {common.map((o) => (
              <OptionRow key={o.id} name={o.name} desc={o.desc} icon={index.get(o.id)?.icon ?? iconOf(undefined)} selected={value === o.id} onClick={() => pick(o.id)} />
            ))}
          </div>

          <div className="flex gap-1" role="tablist">
            {(["special", "general"] as const).map((t) => (
              <button key={t} type="button" role="tab" aria-selected={activeTab === t} disabled={t === "special" && !specials.length} onClick={() => setTab(t)}
                className={cn(
                  "flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1.5 text-sm transition-colors pointer-coarse:min-h-11 disabled:opacity-40",
                  activeTab === t ? "bg-primary font-medium text-primary-foreground" : "hover:bg-accent"
                )}>
                <CookieIcon src={iconOf(t === "special" ? (specials[0]?.kind ?? "exclusive") : "red")} className="h-5 w-5" />
                {t === "special" ? `特殊潛能${specials.length ? "" : "（無）"}` : "一般潛能"}
              </button>
            ))}
          </div>

          {activeTab === "special" ? (
            <div className="max-h-80 space-y-3 overflow-y-auto pr-0.5">
              {specials.map((g, i) => (
                <div key={i} className="space-y-1">
                  <p className="flex items-center gap-1 px-1 text-xs font-medium text-muted-foreground">
                    <CookieIcon src={iconOf(g.kind)} className="h-5 w-5" />
                    {specialHeading(g)}
                    {g.options.length > 1 ? "（隨機其一）" : ""}
                  </p>
                  {g.options.map((o) => (
                    <OptionRow key={o.id} name={o.name} desc={o.desc} icon={null} selected={value === o.id} onClick={() => pick(o.id)} />
                  ))}
                </div>
              ))}
            </div>
          ) : general == null ? (
            <p className="px-1 py-3 text-center text-xs text-muted-foreground">載入中…</p>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-5 gap-1">
                {groups.map((g) => {
                  const on = !q && group === g.key;
                  return (
                    <button key={g.key} type="button" aria-pressed={on} title={g.label} onClick={() => { setGroup(g.key); setQuery(""); }}
                      className={cn("flex flex-col items-center gap-0.5 rounded-md border px-1 py-1 text-xs transition-colors", on ? "border-primary bg-primary/10 font-medium" : "hover:bg-accent")}>
                      <CookieIcon src={iconOf(g.cookie)} className="h-6 w-6" />
                      {g.label.slice(0, 2)}
                    </button>
                  );
                })}
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜尋潛能" className="h-9 pl-8" />
              </div>
              <div className="max-h-80 space-y-2 overflow-y-auto pr-0.5">
                {shownGroups.length === 0 ? (
                  <p className="px-1 py-3 text-center text-xs text-muted-foreground">找不到符合的潛能</p>
                ) : (
                  shownGroups.map((g) => (
                    <div key={g.key} className="space-y-1">
                      {q ? (
                        <p className="flex items-center gap-1 px-1 text-xs font-medium text-muted-foreground">
                          <CookieIcon src={iconOf(g.cookie)} className="h-4 w-4" />
                          {g.label}
                        </p>
                      ) : null}
                      {g.families.map((f) =>
                        f.tiers.length === 1 ? (
                          <OptionRow key={f.family} name={f.family + f.tiers[0]!.tier} desc={f.desc} icon={null} selected={value === f.tiers[0]!.id} onClick={() => pick(f.tiers[0]!.id)} />
                        ) : (
                          <FamilyRow key={f.family} family={f} value={value} onPick={pick} />
                        )
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

function FamilyRow({ family: f, value, onPick }: { family: Family; value: number | null; onPick: (id: number) => void }) {
  const picked = f.tiers.some((t) => t.id === value);
  return (
    <div className={cn("space-y-1 rounded-md border px-2.5 py-1.5", picked && "border-primary bg-primary/10")}>
      <div>
        <p className="text-sm">{f.family}</p>
        {f.desc ? <p className="text-xs text-muted-foreground">{f.desc}</p> : null}
      </div>
      <div className="flex flex-wrap gap-1">
        {f.tiers.map((t) => {
          const on = t.id === value;
          return (
            <button key={t.id} type="button" onClick={() => onPick(t.id)} aria-pressed={on} aria-label={`${f.family}${t.tier}`}
              className={cn(
                "min-w-8 rounded-md border px-1.5 py-1 text-xs tabular-nums transition-colors pointer-coarse:min-h-11 pointer-coarse:min-w-11",
                on ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-accent"
              )}>
              {t.tier}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function OptionRow({ name, desc, icon, selected, onClick }: { name: string; desc: string; icon: string | null; selected: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={selected}
      className={cn("flex w-full items-start gap-2 rounded-md border px-2.5 py-1.5 text-left transition-colors pointer-coarse:min-h-11", selected ? "border-primary bg-primary/10" : "hover:bg-accent")}>
      <span className={cn("mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border", selected ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40")}>
        {selected ? <Check className="h-3 w-3" /> : null}
      </span>
      {icon ? <CookieIcon src={icon} className="h-5 w-5" /> : null}
      <span className="min-w-0">
        <span className="block text-sm">{name}</span>
        {desc ? <span className="block text-xs text-muted-foreground">{desc}</span> : null}
      </span>
    </button>
  );
}
