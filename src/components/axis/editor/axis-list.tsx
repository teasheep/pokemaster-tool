"use client";

// 排軸頁: 出招列表 (2026-12-10 使用者:「是不是沒有一定需要時間軸 因為只要套用就好」)
//   一列一招, 照時間排: 我方的招 + 敵方的出手 (插在中間, 跟遊戲裡看到的順序一樣)
//   每一招底下列出「這一招吃到的效果」(領域 / 天氣 / 鬥陣 / 對手的異常…): 點一下 = 這一招不套用
//   差一點點沒吃到的 (效果在這一招前後 3 秒內才開始 / 才結束) 寫「差 X 秒」: 點一下 = 套用 —— 這就是「時間上其實來得及」的微調
//   規則都在 lib/axis/spans.ts (動一招 = 那個效果整條釘下來, 沒動的照引擎); 點一列 = 選它 (新的一招接在它後面) + 展開細節
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, RotateCcw, Trash2 } from "lucide-react";

import { cardImageUrl } from "@/components/sync-pair-card";
import type { AxisDoc } from "@/lib/axis/doc";
import type { CancelRow, Cmd, EffectWindow, EnemyEdit, EnemyRow, EnginePair, EngineResult, EngineStageInfo, FoeRow, Row, Span } from "@/lib/axis/engine-types";
import { colId, columnsOf, covers, effectiveSpans, isPinned, moveCmd, paint, patchCmd, removeCmd, resetEffect, type SpanCol } from "@/lib/axis/spans";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";
import { ACTOR_BAR, LANE_FILL, clock, wan } from "./format";

/** 引擎的敵人順序 */
const FOE_POS = ["中", "右", "左"];
/** 差幾毫秒以內算「差一點點」 */
const NEAR_MS = 3000;

type Props = {
  doc: AxisDoc;
  pairs: EnginePair[];
  result: EngineResult | null;
  info: EngineStageInfo | null;
  stale: boolean;
  catalogById: Map<string, ClientPairRecord>;
  editable: boolean;
  sel: number | null;
  onSel: (i: number | null) => void;
  onDoc: (f: (d: AxisDoc) => AxisDoc) => void;
  /** 剛加進來的那一招 (滑進來 + 捲過去) */
  flash: { i: number; n: number } | null;
};

type Item =
  | { kind: "me"; i: number; t: number | null }
  | { kind: "foe"; key: string; t: number; foe: number; name: string; sync: boolean; enemy: EnemyRow | null; skipped: string | null }
  | { kind: "cancel"; key: string; t: number; c: CancelRow };

export function AxisList({ doc, pairs, result, info, stale, catalogById, editable, sel, onSel, onDoc, flash }: Props) {
  const engineSpans = useMemo(() => result?.spans ?? [], [result]);
  const eff = useMemo(() => effectiveSpans(doc.spans, engineSpans), [doc.spans, engineSpans]);
  // 效果一旦出現過就留著 (整條關掉之後才點得回來)
  const [known, setKnown] = useState<SpanCol[]>([]);
  const cols = useMemo(() => columnsOf(engineSpans, doc.spans, known), [engineSpans, doc.spans, known]);
  const edit = (f: (d: AxisDoc) => AxisDoc) => {
    setKnown(cols);
    onDoc(f);
  };
  const windowsOf = useMemo(() => {
    const m = new Map<string, EffectWindow[]>();
    for (const w of result?.windows ?? []) {
      const id = colId(w.key, w.value, w.ex);
      m.set(id, [...(m.get(id) ?? []), w]);
    }
    return m;
  }, [result]);
  const limit = result?.limit ?? 180_000;
  const rowsByI = useMemo(() => new Map((result?.rows ?? []).map((r) => [r.i, r])), [result]);
  const n = doc.script.length;

  // 我方 + 敵方照時間排 (我方的順序不動; 敵方插在「時間比它早的那一招」前面)
  const items = useMemo<Item[]>(() => {
    const foes: Exclude<Item, { kind: "me" }>[] = [];
    if (result?.enemyRows?.length) {
      for (const e of result.enemyRows) foes.push({ kind: "foe", key: `e${e.foe}:${e.n}`, t: e.t, foe: e.foe, name: e.name, sync: !!e.sync, enemy: e.avail ? e : null, skipped: e.skipped ?? null });
    } else {
      (result?.foes ?? []).forEach((f: FoeRow, k) => foes.push({ kind: "foe", key: `f${k}`, t: f.t, foe: f.foe, name: f.move, sync: f.sync, enemy: null, skipped: null }));
      (result?.cancels ?? []).forEach((c, k) => foes.push({ kind: "cancel", key: `c${k}`, t: c.t, c }));
    }
    foes.sort((a, b) => a.t - b.t);
    const out: Item[] = [];
    let f = 0;
    let last = -Infinity;
    for (let i = 0; i < n; i++) {
      const r = rowsByI.get(i);
      const t = r?.t ?? null;
      if (t != null) last = Math.max(last, t);
      while (f < foes.length && foes[f].t < (t ?? last)) out.push(foes[f++]);
      out.push({ kind: "me", i, t });
    }
    while (f < foes.length) out.push(foes[f++]);
    return out;
  }, [result, rowsByI, n]);

  // 剛加進來的那一招: 捲過去 (只捲出招列表自己, 不動整頁)
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (!flash) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-row="${flash.i}"]`);
    if (!el) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
  }, [flash]);

  const foeNames = info?.gym?.foes?.map((f) => f.pokemon) ?? [];
  const nFoes = info?.nFoes ?? Math.max(1, ...(result?.foes ?? []).map((f) => f.foe + 1));
  const offKeys = [...new Set(doc.spans.filter((s) => s.value === false).map((s) => s.effect))].filter((k) => !cols.some((c) => c.effect === k));

  return (
    <ol ref={listRef} className="relative space-y-1 pb-2" aria-label="出招">
      {items.map((it) => {
        if (it.kind === "foe")
          return (
            <FoeLine
              key={it.key}
              it={it}
              limit={limit}
              label={nFoes > 1 ? FOE_POS[it.foe] ?? String(it.foe) : null}
              foeName={foeNames[it.foe] ?? ""}
              names={info?.foeMoves?.[it.foe]?.moves ?? []}
              edits={doc.enemyEdit ?? []}
              editable={editable && !doc.enemy?.length}
              onEdit={(e) => onDoc((d) => setEnemyEdit(d, e))}
            />
          );
        if (it.kind === "cancel")
          return (
            <li key={it.key} className="flex items-center gap-2 pl-1 text-xs text-muted-foreground">
              <span className="w-14 shrink-0 text-right tabular-nums">{clock(limit, it.t)}</span>
              <span className="rounded bg-muted px-1.5 py-0.5">{nFoes > 1 ? `${it.c.pos} ` : "對手 "}{it.c.why}</span>
            </li>
          );
        const i = it.i;
        const cmd = doc.script[i];
        const r = rowsByI.get(i) ?? null;
        const open = sel === i;
        return (
          <li key={`m${i}`} data-row={i} className={cn(flash?.i === i && "animate-rise-in")} style={flash?.i === i ? { animationDuration: "0.35s" } : undefined}>
            <MoveLine
              i={i}
              cmd={cmd}
              r={r}
              pair={pairs[cmd.actor]}
              rec={catalogById.get(doc.team[cmd.actor]?.id ?? "")}
              limit={limit}
              stale={stale}
              open={open}
              onClick={() => onSel(open ? null : i)}
            >
              <EffectChips
                i={i}
                hit={r?.hitAt ?? r?.t ?? null}
                cols={cols}
                eff={eff}
                engineSpans={engineSpans}
                userSpans={doc.spans}
                windowsOf={windowsOf}
                limit={limit}
                editable={editable}
                onPaint={(c, on) => edit((d) => ({ ...d, spans: paint(d.spans, engineSpans, c, i, i, on, d.script.length) }))}
              />
            </MoveLine>
            {open && (
              <RowDetail
                i={i}
                n={n}
                cmd={cmd}
                r={r}
                pair={pairs[cmd.actor]}
                team={doc.team.map((p, k) => pairs[k]?.name ?? catalogById.get(p.id)?.trainerNameZh ?? `第 ${k + 1} 對`)}
                nFoes={nFoes}
                limit={limit}
                editable={editable}
                offKeys={offKeys}
                userSpans={doc.spans}
                onDoc={edit}
                onSel={onSel}
              />
            )}
            {/* 選了這一招 = 新的一招接在它後面 */}
            {open && editable && (
              <div className="mx-2 my-1 flex items-center gap-2 text-[11px] text-primary" aria-hidden>
                <span className="h-px flex-1 bg-primary/60" />
                新的一招接在這裡
                <span className="h-px flex-1 bg-primary/60" />
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** 改一次敵方出手 (null 那幾個欄位 = 回到照 AI) */
function setEnemyEdit(d: AxisDoc, e: EnemyEdit | { foe: number; n: number; clear: true }): AxisDoc {
  const rest = (d.enemyEdit ?? []).filter((x) => !(x.foe === e.foe && x.n === e.n));
  const next = "clear" in e ? rest : [...rest, e].sort((a, b) => a.foe - b.foe || a.n - b.n);
  const out: AxisDoc = { ...d, enemyEdit: next };
  if (!next.length) delete out.enemyEdit;
  return out;
}

/** 我方的一招: 遊戲時間 (大字) / 頭像 / 招式 / 傷害; children = 這一招吃到的效果 */
function MoveLine({
  i, cmd, r, pair, rec, limit, stale, open, onClick, children,
}: {
  i: number; cmd: Cmd; r: Row | null; pair: EnginePair | undefined; rec: ClientPairRecord | undefined;
  limit: number; stale: boolean; open: boolean; onClick: () => void; children: React.ReactNode;
}) {
  const move = cmd.sync ? null : pair?.moves.find((m) => m.moveId === cmd.moveId);
  const name = cmd.sync ? pair?.sync.name || "拍招" : move?.name ?? `招式 ${cmd.moveId ?? "?"}`;
  const flags = [
    cmd.crit === true && "要害",
    cmd.crit === false && "不要害",
    cmd.passiveProcs && "機率發生",
    cmd.paraSkip && "麻痺",
    cmd.waitFoe && "等對面出招",
    cmd.waitUntil != null && `等到 ${clock(limit, cmd.waitUntil * 1000)}`,
    cmd.target != null && `打${FOE_POS[cmd.target] ?? cmd.target}`,
  ].filter(Boolean) as string[];
  const t = r?.t ?? null;
  const bad = r?.skip ?? (r?.miss ? "沒打中" : r?.late ? "超時" : null);
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onClick())}
      aria-expanded={open}
      className={cn(
        "relative cursor-pointer overflow-hidden rounded-xl border bg-card py-1.5 pl-3 pr-2 transition-colors",
        cmd.sync && "border-amber-400/60 bg-amber-400/[0.07]",
        open ? "ring-2 ring-primary" : "hover:bg-accent/40",
        r?.skip && "opacity-60",
      )}
    >
      <span className={cn("absolute inset-y-0 left-0 w-1", ACTOR_BAR[cmd.actor] ?? "bg-muted")} />
      <div className="flex items-center gap-2">
        <span className="w-12 shrink-0 text-right">
          <span className="block text-[15px] font-semibold tabular-nums leading-tight">{clock(limit, t)}</span>
          <span className="block text-[10px] tabular-nums text-muted-foreground">#{i + 1}</span>
        </span>
        {rec ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cardImageUrl(rec)} alt="" className="size-9 shrink-0 rounded-lg object-cover object-top" loading="lazy" draggable={false} />
        ) : (
          <span className="size-9 shrink-0 rounded-lg bg-muted" />
        )}
        <span className="min-w-0 flex-1">
          <span className={cn("flex items-center gap-1 text-sm leading-snug", cmd.sync && "font-semibold", r?.skip && "line-through")}>
            {cmd.sync && (
              <svg viewBox="0 0 100 90" className="size-3.5 shrink-0" aria-label="拍招">
                <polygon points="26,3 74,3 97,45 74,87 26,87 3,45" className="fill-amber-400 stroke-amber-600" strokeWidth="6" />
              </svg>
            )}
            <span className="line-clamp-2 break-all" title={name}>{name}</span>
          </span>
          {(bad || r?.defer || flags.length > 0) && (
            <span className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] leading-tight">
              {bad && <span className="text-destructive dark:text-red-400">{bad}</span>}
              {r?.defer && <span className="text-amber-700 dark:text-amber-400">{r.defer}</span>}
              {flags.map((f) => (
                <span key={f} className="rounded bg-primary/10 px-1 text-amber-800 dark:text-amber-300">{f}</span>
              ))}
            </span>
          )}
        </span>
        <span className={cn("shrink-0 text-right tabular-nums transition-opacity", stale && "opacity-40")}>
          {r && r.dmg > 0 ? (
            <>
              <span className="block text-sm font-semibold">{wan(r.dmg)}</span>
              {r.lo != null && r.hi != null && r.hi !== r.lo && <span className="block text-[10px] text-muted-foreground">{wan(r.lo)}–{wan(r.hi)}</span>}
            </>
          ) : null}
        </span>
      </div>
      {children}
    </div>
  );
}

/** 這一招吃到的效果 (點 = 不套用) + 差一點點沒吃到的 (點 = 套用) */
function EffectChips({
  i, hit, cols, eff, engineSpans, userSpans, windowsOf, limit, editable, onPaint,
}: {
  i: number; hit: number | null; cols: SpanCol[]; eff: Span[]; engineSpans: Span[]; userSpans: Span[]; windowsOf: Map<string, EffectWindow[]>;
  limit: number; editable: boolean; onPaint: (c: SpanCol, on: boolean) => void;
}) {
  const chips: { c: SpanCol; state: "on" | "manual" | "off" | "near"; note?: string; title?: string }[] = [];
  const onEffects = new Set(cols.filter((c) => covers(eff, c, i)).map((c) => c.effect));
  for (const c of cols) {
    const on = covers(eff, c, i);
    // 「本來會不會吃到」: 沒動過的效果照引擎的 spans; 動過的 (整條釘下來了) 引擎回的 spans 已經是使用者的 → 改看引擎算的時間區間
    const engOn = isPinned(userSpans, c.effect) ? hit != null && (windowsOf.get(c.id) ?? []).some((w) => w.from <= hit && hit <= w.to) : covers(engineSpans, c, i);
    if (on) chips.push({ c, state: engOn ? "on" : "manual", title: engOn ? "點一下: 這一招不套用" : "你手動套用的 —— 點一下: 不套用" });
    else if (engOn) chips.push({ c, state: "off", title: "你關掉的 —— 點一下: 套用" });
    else if (hit != null && !onEffects.has(c.effect)) {
      const near = nearMiss(windowsOf.get(c.id), hit);
      if (near) chips.push({ c, state: "near", note: `差 ${(near.gap / 1000).toFixed(1)} 秒`, title: `${near.text(limit)}\n點一下: 這一招套用 (時間其實來得及)` });
    }
  }
  if (!chips.length) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-1 pl-14" onClick={(e) => e.stopPropagation()}>
      {chips.map(({ c, state, note, title }) => (
        <button
          key={c.id}
          type="button"
          disabled={!editable}
          title={editable ? title : undefined}
          onClick={() => onPaint(c, state === "off" || state === "near")}
          className={cn(
            // 觸控: 看起來 24px, 點得到的範圍上下各多 4px (一列四五顆, 撐成 44px 會把整張表撐成兩倍高)
            "relative inline-flex h-6 items-center gap-1 rounded-full border px-1.5 text-[11px] leading-none transition-colors after:absolute after:inset-x-0 after:-inset-y-1 after:content-['']",
            state === "on" && "border-transparent bg-muted text-foreground",
            state === "manual" && "border-primary/50 bg-primary/10 text-foreground",
            state === "off" && "border-dashed text-muted-foreground line-through decoration-muted-foreground/60",
            state === "near" && "border-dashed border-amber-500/60 text-amber-800 dark:text-amber-300",
            editable ? "hover:bg-accent active:scale-95" : "cursor-default",
          )}
        >
          <span className={cn("size-1.5 shrink-0 rounded-full", state === "on" || state === "manual" ? LANE_FILL[c.lane] : "bg-muted-foreground/40")} />
          <span className="max-w-[9rem] truncate">{shortLabel(c.label)}</span>
          {/* 不用 text-primary: 淺色模式琥珀字疊琥珀底只有 1.62 的對比 (lamb 12/10 量的) */}
          {state === "manual" && <span className="text-[10px] font-medium text-amber-800 dark:text-amber-300">手動</span>}
          {note && <span className="font-semibold tabular-nums">{note}</span>}
        </button>
      ))}
    </div>
  );
}

/** 「神奧鬥陣（物理）」→「神奧鬥陣 物理」(標籤一列要塞四五顆) */
const shortLabel = (s: string) => s.replace(/[（(]([^）)]+)[）)]/g, " $1").trim();

/** 差一點點: 效果在這一招之後 3 秒內才開始, 或這一招之前 3 秒內才結束 (被別的蓋掉的不算 —— 延長不了) */
function nearMiss(ws: EffectWindow[] | undefined, hit: number): { gap: number; text: (limit: number) => string } | null {
  let best: { gap: number; text: (limit: number) => string } | null = null;
  for (const w of ws ?? []) {
    if (hit < w.from && w.from - hit <= NEAR_MS) {
      const gap = w.from - hit;
      if (!best || gap < best.gap) best = { gap, text: (l) => `${w.name} ${clock(l, w.from)} 才開始, 這一招 ${clock(l, hit)} 就打中了` };
    } else if (hit > w.to && hit - w.to <= NEAR_MS && w.end !== "replaced") {
      const gap = hit - w.to;
      if (!best || gap < best.gap) best = { gap, text: (l) => `${w.name} ${clock(l, w.to)} 就結束了, 這一招 ${clock(l, hit)} 才打中` };
    }
  }
  return best;
}

/** 敵方的一次行動 (淡一點, 縮進去): 自動照 AI 排; 點了可以改 —— 只給「那一刻真的可能」的 (引擎的 avail):
 *  那一關牠會的招 (還有次數的) / 麻痺沒動 (牠那一刻麻痺中) / 畏縮沒動 (前面我方有一招擲過畏縮沒中) / 回到照 AI
 *  2026-12-10 使用者:「要可以編輯對面的招式 … 能編輯的範圍就是關卡有的範圍」「對方每一次都麻痺 或者畏縮到一招都沒有開出來 這種是有可能的」 */
function FoeLine({
  it, limit, label, foeName, names, edits, editable, onEdit,
}: {
  it: Extract<Item, { kind: "foe" }>; limit: number; label: string | null; foeName: string;
  names: { moveId: number; name: string }[]; edits: EnemyEdit[]; editable: boolean;
  onEdit: (e: EnemyEdit | { foe: number; n: number; clear: true }) => void;
}) {
  const [open, setOpen] = useState(false);
  const e = it.enemy;
  const edited = e ? edits.find((x) => x.foe === e.foe && x.n === e.n) : undefined;
  const av = e?.avail;
  const canEdit = editable && !!e && !!av && (av.moves.length > 0 || av.para || av.flinch || !!edited);
  const nameOf = (id: number) => names.find((m) => m.moveId === id)?.name ?? `招式 ${id}`;
  const pick = (x: EnemyEdit | { foe: number; n: number; clear: true }) => {
    onEdit(x);
    setOpen(false);
  };
  const what = it.skipped ? `${it.skipped}沒動` : it.sync ? `拍招・${it.name}` : it.name;
  return (
    <li className="pl-6">
      <button
        type="button"
        disabled={!canEdit}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={canEdit ? open : undefined}
        title={canEdit ? "點一下: 改成這一刻可能的其他行動" : undefined}
        className={cn(
          "flex w-full items-center gap-2 rounded-lg border border-dashed border-rose-500/30 bg-rose-500/[0.04] px-2 py-1 text-left text-xs",
          canEdit ? "hover:bg-rose-500/10" : "cursor-default",
          (edited || e?.edited) && "border-solid border-rose-500/60",
          open && "ring-1 ring-rose-500/50",
        )}
      >
        <span className="w-10 shrink-0 text-right tabular-nums text-muted-foreground">{clock(limit, it.t)}</span>
        <span className="shrink-0 rounded bg-rose-500/15 px-1 text-[10px] font-medium text-rose-700 dark:text-rose-300" title={foeName || undefined}>{label ? `敵${label}` : "敵方"}</span>
        <span className={cn("min-w-0 flex-1 truncate", it.sync && "font-semibold", it.skipped && "text-muted-foreground")}>{what}</span>
        {edited && <span className="shrink-0 text-[10px] text-rose-700 dark:text-rose-300">{e?.edited ? "已改" : "沒生效"}</span>}
      </button>
      {open && e && av && (
        <div className="mt-1 flex flex-wrap gap-1 pl-12">
          {av.moves.map((id) => (
            <Opt key={id} on={e.moveId === id && !e.skipped} onClick={() => pick({ foe: e.foe, n: e.n, moveId: id })}>
              {nameOf(id)}
            </Opt>
          ))}
          {av.para && <Opt on={e.skipped === "麻痺"} onClick={() => pick({ foe: e.foe, n: e.n, skip: "para" })}>麻痺沒動</Opt>}
          {av.flinch && <Opt on={e.skipped === "畏縮"} onClick={() => pick({ foe: e.foe, n: e.n, skip: "flinch" })}>畏縮沒動</Opt>}
          {edited && (
            <button type="button" onClick={() => pick({ foe: e.foe, n: e.n, clear: true })} className="inline-flex items-center gap-1 rounded-full border border-dashed px-2.5 py-1 text-xs text-muted-foreground hover:bg-accent pointer-coarse:min-h-9">
              <RotateCcw className="size-3" />照 AI
            </button>
          )}
        </div>
      )}
    </li>
  );
}

function Opt({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={cn("rounded-full border px-2.5 py-1 text-xs hover:bg-accent pointer-coarse:min-h-9", on && "border-rose-500/60 bg-rose-500/10 font-medium")}>
      {children}
    </button>
  );
}

/** 展開的一招: 往前 / 往後 / 刪 · 要害 / 機率效果 / 麻痺 / 等對面出招 / 打誰 / 等到幾秒 · 傷害怎麼來的 */
function RowDetail({
  i, n, cmd, r, pair, team, nFoes, limit, editable, offKeys, userSpans, onDoc, onSel,
}: {
  i: number; n: number; cmd: Cmd; r: Row | null; pair: EnginePair | undefined; team: string[]; nFoes: number;
  limit: number; editable: boolean; offKeys: string[]; userSpans: Span[];
  onDoc: Props["onDoc"]; onSel: Props["onSel"];
}) {
  const move = cmd.sync ? null : pair?.moves.find((m) => m.moveId === cmd.moveId);
  const patch = (p: Partial<Record<keyof Cmd, unknown>>) => onDoc((d) => patchCmd(d, i, p));
  const single = !cmd.sync && move && !move.ally && Number(move.target) === 2;
  return (
    <div className="mx-1 mt-1 space-y-2.5 rounded-xl border bg-accent/30 px-3 py-2.5 text-sm">
      {editable && (
        <div className="flex flex-wrap items-center gap-1.5">
          <Act label="往前" disabled={i === 0} onClick={() => { onDoc((d) => moveCmd(d, i, i - 1)); onSel(i - 1); }}><ArrowUp className="size-4" /></Act>
          <Act label="往後" disabled={i === n - 1} onClick={() => { onDoc((d) => moveCmd(d, i, i + 1)); onSel(i + 1); }}><ArrowDown className="size-4" /></Act>
          <Act label="刪掉這一招" onClick={() => { onDoc((d) => removeCmd(d, i)); onSel(i > 0 ? i - 1 : null); }}><Trash2 className="size-4" /></Act>
          {move?.desc && <span className="ml-1 min-w-0 flex-1 truncate text-xs text-muted-foreground" title={move.desc}>{move.desc}</span>}
        </div>
      )}
      <Section label="這一招">
        {!cmd.sync && <Tri value={cmd.crit} labels={["要害照機率", "要害", "不要害"]} disabled={!editable} onChange={(v) => patch({ crit: v })} />}
        <Toggle on={!!cmd.passiveProcs} disabled={!editable} onClick={() => patch({ passiveProcs: !cmd.passiveProcs })} title="這一招的機率效果 (被動 / 追加效果, 例如讓對手畏縮) 當作有發生">
          機率效果發生
        </Toggle>
        <Toggle on={!!cmd.paraSkip} disabled={!editable} onClick={() => patch({ paraSkip: !cmd.paraSkip })} title="這一招輪到時麻痺不能動">
          麻痺不能動
        </Toggle>
        {!cmd.sync && (
          <Toggle on={!!cmd.waitFoe} disabled={!editable} onClick={() => patch({ waitFoe: !cmd.waitFoe })} title="輪到這一招時先空等, 等對面下一次出招之後才按 (最多等 20 秒)">
            等對面出招再按
          </Toggle>
        )}
      </Section>
      {single && nFoes > 1 && (
        <Section label="打">
          {Array.from({ length: nFoes }, (_, f) => (
            <Toggle key={f} on={(cmd.target ?? 0) === f} disabled={!editable} onClick={() => patch({ target: f === 0 ? undefined : f })}>
              {FOE_POS[f]}
            </Toggle>
          ))}
        </Section>
      )}
      {move?.ally && team.length > 1 && (
        <Section label="給">
          {team.map((t, k) => (
            <Toggle key={k} on={(cmd.allyTarget ?? -1) === k} disabled={!editable} onClick={() => patch({ allyTarget: cmd.allyTarget === k ? undefined : k })}>
              {t.split(/\s*&\s*/)[0]}
            </Toggle>
          ))}
        </Section>
      )}
      <Section label="等到">
        <WaitInput value={cmd.waitUntil} limit={limit} disabled={!editable} onChange={(v) => patch({ waitUntil: v })} />
      </Section>
      {editable && offKeys.length > 0 && (
        <Section label="已關">
          {offKeys.map((k) => (
            <button key={k} type="button" onClick={() => onDoc((d) => ({ ...d, spans: resetEffect(d.spans, k) }))}
              className="inline-flex items-center gap-1 rounded-full border border-dashed px-2 py-1 text-xs text-muted-foreground hover:bg-accent pointer-coarse:min-h-9"
              title="這個效果回到自動判斷 (整場)">
              <RotateCcw className="size-3" />
              {userSpans.find((s) => s.effect === k)?.label ?? k}
            </button>
          ))}
        </Section>
      )}
      {r?.mult && (
        <Section label="傷害">
          <span className="text-xs tabular-nums text-muted-foreground">威力 {r.mult.base.power} · 攻 {r.mult.base.atk} · 防 {r.mult.base.def}</span>
          {r.mult.z.map((z) => (
            <span key={z.k} className="rounded bg-muted px-1.5 py-0.5 text-xs tabular-nums" title={[z.note, ...(z.src ?? []).map((s) => `${s.n} ${s.v}`)].filter(Boolean).join("\n") || undefined}>
              {z.k} ×{z.x}
            </span>
          ))}
        </Section>
      )}
      {r?.passives?.length ? (
        <Section label="發動">
          {r.passives.map((p, k) => (
            <span key={k} className="rounded bg-muted px-1.5 py-0.5 text-xs">{p}</span>
          ))}
        </Section>
      ) : null}
    </div>
  );
}

function Act({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick}
      className="grid size-8 place-items-center rounded-md border bg-background hover:bg-accent disabled:opacity-30 pointer-coarse:size-10">
      {children}
    </button>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-10 shrink-0 text-xs text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

function Toggle({ on, onClick, disabled, children, title }: { on: boolean; onClick: () => void; disabled?: boolean; children: React.ReactNode; title?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-pressed={on}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors pointer-coarse:min-h-9 pointer-coarse:px-3",
        on ? "border-primary bg-primary/10 font-medium text-foreground" : "text-muted-foreground",
        !disabled && "hover:bg-accent active:scale-95",
        disabled && "cursor-default",
      )}
    >
      {children}
    </button>
  );
}

function Tri({ value, labels, onChange, disabled }: { value: boolean | undefined; labels: [string, string, string]; onChange: (v: boolean | undefined) => void; disabled?: boolean }) {
  const opts: [boolean | undefined, string][] = [[undefined, labels[0]], [true, labels[1]], [false, labels[2]]];
  return (
    <span className="inline-flex overflow-hidden rounded-full border text-xs">
      {opts.map(([v, l]) => (
        <button key={l} type="button" disabled={disabled} onClick={() => onChange(v)}
          className={cn("px-2.5 py-1 pointer-coarse:min-h-9", value === v ? "bg-primary/10 font-medium" : "text-muted-foreground", !disabled && "hover:bg-accent")}>
          {l}
        </button>
      ))}
    </span>
  );
}

/** 刻意等到倒數幾秒才按 (存的是戰鬥秒; 畫面用倒數) */
function WaitInput({ value, limit, onChange, disabled }: { value: number | undefined; limit: number; onChange: (v: number | undefined) => void; disabled?: boolean }) {
  const shown = value == null ? "" : (limit / 1000 - value).toFixed(1);
  const [draft, setDraft] = useState<string | null>(null);
  const done = () => {
    if (draft == null) return;
    const t = draft.trim();
    setDraft(null);
    if (!t) return onChange(undefined);
    const left = Number(t.includes(":") ? +t.split(":")[0] * 60 + +t.split(":")[1] : t);
    if (!Number.isFinite(left)) return;
    onChange(Math.max(0, Math.round((limit / 1000 - left) * 10) / 10));
  };
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      倒數
      <input
        inputMode="decimal"
        disabled={disabled}
        value={draft ?? shown}
        placeholder="—"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={done}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        className="h-8 w-16 rounded-md border bg-background px-2 text-right text-sm tabular-nums text-foreground pointer-coarse:h-10"
      />
      秒才按
    </span>
  );
}
