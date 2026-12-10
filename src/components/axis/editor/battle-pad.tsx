"use client";

// 排軸頁: 出招鍵 —— 照遊戲的戰鬥畫面下方 (2026-12-10 使用者:「手機板想要直接比照遊戲介面 下面三支拍組 然後按技能 然後就會把軸打出來
//   然後可以顯示中間的拍組倒數」)
//   三對排一排: 選中的那一對展開 (四招在四個角、中間是拍招六角 + 同步倒數), 另外兩對收成小卡 (點了換那一對); 最下面是計量槽
//   顯示的都是「下一招要接的那個位置」的狀態 (引擎的 avail, sim-ntd7): 倒數 / 槽 / 剩幾次 / 能不能按 (遊戲裡不可能的一律擋, 點了說為什麼)
//   計量槽不夠不擋 (遊戲裡就是等槽滿再按, 引擎也是等), 只把格子畫成「要等」
//   長按 (滑鼠: 右鍵) = 看招式說明; 點 = 打進軸裡
import { Fragment, useEffect, useRef, useState } from "react";
import { Lock, Plus, Redo2, Undo2, X } from "lucide-react";
import { toast } from "sonner";

import { cardImageUrl } from "@/components/sync-pair-card";
import { typeIconUrl } from "@/data/sync-pairs";
import type { AxisDoc } from "@/lib/axis/doc";
import type { Avail, Cmd, EngineMove, EnginePair } from "@/lib/axis/engine-types";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";
import { typeOfId } from "../team/team-state";
import { ACTOR_BAR, clock } from "./format";

/** 下一招要接的那個位置的狀態 (axis-editor 算好給) */
export type PadState = {
  /** 引擎給的 (sim-ntd7); 舊引擎 / 還沒算出來 = null, 退回下面幾個粗估 */
  avail: Avail | null;
  cd: number | null;
  gauge: number | null;
  /** 這個位置之前每一招用了幾次 (`${actor}:${moveId}`) —— avail 沒有 left 時拿來算剩幾次 */
  used: Map<string, number>;
  /** 這個位置大約是第幾秒 (戰鬥 ms) */
  t: number | null;
  limit: number;
  /** 改了還沒重算完 */
  stale: boolean;
};

/** 三對的底色 (選中那一對的面板; 跟出招列表左邊那條同一組顏色) */
const PANEL = [
  "bg-sky-500/10 ring-sky-500/40",
  "bg-amber-500/10 ring-amber-500/40",
  "bg-emerald-500/10 ring-emerald-500/40",
] as const;

export function BattlePad({
  doc, pairs, catalogById, active, onActive, state, after, onClearAfter, onAdd, onEmpty, undo, redo, onUndo, onRedo, save,
}: {
  doc: AxisDoc;
  pairs: EnginePair[];
  catalogById: Map<string, ClientPairRecord>;
  active: number;
  onActive: (k: number) => void;
  state: PadState;
  /** 接在第幾招後面 (null = 最後) */
  after: number | null;
  onClearAfter: () => void;
  onAdd: (cmd: Cmd) => void;
  /** 點了空的拍組格 (還沒挑拍組) */
  onEmpty: (k: number) => void;
  undo: number;
  redo: number;
  onUndo: () => void;
  onRedo: () => void;
  save: "saved" | "saving" | "error";
}) {
  const [info, setInfo] = useState<{ k: number; m: EngineMove | "sync" } | null>(null);
  const cur = Math.min(active, Math.max(0, doc.team.length - 1));
  const engineFor = (k: number) => (pairs[k]?.id === doc.team[k]?.id ? pairs[k] : null);

  // 說明卡: 點任何地方收起來
  useEffect(() => {
    if (!info) return;
    const off = () => setInfo(null);
    const t = setTimeout(() => window.addEventListener("pointerdown", off, { once: true }), 0);
    return () => {
      clearTimeout(t);
      window.removeEventListener("pointerdown", off);
    };
  }, [info]);

  const cap = Math.max(6, Math.ceil(state.gauge ?? 0));

  return (
    <div data-axis="move-pad" className="relative select-none">
      {/* 上面一條: 復原 / 重做 · 接在哪裡 (大約幾秒) · 存檔 */}
      <div className="flex h-9 items-center gap-1 px-1 text-xs text-muted-foreground">
        <IconBtn label="復原 (Ctrl+Z)" disabled={!undo} onClick={onUndo}>
          <Undo2 className="size-4" />
        </IconBtn>
        <IconBtn label="重做 (Ctrl+Shift+Z)" disabled={!redo} onClick={onRedo}>
          <Redo2 className="size-4" />
        </IconBtn>
        {after != null ? (
          <button type="button" onClick={onClearAfter} className="flex min-w-0 items-center gap-1 rounded-full bg-primary/10 px-2 py-1 text-primary pointer-coarse:min-h-9" title="改成接在最後">
            <span className="truncate">接在第 {after + 1} 招後面</span>
            <X className="size-3.5 shrink-0" />
          </button>
        ) : (
          <span className="truncate px-1">接在最後</span>
        )}
        {state.t != null && <span className="shrink-0 tabular-nums">· 約 {clock(state.limit, state.t)}</span>}
        <span className={cn("ml-auto shrink-0", save === "error" && "text-destructive")}>{save === "saving" ? "儲存中…" : save === "error" ? "沒存到" : "已儲存"}</span>
      </div>

      <div className={cn("flex items-stretch gap-1.5 transition-opacity", state.stale && "opacity-80")}>
        {[0, 1, 2].map((k) => {
          const p = doc.team[k];
          if (!p) return <EmptySlot key={k} onClick={() => onEmpty(k)} first={k === doc.team.length} />;
          const rec = catalogById.get(p.id);
          const e = engineFor(k);
          const expanded = (
            <Expanded
              k={k}
              rec={rec}
              e={e}
              state={state}
              current={k === cur}
              onAdd={(cmd) => {
                onActive(k);
                onAdd(cmd);
              }}
              onInfo={(m) => setInfo({ k, m })}
            />
          );
          // 手機照遊戲: 只展開一對, 另外兩對收成小卡; 桌機夠寬 = 三對都展開 (少點一下)
          if (k === cur) return <Fragment key={k}>{expanded}</Fragment>;
          return (
            <Fragment key={k}>
              <span className="contents lg:hidden">
                <Collapsed k={k} rec={rec} e={e} state={state} onClick={() => onActive(k)} />
              </span>
              <span className="hidden min-w-0 flex-1 lg:flex">{expanded}</span>
            </Fragment>
          );
        })}
      </div>

      <GaugeBar gauge={state.gauge} cap={cap} />

      {info && <InfoCard pair={engineFor(info.k)} m={info.m} k={info.k} />}
    </div>
  );
}

function IconBtn({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} title={label} aria-label={label} className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-accent disabled:opacity-30 pointer-coarse:size-10">
      {children}
    </button>
  );
}

function Face({ rec, className }: { rec: ClientPairRecord | undefined; className?: string }) {
  return rec ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={cardImageUrl(rec)} alt="" draggable={false} className={cn("object-cover object-top", className)} />
  ) : (
    <span className={cn("block bg-muted", className)} />
  );
}

/** 拍招能不能按 (引擎的 avail 優先; 沒有就看倒數) */
function syncOk(state: PadState, k: number): { ok: boolean; why: string | null } {
  const a = state.avail;
  if (a?.sync?.length) return { ok: !!a.sync[k], why: a.syncWhy?.[k] ?? null };
  const cd = a?.cd ?? state.cd;
  if (cd != null && cd > 0) return { ok: false, why: `同步倒數還剩 ${cd}` };
  return { ok: true, why: null };
}

/** 一招能不能按 / 剩幾次 / 要幾格 */
function moveOk(state: PadState, k: number, m: EngineMove): { ok: boolean; why: string | null; left: number | null; cost: number; wait: boolean } {
  const a = state.avail?.moves?.[k]?.[m.moveId];
  const gauge = state.avail?.gauge ?? state.gauge;
  if (a) return { ok: a.ok, why: a.why ?? null, left: a.left, cost: a.cost, wait: gauge != null && gauge < a.cost };
  const used = state.used.get(`${k}:${m.moveId}`) ?? 0;
  const left = m.uses != null ? Math.max(0, m.uses - used) : null;
  return { ok: left !== 0, why: left === 0 ? "沒有次數" : null, left, cost: m.gauge, wait: gauge != null && gauge < m.gauge };
}

function EmptySlot({ onClick, first }: { onClick: () => void; first: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "grid w-16 shrink-0 place-items-center rounded-2xl border-2 border-dashed text-muted-foreground transition-colors hover:border-primary/60 hover:text-foreground active:scale-95 sm:w-20",
        first ? "min-h-40 flex-1" : "min-h-40",
      )}
      aria-label="加拍組"
    >
      <span className="flex flex-col items-center gap-1 text-[11px]">
        <Plus className="size-5" />
        加拍組
      </span>
    </button>
  );
}

/** 收起來的那兩對: 頭像 + 四顆小點 (能按 / 不能) + 拍招好了亮金色 */
function Collapsed({ k, rec, e, state, onClick }: { k: number; rec: ClientPairRecord | undefined; e: EnginePair | null; state: PadState; onClick: () => void }) {
  const base = e?.moves.filter((m) => !m.extra).slice(0, 4) ?? [];
  const sync = syncOk(state, k);
  return (
    <button
      type="button"
      onClick={onClick}
      title={e?.name}
      aria-label={`換成 ${e?.name ?? `第 ${k + 1} 對`}`}
      className="relative flex w-16 shrink-0 flex-col overflow-hidden rounded-2xl border bg-card text-left transition-transform hover:-translate-y-0.5 active:scale-95 sm:w-20"
    >
      <span className="grid grid-cols-2 gap-1 p-1.5">
        {base.map((m) => {
          const s = moveOk(state, k, m);
          return <span key={m.moveId} className={cn("aspect-square rounded-full", s.ok ? (m.trainer ? "bg-foreground/25" : "bg-foreground/40") : "bg-muted dark:bg-foreground/15")} />;
        })}
      </span>
      <Face rec={rec} className="mt-auto h-20 w-full" />
      <span className={cn("absolute inset-x-0 bottom-0 h-1", ACTOR_BAR[k])} />
      {sync.ok && <span className="absolute right-1 top-1/2 size-2.5 -translate-y-1/2 rounded-full bg-amber-400 shadow-[0_0_0_3px_rgb(251_191_36/0.3)]" title="拍招好了" />}
    </button>
  );
}

/** 選中的那一對: 四招在四個角, 中間拍招六角 */
function Expanded({
  k, rec, e, state, current, onAdd, onInfo,
}: {
  k: number; rec: ClientPairRecord | undefined; e: EnginePair | null; state: PadState;
  /** 下面隊伍設定攤開的就是這一對 (桌機三對都展開時標出來) */
  current: boolean;
  onAdd: (cmd: Cmd) => void; onInfo: (m: EngineMove | "sync") => void;
}) {
  if (!e) {
    return (
      <div className={cn("flex min-h-40 min-w-0 flex-1 items-center justify-center rounded-2xl ring-1", PANEL[k])}>
        <span className="skeleton h-28 w-40 rounded-xl" />
      </div>
    );
  }
  const base = e.moves.filter((m) => !m.extra).slice(0, 4);
  const extra = e.moves.filter((m) => m.extra || !base.includes(m));
  const sync = syncOk(state, k);
  const cd = state.avail?.cd ?? state.cd;
  const syncType = typeOfId(e.sync.typeId);
  return (
    <div className={cn("relative min-w-0 flex-1 overflow-hidden rounded-2xl p-2 ring-1", PANEL[k], current && "lg:ring-2")}>
      {/* 背景淡淡的頭像 (遊戲的面板也是那一對的圖) */}
      <Face rec={rec} className="pointer-events-none absolute -right-3 bottom-0 h-full w-28 opacity-[0.12] [mask-image:linear-gradient(to_left,black,transparent)]" />
      <div className="relative grid grid-cols-2 gap-x-11 gap-y-2 sm:gap-x-14">
        {base.map((m) => (
          <MoveKey key={m.moveId} m={m} s={moveOk(state, k, m)} onPress={() => onAdd({ actor: k, moveId: m.moveId })} onInfo={() => onInfo(m)} />
        ))}
        <SyncHex
          ok={sync.ok}
          why={sync.why}
          cd={cd}
          type={syncType}
          onPress={() => onAdd({ actor: k, sync: true, wait: true })}
          onInfo={() => onInfo("sync")}
        />
      </div>
      {extra.length > 0 && (
        <div className="relative mt-2 flex flex-wrap gap-1">
          {extra.map((m) => {
            const s = moveOk(state, k, m);
            return (
              <PressButton
                key={m.moveId}
                ok={s.ok}
                why={s.why}
                onPress={() => onAdd({ actor: k, moveId: m.moveId })}
                onInfo={() => onInfo(m)}
                className="inline-flex h-8 items-center gap-1 rounded-full border bg-card/80 px-2.5 text-xs pointer-coarse:h-10"
              >
                <span className="max-w-[9rem] truncate">{m.name}</span>
                {s.cost > 0 && <Pips n={s.cost} wait={s.wait} />}
              </PressButton>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** 按下去會「啵」一下 (遊戲按鈕的回饋); 不能按的點了說為什麼; 長按 / 右鍵看說明 */
function PressButton({
  ok, why, onPress, onInfo, className, children, label,
}: {
  ok: boolean; why: string | null; onPress: () => void; onInfo: () => void; className?: string; children: React.ReactNode; label?: string;
}) {
  const [ping, setPing] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const long = useRef(false);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  return (
    <button
      type="button"
      aria-disabled={!ok}
      aria-label={label}
      title={!ok && why ? why : undefined}
      onPointerDown={(ev) => {
        if (ev.pointerType === "mouse" && ev.button !== 0) return;
        long.current = false;
        clear();
        timer.current = setTimeout(() => {
          long.current = true;
          onInfo();
        }, 450);
      }}
      onPointerUp={clear}
      onPointerLeave={clear}
      onPointerCancel={clear}
      onContextMenu={(ev) => {
        ev.preventDefault();
        clear();
        long.current = true;
        onInfo();
      }}
      onClick={() => {
        if (long.current) return void (long.current = false);
        if (!ok) return void toast(why ?? "現在不能按");
        setPing((n) => n + 1);
        onPress();
      }}
      className={cn("relative transition-transform active:scale-95 [-webkit-touch-callout:none]", !ok && "cursor-not-allowed", className)}
    >
      {children}
      {ping > 0 && <span key={ping} aria-hidden className="pointer-events-none absolute inset-0 animate-tap-ripple rounded-[inherit] bg-foreground/20 motion-reduce:hidden" />}
    </button>
  );
}

/** 計量槽格數 (招式上面那幾條) */
function Pips({ n, wait }: { n: number; wait?: boolean }) {
  return (
    <span className="inline-flex gap-[2px]" title={wait ? `要 ${n} 格, 現在不夠 (會等槽滿再按)` : `要 ${n} 格`}>
      {Array.from({ length: Math.min(6, Math.ceil(n)) }, (_, i) => (
        <span key={i} className={cn("h-1 w-2 rounded-full", wait ? "bg-sky-500/35" : "bg-sky-500")} />
      ))}
    </span>
  );
}

function MoveKey({ m, s, onPress, onInfo }: { m: EngineMove; s: ReturnType<typeof moveOk>; onPress: () => void; onInfo: () => void }) {
  return (
    <PressButton
      ok={s.ok}
      why={s.why}
      onPress={onPress}
      onInfo={onInfo}
      label={m.name}
      className={cn(
        "mx-auto flex aspect-square w-full max-w-[5.5rem] flex-col items-center justify-center gap-0.5 rounded-full border-2 px-1.5 text-center shadow-sm",
        m.trainer ? "border-foreground/15 bg-card" : "border-foreground/20 bg-background",
        !s.ok && "opacity-45 grayscale",
      )}
    >
      <span className="flex h-2 items-center">{s.cost > 0 ? <Pips n={s.cost} wait={s.wait} /> : null}</span>
      <span className="line-clamp-2 break-all text-[11px] font-semibold leading-tight sm:text-xs">{m.name}</span>
      <span className="h-3.5 text-[10px] tabular-nums leading-none text-muted-foreground">
        {s.left != null && m.uses != null ? `${s.left}/${m.uses}` : m.unlock ? <Lock className="inline size-3" /> : ""}
      </span>
      {!s.ok && <X aria-hidden className="absolute inset-0 m-auto size-3/4 text-foreground/30" strokeWidth={1.5} />}
    </PressButton>
  );
}

/** 中間的拍招六角: 好了 = 金色發亮; 還沒 = 灰的, 下面寫倒數 */
function SyncHex({ ok, why, cd, type, onPress, onInfo }: { ok: boolean; why: string | null; cd: number | null; type: ReturnType<typeof typeOfId>; onPress: () => void; onInfo: () => void }) {
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center">
      <div className="pointer-events-auto flex flex-col items-center">
        <PressButton ok={ok} why={why} onPress={onPress} onInfo={onInfo} label="拍招" className="rounded-xl">
          <svg viewBox="0 0 100 90" className={cn("h-12 w-[3.35rem] drop-shadow-sm sm:h-14 sm:w-16", ok && "animate-[pulse_2.4s_ease-in-out_infinite] motion-reduce:animate-none")} aria-hidden>
            <polygon points="26,3 74,3 97,45 74,87 26,87 3,45" className={ok ? "fill-amber-400 stroke-amber-600" : "fill-muted stroke-foreground/25"} strokeWidth="4" />
          </svg>
          <span className="absolute inset-0 grid place-items-center">
            {type ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={typeIconUrl(type)} alt="" className={cn("size-6", !ok && "opacity-50 grayscale")} draggable={false} />
            ) : (
              <span className="text-xs font-bold">拍</span>
            )}
          </span>
        </PressButton>
        <span className={cn("mt-0.5 h-4 text-sm font-bold tabular-nums leading-none", ok ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground")}>
          {ok ? "拍招" : cd != null && cd > 0 ? cd : ""}
        </span>
      </div>
    </div>
  );
}

/** 最下面的計量槽 (一般 6 格; 有加上限的被動時照實際的格數) */
function GaugeBar({ gauge, cap }: { gauge: number | null; cap: number }) {
  return (
    <div className="mt-2 flex h-3 gap-1 px-1" title={gauge != null ? `計量槽 ${gauge.toFixed(2).replace(/\.?0+$/, "")} 格` : "計量槽"}>
      {Array.from({ length: cap }, (_, i) => {
        const fill = gauge == null ? 0 : Math.max(0, Math.min(1, gauge - i));
        return (
          <span key={i} className="relative flex-1 overflow-hidden rounded-sm bg-muted">
            <span className="absolute inset-y-0 left-0 bg-sky-500 transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${fill * 100}%` }} />
          </span>
        );
      })}
    </div>
  );
}

/** 長按看說明 */
function InfoCard({ pair, m, k }: { pair: EnginePair | null; m: EngineMove | "sync"; k: number }) {
  if (!pair) return null;
  const name = m === "sync" ? pair.sync.name : m.name;
  const desc = m === "sync" ? pair.sync.desc : m.desc;
  const meta = m === "sync" ? ["拍招"] : [m.power ? `威力 ${m.power}` : null, m.gauge ? `計量槽 ${m.gauge}` : null, m.uses ? `${m.uses} 次` : null, m.charge ? "蓄力" : null, m.unlock ? `🔒 ${m.unlock}` : null];
  return (
    <div role="dialog" className="absolute inset-x-1 bottom-full z-30 mb-2 animate-rise-in rounded-xl border bg-popover p-3 text-sm shadow-lg">
      <div className="flex items-center gap-2">
        <span className={cn("h-4 w-1 rounded-full", ACTOR_BAR[k])} />
        <span className="font-semibold">{name}</span>
        <span className="ml-auto text-xs text-muted-foreground">{meta.filter(Boolean).join(" · ")}</span>
      </div>
      {desc && <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">{desc}</p>}
    </div>
  );
}
