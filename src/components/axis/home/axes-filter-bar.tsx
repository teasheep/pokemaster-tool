"use client";

// 排軸工具首頁的篩選列 —— 純邏輯在 filter.ts
//   2026-12-27 使用者:「這一塊的UI再重構一下 有人說很難找 跟其他地方的篩選邏輯也有差 整體不好看」→ 跟拍組頁 (pair-filter-bar.tsx) 同一套:
//     順序 = 搜尋 → 排序下拉 → 篩選 (數字) → 清除, 面板裡一排左邊是名稱、右邊是 chip; 同一排可以選好幾個 = 或, 不同排 = 且。零件直接用那邊的, 不要在這裡再刻一份
//   1. AxesToolbar = 那一列 (axes-home.tsx 放進黏住的那一條)
//   2. AxesFilterRows = 種類分段 + 弱點屬性 (常駐, 一按就篩; 0 份的淡掉) → 收著時選了的 chip → 面板 (網址 fp=1; 手機 = 底部抽屜)
//      弱點屬性以前收在面板裡, 要多按一次 (「很難找」)
//   3. 拍組那一排 = 這幾份軸裡有誰 (卡面 + 幾份), 隊伍裡「都要有」, 最多三對; 跟種類有關的 (次數 / 關卡 / 輪 / 券) 選了種類才畫
//   5. 手機 (2026-12-29 使用者:「手機板是不是有很多東西可以簡化一下啊 我操作起來還是覺得太複雜 主要是在前面的選單那些」): 頁面上只留 搜尋 + 篩選 / 種類,
//      排序與屬性收進抽屜; 抽屜先攤常用的 (排序 / 屬性 / 傷害 / 次數・館主・輪・被動 / 拍組), 券・操作・運氣・標籤・弱點收在「更多」
//   4. 每個選項後面的數字 = 其他排不變、只選它剩幾份; 0 份的不列
import { useEffect, useRef, useState } from "react";
import { ChevronDown, X } from "lucide-react";

import { Collapse, Glide } from "@/components/motion";
import { Chip, FacetGroup, FILTER_PANEL, FilterClear, FilterSearch, FilterSort, FilterToggle, toggleIn } from "@/components/pair-filter-bar";
import { DAMAGE_CLASS_LABELS, DAMAGE_CLASSES } from "@/lib/axis/damage-split";
import { AXIS_TAGS, ODDS_BAND_LABELS, ODDS_BANDS, OP_LABELS, OP_TAGS, TAG_LABELS } from "@/lib/axis/odds";
import { pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";

import { TypeIcon } from "@/components/sync-pair-badges";
import { ALL_TYPES, TYPE_LABELS } from "@/data/sync-pairs";
import type { SyncPairType } from "@/lib/supabase/types";

import { AxisDialog } from "../dialog";
import { PairFace, useMedia } from "../face";
import { scrollPressedIntoView, TypeCountRow } from "../filters";
import { segGlide, segItem, segTrack } from "../ui";
import { DamageClassIcon } from "./damage-class-icon";
import { AXES_SORTS, EMPTY_AXES_FILTER, hasAxesFilter, MAX_FILTER_PAIRS, panelCount, sortLabel, type AxesFacets, type AxesFilter } from "./filter";
import { MODE_LABEL, PICK_MODES, type PickMode } from "./stage-text";

type FilterProps = { filter: AxesFilter; onChange: (f: AxesFilter) => void };
type PanelProps = { panel: boolean; onPanel: (open: boolean) => void };

/** 清除不動排序 */
const cleared = (f: AxesFilter): AxesFilter => ({ ...EMPTY_AXES_FILTER, sort: f.sort });

const Sort = ({ filter, onChange }: FilterProps) => (
  <FilterSort value={filter.sort} onChange={(sort) => onChange({ ...filter, sort })} options={AXES_SORTS.map((k) => [k, sortLabel(k, filter)] as const)} />
);

/** 手機 = 抽屜 */
const NARROW = "(max-width: 639.98px)";

export function AxesToolbar({ filter, onChange, panel, onPanel }: FilterProps & PanelProps) {
  const narrow = useMedia(NARROW);
  return (
    <>
      <FilterSearch value={filter.q} onChange={(q) => onChange({ ...filter, q })} placeholder="拍組、標題、作者、影片連結" className="sm:w-72" />
      <div className="max-sm:hidden">
        <Sort filter={filter} onChange={onChange} />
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
    /** 拍組那一排的卡面 (首頁那一份圖鑑子集) */
    byId: ReadonlyMap<string, ClientPairRecord>;
  }) {
  const set = (patch: Partial<AxesFilter>) => onChange({ ...filter, ...patch });
  const modes: (PickMode | null)[] = [null, ...PICK_MODES];
  const narrow = useMedia(NARROW);
  const [moreOpen, setMoreOpen] = useState(false);
  const nameOf = (id: string) => {
    const rec = byId.get(id);
    return rec ? pairName(rec) : id;
  };
  const full = filter.pairs.length >= MAX_FILTER_PAIRS;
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

  // 操作 / 運氣 / 標籤 (lib/axis/odds.ts): 這份清單都還沒算過 = 整排不畫
  type Fixed = { label: string; options: { key: string; label: string; n: number; on: boolean; off: Partial<AxesFilter> }[] };
  const fixed: Fixed[] = [
    { label: "操作", options: OP_TAGS.map((k) => ({ key: `op ${k}`, label: OP_LABELS[k], n: facets.op[k], on: filter.op.includes(k), off: { op: toggleIn(filter.op, k) } })) },
    { label: "運氣", options: ODDS_BANDS.map((k) => ({ key: `odds ${k}`, label: ODDS_BAND_LABELS[k], n: facets.odds[k], on: filter.odds.includes(k), off: { odds: toggleIn(filter.odds, k) } })) },
    { label: "標籤", options: AXIS_TAGS.map((k) => ({ key: `tag ${k}`, label: TAG_LABELS[k], n: facets.tag[k], on: filter.tag.includes(k), off: { tag: toggleIn(filter.tag, k) } })) },
  ];

  // 收著時: 面板裡選了什麼 (點了 = 拿掉)
  const active: { key: string; label: string; off: Partial<AxesFilter> }[] = [
    ...(narrow && filter.sort !== EMPTY_AXES_FILTER.sort ? [{ key: "sort", label: sortLabel(filter.sort, filter), off: { sort: EMPTY_AXES_FILTER.sort } }] : []),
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

  const pairsRow = (facets.pairs.length > 0 || facets.own != null) && (
        <FacetGroup label="拍組">
          {facets.own != null && (
            <Chip active={filter.own} onClick={() => set({ own: !filter.own })}>
              僅顯示已持有
              <N n={facets.own} />
            </Chip>
          )}
          <PairRow active={filter.pairs.join(",")}>
            {facets.pairs.map((p) => {
              const on = filter.pairs.includes(p.pairId);
              return (
                <button
                  key={p.pairId}
                  type="button"
                  aria-pressed={on}
                  aria-label={nameOf(p.pairId)}
                  title={`${nameOf(p.pairId)} · ${p.n} 份`}
                  onClick={() => set({ pairs: toggleIn(filter.pairs, p.pairId) })}
                  disabled={!on && full}
                  className={cn(
                    "flex shrink-0 flex-col items-center gap-0.5 rounded-xl border p-1 transition-[background-color,border-color,opacity] duration-150 disabled:opacity-35",
                    on ? "border-primary bg-accent shadow-sm" : "border-transparent hover:bg-accent",
                  )}
                >
                  <PairFace rec={byId.get(p.pairId)} className="size-10 pointer-coarse:size-12" />
                  <span className={cn("text-[11px] leading-none tabular-nums", on ? "font-medium" : "text-muted-foreground")}>{p.n}</span>
                </button>
              );
            })}
          </PairRow>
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

  // 手機「更多」裡選了幾個 (選了 = 一律攤開)
  const more = fixed.reduce((n, r) => n + r.options.filter((o) => o.on).length, 0) + filter.weak.length + filter.tix.length;
  const moreShown = moreOpen || more > 0;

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
          foot={
            <div className="flex gap-2">
              <button type="button" disabled={!hasAxesFilter(filter)} onClick={() => onChange(cleared(filter))} className="h-11 rounded-full bg-(--ax-fill-2) px-5 text-sm disabled:opacity-35">清除</button>
              <button type="button" onClick={() => onPanel(false)} className="h-11 flex-1 rounded-full bg-foreground text-sm font-medium text-background">
                顯示 {total} 份
              </button>
            </div>
          }
        >
          <div className="space-y-4">
            <FacetGroup label="排序">
              {AXES_SORTS.map((k) => (
                <Chip key={k} active={filter.sort === k} onClick={() => set({ sort: k })}>{sortLabel(k, filter)}</Chip>
              ))}
            </FacetGroup>
            <FacetGroup label="屬性">
              {ALL_TYPES.filter((t) => (facets.types.get(t) ?? 0) > 0 || filter.type.includes(t)).map((t) => (
                <Chip key={t} active={filter.type.includes(t)} title={TYPE_LABELS[t]} onClick={() => set({ type: toggleIn(filter.type, t) })}>
                  <TypeIcon type={t} className="size-5" />
                  <N n={facets.types.get(t) ?? 0} />
                </Chip>
              ))}
            </FacetGroup>
            {dmgRow}
            {rows.filter((r) => r.label !== "券").map(modeRow)}
            {pairsRow}
            <button type="button" aria-expanded={moreShown} disabled={more > 0} onClick={() => setMoreOpen(!moreOpen)} className="flex h-11 w-full items-center justify-between border-t border-(--ax-line) text-sm font-medium">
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
          </div>
        </AxisDialog>
      ) : (
        // 上面那一列的間距 (space-y-2) 收著時由 -mt-2 抵掉, 收合到底才不會再跳一下
        <Collapse open={panel} className="-mt-2">
          <div className={cn("mt-2", FILTER_PANEL)}>
            {fixedRows}
            {dmgRow}
            {weakRow}
            {pairsRow}
            {rows.map(modeRow)}
          </div>
        </Collapse>
      )}
    </div>
  );
}

const N = ({ n }: { n: number }) => <span className="text-[11px] tabular-nums opacity-70">{n}</span>;

/** 一排卡面: 橫捲 (換行的話四十對會長好幾排); 選好的那一對一律捲進畫面 */
function PairRow({ active, children }: { active: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => scrollPressedIntoView(ref.current), [active]);
  return (
    <div ref={ref} className="scroll-fade-x relative flex w-full min-w-0 items-end gap-1 overflow-x-auto py-0.5">
      {children}
    </div>
  );
}
