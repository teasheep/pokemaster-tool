"use client";

// 排軸工具首頁的篩選列 —— 純邏輯在 filter.ts
//   2026-12-27 使用者:「這一塊的UI再重構一下 有人說很難找 跟其他地方的篩選邏輯也有差 整體不好看」→ 跟拍組頁 (pair-filter-bar.tsx) 同一套:
//     順序 = 搜尋 → 排序下拉 → 篩選 (數字) → 清除, 面板裡一排左邊是名稱、右邊是 chip; 同一排可以選好幾個 = 或, 不同排 = 且。零件直接用那邊的, 不要在這裡再刻一份
//   1. AxesToolbar = 那一列 (axes-home.tsx 放進黏住的那一條)
//   2. AxesFilterRows = 種類分段 + 傷害屬性 (常駐, 一按就篩; 0 份的淡掉) → 收著時選了的 chip → 面板 (網址 fp=1; 手機 = 底部抽屜)
//   3. 面板 (2026-12-29 使用者:「日期想要可以篩範圍 拍組想要是比較的那種篩選樣式 然後多一個開關是只顯示我有的拍組 這樣就好 然後想要排序」):
//      日期 (從 – 到) → 拍組 (「＋ 拍組」+ 選了的 chip, 點開 = 成員頁比較那一塊 PairSearchPanel, 不要另外刻; 最多三對, 隊伍裡「都要有」) + 一顆開關 → 傷害 → 次數 / 館主 / 輪 / 被動;
//      券 / 操作 / 運氣 / 標籤 / 弱點收在「更多」。電腦手機同一份, 手機多一排屬性
//   4. 每個選項後面的數字 = 其他排不變、只選它剩幾份; 0 份的不列
//   5. 手機 (2026-12-29 使用者:「手機板是不是有很多東西可以簡化一下啊 … 主要是在前面的選單那些」): 頁面上只留 搜尋 + 篩選 / 種類, 屬性收進抽屜; 排序在清單上面那一行 (AxesSortSelect)
import { useState } from "react";
import { ChevronDown, Plus, X } from "lucide-react";

import { PairSearchPanel } from "@/components/gym/pair-picker";
import { Collapse, Glide } from "@/components/motion";
import { Chip, FacetGroup, FILTER_PANEL, FilterClear, FilterSearch, FilterSort, FilterToggle, toggleIn } from "@/components/pair-filter-bar";
import { DAMAGE_CLASS_LABELS, DAMAGE_CLASSES } from "@/lib/axis/damage-split";
import { AXIS_TAGS, EASE_LABELS, EASES, ODDS_BAND_LABELS, ODDS_BANDS, TAG_LABELS } from "@/lib/axis/odds";
import { pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";

import { TypeIcon } from "@/components/sync-pair-badges";
import { Input } from "@/components/ui/input";
import { ALL_TYPES, TYPE_LABELS } from "@/data/sync-pairs";
import type { SyncPairType } from "@/lib/supabase/types";

import { AxisDialog } from "../dialog";
import { useMedia } from "../face";
import { TypeCountRow } from "../filters";
import { segGlide, segItem, segTrack } from "../ui";
import { DamageClassIcon } from "./damage-class-icon";
import { EMPTY_AXES_FILTER, hasAxesFilter, MAX_FILTER_PAIRS, panelCount, sortLabel, sortsOf, type AxesFacets, type AxesFilter } from "./filter";
import { MODE_LABEL, PICK_MODES, type PickMode } from "./stage-text";

type FilterProps = { filter: AxesFilter; onChange: (f: AxesFilter) => void };
type PanelProps = { panel: boolean; onPanel: (open: boolean) => void };

/** 清除不動排序 */
const cleared = (f: AxesFilter): AxesFilter => ({ ...EMPTY_AXES_FILTER, sort: f.sort });

/** videos = 影片軸那一份 (沒有「最近編輯」) */
export const AxesSortSelect = ({ filter, onChange, videos, className }: FilterProps & { videos: boolean; className?: string }) => (
  <FilterSort
    value={videos && filter.sort === "date" ? "new" : filter.sort}
    onChange={(sort) => onChange({ ...filter, sort })}
    options={sortsOf(videos).map((k) => [k, sortLabel(k, filter, videos)] as const)}
    className={className}
  />
);

/** 2026-12-01 → 2026/12/1 */
const slash = (d: string) => d.split("-").map(Number).join("/");
const rangeText = ({ from, to }: Pick<AxesFilter, "from" | "to">) => {
  const [a, b] = from && to && from > to ? [to, from] : [from, to];
  if (a === b) return slash(a!);
  return `${a ? slash(a) : ""} – ${b ? (a?.slice(0, 4) === b.slice(0, 4) ? slash(b).slice(5) : slash(b)) : ""}`.trim();
};

/** 手機 = 抽屜 */
const NARROW = "(max-width: 639.98px)";

export function AxesToolbar({ filter, onChange, panel, onPanel, videos }: FilterProps & PanelProps & { videos: boolean }) {
  const narrow = useMedia(NARROW);
  return (
    <>
      <FilterSearch value={filter.q} onChange={(q) => onChange({ ...filter, q })} placeholder="拍組、標題、作者、影片連結" className="sm:w-72" />
      <div className="max-sm:hidden">
        <AxesSortSelect filter={filter} onChange={onChange} videos={videos} className="w-36" />
      </div>
      <FilterToggle open={panel} count={panelCount(filter) + (narrow ? filter.type.length : 0)} onClick={() => onPanel(!panel)} />
      {!narrow && hasAxesFilter(filter) && <FilterClear onClick={() => onChange(cleared(filter))} />}
    </>
  );
}

export function AxesFilterRows({
  filter,
  onChange,
  facets,
  total,
  byId,
  panel,
  onPanel,
}: FilterProps &
  PanelProps & {
    facets: AxesFacets;
    /** 現在這一份清單篩完剩幾份 */
    total: number;
    /** 首頁那一份圖鑑子集 (選拍組那一塊的卡) */
    byId: ReadonlyMap<string, ClientPairRecord>;
  }) {
  const set = (patch: Partial<AxesFilter>) => onChange({ ...filter, ...patch });
  const modes: (PickMode | null)[] = [null, ...PICK_MODES];
  const narrow = useMedia(NARROW);
  const [moreOpen, setMoreOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const nameOf = (id: string) => {
    const rec = byId.get(id);
    return rec ? pairName(rec) : id;
  };
  const gvg = filter.mode === "gvg";

  // 選了種類才有的幾排: 換次數 = 關卡重選 (同一個號碼, 館主不一樣)
  type Row = { label: string; options: readonly { key: string | number; label: string; n: number }[]; picked: readonly (string | number)[]; toggle: (k: never) => Partial<AxesFilter> };
  const rows: Row[] = !filter.mode
    ? []
    : [
        ...(facets.periods.length > 1 || filter.period.length ? [{ label: gvg ? "次數" : "期別", options: facets.periods, picked: filter.period, toggle: (k: string) => ({ period: toggleIn(filter.period, k), stage: [] }) }] : []),
        ...(facets.stages.length ? [{ label: gvg ? "館主" : "關卡", options: facets.stages, picked: filter.stage, toggle: (k: number) => ({ stage: toggleIn(filter.stage, k) }) }] : []),
        ...(gvg && (facets.rounds.length > 1 || filter.round.length) ? [{ label: "輪", options: facets.rounds, picked: filter.round, toggle: (k: number) => ({ round: toggleIn(filter.round, k) }) }] : []),
        ...(gvg && (facets.tix.length > 1 || filter.tix.length) ? [{ label: "券", options: facets.tix, picked: filter.tix, toggle: (k: number) => ({ tix: toggleIn(filter.tix, k) }) }] : []),
        ...(gvg && (facets.passives.length > 1 || filter.passive.length) ? [{ label: "被動", options: facets.passives, picked: filter.passive, toggle: (k: string) => ({ passive: toggleIn(filter.passive, k) }) }] : []),
      ];

  // 難易度 / 運氣 / 標籤 (lib/axis/odds.ts): 這份清單都還沒算過 = 整排不畫
  type Fixed = { label: string; options: { key: string; label: string; n: number; on: boolean; off: Partial<AxesFilter> }[] };
  const fixed: Fixed[] = [
    { label: "難易度", options: EASES.map((k) => ({ key: `op ${k}`, label: EASE_LABELS[k], n: facets.op[k], on: filter.op.includes(k), off: { op: toggleIn(filter.op, k) } })) },
    { label: "運氣", options: ODDS_BANDS.map((k) => ({ key: `odds ${k}`, label: ODDS_BAND_LABELS[k], n: facets.odds[k], on: filter.odds.includes(k), off: { odds: toggleIn(filter.odds, k) } })) },
    { label: "標籤", options: AXIS_TAGS.map((k) => ({ key: `tag ${k}`, label: TAG_LABELS[k], n: facets.tag[k], on: filter.tag.includes(k), off: { tag: toggleIn(filter.tag, k) } })) },
  ];

  // 收著時: 面板裡選了什麼 (點了 = 拿掉)
  const active: { key: string; label: string; off: Partial<AxesFilter> }[] = [
    ...(filter.from || filter.to ? [{ key: "date", label: rangeText(filter), off: { from: null, to: null } }] : []),
    ...(narrow ? filter.type.map((k) => ({ key: `type ${k}`, label: TYPE_LABELS[k], off: { type: toggleIn(filter.type, k) } })) : []),
    ...fixed.flatMap((r) => r.options.filter((o) => o.on).map((o) => ({ ...o, label: r.label === "運氣" ? `${r.label} ${o.label}` : o.label }))),
    ...filter.weak.map((k) => ({ key: `weak ${k}`, label: `弱點 ${TYPE_LABELS[k]}`, off: { weak: toggleIn(filter.weak, k) } })),
    ...filter.dmg.map((k) => ({ key: k, label: DAMAGE_CLASS_LABELS[k], off: { dmg: toggleIn(filter.dmg, k) } })),
    ...(filter.own ? [{ key: "own", label: "僅顯示已持有", off: { own: false } }] : []),
    ...filter.pairs.map((id) => ({ key: id, label: nameOf(id), off: { pairs: toggleIn(filter.pairs, id) } })),
    ...rows.flatMap((r) => r.picked.map((k) => ({ key: `${r.label} ${k}`, label: r.options.find((o) => o.key === k)?.label ?? String(k), off: r.toggle(k as never) }))),
  ];

  const fixedRows = fixed.map((r) => {
        const shown = r.options.filter((o) => o.n > 0 || o.on);
        return shown.length > 0 ? (
          <FacetGroup key={r.label} label={r.label}>
            {shown.map((o) => (
              <Chip key={o.key} active={o.on} onClick={() => set(o.off)}>
                {o.label}
                <N n={o.n} />
              </Chip>
            ))}
          </FacetGroup>
        ) : null;
      });

  const dmgRow = (filter.dmg.length > 0 || DAMAGE_CLASSES.some((k) => facets.dmg[k] > 0)) && (
        <FacetGroup label="傷害">
          {DAMAGE_CLASSES.filter((k) => facets.dmg[k] > 0 || filter.dmg.includes(k)).map((k) => (
            <Chip key={k} active={filter.dmg.includes(k)} onClick={() => set({ dmg: toggleIn(filter.dmg, k) })}>
              <DamageClassIcon cls={k} className="[&>img]:size-4" />
              {DAMAGE_CLASS_LABELS[k]}
              <N n={facets.dmg[k]} />
            </Chip>
          ))}
        </FacetGroup>
      );

  const weakRow = (filter.weak.length > 0 || facets.weak.some((w) => w.n > 0)) && (
        <FacetGroup label="弱點">
          {facets.weak.filter((w) => w.n > 0 || filter.weak.includes(w.key)).map((w) => (
            <Chip key={w.key} active={filter.weak.includes(w.key)} onClick={() => set({ weak: toggleIn(filter.weak, w.key) })}>
              <TypeIcon type={w.key} className="size-4" />
              {TYPE_LABELS[w.key]}
              <N n={w.n} />
            </Chip>
          ))}
        </FacetGroup>
      );

  const dateRow = (
    <FacetGroup label="日期">
      <div className="flex w-full items-center gap-2 sm:w-auto">
        <Input type="date" aria-label="開始日期" value={filter.from ?? ""} max={filter.to ?? undefined} onChange={(e) => set({ from: e.target.value || null })} className="min-w-0 flex-1 sm:w-[9.5rem] sm:flex-none" />
        <span className="text-muted-foreground">–</span>
        <Input type="date" aria-label="結束日期" value={filter.to ?? ""} min={filter.from ?? undefined} onChange={(e) => set({ to: e.target.value || null })} className="min-w-0 flex-1 sm:w-[9.5rem] sm:flex-none" />
      </div>
    </FacetGroup>
  );

  // 選得到的 = 還排得進現在這份清單的 (選了一對之後只剩跟牠同隊過的; 打開開關 = 只剩我有的)
  const togglePair = (id: string) => {
    const pairs = toggleIn(filter.pairs, id);
    set({ pairs });
    if (pairs.length >= MAX_FILTER_PAIRS) setPicking(false);
  };
  const pairsRow = (
    <FacetGroup label="拍組">
      <Chip active={picking} onClick={() => setPicking(!picking)} title="指定拍組">
        <Plus className="size-4" />
        拍組
      </Chip>
      {filter.pairs.map((id) => {
        const rec = byId.get(id);
        return (
          <Chip key={id} active onClick={() => togglePair(id)} title={`移除 ${nameOf(id)}`}>
            {rec && <TypeIcon type={rec.type as SyncPairType} className="size-5" />}
            <span className="max-w-40 truncate">{nameOf(id)}</span>
            <X className="size-3.5 opacity-60" />
          </Chip>
        );
      })}
      {facets.own != null && (
        <button type="button" role="switch" aria-checked={filter.own} onClick={() => set({ own: !filter.own })} className="flex min-h-8 items-center gap-2 px-1 text-sm pointer-coarse:min-h-11 max-sm:w-full">
          <span className={cn("flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors", filter.own ? "bg-primary" : "bg-muted-foreground/30")}>
            <span className={cn("size-4 rounded-full bg-background shadow-sm transition-transform duration-250", filter.own && "translate-x-4")} />
          </span>
          僅顯示已持有的拍組
          <N n={facets.own} />
        </button>
      )}
      {picking && (
        <PairSearchPanel
          className="w-full bg-muted/30"
          catalog={facets.pairs.flatMap((p) => byId.get(p.pairId) ?? [])}
          chosen={new Set(filter.pairs)}
          full={filter.pairs.length >= MAX_FILTER_PAIRS}
          countLabel={`已選 ${filter.pairs.length}/${MAX_FILTER_PAIRS}`}
          onToggle={togglePair}
          onClose={() => setPicking(false)}
          autoFocus={!narrow}
        />
      )}
    </FacetGroup>
  );

  const modeRow = (r: Row) => (
        <FacetGroup key={r.label} label={r.label}>
          {r.options
            .filter((o) => o.n > 0 || r.picked.includes(o.key))
            .map((o) => (
              <Chip key={o.key} active={r.picked.includes(o.key)} onClick={() => set(r.toggle(o.key as never))}>
                {"types" in o && (o.types as SyncPairType[] | undefined)?.map((t) => <TypeIcon key={t} type={t} className="size-4" />)}
                {o.label}
                <N n={o.n} />
              </Chip>
            ))}
        </FacetGroup>
      );

  // 「更多」裡選了幾個 (選了 = 一律攤開)
  const more = fixed.reduce((n, r) => n + r.options.filter((o) => o.on).length, 0) + filter.weak.length + filter.tix.length;
  const moreShown = moreOpen || more > 0;
  const fields = (
    <>
      {dateRow}
      {pairsRow}
      {narrow && (
        <FacetGroup label="屬性">
          {ALL_TYPES.filter((t) => (facets.types.get(t) ?? 0) > 0 || filter.type.includes(t)).map((t) => (
            <Chip key={t} active={filter.type.includes(t)} title={TYPE_LABELS[t]} onClick={() => set({ type: toggleIn(filter.type, t) })}>
              <TypeIcon type={t} className="size-5" />
              <N n={facets.types.get(t) ?? 0} />
            </Chip>
          ))}
        </FacetGroup>
      )}
      {dmgRow}
      {rows.filter((r) => r.label !== "券").map(modeRow)}
      <button
        type="button"
        aria-expanded={moreShown}
        disabled={more > 0}
        onClick={() => setMoreOpen(!moreOpen)}
        className="flex h-11 w-full items-center justify-between border-t border-(--ax-line) text-sm font-medium sm:h-9 sm:justify-start sm:gap-1"
      >
        更多
        <ChevronDown className={cn("size-4 transition-transform duration-200 ease-(--ax-ease)", moreShown && "rotate-180")} />
      </button>
      {moreShown && (
        <>
          {rows.filter((r) => r.label === "券").map(modeRow)}
          {fixedRows}
          {weakRow}
        </>
      )}
    </>
  );

  return (
    <div className="mb-1 space-y-2 sm:mb-2">
      <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:gap-5">
        <div role="radiogroup" aria-label="種類" className={cn(segTrack, "sm:self-start xl:w-[25rem] xl:shrink-0 xl:self-auto")}>
          {modes.map((m) => {
            const on = filter.mode === m;
            return (
              <button
                key={m ?? "all"}
                type="button"
                role="radio"
                aria-checked={on}
                // 期別 / 第幾關 / 輪 / 券跟著種類走: 換種類就清掉
                onClick={() => set({ mode: m, period: [], stage: [], round: [], tix: [], passive: [] })}
                // 手機照字的長短分寬度, 不寫份數 (12/29 簡化)
                className={cn(segItem(on), "whitespace-nowrap max-sm:flex-auto max-sm:px-1 max-[340px]:text-xs sm:flex-none sm:px-3 xl:flex-auto xl:px-1")}
              >
                {m ? MODE_LABEL[m] : "全部"}
                <span className={cn("text-[11px] tabular-nums max-sm:hidden", on ? "opacity-70" : "text-(--ax-sub)")}>{facets.modes[m ?? "all"]}</span>
              </button>
            );
          })}
          <Glide className={segGlide} />
        </div>
        <div className="flex min-w-0 items-center gap-2 max-sm:hidden xl:flex-1" role="group" aria-label="屬性">
          <span className="shrink-0 text-xs font-medium text-muted-foreground">屬性</span>
          <TypeCountRow
            value={filter.type}
            onChange={(t) => set({ type: t === "all" ? [] : toggleIn(filter.type, t) })}
            counts={facets.types}
            unit="份"
            className="min-w-0 flex-1"
          />
        </div>
      </div>

      {!panel && active.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {active.map((a) => (
            <Chip key={a.key} active title={`移除 ${a.label}`} onClick={() => set(a.off)}>
              <span className="truncate">{a.label}</span>
              <X className="size-3.5 shrink-0" />
            </Chip>
          ))}
        </div>
      )}

      {/* 手機 = 底部抽屜 (攤在頁面上會佔滿一個螢幕, 看不到清單) */}
      {narrow ? (
        <AxisDialog
          open={panel}
          onOpenChange={onPanel}
          title="篩選"
          quietFocus
          foot={
            <div className="flex gap-2">
              <button type="button" disabled={!hasAxesFilter(filter)} onClick={() => onChange(cleared(filter))} className="h-11 rounded-full bg-(--ax-fill-2) px-5 text-sm disabled:opacity-35">清除</button>
              <button type="button" onClick={() => onPanel(false)} className="h-11 flex-1 rounded-full bg-foreground text-sm font-medium text-background">
                顯示 {total} 份
              </button>
            </div>
          }
        >
          <div className="space-y-4">{fields}</div>
        </AxisDialog>
      ) : (
        // 上面那一列的間距 (space-y-2) 收著時由 -mt-2 抵掉, 收合到底才不會再跳一下
        <Collapse open={panel} className="-mt-2">
          <div className={cn("mt-2", FILTER_PANEL)}>{fields}</div>
        </Collapse>
      )}
    </div>
  );
}

const N = ({ n }: { n: number }) => <span className="text-[11px] tabular-nums opacity-70">{n}</span>;
