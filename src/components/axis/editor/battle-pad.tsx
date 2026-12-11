"use client";

// 排軸頁: 出招鍵 —— 照遊戲的戰鬥畫面下方 (2026-12-10 使用者:「手機板想要直接比照遊戲介面 下面三支拍組 然後按技能 然後就會把軸打出來
//   然後可以顯示中間的拍組倒數」)
//   2026-12-11 使用者:「點招式的區塊跟遊戲做的再像一點 不要那麼多框框」「像 poma UI 就比較接近遊戲」「顏色 框線 背景圖這些我們就可以弄得簡約一點」
//   → 照 sim 的招式盤 (poma-sim site/web/src/game/move-pad.tsx): 四招 = 四角的長條 (名稱 + 計量槽 / 威力 / 次數), 中間拍招六角 + 倒數
//     顏色只留一種: 拍招可以放 = 金色; 其他一律黑白灰 (三對不再各有一個顏色, 也沒有底色面板 / 背景頭像)
//   上面一排三個頭像 = 換哪一對 (手機只攤開那一對; 桌機三對並排, 頭像是各自的標頭); 最下面計量槽
//   顯示的都是「下一招要接的那個位置」的狀態 (引擎的 avail, sim-ntd7): 倒數 / 槽 / 剩幾次 / 能不能按 (遊戲裡不可能的一律擋, 點了說為什麼)
//   計量槽不夠不擋 (遊戲裡就是等槽滿再按, 引擎也是等), 只把那幾格畫成空心
//   長按 (滑鼠: 右鍵) = 看招式說明; 點 = 打進軸裡
import { useEffect, useRef, useState } from "react";
import { Lock, Plus, Redo2, Undo2, X } from "lucide-react";
import { toast } from "sonner";

import { cardImageUrl } from "@/components/sync-pair-card";
import { typeIconUrl } from "@/data/sync-pairs";
import type { AxisDoc } from "@/lib/axis/doc";
import type { Avail, Cmd, EngineMove, EnginePair } from "@/lib/axis/engine-types";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";
import { typeOfId } from "../team/team-state";
import { clock } from "./format";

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

/** 拍招六角 (平頂) —— 出招列表的拍招也用同一個形狀 */
export const HEX_POINTS = "26,3 74,3 97,45 74,87 26,87 3,45";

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
      <div className="flex h-9 items-center gap-0.5 text-xs text-muted-foreground">
        <IconBtn label="復原 (Ctrl+Z)" disabled={!undo} onClick={onUndo}>
          <Undo2 className="size-4" />
        </IconBtn>
        <IconBtn label="重做 (Ctrl+Shift+Z)" disabled={!redo} onClick={onRedo}>
          <Redo2 className="size-4" />
        </IconBtn>
        {after != null ? (
          <button type="button" onClick={onClearAfter} className="ml-1 flex min-w-0 items-center gap-1 rounded-full bg-foreground px-2 py-0.5 text-background pointer-coarse:min-h-8" title="改成接在最後">
            <span className="truncate">接在第 {after + 1} 招後面</span>
            <X className="size-3.5 shrink-0" />
          </button>
        ) : (
          <span className="ml-1 truncate">接在最後</span>
        )}
        {state.t != null && <span className="shrink-0 tabular-nums">· {clock(state.limit, state.t)}</span>}
        <span className={cn("ml-auto shrink-0 pr-1", save === "error" && "text-destructive")}>{save === "saving" ? "儲存中…" : save === "error" ? "沒存到" : "已儲存"}</span>
      </div>

      {/* 換哪一對: 三個頭像 (桌機 = 三塊招式盤各自的標頭) */}
      <div role="tablist" aria-label="拍組" className="grid grid-cols-3 gap-1.5 lg:gap-4">
        {[0, 1, 2].map((k) => {
          const p = doc.team[k];
          if (!p)
            return (
              <button
                key={k}
                type="button"
                onClick={() => onEmpty(k)}
                className="flex h-10 items-center justify-center gap-1 rounded-xl text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <Plus className="size-4" />
                加拍組
              </button>
            );
          const rec = catalogById.get(p.id);
          const e = engineFor(k);
          const ready = syncOk(state, k).ok;
          // 頁籤只寫人名: 「小光（冠軍）」的括號在窄頁籤裡會被切成「小光（冠…」, 全名在 title 與下面的出招鍵上
          const name = (rec?.trainerNameZh ?? e?.name.split(/\s*&\s*/)[0] ?? "").replace(/\s*[（(][^（(]*[）)]\s*$/, "") || `第 ${k + 1} 對`;
          return (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={k === cur}
              onClick={() => onActive(k)}
              title={e?.name}
              className={cn(
                "flex h-10 min-w-0 items-center gap-1.5 rounded-xl px-1 text-left text-xs transition-colors",
                k === cur ? "bg-muted font-semibold text-foreground" : "text-muted-foreground hover:bg-muted/60",
              )}
            >
              <span className="relative shrink-0">
                <Face rec={rec} className={cn("size-8 rounded-lg", k !== cur && "opacity-70 lg:opacity-100")} />
                {ready && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-amber-400 ring-2 ring-card" title="拍招好了" />}
              </span>
              <span className="min-w-0 truncate">{name}</span>
            </button>
          );
        })}
      </div>

      <div className={cn("mt-2 transition-opacity lg:grid lg:grid-cols-3 lg:gap-4", state.stale && "opacity-70")}>
        {[0, 1, 2].map((k) => {
          const p = doc.team[k];
          // 手機照遊戲: 只攤開一對; 桌機夠寬 = 三對都攤開 (少點一下)
          const hide = k !== cur && "hidden lg:block";
          if (!p) return <div key={k} className={cn(hide, "max-lg:hidden")} />;
          return (
            <div key={k} className={cn(hide)}>
              <Keys
                k={k}
                e={engineFor(k)}
                state={state}
                onAdd={(cmd) => {
                  onActive(k);
                  onAdd(cmd);
                }}
                onInfo={(m) => setInfo({ k, m })}
              />
            </div>
          );
        })}
        {!doc.team.length && (
          <button type="button" onClick={() => onEmpty(0)} className="flex h-[5.75rem] w-full items-center justify-center gap-1 rounded-xl bg-muted/60 text-sm text-muted-foreground lg:col-span-3">
            <Plus className="size-4" />
            先挑拍組
          </button>
        )}
      </div>

      <GaugeBar gauge={state.gauge} cap={cap} />

      {info && <InfoCard pair={engineFor(info.k)} m={info.m} />}
    </div>
  );
}

function IconBtn({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} title={label} aria-label={label} className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-muted disabled:opacity-30 pointer-coarse:size-10">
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

/** 一對的招式盤: 四角長條 (招式欄 1 左上 / 2 右上 / 3 左下 / 4 右下), 中間拍招六角; 招式欄以外的 (太晶…) 排下面一行 */
function Keys({ k, e, state, onAdd, onInfo }: { k: number; e: EnginePair | null; state: PadState; onAdd: (cmd: Cmd) => void; onInfo: (m: EngineMove | "sync") => void }) {
  if (!e) {
    return (
      <div className="mx-auto grid max-w-[18rem] grid-cols-2 gap-x-12 gap-y-1.5" aria-hidden>
        {[0, 1, 2, 3].map((i) => <span key={i} className="skeleton h-11 rounded-xl" />)}
      </div>
    );
  }
  const base = e.moves.filter((m) => !m.extra).slice(0, 4);
  const extra = e.moves.filter((m) => m.extra || !base.includes(m));
  const sync = syncOk(state, k);
  const cd = state.avail?.cd ?? state.cd;
  return (
    <div className="space-y-1.5">
      <div className="relative mx-auto grid max-w-[18rem] grid-cols-2 gap-x-12 gap-y-1.5">
        {[0, 1, 2, 3].map((i) => {
          const m = base[i];
          return m ? (
            <MoveBar key={m.moveId} m={m} s={moveOk(state, k, m)} onPress={() => onAdd({ actor: k, moveId: m.moveId })} onInfo={() => onInfo(m)} />
          ) : (
            <span key={`e${i}`} className="h-11 rounded-xl bg-muted/40" />
          );
        })}
        <SyncHex ok={sync.ok} why={sync.why} cd={cd} type={typeOfId(e.sync.typeId)} onPress={() => onAdd({ actor: k, sync: true, wait: true })} onInfo={() => onInfo("sync")} />
      </div>
      {extra.length > 0 && (
        <div className="flex flex-wrap justify-center gap-1.5">
          {extra.map((m) => {
            const s = moveOk(state, k, m);
            return (
              <PressButton
                key={m.moveId}
                ok={s.ok}
                why={s.why}
                onPress={() => onAdd({ actor: k, moveId: m.moveId })}
                onInfo={() => onInfo(m)}
                className={cn("inline-flex h-8 max-w-full items-center gap-1.5 rounded-full bg-muted px-3 text-[11px] hover:bg-accent pointer-coarse:h-10", !s.ok && "opacity-40")}
              >
                <span className="max-w-[9rem] truncate font-semibold">{m.name}</span>
                {s.cost > 0 && <Pips n={s.cost} wait={s.wait} />}
                {s.left != null && m.uses != null && <span className="tabular-nums text-muted-foreground">{s.left}/{m.uses}</span>}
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
      className={cn("relative transition-[scale,background-color] active:scale-95 [-webkit-touch-callout:none]", !ok && "cursor-not-allowed", className)}
    >
      {children}
      {ping > 0 && <span key={ping} aria-hidden className="pointer-events-none absolute inset-0 animate-tap-ripple rounded-[inherit] bg-foreground/15 motion-reduce:hidden" />}
    </button>
  );
}

/** 計量槽格數 (遊戲招式上面那一排小格); 槽不夠 = 空心 (會等槽滿再按) */
function Pips({ n, wait }: { n: number; wait?: boolean }) {
  return (
    <span className="inline-flex shrink-0 gap-0.5" title={wait ? `要 ${n} 格, 現在不夠 (會等槽滿再按)` : `要 ${n} 格`}>
      {Array.from({ length: Math.min(6, Math.ceil(n)) }, (_, i) => (
        <span key={i} className={cn("h-1 w-1.5 rounded-full", wait ? "ring-1 ring-inset ring-foreground/35" : "bg-foreground/45")} />
      ))}
    </span>
  );
}

function MoveBar({ m, s, onPress, onInfo }: { m: EngineMove; s: ReturnType<typeof moveOk>; onPress: () => void; onInfo: () => void }) {
  const locked = !s.ok && !!m.unlock;
  return (
    <PressButton
      ok={s.ok}
      why={s.why}
      onPress={onPress}
      onInfo={onInfo}
      label={m.name}
      className={cn(
        "flex h-11 w-full min-w-0 flex-col justify-center gap-1 rounded-xl bg-muted px-2.5 text-left hover:bg-accent pointer-coarse:h-12",
        !s.ok && "opacity-40",
      )}
    >
      <span className={cn("block truncate pr-2 text-xs leading-none lg:text-[11px]", m.category === "status" ? "font-medium" : "font-semibold")}>{m.name}</span>
      <span className="flex h-3 items-center gap-1.5 text-[10px] tabular-nums leading-none text-muted-foreground">
        {s.cost > 0 && <Pips n={s.cost} wait={s.wait} />}
        {m.power > 0 && <span>{m.power}</span>}
        {s.left != null && m.uses != null && <span className={cn("ml-auto", s.left > 0 && "text-foreground")}>{s.left}/{m.uses}</span>}
      </span>
      {locked && <Lock className="absolute right-1.5 top-1.5 size-2.5 text-muted-foreground" />}
    </PressButton>
  );
}

/** 中間的拍招六角: 好了 = 金色; 還沒 = 白底, 下面一顆黑色小膠囊寫倒數 */
function SyncHex({ ok, why, cd, type, onPress, onInfo }: { ok: boolean; why: string | null; cd: number | null; type: ReturnType<typeof typeOfId>; onPress: () => void; onInfo: () => void }) {
  return (
    <div className="absolute left-1/2 top-1/2 z-10 aspect-[10/9] w-11 -translate-x-1/2 -translate-y-1/2">
      <PressButton ok={ok} why={why} onPress={onPress} onInfo={onInfo} label="拍招" className="grid size-full place-items-center rounded-[30%]">
        <svg viewBox="0 0 100 90" className={cn("absolute inset-0 size-full", ok ? "drop-shadow-[0_0_6px_rgb(251_191_36/0.7)]" : "drop-shadow-sm")} aria-hidden>
          <polygon points={HEX_POINTS} strokeWidth="3" strokeLinejoin="round" className={ok ? "fill-amber-400 stroke-amber-600" : "fill-card stroke-border"} />
        </svg>
        {type ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={typeIconUrl(type)} alt="" className={cn("relative size-[46%]", !ok && "opacity-60 grayscale")} draggable={false} />
        ) : (
          <span className="relative text-[10px] font-bold">拍</span>
        )}
        {!ok && cd != null && cd > 0 && (
          <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-foreground px-1.5 text-[10px] font-semibold tabular-nums leading-4 text-background" title="同步倒數">
            {cd}
          </span>
        )}
      </PressButton>
    </div>
  );
}

/** 最下面的計量槽 (一般 6 格; 有加上限的被動時照實際的格數) */
function GaugeBar({ gauge, cap }: { gauge: number | null; cap: number }) {
  return (
    <div className="mt-3 flex h-1.5 gap-1" title={gauge != null ? `計量槽 ${gauge.toFixed(2).replace(/\.?0+$/, "")} 格` : "計量槽"}>
      {Array.from({ length: cap }, (_, i) => {
        const fill = gauge == null ? 0 : Math.max(0, Math.min(1, gauge - i));
        return (
          <span key={i} className="relative flex-1 overflow-hidden rounded-full bg-muted">
            <span className="absolute inset-y-0 left-0 bg-foreground/70 transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${fill * 100}%` }} />
          </span>
        );
      })}
    </div>
  );
}

/** 長按看說明 */
function InfoCard({ pair, m }: { pair: EnginePair | null; m: EngineMove | "sync" }) {
  if (!pair) return null;
  const name = m === "sync" ? pair.sync.name : m.name;
  const desc = m === "sync" ? pair.sync.desc : m.desc;
  const meta = m === "sync" ? ["拍招"] : [m.power ? `威力 ${m.power}` : null, m.gauge ? `計量槽 ${m.gauge}` : null, m.uses ? `${m.uses} 次` : null, m.charge ? "蓄力" : null, m.unlock ? `🔒 ${m.unlock}` : null];
  return (
    <div role="dialog" className="absolute inset-x-0 bottom-full z-30 mb-2 animate-rise-in rounded-xl bg-popover p-3 text-sm shadow-lg ring-1 ring-foreground/10">
      <div className="flex items-baseline gap-2">
        <span className="font-semibold">{name}</span>
        <span className="ml-auto text-xs text-muted-foreground">{meta.filter(Boolean).join(" · ")}</span>
      </div>
      {desc && <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">{desc}</p>}
    </div>
  );
}
