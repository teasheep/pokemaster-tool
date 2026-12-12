"use client";

// 排軸頁: 出招鍵 —— 照遊戲的戰鬥畫面下方 (2026-12-10 使用者:「手機板想要直接比照遊戲介面 下面三支拍組 然後按技能 然後就會把軸打出來
//   然後可以顯示中間的拍組倒數」)
//   2026-12-11 使用者:「點招式的區塊跟遊戲做的再像一點 不要那麼多框框」「像 poma UI 就比較接近遊戲」「顏色 框線 背景圖這些我們就可以弄得簡約一點」
//   → 照 sim 的招式盤 (poma-sim site/web/src/game/move-pad.tsx): 招式 = 實心長條 (名稱 + 計量槽 / 威力 / 次數), 拍招 = 六角 + 倒數
//     顏色只留一種: 拍招可以放 = 金色; 其他一律黑白灰 (三對不再各有一個顏色, 也沒有底色面板 / 背景頭像)
//   2026-12-11 同日 (第二版):「我想要三隻拍組都能直接點 不要切」「中間的可操作區太少難用了」
//     → 三對並排, 一對一欄: 頭像 + 名字 (點了開那一對的設定) + 拍招六角 / 這一刻的狀態圖 / 四招 2×2
//     手機與桌機同一個版面, 欄寬不同 (欄是 @container: 窄的時候招式名稱兩行、不寫威力)
//     不要再改回「頁籤切換、只攤開一對」—— 那是第一版, 使用者否決了
//   每一對的設定摘要 (潛能 / 石盤 / 裝備 / 迎擊 / 打了幾成) 在「隊伍」(桌機右欄 / 手機的「隊伍」modal), 這裡不放
//   顯示的都是「下一招要接的那個位置」的狀態 (引擎的 avail, sim-ntd7): 倒數 / 槽 / 剩幾次 / 能不能按 (遊戲裡不可能的一律擋, 點了說為什麼)
//   計量槽不夠不擋 (遊戲裡就是等槽滿再按, 引擎也是等), 只把那幾格畫成空心
//   長按 (滑鼠: 右鍵) = 看招式說明; 點 = 打進軸裡
//   readOnly (別人的軸): 只有頭像 + 狀態圖, 沒有出招鍵
//   2026-12-12 使用者:「AI 味很重」「icon 大小的調度 操作的流暢度」「一點點的高級動效」→
//     頭像 = 整組拍組的卡面 (第三輪; 上午那版的訓練家胸像被否決); 招式鍵 = 墨色 8% 的實心塊, 按下去縮一點 + 漣漪; 拍招剛好了亮一下 (只播那一次);
//     上面那一條: 復原 / 重做 · (選了某一招才有)「接在第 N 招後面」· 我方場地圖 (手機只畫圖) · 隊伍 · 存檔狀態 (圖示);
//     手機多一顆「收起出招鍵」: 只看軸的時候把下面整塊收掉, 出招列表就有整個螢幕
//   2026-12-12 第三輪 使用者:「招式的顏色 底色或外框什麼的 跟遊戲一樣吧 然後拍招放中間」「就是訓練家招式會是藍色那種 各屬性招式會有不同顏色」
//     → 照遊戲的出招盤 (帳號實打的畫面, poma-sim data/video/emu): 寶可夢的招式 = 招式屬性的顏色 (變化招式也是, 例: 大晴天 = 火的紅),
//       訓練家招式 = 遊戲的藍綠 (TRAINER_MOVE_HEX); 屬性色用站上既有的 TYPE_HEX, 不另配一組。字照遊戲是白字 + 深色陰影
//     拍招六角 = 四招正中間 (遊戲裡四招的圓圍著中間那顆六角, 倒數寫在六角上); 頭像那一行只剩人
//     「每一對一個顏色」照舊不要 —— 顏色跟著招式走, 不跟著人走
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, Lock, Plus, Redo2, TriangleAlert, Undo2, X } from "lucide-react";
import { toast } from "sonner";

import { TYPE_HEX } from "@/components/gym/export-image";
import { typeIconUrl } from "@/data/sync-pairs";
import type { AxisDoc } from "@/lib/axis/doc";
import type { Avail, Cmd, EngineMove, EnginePair } from "@/lib/axis/engine-types";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";
import { PairFace } from "../face";
import { typeOfId } from "../team/team-state";
import { iconBtn } from "../ui";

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

/** 訓練家招式的顏色 = 遊戲出招盤上的藍綠 (C15 實打畫面取樣: 傷藥 / 果然厲害 / 木子果 都是這個色) */
export const TRAINER_MOVE_HEX = "#3f8ea2";
/** 一招的顏色: 訓練家招式 = 藍綠; 寶可夢的招式 = 招式屬性 (變化招式也照屬性) */
export function moveHex(m: Pick<EngineMove, "trainer" | "typeId">): string {
  if (m.trainer) return TRAINER_MOVE_HEX;
  const t = typeOfId(m.typeId);
  return t ? TYPE_HEX[t] : TRAINER_MOVE_HEX;
}

export function BattlePad({
  doc, pairs, catalogById, state, after, onClearAfter, onAdd, onEmpty, undo, redo, onUndo, onRedo, save, readOnly, onOpenPair, tools, status, above, fieldIcons,
}: {
  doc: AxisDoc;
  pairs: EnginePair[];
  catalogById: Map<string, ClientPairRecord>;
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
  /** 別人的軸: 只看隊伍, 沒有出招鍵 */
  readOnly?: boolean;
  /** 點頭像 = 開那一對的設定 */
  onOpenPair?: (k: number) => void;
  /** 上面那一條右邊的按鈕 (隊伍: 每一對的設定摘要 / 整隊裝備 / 帶入我的練度) */
  tools?: React.ReactNode;
  /** 頭像底下: 這一對這一刻的狀態圖 */
  status?: (k: number) => React.ReactNode;
  /** 三對上面一排 (遊戲畫面左下: 鬥陣 / 計量槽加速 / 減傷) */
  above?: React.ReactNode;
  /** 手機: 我方場地圖 (只有圖) 畫在上面那一條; 桌機用 above (圖 + 名字一排) */
  fieldIcons?: React.ReactNode;
}) {
  const [info, setInfo] = useState<{ k: number; m: EngineMove | "sync" } | null>(null);
  // 手機: 收起出招鍵 (只看軸)
  const [folded, setFolded] = useState(false);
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
      {/* 上面一條: 復原 / 重做 · 接在哪裡 · 隊伍 · 存檔 (不寫幾秒: 2026-12-11 使用者「不用讓使用者知道幾秒」) */}
      {readOnly ? (
        <div className="flex h-10 items-center gap-1 text-xs text-(--ax-sub)">
          {fieldIcons && <span className="flex min-w-0 overflow-hidden">{fieldIcons}</span>}
          <span className="ml-auto flex items-center gap-1">{tools}</span>
        </div>
      ) : (
        <div className="flex h-10 items-center gap-0.5 text-xs text-(--ax-sub)">
          <button type="button" className={cn(iconBtn, "-ml-1")} title="復原 (Ctrl+Z)" aria-label="復原" disabled={!undo} onClick={onUndo}>
            <Undo2 className="size-4" />
          </button>
          <button type="button" className={iconBtn} title="重做 (Ctrl+Shift+Z)" aria-label="重做" disabled={!redo} onClick={onRedo}>
            <Redo2 className="size-4" />
          </button>
          {after != null && (
            <button
              type="button"
              onClick={onClearAfter}
              className="ml-1 flex shrink-0 animate-fade-in items-center gap-1 whitespace-nowrap rounded-full bg-foreground py-1 pl-2.5 pr-1.5 text-[11px] font-medium text-background transition-transform duration-150 active:scale-95 pointer-coarse:min-h-8"
              title="改成接在最後"
            >
              <span><span className="max-sm:hidden">接在</span>第 {after + 1} 招後<span className="max-sm:hidden">面</span></span>
              <X className="size-3.5 shrink-0 opacity-70" />
            </button>
          )}
          {fieldIcons && <span className="ml-1.5 flex min-w-0 overflow-hidden lg:ml-3">{fieldIcons}</span>}
          <span className="ml-auto flex shrink-0 items-center gap-0.5">
            {tools}
            <SaveMark save={save} />
            {doc.team.length > 0 && (
              <button
                type="button"
                className={cn(iconBtn, "-mr-1 lg:hidden")}
                onClick={() => setFolded((f) => !f)}
                aria-expanded={!folded}
                title={folded ? "打開出招鍵" : "收起出招鍵 (只看軸)"}
                aria-label={folded ? "打開出招鍵" : "收起出招鍵"}
              >
                <ChevronDown className={cn("size-4 transition-transform duration-200 ease-(--ax-ease)", folded && "rotate-180")} />
              </button>
            )}
          </span>
        </div>
      )}
      {above && <div className={cn("max-lg:hidden")}>{above}</div>}

      {doc.team.length ? (
        // 三對並排 (2026-12-11 使用者:「三隻拍組都能直接點 不要切」)
        // 三欄共用列高 (subgrid): 某一對的狀態圖多一排時, 三對的招式還是對齊在同一條線上
        <div className={cn("grid grid-cols-3 grid-rows-[auto_auto_auto] gap-x-1.5 gap-y-1.5 transition-opacity duration-200 sm:gap-x-2.5 lg:gap-x-5", state.stale && "opacity-70", folded && "max-lg:hidden")}>
          {[0, 1, 2].map((k) => {
            const p = doc.team[k];
            if (!p) {
              return readOnly || k !== doc.team.length ? (
                <span key={k} className="row-span-3" />
              ) : (
                <button
                  key={k}
                  type="button"
                  onClick={() => onEmpty(k)}
                  className="row-span-3 flex min-h-32 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-foreground/15 text-xs text-(--ax-sub) transition-colors duration-150 hover:bg-(--ax-fill) hover:text-foreground"
                >
                  <Plus className="size-4" />
                  加拍組
                </button>
              );
            }
            return (
              <PairColumn
                key={k}
                k={k}
                rec={catalogById.get(p.id)}
                e={engineFor(k)}
                state={state}
                readOnly={readOnly}
                onOpenPair={onOpenPair}
                status={status?.(k)}
                onAdd={onAdd}
                onInfo={(m) => setInfo({ k, m })}
              />
            );
          })}
        </div>
      ) : (
        !readOnly && (
          <button type="button" onClick={() => onEmpty(0)} className="flex h-[5.75rem] w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-foreground/15 text-sm text-(--ax-sub) transition-colors duration-150 hover:bg-(--ax-fill) hover:text-foreground">
            <Plus className="size-4" />
            先挑拍組
          </button>
        )
      )}

      {!readOnly && <GaugeBar gauge={state.gauge} cap={cap} className={cn(folded && "max-lg:hidden")} />}

      {info && <InfoCard pair={engineFor(info.k)} m={info.m} />}
    </div>
  );
}

/** 一對一欄: 頭像 + 名字 (點了開設定) / 狀態圖 / 四招 2×2 + 正中間的拍招六角 (+ 招式欄以外的: 太晶…) */
function PairColumn({
  k, rec, e, state, readOnly, onOpenPair, status, onAdd, onInfo,
}: {
  k: number; rec: ClientPairRecord | undefined; e: EnginePair | null; state: PadState; readOnly?: boolean;
  onOpenPair?: (k: number) => void; status?: React.ReactNode; onAdd: (cmd: Cmd) => void; onInfo: (m: EngineMove | "sync") => void;
}) {
  // 只寫人名: 「小光（冠軍）」的括號在窄欄裡會被切成「小光（冠…」, 全名在 title
  const name = pairShortName(rec, e?.name, k);
  const sync = syncOk(state, k);
  const cd = state.avail?.cd ?? state.cd;
  return (
    // @container 不能掛在這一層: container-type 會帶 layout containment, subgrid 就失效 (三對的招式又對不齊) —— 掛在要查寬度的那幾塊自己身上
    <div className="row-span-3 grid min-w-0 grid-rows-subgrid">
      <div className="@container flex min-w-0 items-center gap-1">
        <button
          type="button"
          onClick={() => onOpenPair?.(k)}
          title={`${e?.name ?? name} —— 練度 / 石盤 / 潛能 / 裝備`}
          className="flex min-w-0 flex-1 items-center gap-1 rounded-xl p-0.5 pr-1 text-left transition-colors duration-150 hover:bg-(--ax-fill-2) pointer-coarse:min-h-10 @[8rem]:gap-1.5 @[8rem]:pr-2 @[11rem]:gap-2"
        >
          <PairFace rec={rec} rarity={e?.state.currentRarity} className="size-7 @[8rem]:size-8 @[11rem]:size-9" />
          <span className="min-w-0 truncate text-xs font-semibold @[11rem]:text-sm">{name}</span>
        </button>
      </div>
      <div className="min-w-0 self-start">{status}</div>
      {!readOnly && (
        <Keys
          k={k} e={e} state={state} onAdd={onAdd} onInfo={onInfo}
          sync={e && <SyncHex ok={sync.ok} why={sync.why} cd={cd} type={typeOfId(e.sync.typeId)} onPress={() => onAdd({ actor: k, sync: true, wait: true })} onInfo={() => onInfo("sync")} />}
        />
      )}
    </div>
  );
}

/** 出招鍵 / 隊伍的人名: 訓練家名, 括號 (服裝 / 季節) 切掉 */
export function pairShortName(rec: ClientPairRecord | undefined, engineName: string | undefined, k: number): string {
  return (rec?.trainerNameZh ?? engineName?.split(/\s*&\s*/)[0] ?? "").replace(/\s*[（(][^（(]*[）)]\s*$/, "") || `第 ${k + 1} 對`;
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

/** 一對的四招: 照遊戲 —— 招式欄 1 左上 / 2 右上 / 3 左下 / 4 右下, 拍招六角在四招正中間; 招式欄以外的 (太晶…) 排下面 */
const KEY_GRID = "grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] grid-rows-2 items-center gap-x-[3px] gap-y-[3px] @[11rem]:gap-x-1.5 @[11rem]:gap-y-1.5";
const KEY_POS = ["col-start-1 row-start-1", "col-start-3 row-start-1", "col-start-1 row-start-2", "col-start-3 row-start-2"];
function Keys({ k, e, state, onAdd, onInfo, sync }: { k: number; e: EnginePair | null; state: PadState; onAdd: (cmd: Cmd) => void; onInfo: (m: EngineMove | "sync") => void; sync?: React.ReactNode }) {
  if (!e) {
    return (
      <div className="@container" aria-hidden>
        <div className={KEY_GRID}>
          {[0, 1, 2, 3].map((i) => <span key={i} className={cn("skeleton h-12 rounded-[9px] lg:h-14 lg:rounded-[11px]", KEY_POS[i])} />)}
          <span className="skeleton col-start-2 row-span-2 row-start-1 aspect-[10/9] w-7 rounded-[30%] @[11rem]:w-10" />
        </div>
      </div>
    );
  }
  const base = e.moves.filter((m) => !m.extra).slice(0, 4);
  const extra = e.moves.filter((m) => m.extra || !base.includes(m));
  return (
    <div className="@container space-y-1">
      <div className={KEY_GRID}>
        {[0, 1, 2, 3].map((i) => {
          const m = base[i];
          return m ? (
            <MoveBar key={m.moveId} className={KEY_POS[i]} m={m} s={moveOk(state, k, m)} onPress={() => onAdd({ actor: k, moveId: m.moveId })} onInfo={() => onInfo(m)} />
          ) : (
            <span key={`e${i}`} className={cn("h-12 rounded-[9px] bg-(--ax-fill) lg:h-14 lg:rounded-[11px]", KEY_POS[i])} />
          );
        })}
        <span className="col-start-2 row-span-2 row-start-1 grid place-items-center">{sync}</span>
      </div>
      {extra.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {extra.map((m) => {
            const s = moveOk(state, k, m);
            return (
              <PressButton
                key={m.moveId}
                ok={s.ok}
                why={s.why}
                onPress={() => onAdd({ actor: k, moveId: m.moveId })}
                onInfo={() => onInfo(m)}
                style={{ "--mv": moveHex(m) } as React.CSSProperties}
                className={cn("inline-flex h-7 max-w-full items-center gap-1 rounded-full px-2 text-[10px] text-white pointer-coarse:h-9 @[11rem]:text-[11px]", MOVE_FILL, !s.ok && MOVE_OFF)}
              >
                <span className="max-w-[9rem] truncate font-semibold [text-shadow:var(--mv-ink)]">{m.name}</span>
                {s.left != null && m.uses != null && <span className="tabular-nums text-white/80">{s.left}/{m.uses}</span>}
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
  ok, why, onPress, onInfo, className, style, children, label,
}: {
  ok: boolean; why: string | null; onPress: () => void; onInfo: () => void; className?: string; style?: React.CSSProperties; children: React.ReactNode; label?: string;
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
      style={style}
      title={!ok && why ? why : label}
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
      className={cn("relative outline-none transition-[scale,background-color,opacity,filter] duration-150 ease-(--ax-ease) focus-visible:ring-2 focus-visible:ring-foreground/30 active:scale-[0.96] [-webkit-touch-callout:none]", !ok && "cursor-not-allowed", className)}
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
        <span key={i} className={cn("h-1 w-1.5 rounded-full", wait ? "ring-1 ring-inset ring-white/70" : "bg-white/90 shadow-[0_0_0_0.5px_rgb(0_0_0/0.2)]")} />
      ))}
    </span>
  );
}

/** 招式的底: --mv (招式的顏色) 上淡下深, 上緣一道亮邊; 白字 + 深色陰影 (遊戲是白字描邊) */
const MOVE_FILL =
  "[--mv-ink:0_1px_1.5px_rgb(0_0_0/0.45)] bg-[linear-gradient(to_bottom,color-mix(in_oklab,var(--mv)_86%,white),color-mix(in_oklab,var(--mv)_82%,black))] shadow-[inset_0_1px_0_rgb(255_255_255/0.28),inset_0_-1px_0_rgb(0_0_0/0.12)] hover:brightness-[1.06]";
/** 現在不能按: 遊戲裡是整顆暗下去 */
const MOVE_OFF = "opacity-45 saturate-[.35]";

/** 一招: 招式顏色的實心塊 —— 名稱 (窄欄兩行) + 計量槽格數 / 威力 (寬欄才寫) / 剩幾次 */
function MoveBar({ m, s, onPress, onInfo, className }: { m: EngineMove; s: ReturnType<typeof moveOk>; onPress: () => void; onInfo: () => void; className?: string }) {
  const locked = !s.ok && !!m.unlock;
  return (
    <PressButton
      ok={s.ok}
      why={s.why}
      onPress={onPress}
      onInfo={onInfo}
      label={m.name}
      style={{ "--mv": moveHex(m) } as React.CSSProperties}
      className={cn(
        "flex h-12 w-full min-w-0 flex-col justify-between rounded-[9px] px-1 py-1.5 text-left text-white @[11rem]:px-2.5 pointer-coarse:h-[3.25rem] lg:h-14 lg:rounded-[11px]",
        MOVE_FILL,
        !s.ok && MOVE_OFF,
        className,
      )}
    >
      <span
        className={cn(
          "line-clamp-2 break-all text-[10px] leading-[1.2] [text-shadow:var(--mv-ink)] @[7rem]:text-[10.5px] @[11rem]:line-clamp-1 @[11rem]:pr-1.5 @[11rem]:text-xs @[11rem]:leading-tight lg:@[11rem]:line-clamp-2 lg:@[11rem]:text-[13px]",
          m.category === "status" ? "font-medium" : "font-semibold",
        )}
      >
        {m.name}
      </span>
      <span className="flex h-2.5 items-center gap-1.5 text-[9.5px] tabular-nums leading-none text-white/75 [text-shadow:var(--mv-ink)] @[11rem]:text-[10px]">
        {s.cost > 0 && <Pips n={s.cost} wait={s.wait} />}
        {m.power > 0 && <span className="hidden @[11rem]:inline">{m.power}</span>}
        {s.left != null && m.uses != null && <span className={cn("ml-auto", s.left > 0 && "text-white")}>{s.left}/{m.uses}</span>}
      </span>
      {locked && <Lock className="absolute right-1 top-1 size-2.5 text-white/80" />}
    </PressButton>
  );
}

/** 拍招六角 (四招正中間, 跟遊戲一樣): 好了 = 金色 + 屬性圖示 (剛變成可以按時亮一下); 還沒 = 灰色 + 倒數 */
function SyncHex({ ok, why, cd, type, onPress, onInfo }: { ok: boolean; why: string | null; cd: number | null; type: ReturnType<typeof typeOfId>; onPress: () => void; onInfo: () => void }) {
  const counting = !ok && cd != null && cd > 0;
  return (
    <PressButton ok={ok} why={why} onPress={onPress} onInfo={onInfo} label={counting ? `拍招 (倒數 ${cd})` : "拍招"} className="grid aspect-[10/9] w-7 shrink-0 place-items-center rounded-[30%] @[11rem]:w-10 lg:@[14rem]:w-12">
      {/* key 換了 = 重新掛載 = 動畫重播: 只在 ok 變成 true 的那一刻 */}
      <svg key={ok ? "on" : "off"} viewBox="0 0 100 90" className={cn("absolute inset-0 size-full", ok && "ax-sync-ready")} aria-hidden>
        <polygon points={HEX_POINTS} strokeWidth="4" strokeLinejoin="round" className={ok ? "fill-(--ax-sync) stroke-(--ax-sync-ink)" : "fill-(--ax-fill-2) stroke-foreground/10"} />
      </svg>
      {counting ? (
        <span className="relative text-xs font-bold tabular-nums text-(--ax-sub) @[11rem]:text-sm">{cd}</span>
      ) : type ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={typeIconUrl(type)} alt="" className={cn("relative size-[48%]", !ok && "opacity-45 grayscale")} draggable={false} />
      ) : (
        <span className="relative text-[10px] font-bold">拍</span>
      )}
    </PressButton>
  );
}

/** 最下面的計量槽 (一般 6 格; 有加上限的被動時照實際的格數) */
function GaugeBar({ gauge, cap, className }: { gauge: number | null; cap: number; className?: string }) {
  return (
    <div className={cn("mt-3 flex h-1.5 gap-1", className)} title={gauge != null ? `計量槽 ${gauge.toFixed(2).replace(/\.?0+$/, "")} 格` : "計量槽"}>
      {Array.from({ length: cap }, (_, i) => {
        const fill = gauge == null ? 0 : Math.max(0, Math.min(1, gauge - i));
        return (
          <span key={i} className="relative flex-1 overflow-hidden rounded-full bg-(--ax-fill-2)">
            <span
              className={cn("absolute inset-0 origin-left rounded-full transition-transform duration-300 ease-(--ax-ease) motion-reduce:transition-none", fill >= 1 ? "bg-foreground/70" : "bg-foreground/40")}
              style={{ transform: `scaleX(${fill})` }}
            />
          </span>
        );
      })}
    </div>
  );
}

/** 存檔狀態 (圖示; 沒存到才寫字) */
function SaveMark({ save }: { save: "saved" | "saving" | "error" }) {
  if (save === "error")
    return (
      <span className="inline-flex items-center gap-1 px-1 text-[11px] font-medium text-destructive">
        <TriangleAlert className="size-3.5" />沒存到
      </span>
    );
  return (
    // 手機: 存好了就不佔位置 (上面那一條要放 復原 / 重做 / 接在哪 / 場地圖 / 隊伍 / 收起)
    <span className={cn("grid size-8 place-items-center text-(--ax-faint)", save === "saved" && "max-lg:hidden")} title={save === "saving" ? "儲存中…" : "已儲存"} aria-label={save === "saving" ? "儲存中" : "已儲存"} role="status">
      {save === "saving" ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
    </span>
  );
}

/** 長按看說明 */
function InfoCard({ pair, m }: { pair: EnginePair | null; m: EngineMove | "sync" }) {
  if (!pair) return null;
  const name = m === "sync" ? pair.sync.name : m.name;
  const desc = m === "sync" ? pair.sync.desc : m.desc;
  const meta = m === "sync" ? ["拍招"] : [m.power ? `威力 ${m.power}` : null, m.gauge ? `計量槽 ${m.gauge}` : null, m.uses ? `${m.uses} 次` : null, m.charge ? "蓄力" : null, m.unlock ? `🔒 ${m.unlock}` : null];
  return (
    <div role="dialog" className="absolute inset-x-0 bottom-full z-30 mb-2 animate-rise-in rounded-xl bg-popover p-3 text-sm shadow-[0_8px_30px_-8px_rgb(0_0_0/0.25)] ring-1 ring-(--ax-line)">
      <div className="flex items-baseline gap-2">
        <span className="font-semibold">{name}</span>
        <span className="ml-auto flex gap-2 text-xs text-(--ax-sub)">{meta.filter(Boolean).map((x) => <span key={String(x)}>{x}</span>)}</span>
      </div>
      {desc && <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-(--ax-sub)">{desc}</p>}
    </div>
  );
}
