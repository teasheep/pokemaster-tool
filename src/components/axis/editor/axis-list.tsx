"use client";

// 排軸頁: 出招列表 (2026-12-10 使用者:「是不是沒有一定需要時間軸 因為只要套用就好」)
//   一列一招, 照時間排: 我方的招 + 敵方的出手 (插在中間, 跟遊戲裡看到的順序一樣)
//   2026-12-11 使用者:「不要那麼多框框」「整個頁面不要那麼多資訊 排軸的軸要簡單易懂 隨機RNG的部分要標清楚」→
//   - 一列沒有框: 時間 / 頭像 / 招式 / 傷害, 選中那一列才有底色
//   - 收起來的一列只寫「跟引擎不一樣的」效果: 差一點點沒吃到的 (點 = 套用) 與自己動過的 (手動 / 關掉);
//     照引擎吃到的效果點開那一列才列 (點 = 這一招不套用) —— 規則都在 lib/axis/spans.ts (動一招 = 那個效果整條釘下來, 沒動的照引擎)
//   - 會隨機的一律掛骰子 (要害的機率 / 指定要害 / 機率效果當作發生 / 麻痺不能動); 點開那一列, 隨機的開關收在同一區
//   2026-12-11 使用者:「每一招的廢話太多了 還要輸入幾秒 … 使用者不可能知道幾秒 … 系統怎麼算 就幫他排動就好」
//   「很多效果如果拍組沒有不需要顯示讓他加 … 對面麻痺不能動那要先前面有某一張讓他麻痺才可以」→
//   - 不給輸入秒數 (「倒數幾秒才按」拿掉; 影片軸帶進來的 waitUntil 只寫「照影片晚按」, 可以拿掉); 時間欄只到秒、灰色, 只拿來看順序
//   - 「差一點」不寫差幾秒, 寫「晚一點才開始 / 剛結束」(使用者看不懂「中麻痺 差一點」); 點了就當作吃到 (引擎照樣算時間, 使用者只決定吃不吃得到)
//     只對引擎說會影響這一招的效果出 (rows[i].uses, sim 8d867ead); 點開那一招的「吃到的效果」也一樣
//   - 開關只在「這一招真的可能」時出現 (lib/axis/row-hints.ts): 要害 = 有機率才給; 機率效果 = 這一招 (或它的被動) 有機率效果才給, 上面寫是什麼;
//     麻痺不能動 = 引擎說輪到這一招時這一對麻痺中 (或可能麻痺中) 才給 (rows[i].para); 道館戰這類只有提示的模式, 收著那一列灰字寫「可能麻痺 30%」(滑過去 = 誰的哪一招)
//   - 天氣 / 場地 / 領域 / 鬥陣: 引擎給 rows[i].fx 就寫在那一列 (開 / 重新計時 / EX 延長 / 沒開成) —— 一般版重開 = 重新計時, EX 期間補同屬性的一般版 = 延長
//   - 招式說明與傷害怎麼算的收在「詳細」裡
//   點一列 = 選它 (新的一招接在它後面) + 展開細節
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Dices, RotateCcw, Trash2, X } from "lucide-react";

import { cardImageUrl } from "@/components/sync-pair-card";
import type { AxisDoc } from "@/lib/axis/doc";
import type { CancelRow, Cmd, EffectWindow, EnemyEdit, EnemyRow, EnginePair, EngineResult, EngineStageInfo, FoeRow, Row, Span } from "@/lib/axis/engine-types";
import { colId, columnsOf, covers, effectiveSpans, isPinned, moveCmd, paint, patchCmd, removeCmd, resetEffect, type SpanCol } from "@/lib/axis/spans";
import { fxText, fxWhy, paraHint, procLabel, procsOf, usesEffect, type ParaHint, type Proc } from "@/lib/axis/row-hints";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";
import { HEX_POINTS } from "./battle-pad";
import { clockS, wan } from "./format";

/** 引擎的敵人順序 */
const FOE_POS = ["中", "右", "左"];
/** 差幾毫秒以內算「差一點點」 */
const NEAR_MS = 3000;
/** 一列的欄: 時間 / 頭像 / 內容 / 傷害 (敵方那一列也照這個對齊) */
const GRID = "grid grid-cols-[2.25rem_2.25rem_minmax(0,1fr)_auto] items-center gap-x-2.5";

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

  // 剛加進來的那一招 / 剛點開的那一招: 捲到整列看得到 (只捲出招列表自己, 不動整頁 —— 手機上點最下面那一列, 展開的內容原本整個在框外)
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (flash) revealRow(listRef.current, flash.i);
  }, [flash]);
  useEffect(() => {
    if (sel == null) return;
    const id = requestAnimationFrame(() => revealRow(listRef.current, sel));
    return () => cancelAnimationFrame(id);
  }, [sel]);

  const foeNames = info?.gym?.foes?.map((f) => f.pokemon) ?? [];
  const nFoes = info?.nFoes ?? Math.max(1, ...(result?.foes ?? []).map((f) => f.foe + 1));
  const downFoes = (doc.carry ?? []).flatMap((c, f) => (c?.hpPct != null && c.hpPct <= 0 ? [f] : []));
  const offKeys = [...new Set(doc.spans.filter((s) => s.value === false).map((s) => s.effect))].filter((k) => !cols.some((c) => c.effect === k));

  return (
    <ol ref={listRef} className="relative space-y-0.5 py-1" aria-label="出招">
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
            <li key={it.key} className={cn(GRID, "px-2 py-0.5 text-xs text-muted-foreground")}>
              <span className="text-right text-[11px] tabular-nums">{clockS(limit, it.t)}</span>
              <FoeDot />
              <span className="col-span-2 truncate">{nFoes > 1 ? `${it.c.pos}　` : ""}{it.c.why}</span>
            </li>
          );
        const i = it.i;
        const cmd = doc.script[i];
        const r = rowsByI.get(i) ?? null;
        const open = sel === i;
        // 可能麻痺 (只有提示的模式): 滑過去 =「從 中 放電 2:21 開始」(paraBy = 上次解除之後的第一發, 不一定是讓它變 100% 的那一發; 時間寫遊戲上的倒數, 跟左邊那一欄同一套)
        const para = cmd.sync ? null : paraHint(r);
        const paraWhy = para?.move ? `從 ${nFoes > 1 ? `${FOE_POS[para.foe ?? 0] ?? ""} ` : ""}${para.move}${para.tMs != null ? ` ${clockS(limit, para.tMs)}` : ""} 開始` : "";
        const chips = (all: boolean) => (
          <EffectChips
            i={i}
            all={all}
            hit={r?.hitAt ?? r?.t ?? null}
            cols={cols}
            eff={eff}
            engineSpans={engineSpans}
            userSpans={doc.spans}
            windowsOf={windowsOf}
            uses={r?.uses}
            limit={limit}
            editable={editable}
            onPaint={(c, on) => edit((d) => ({ ...d, spans: paint(d.spans, engineSpans, c, i, i, on, d.script.length) }))}
          />
        );
        return (
          <li
            key={`m${i}`}
            data-row={i}
            className={cn("rounded-xl", open && "bg-muted/70", flash?.i === i && "animate-rise-in")}
            style={flash?.i === i ? { animationDuration: "0.35s" } : undefined}
          >
            <MoveLine
              i={i}
              cmd={cmd}
              r={r}
              pair={pairs[cmd.actor]}
              rec={catalogById.get(doc.team[cmd.actor]?.id ?? "")}
              limit={limit}
              stale={stale}
              open={open}
              procs={procsOf(r, cmd.sync ? pairs[cmd.actor]?.sync.desc : pairs[cmd.actor]?.moves.find((m) => m.moveId === cmd.moveId)?.desc)}
              para={para}
              paraWhy={paraWhy}
              onClick={() => onSel(open ? null : i)}
            >
              {open ? null : chips(false)}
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
                downFoes={downFoes}
                para={para}
                paraWhy={paraWhy}
                editable={editable}
                offKeys={offKeys}
                userSpans={doc.spans}
                effects={chips(true)}
                onDoc={edit}
                onSel={onSel}
              />
            )}
            {/* 選了這一招 = 新的一招接在它後面 */}
            {open && editable && (
              <div className="flex items-center gap-2 px-3 pb-1.5 text-[11px] text-muted-foreground" aria-hidden>
                <span className="h-px flex-1 bg-foreground/25" />
                新的一招接在這裡
                <span className="h-px flex-1 bg-foreground/25" />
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

/** 會隨機的東西: 骰子 + 一句話 (fixed = 使用者指定了結果; 沒指定 = 照機率) */
/** 把第 i 列捲進出招列表看得到的範圍 (只捲最近的那一層捲動框; 比框還高就對齊上緣) */
function revealRow(list: HTMLElement | null, i: number) {
  const el = list?.querySelector<HTMLElement>(`[data-row="${i}"]`);
  let box = el?.parentElement ?? null;
  while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
  if (!el || !box) return;
  const b = box.getBoundingClientRect(), r = el.getBoundingClientRect();
  let dy = r.bottom > b.bottom ? r.bottom - b.bottom + 8 : 0;
  if (r.top - dy < b.top) dy = r.top - b.top - 8;
  if (Math.abs(dy) < 1) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  box.scrollBy({ top: dy, behavior: still ? "auto" : "smooth" });
}

function Rng({ children, fixed, title }: { children: React.ReactNode; fixed?: boolean; title?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-0.5 whitespace-nowrap", fixed ? "font-medium text-foreground" : "text-muted-foreground")} title={title}>
      <Dices className="size-3 shrink-0" aria-label="隨機" />
      {children}
    </span>
  );
}

/** 這一招的要害機率 (0..1); 沒有傷害 / 一定要害 / 不會要害 = null (那就不是隨機) */
function critOdds(r: Row | null): number | null {
  if (!r || !(r.dmg > 0) || r.crit == null) return null;
  return r.crit > 0 && r.crit < 1 ? r.crit : null;
}

/** 我方的一招: 遊戲時間 / 頭像 / 招式 + 隨機 + 指令 / 傷害; children = 跟引擎不一樣的效果 */
function MoveLine({
  cmd, r, pair, rec, limit, stale, open, procs, para, paraWhy, onClick, children,
}: {
  i: number; cmd: Cmd; r: Row | null; pair: EnginePair | undefined; rec: ClientPairRecord | undefined;
  limit: number; stale: boolean; open: boolean; procs: Proc[]; para: ParaHint | null; paraWhy: string; onClick: () => void; children: React.ReactNode;
}) {
  const move = cmd.sync ? null : pair?.moves.find((m) => m.moveId === cmd.moveId);
  const name = cmd.sync ? pair?.sync.name || "拍招" : move?.name ?? `招式 ${cmd.moveId ?? "?"}`;
  const odds = critOdds(r);
  const rng: React.ReactNode[] = [];
  if (cmd.crit === true) rng.push(<Rng key="c" fixed title="這一招指定要害 (點開可以改回照機率)">要害</Rng>);
  else if (cmd.crit === false) rng.push(<Rng key="c" fixed title="這一招指定不要害 (點開可以改回照機率)">不要害</Rng>);
  else if (odds != null) rng.push(<Rng key="c" title="要害照機率 —— 傷害寫的是平均, 下面那一行是會落在的範圍">要害 {Math.round(odds * 100)}%</Rng>);
  if (cmd.passiveProcs || cmd.procs) rng.push(<Rng key="p" fixed title="這一招的機率效果當作有發生">{procs.length ? `${[...new Set(procs.map((x) => x.name))].join("、")} 發生` : "機率效果發生"}</Rng>);
  if (cmd.paraSkip) rng.push(<Rng key="m" fixed title="這一招輪到時麻痺不能動">麻痺不能動</Rng>);
  else if (para) rng.push(<Rng key="m" title={paraWhy}>{para.label}</Rng>);
  const orders = [
    cmd.waitFoe && "等對面出招",
    cmd.waitUntil != null && "照影片晚按",
    cmd.target != null && `打${FOE_POS[cmd.target] ?? cmd.target}`,
  ].filter(Boolean) as string[];
  const fx = r?.fx ?? [];
  const t = r?.t ?? null;
  const bad = r?.skip ?? (r?.miss ? "沒打中" : r?.late ? "超時" : null);
  const meta = bad || r?.defer || rng.length > 0 || orders.length > 0 || fx.length > 0;
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onClick())}
      aria-expanded={open}
      className={cn(GRID, "cursor-pointer rounded-xl px-2 py-1.5 transition-colors", !open && "hover:bg-muted/50", r?.skip && "opacity-60")}
    >
      <span className="text-right text-[11px] tabular-nums text-muted-foreground">{clockS(limit, t)}</span>
      {rec ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={cardImageUrl(rec)} alt="" className="size-9 rounded-lg object-cover object-top" loading="lazy" draggable={false} />
      ) : (
        <span className="size-9 rounded-lg bg-muted" />
      )}
      <span className="min-w-0">
        <span className={cn("flex items-center gap-1 text-sm leading-snug", cmd.sync && "font-semibold", r?.skip && "line-through")}>
          {cmd.sync && (
            <svg viewBox="0 0 100 90" className="size-3.5 shrink-0" aria-label="拍招">
              <polygon points={HEX_POINTS} className="fill-amber-400 stroke-amber-600" strokeWidth="6" strokeLinejoin="round" />
            </svg>
          )}
          <span className="truncate" title={name}>{name}</span>
        </span>
        {meta && (
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] leading-tight">
            {bad && <span className="text-destructive dark:text-red-400">{bad}</span>}
            {r?.defer && <span className="text-amber-800 dark:text-amber-300">{r.defer}</span>}
            {fx.map((f, k) => (
              <span key={`fx${k}`} title={fxWhy(f)} className={cn("whitespace-nowrap", f.op === "fail" ? "text-destructive dark:text-red-400" : f.op === "exExtend" || f.op === "extend" || f.op === "open" || f.op === "replace" ? "font-medium text-foreground" : "text-muted-foreground")}>
                {fxText(f)}
              </span>
            ))}
            {rng}
            {orders.map((f) => (
              <span key={f} className="text-muted-foreground">{f}</span>
            ))}
          </span>
        )}
      </span>
      <span className={cn("text-right tabular-nums leading-tight transition-opacity", stale && "opacity-40")}>
        {r && r.dmg > 0 ? (
          <>
            <span className="block text-sm font-semibold">{wan(r.dmg)}</span>
            {r.lo != null && r.hi != null && r.hi !== r.lo && <span className="block text-[10px] text-muted-foreground" title="照機率會落在的範圍">{wan(r.lo)}–{wan(r.hi)}</span>}
          </>
        ) : null}
      </span>
      {children}
    </div>
  );
}

/** 這一招的效果。all = 點開那一列: 全部列 (吃到的點 = 不套用); 收起來: 只列跟引擎不一樣的 (差一點點 / 手動 / 關掉)
 *  uses = 引擎說會影響這一招的效果 (rows[i].uses): 一律只列這些 —— 輔助招吃到晴天、沒有麻痺加成的招差一點吃到麻痺, 都沒意義;
 *  手動 / 關掉的也一樣 (引擎是把「命中時生效的 + 使用者釘的 + 前後幾秒內的」逐一開關重算出 uses, 不在裡面 = 開或關分數都一樣;
 *  沒出手的那一招 (麻痺不能動) 原本會把整條釘下來的效果全列成「手動」) */
function EffectChips({
  i, all, hit, cols, eff, engineSpans, userSpans, windowsOf, uses, editable, onPaint,
}: {
  i: number; all: boolean; hit: number | null; cols: SpanCol[]; eff: Span[]; engineSpans: Span[]; userSpans: Span[]; windowsOf: Map<string, EffectWindow[]>;
  uses: string[] | undefined; limit?: number; editable: boolean; onPaint: (c: SpanCol, on: boolean) => void;
}) {
  const chips: { c: SpanCol; state: "on" | "manual" | "off" | "near"; note?: string; title?: string }[] = [];
  const onEffects = new Set(cols.filter((c) => covers(eff, c, i)).map((c) => c.effect));
  for (const c of cols) {
    if (!usesEffect(uses, c.effect)) continue;
    const on = covers(eff, c, i);
    // 「本來會不會吃到」: 沒動過的效果照引擎的 spans; 動過的 (整條釘下來了) 引擎回的 spans 已經是使用者的 → 改看引擎算的時間區間
    const engOn = isPinned(userSpans, c.effect) ? hit != null && (windowsOf.get(c.id) ?? []).some((w) => w.from <= hit && hit <= w.to) : covers(engineSpans, c, i);
    if (on) {
      if (engOn) {
        if (all) chips.push({ c, state: "on", title: "點一下: 這一招不套用" });
      } else chips.push({ c, state: "manual", title: "你手動套用的 —— 點一下: 不套用" });
    } else if (engOn) chips.push({ c, state: "off", title: "你關掉的 —— 點一下: 套用" });
    else if (hit != null && !onEffects.has(c.effect)) {
      const near = nearMiss(windowsOf.get(c.id), hit);
      if (near) chips.push({ c, state: "near", note: near.late ? "晚一點才開始" : "剛結束", title: `差一點就吃到了: 這一招打中的時候${shortLabel(c.label)}${near.late ? "還沒開始" : "已經結束"}\n點一下: 當作有吃到` });
    }
  }
  if (!chips.length) return all ? <span className="text-xs text-muted-foreground">沒有</span> : null;
  return (
    <div className={cn("flex flex-wrap gap-1", !all && "col-start-3 col-end-5 mt-1")} onClick={(e) => e.stopPropagation()}>
      {chips.map(({ c, state, note, title }) => (
        <button
          key={c.id}
          type="button"
          disabled={!editable}
          title={editable ? title : undefined}
          onClick={() => onPaint(c, state === "off" || state === "near")}
          className={cn(
            // 觸控: 看起來 24px, 點得到的範圍上下各多 4px (一列四五顆, 撐成 44px 會把整張表撐成兩倍高)
            "relative inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11px] leading-none transition-colors after:absolute after:inset-x-0 after:-inset-y-1 after:content-['']",
            state === "on" && (all ? "bg-background text-foreground" : "bg-muted text-foreground"),
            state === "manual" && (all ? "bg-background text-foreground" : "bg-muted text-foreground"),
            state === "off" && "text-muted-foreground line-through decoration-muted-foreground/60",
            state === "near" && "bg-amber-400/15 text-amber-900 dark:text-amber-200",
            editable ? "hover:bg-accent active:scale-95" : "cursor-default",
          )}
        >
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
function nearMiss(ws: EffectWindow[] | undefined, hit: number): { gap: number; late: boolean } | null {
  let best: { gap: number; late: boolean } | null = null;
  for (const w of ws ?? []) {
    if (hit < w.from && w.from - hit <= NEAR_MS) {
      const gap = w.from - hit;
      if (!best || gap < best.gap) best = { gap, late: true };
    } else if (hit > w.to && hit - w.to <= NEAR_MS && w.end !== "replaced") {
      const gap = hit - w.to;
      if (!best || gap < best.gap) best = { gap, late: false };
    }
  }
  return best;
}

/** 敵方的記號 (頭像那一欄) */
function FoeDot() {
  return <span className="mx-auto grid size-6 place-items-center rounded-full bg-muted text-[10px] font-medium text-muted-foreground">敵</span>;
}

/** 敵方的一次行動 (小一號、灰的): 自動照 AI 排; 點了可以改 —— 只給「那一刻真的可能」的 (引擎的 avail):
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
    <li className={cn("rounded-xl", open && "bg-muted/70")}>
      <button
        type="button"
        disabled={!canEdit}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={canEdit ? open : undefined}
        title={canEdit ? "點一下: 改成這一刻可能的其他行動" : foeName || undefined}
        className={cn(GRID, "w-full rounded-xl px-2 py-1 text-left text-xs text-muted-foreground", canEdit ? "hover:bg-muted/50" : "cursor-default")}
      >
        <span className="text-right text-[11px] tabular-nums">{clockS(limit, it.t)}</span>
        <FoeDot />
        <span className="flex min-w-0 items-center gap-1.5">
          {label && <span className="shrink-0 text-foreground/50">{label}</span>}
          <span className={cn("truncate", it.sync && "font-semibold text-foreground", (edited || e?.edited) && "text-foreground")}>{what}</span>
          {it.skipped && <Dices className="size-3 shrink-0" aria-label="隨機" />}
        </span>
        <span className="flex items-center gap-1 text-[10px]">
          {edited && <span className="text-foreground">{e?.edited ? "已改" : "沒生效"}</span>}
          {canEdit && <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />}
        </span>
      </button>
      {open && e && av && (
        <div className="flex flex-wrap gap-1 px-2 pb-2 pl-[6.25rem] max-sm:pl-3">
          {av.moves.map((id) => (
            <Opt key={id} on={e.moveId === id && !e.skipped} onClick={() => pick({ foe: e.foe, n: e.n, moveId: id })}>
              {nameOf(id)}
            </Opt>
          ))}
          {av.para && <Opt on={e.skipped === "麻痺"} onClick={() => pick({ foe: e.foe, n: e.n, skip: "para" })}>麻痺沒動</Opt>}
          {av.flinch && <Opt on={e.skipped === "畏縮"} onClick={() => pick({ foe: e.foe, n: e.n, skip: "flinch" })}>畏縮沒動</Opt>}
          {edited && (
            <button type="button" onClick={() => pick({ foe: e.foe, n: e.n, clear: true })} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs text-muted-foreground hover:bg-background pointer-coarse:min-h-9">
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
      className={cn("rounded-full px-2.5 py-1 text-xs pointer-coarse:min-h-9", on ? "bg-foreground font-medium text-background" : "bg-background hover:bg-accent")}>
      {children}
    </button>
  );
}

/** 展開的一招: 往前 / 往後 / 刪 · 效果 · 隨機 (只列這一招真的可能的) · 時機 · 打誰 / 給誰 · 詳細 (招式說明 + 傷害怎麼算的, 收著) */
function RowDetail({
  i, n, cmd, r, pair, team, nFoes, downFoes, para, paraWhy, editable, offKeys, userSpans, effects, onDoc, onSel,
}: {
  i: number; n: number; cmd: Cmd; r: Row | null; pair: EnginePair | undefined; team: string[]; nFoes: number; downFoes: number[]; para: ParaHint | null; paraWhy: string;
  editable: boolean; offKeys: string[]; userSpans: Span[]; effects: React.ReactNode;
  onDoc: Props["onDoc"]; onSel: Props["onSel"];
}) {
  const move = cmd.sync ? null : pair?.moves.find((m) => m.moveId === cmd.moveId);
  const patch = (p: Partial<Record<keyof Cmd, unknown>>) => onDoc((d) => patchCmd(d, i, p));
  const single = !cmd.sync && move && !move.ally && Number(move.target) === 2;
  const odds = critOdds(r);
  const desc = cmd.sync ? pair?.sync.desc : move?.desc;
  const procs = procsOf(r, desc);
  // 要害: 有機率才給選 (一定 / 不會要害的招, 選了也沒有意義); 已經指定的照樣給 (才改得回來)
  const showCrit = !cmd.sync && (move?.power ?? 0) > 0 && (odds != null || cmd.crit != null);
  const procsOn = !!(cmd.passiveProcs || cmd.procs);
  const showProcs = procs.length > 0 || procsOn;
  // 麻痺: 引擎說這一招輪到時麻痺中才給 (寶可夢招式才會因為麻痺失敗); 已經勾了的照樣給 (才拿得掉)
  const showPara = (r?.para === true && !cmd.sync && !move?.trainer) || !!cmd.paraSkip;
  // 打誰: 開場就倒下的那隻 (道館戰接力) 不給選; 已經選了的照樣列 (才改得回來)
  const targets = Array.from({ length: nFoes }, (_, f) => f).filter((f) => !downFoes.includes(f) || (cmd.target ?? 0) === f);
  return (
    <div className="space-y-2 px-2 pb-2.5 pl-[6.25rem] text-sm max-sm:pl-3">
      <Section label="效果">{effects}</Section>
      {(showCrit || showProcs || showPara) && (
        <Section label={<><Dices className="size-3.5" aria-hidden />隨機</>}>
          {showCrit && (
            <Tri
              value={cmd.crit}
              labels={[odds != null ? `要害 ${Math.round(odds * 100)}%` : "要害照機率", "一定要害", "不要害"]}
              disabled={!editable}
              onChange={(v) => patch({ crit: v })}
            />
          )}
          {showProcs && (
            <Toggle on={procsOn} disabled={!editable} onClick={() => patch({ passiveProcs: !procsOn, procs: !procsOn })}
              title={`這一招的機率效果當作有發生 (沒勾 = 照機率)${procs.some((x) => x.source) ? `\n被動：${[...new Set(procs.flatMap((x) => (x.source ? [x.source] : [])))].join("、")}` : ""}`}>
              {procs.length ? `${procLabel(procs)} 發生` : "機率效果發生"}
            </Toggle>
          )}
          {showPara && para && (
            <span className="text-xs text-muted-foreground" title={paraWhy}>{para.label}</span>
          )}
          {showPara && (
            <Toggle on={!!cmd.paraSkip} disabled={!editable} onClick={() => patch({ paraSkip: !cmd.paraSkip })}
              title={para ? "勾了 = 這一招麻痺沒動 (沒勾 = 照常出招)" : "這一對麻痺中: 這一招輪到時沒動 (沒勾 = 照機率, 25% 不能動)"}>
              麻痺不能動
            </Toggle>
          )}
        </Section>
      )}
      {(!cmd.sync || cmd.waitUntil != null) && (
        <Section label="時機">
          {!cmd.sync && (
            <Toggle on={!!cmd.waitFoe} disabled={!editable} onClick={() => patch({ waitFoe: !cmd.waitFoe })} title="輪到這一招時先等, 對面下一次出招之後才按">
              等對面出招再按
            </Toggle>
          )}
          {cmd.waitUntil != null && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-background py-0.5 pl-2.5 pr-1 text-xs">
              照影片晚按
              {editable && (
                <button type="button" onClick={() => patch({ waitUntil: undefined })} title="不等, 輪到就按" aria-label="不等, 輪到就按"
                  className="grid size-5 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground pointer-coarse:size-8">
                  <X className="size-3" />
                </button>
              )}
            </span>
          )}
        </Section>
      )}
      {single && targets.length > 1 && (
        <Section label="打">
          {targets.map((f) => (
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
      {editable && offKeys.length > 0 && (
        <Section label="已關">
          {offKeys.map((k) => (
            <button key={k} type="button" onClick={() => onDoc((d) => ({ ...d, spans: resetEffect(d.spans, k) }))}
              className="inline-flex items-center gap-1 rounded-full bg-background px-2.5 py-1 text-xs text-muted-foreground hover:bg-accent pointer-coarse:min-h-9"
              title="這個效果回到自動判斷 (整場)">
              <RotateCcw className="size-3" />
              {userSpans.find((s) => s.effect === k)?.label ?? k}
            </button>
          ))}
        </Section>
      )}
      {/* 最下面一行: 左邊「詳細」, 右邊 往前 / 往後 / 刪 (原本掛在效果那一行的右邊, 手機上會自己掉到下一行、留一大塊空白) */}
      <div className="flex items-start gap-2">
      {(!!desc || !!r?.mult || !!r?.passives?.length) && (
        <details className="group min-w-0 flex-1 text-xs text-muted-foreground">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-1 py-1 hover:text-foreground pointer-coarse:min-h-9 [&::-webkit-details-marker]:hidden">
            <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
            詳細
          </summary>
          <div className="mt-1 space-y-1.5 tabular-nums">
            {desc && <p className="leading-relaxed">{desc}</p>}
            {r?.mult && (
              <p className="flex flex-wrap gap-x-3 gap-y-0.5">
                <span>威力 {r.mult.base.power} · 攻 {r.mult.base.atk} · 防 {r.mult.base.def}</span>
                {r.mult.z.map((z) => (
                  <span key={z.k} title={[z.note, ...(z.src ?? []).map((s) => `${s.n} ${s.v}`)].filter(Boolean).join("\n") || undefined}>
                    {z.k} ×{z.x}
                  </span>
                ))}
              </p>
            )}
            {r?.passives?.length ? <p>發動：{r.passives.join("、")}</p> : null}
          </div>
        </details>
      )}
      {editable && (
        <span className="-my-1 ml-auto flex shrink-0 items-center gap-0.5">
          <Act label="往前" disabled={i === 0} onClick={() => { onDoc((d) => moveCmd(d, i, i - 1)); onSel(i - 1); }}><ArrowUp className="size-4" /></Act>
          <Act label="往後" disabled={i === n - 1} onClick={() => { onDoc((d) => moveCmd(d, i, i + 1)); onSel(i + 1); }}><ArrowDown className="size-4" /></Act>
          <Act label="刪掉這一招" onClick={() => { onDoc((d) => removeCmd(d, i)); onSel(i > 0 ? i - 1 : null); }}><Trash2 className="size-4" /></Act>
        </span>
      )}
      </div>
    </div>
  );
}

function Act({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick}
      className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-background hover:text-foreground disabled:opacity-30 pointer-coarse:size-10">
      {children}
    </button>
  );
}

function Section({ label, aside, children }: { label: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="flex w-11 shrink-0 items-center gap-0.5 text-xs text-muted-foreground">{label}</span>
      {children}
      {aside}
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
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs transition-colors pointer-coarse:min-h-9 pointer-coarse:px-3",
        on ? "bg-foreground font-medium text-background" : "bg-background text-muted-foreground",
        !disabled && !on && "hover:bg-accent hover:text-foreground",
        !disabled && "active:scale-95",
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
    <span className="inline-flex rounded-full bg-background p-0.5 text-xs">
      {opts.map(([v, l]) => (
        <button key={l} type="button" disabled={disabled} onClick={() => onChange(v)} aria-pressed={value === v}
          className={cn("rounded-full px-2.5 py-0.5 pointer-coarse:min-h-8", value === v ? "bg-foreground font-medium text-background" : "text-muted-foreground", !disabled && value !== v && "hover:text-foreground")}>
          {l}
        </button>
      ))}
    </span>
  );
}
