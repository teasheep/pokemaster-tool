"use client";

// 排軸頁: 出招表 + 效果欄 (逐招微調)
//   每一列 = 一招 (誰 / 什麼招 / 倒數 / 傷害); 右邊每一欄 = 一個效果 (領域 / 天氣 / 鬥陣 / 對手異常…), 色塊 = 這一招吃得到
//   微調: 點一格 = 這一招開 / 關; 按住拖 = 一次蓋一段 (效果條蓋到哪一招); 點一列 = 展開這一招的細節 (旗標 / 效果開關 / 傷害怎麼來的)
//   規則都在 lib/axis/spans.ts (動一格 = 整個 key 釘下來, 沒動的照引擎)
import { useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, RotateCcw, Trash2 } from "lucide-react";

import { cardImageUrl } from "@/components/sync-pair-card";
import { Button } from "@/components/ui/button";
import type { AxisDoc } from "@/lib/axis/doc";
import type { Cmd, EffectWindow, EnginePair, EngineResult, Row, Span } from "@/lib/axis/engine-types";
import { columnsOf, covers, effectiveSpans, isPinned, moveCmd, paint, patchCmd, removeCmd, resetEffect, type SpanCol } from "@/lib/axis/spans";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";
import { ACTOR_BAR, LANE_FILL, clock, sec, wan } from "./format";

const FOE_POS = ["中", "右", "左"]; // 引擎的敵人順序

type Props = {
  doc: AxisDoc;
  pairs: EnginePair[];
  result: EngineResult | null;
  /** 改了還沒重算完 (數字先淡一點) */
  stale: boolean;
  catalogById: Map<string, ClientPairRecord>;
  editable: boolean;
  nFoes: number;
  sel: number | null;
  onSel: (i: number | null) => void;
  onDoc: (f: (d: AxisDoc) => AxisDoc) => void;
};

export function ScriptTable({ doc, pairs, result, stale, catalogById, editable, nFoes, sel, onSel, onDoc }: Props) {
  const engineSpans = useMemo(() => result?.spans ?? [], [result]);
  const eff = useMemo(() => effectiveSpans(doc.spans, engineSpans), [doc.spans, engineSpans]);
  // 欄一旦出現過就留著 (整條關掉之後才點得回來): 每次微調前把現在的欄記下來
  const [known, setKnown] = useState<SpanCol[]>([]);
  const cols = useMemo(() => columnsOf(engineSpans, doc.spans, known), [engineSpans, doc.spans, known]);
  const edit = (f: (d: AxisDoc) => AxisDoc) => {
    setKnown(cols);
    onDoc(f);
  };
  const n = doc.script.length;

  // ── 拖曳塗色 ──
  const [drag, setDrag] = useState<{ col: SpanCol; from: number; to: number; on: boolean } | null>(null);
  const commit = () => {
    const d = drag;
    if (!d) return;
    setDrag(null);
    edit((doc) => ({ ...doc, spans: paint(doc.spans, engineSpans, d.col, d.from, d.to, d.on, doc.script.length) }));
  };
  // 手指: 在效果欄上滑 = 捲頁面 (不是塗色), 點一下 = 這一格開 / 關; 滑鼠 / 筆: 按住拖 = 一次蓋一段
  const tap = useRef<{ id: number; col: SpanCol; i: number; x: number; y: number } | null>(null);
  const onCellUp = (e: React.PointerEvent) => {
    const t = tap.current;
    tap.current = null;
    if (!t || t.id !== e.pointerId || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 10) return;
    edit((doc) => ({ ...doc, spans: paint(doc.spans, engineSpans, t.col, t.i, t.i, !covers(eff, t.col, t.i), doc.script.length) }));
  };
  const onCellDown = (e: React.PointerEvent, col: SpanCol, i: number) => {
    if (!editable) return;
    if (e.pointerType === "touch") {
      tap.current = { id: e.pointerId, col, i, x: e.clientX, y: e.clientY };
      return;
    }
    e.preventDefault();
    (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
    setDrag({ col, from: i, to: i, on: !covers(eff, col, i) });
  };
  const onGridMove = (e: React.PointerEvent) => {
    const d = drag;
    if (!d) return;
    const el = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>("[data-cell]");
    if (!el || el.dataset.col !== d.col.id) return;
    const i = Number(el.dataset.row);
    if (i !== d.to) setDrag({ ...d, to: i });
  };
  const inDrag = (col: SpanCol, i: number) => !!drag && drag.col.id === col.id && i >= Math.min(drag.from, drag.to) && i <= Math.max(drag.from, drag.to);

  const windowsOf = useMemo(() => {
    const m = new Map<string, EffectWindow[]>();
    for (const w of result?.windows ?? []) {
      const c = cols.find((c) => c.effect === w.key && c.value === w.value && c.ex === !!w.ex);
      if (c) m.set(c.id, [...(m.get(c.id) ?? []), w]);
    }
    return m;
  }, [result, cols]);
  const limit = result?.limit ?? 180000;

  if (!n) return null;
  const gridCols = `minmax(0,1fr) ${cols.map(() => "1.375rem").join(" ")}`;

  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <div
        className="grid min-w-[20rem] select-none"
        style={{ gridTemplateColumns: gridCols }}
        onPointerMove={onGridMove}
        onPointerUp={commit}
        onPointerLeave={() => drag && commit()}
        onPointerCancel={() => {
          tap.current = null;
          setDrag(null);
        }}
      >
        {/* 表頭: 效果欄的名字直寫 */}
        <div className="flex items-end border-b px-3 py-1.5 text-xs text-muted-foreground">出招</div>
        {cols.map((c) => {
          const pinned = isPinned(doc.spans, c.effect);
          return (
            <button
              key={c.id}
              type="button"
              disabled={!editable || !pinned}
              onClick={() => edit((d) => ({ ...d, spans: resetEffect(d.spans, c.effect) }))}
              className={cn("flex flex-col items-center justify-end gap-0.5 border-b border-l px-0.5 pb-1 pt-1.5", editable && pinned && "hover:bg-accent")}
              title={`${c.label}${winText(windowsOf.get(c.id), limit)}${pinned ? (editable ? "\n(改過; 點一下回到自動判斷)" : "\n(改過)") : ""}`}
            >
              <span className={cn("max-h-20 overflow-hidden text-[10px] leading-none [writing-mode:vertical-rl]", pinned ? "font-semibold text-foreground" : "text-muted-foreground")}>
                {c.label}
              </span>
              {pinned && editable && <RotateCcw className="size-2.5 text-muted-foreground" />}
            </button>
          );
        })}

        {doc.script.map((cmd, i) => {
          const r = result?.rows[i]?.i === i ? result.rows[i] : null;
          const open = sel === i;
          return (
            <ScriptRowView key={i} i={i} cmd={cmd} r={r} pair={pairs[cmd.actor]} rec={catalogById.get(doc.team[cmd.actor]?.id ?? "")} limit={limit} stale={stale} open={open} onClick={() => onSel(open ? null : i)}>
              {cols.map((c) => {
                const on = inDrag(c, i) ? drag!.on : covers(eff, c, i);
                const prevOn = i > 0 && (inDrag(c, i - 1) ? drag!.on : covers(eff, c, i - 1));
                const nextOn = i < n - 1 && (inDrag(c, i + 1) ? drag!.on : covers(eff, c, i + 1));
                return (
                  <div
                    key={c.id}
                    data-cell
                    data-col={c.id}
                    data-row={i}
                    onPointerDown={(e) => onCellDown(e, c, i)}
                    onPointerUp={onCellUp}
                    className={cn("relative flex justify-center border-l", open ? "bg-accent/60" : "", editable && "cursor-pointer hover:bg-accent")}
                    title={`${c.label}: ${on ? "吃得到" : "吃不到"}`}
                  >
                    {on && (
                      <span
                        className={cn(
                          "absolute inset-x-[5px]",
                          LANE_FILL[c.lane],
                          prevOn ? "top-0" : "top-1.5 rounded-t-full",
                          nextOn ? "bottom-0" : "bottom-1.5 rounded-b-full",
                          c.ex && "ring-1 ring-inset ring-white/70",
                        )}
                      />
                    )}
                  </div>
                );
              })}
              {open && (
                <div className="border-t bg-accent/30" style={{ gridColumn: "1 / -1" }}>
                  <RowDetail
                    i={i}
                    n={n}
                    cmd={cmd}
                    r={r}
                    pair={pairs[cmd.actor]}
                    team={doc.team.map((p, k) => pairs[k]?.name ?? catalogById.get(p.id)?.trainerNameZh ?? `第 ${k + 1} 對`)}
                    cols={cols}
                    eff={eff}
                    userSpans={doc.spans}
                    windowsOf={windowsOf}
                    limit={limit}
                    nFoes={nFoes}
                    editable={editable}
                    onDoc={edit}
                    onSel={onSel}
                    engineSpans={engineSpans}
                  />
                </div>
              )}
            </ScriptRowView>
          );
        })}
      </div>
    </div>
  );
}

function winText(ws: EffectWindow[] | undefined, limit: number): string {
  if (!ws?.length) return "";
  return "\n" + ws.map((w) => `${clock(limit, w.from)} → ${w.end === "open" ? "到最後" : clock(limit, w.to)}`).join("\n");
}

/** 一列: 誰 / 什麼招 / 倒數 / 傷害 (效果欄的格子由外面塞進來, 才排得進同一個 grid) */
function ScriptRowView({
  i, cmd, r, pair, rec, limit, stale, open, onClick, children,
}: {
  i: number; cmd: Cmd; r: Row | null; pair: EnginePair | undefined; rec: ClientPairRecord | undefined;
  limit: number; stale: boolean; open: boolean; onClick: () => void; children: React.ReactNode;
}) {
  const move = cmd.sync ? null : pair?.moves.find((m) => m.moveId === cmd.moveId);
  const name = cmd.sync ? `拍招${pair?.sync.name ? `・${pair.sync.name}` : ""}` : move?.name ?? `招式 ${cmd.moveId ?? "?"}`;
  const flags = [
    cmd.crit === true && "要害",
    cmd.crit === false && "不要害",
    cmd.passiveProcs && "機率發生",
    cmd.paraSkip && "麻痺",
    cmd.waitUntil != null && `等到 ${clock(limit, cmd.waitUntil * 1000)}`,
    cmd.target != null && `打${FOE_POS[cmd.target] ?? cmd.target}`,
  ].filter(Boolean) as string[];
  const hit = r?.hitAt ?? r?.t ?? null;
  return (
    <>
      <button
        type="button"
        onClick={onClick}
        className={cn("flex min-h-12 min-w-0 items-center gap-2 border-t py-1 pl-0 pr-2 text-left", open ? "bg-accent/60" : "hover:bg-accent/40")}
      >
        <span className={cn("h-full w-1 shrink-0 self-stretch", ACTOR_BAR[cmd.actor] ?? "bg-muted")} />
        <span className="w-5 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">{i + 1}</span>
        {rec ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cardImageUrl(rec)} alt="" className="size-8 shrink-0 rounded-md object-cover object-top" loading="lazy" />
        ) : (
          <span className="size-8 shrink-0 rounded-md bg-muted" />
        )}
        <span className="min-w-0 flex-1">
          <span className={cn("line-clamp-2 break-all text-sm leading-snug sm:line-clamp-1", cmd.sync && "font-semibold")} title={name}>{name}</span>
          <span className="flex flex-wrap items-center gap-x-1.5 text-[11px] leading-tight text-muted-foreground">
            <span className="tabular-nums" title={sec(hit)}>{clock(limit, hit)}</span>
            {r?.skip && <span className="text-destructive">{r.skip}</span>}
            {r?.miss && <span className="text-destructive">沒打中</span>}
            {r?.late && <span className="text-destructive">超時</span>}
            {flags.map((f) => (
              <span key={f} className="rounded bg-primary/10 px-1 text-primary">{f}</span>
            ))}
          </span>
        </span>
        <span className={cn("shrink-0 text-right tabular-nums transition-opacity", stale && "opacity-40")}>
          {r && r.dmg > 0 ? (
            <>
              <span className="block text-sm font-medium">{wan(r.dmg)}</span>
              {r.lo != null && r.hi != null && r.hi !== r.lo && <span className="block text-[10px] text-muted-foreground">{wan(r.lo)}–{wan(r.hi)}</span>}
            </>
          ) : null}
        </span>
      </button>
      {children}
    </>
  );
}

/** 展開的一招: 旗標 / 效果開關 / 傷害怎麼來的 */
function RowDetail({
  i, n, cmd, r, pair, team, cols, eff, userSpans, engineSpans, windowsOf, limit, nFoes, editable, onDoc, onSel,
}: {
  i: number; n: number; cmd: Cmd; r: Row | null; pair: EnginePair | undefined; team: string[];
  cols: SpanCol[]; eff: Span[]; userSpans: Span[]; engineSpans: Span[]; windowsOf: Map<string, EffectWindow[]>;
  limit: number; nFoes: number; editable: boolean;
  onDoc: Props["onDoc"]; onSel: Props["onSel"];
}) {
  const move = cmd.sync ? null : pair?.moves.find((m) => m.moveId === cmd.moveId);
  const patch = (p: Partial<Record<keyof Cmd, unknown>>) => onDoc((d) => patchCmd(d, i, p));
  const hit = r?.hitAt ?? r?.t ?? null;
  const offKeys = [...new Set(userSpans.filter((s) => s.value === false).map((s) => s.effect))];
  const single = !cmd.sync && move && !move.ally && Number(move.target) === 2;

  return (
    <div className="space-y-3 px-3 py-3 text-sm">
      {editable && (
        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant="outline" disabled={i === 0} onClick={() => { onDoc((d) => moveCmd(d, i, i - 1)); onSel(i - 1); }} title="往前">
            <ArrowUp className="size-4" />
          </Button>
          <Button size="sm" variant="outline" disabled={i === n - 1} onClick={() => { onDoc((d) => moveCmd(d, i, i + 1)); onSel(i + 1); }} title="往後">
            <ArrowDown className="size-4" />
          </Button>
          <Button size="sm" variant="outline" onClick={() => { onDoc((d) => removeCmd(d, i)); onSel(null); }} title="刪掉這一招">
            <Trash2 className="size-4" />
          </Button>
        </div>
      )}

      {/* 時間點的判斷: 這一招吃不吃得到 */}
      {cols.length > 0 && (
        <Section label="效果">
          {cols.map((c) => {
            const on = covers(eff, c, i);
            const w = windowsOf.get(c.id);
            return (
              <Toggle key={c.id} on={on} disabled={!editable} fill={LANE_FILL[c.lane]} onClick={() => onDoc((d) => ({ ...d, spans: paint(d.spans, engineSpans, c, i, i, !on, d.script.length) }))} title={w?.length ? winText(w, limit).trim() : undefined}>
                {c.label}
                {w?.length ? <span className="text-[10px] opacity-70">{nearWindow(w, hit, limit)}</span> : null}
              </Toggle>
            );
          })}
          {editable &&
            offKeys.filter((k) => !cols.some((c) => c.effect === k)).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => onDoc((d) => ({ ...d, spans: resetEffect(d.spans, k) }))}
                className="inline-flex items-center gap-1 rounded-full border border-dashed px-2 py-1 text-xs text-muted-foreground hover:bg-accent max-sm:min-h-11"
                title="這個效果回到自動判斷 (整場)"
              >
                <RotateCcw className="size-3" />
                {userSpans.find((s) => s.effect === k)?.label ?? k}（已關）
              </button>
            ))}
        </Section>
      )}

      <Section label="這一招">
        {!cmd.sync && (
          <Tri
            value={cmd.crit}
            labels={["要害照機率", "要害", "不要害"]}
            disabled={!editable}
            onChange={(v) => patch({ crit: v })}
          />
        )}
        <Toggle on={!!cmd.passiveProcs} disabled={!editable} onClick={() => patch({ passiveProcs: !cmd.passiveProcs })} title="這一招的機率效果 (被動 / 追加效果) 當作有發生">
          機率效果發生
        </Toggle>
        <Toggle on={!!cmd.paraSkip} disabled={!editable} onClick={() => patch({ paraSkip: !cmd.paraSkip })} title="這一招輪到時麻痺不能動">
          麻痺不能動
        </Toggle>
        {cmd.sync && (
          <Toggle on={!!cmd.wait} disabled={!editable} onClick={() => patch({ wait: !cmd.wait })} title="拍招倒數還沒到就等它">
            等拍招倒數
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

      {r?.mult && (
        <Section label="傷害">
          <span className="text-xs tabular-nums text-muted-foreground">
            威力 {r.mult.base.power} · 攻 {r.mult.base.atk} · 防 {r.mult.base.def}
          </span>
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

/** 離這一招最近的那一段效果: 「到 2:32.0」/「2:40.5 起」 */
function nearWindow(ws: EffectWindow[], hit: number | null, limit: number): string {
  if (hit == null) return "";
  const inside = ws.find((w) => w.from <= hit && hit <= w.to);
  if (inside) return inside.end === "open" ? "" : ` 到 ${clock(limit, inside.to)}`;
  const before = ws.filter((w) => w.to < hit).sort((a, b) => b.to - a.to)[0];
  const after = ws.filter((w) => w.from > hit).sort((a, b) => a.from - b.from)[0];
  const db = before ? hit - before.to : Infinity, da = after ? after.from - hit : Infinity;
  if (db === Infinity && da === Infinity) return "";
  return db <= da ? ` ${clock(limit, before!.to)} 結束` : ` ${clock(limit, after!.from)} 才開始`;
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-9 shrink-0 text-xs text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

function Toggle({ on, onClick, disabled, children, title, fill }: { on: boolean; onClick: () => void; disabled?: boolean; children: React.ReactNode; title?: string; fill?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors max-sm:min-h-11 max-sm:px-3",
        on ? "border-primary bg-primary/10 font-medium text-foreground" : "text-muted-foreground line-through decoration-muted-foreground/50",
        !disabled && "hover:bg-accent active:scale-95",
        disabled && "cursor-default",
      )}
    >
      {fill && <span className={cn("size-2 rounded-full", on ? fill : "bg-muted-foreground/30")} />}
      {children}
    </button>
  );
}

function Tri({ value, labels, onChange, disabled }: { value: boolean | undefined; labels: [string, string, string]; onChange: (v: boolean | undefined) => void; disabled?: boolean }) {
  const opts: [boolean | undefined, string][] = [[undefined, labels[0]], [true, labels[1]], [false, labels[2]]];
  return (
    <span className="inline-flex overflow-hidden rounded-full border text-xs">
      {opts.map(([v, l]) => (
        <button
          key={l}
          type="button"
          disabled={disabled}
          onClick={() => onChange(v)}
          className={cn("px-2.5 py-1 max-sm:min-h-11", value === v ? "bg-primary/10 font-medium" : "text-muted-foreground", !disabled && "hover:bg-accent")}
        >
          {l}
        </button>
      ))}
    </span>
  );
}

/** 刻意等到倒數幾秒才按 (存的是戰鬥秒; 畫面用倒數) */
function WaitInput({ value, limit, onChange, disabled }: { value: number | undefined; limit: number; onChange: (v: number | undefined) => void; disabled?: boolean }) {
  const shown = value == null ? "" : ((limit / 1000 - value)).toFixed(1);
  const [draft, setDraft] = useState<string | null>(null);
  const done = () => {
    if (draft == null) return;
    const t = draft.trim();
    setDraft(null);
    if (!t) return onChange(undefined);
    const left = Number(t.includes(":") ? (+t.split(":")[0] * 60 + +t.split(":")[1]) : t);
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
        className="h-8 w-16 rounded-md border bg-background px-2 text-right text-sm tabular-nums text-foreground max-sm:h-11"
      />
      秒才按
    </span>
  );
}
