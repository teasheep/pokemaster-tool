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
//       訓練家招式 = 遊戲的藍綠 (TRAINER_MOVE_HEX); 字照遊戲是白字 + 深色陰影
//       (12/13 起顏色照遊戲截格 lib/axis/move-colors.ts, 不再用站上的 TYPE_HEX —— 使用者「瞪眼應該是灰色的」)
//     拍招六角 = 四招正中間 (遊戲裡四招的圓圍著中間那顆六角, 倒數寫在六角上); 頭像那一行只剩人
//     「每一對一個顏色」照舊不要 —— 顏色跟著招式走, 不跟著人走
//   2026-12-12 第四輪 使用者:「招式顏色超醜」「拍招擺在中間一定要那麼寬那麼醜嗎? 能不能是有個六角的外框 然後其他四招是切一個斜角跟他切齊的樣式」
//     「點了招式以後…卡一下 然後所有東西動一下 畫面閃一下」
//     → 招式 = 屬性本色 (上亮下暗一點點 + 白字深描邊; 12/13 使用者「跟屬性顏色貼近」, globals.css .ax-key-fill), 拍招 = 正中間一顆正六角外框, 四招切口沿著六角的邊 (.ax-key)
//       算的期間不再整塊淡掉; 按下去那一刻就扣次數 / 計量槽 (axis-editor 的樂觀狀態, lib/axis/stale.ts)
//   2026-12-13 使用者:「瞪眼應該是灰色的 你再看看遊戲影片那些的好不好 顏色再調整一下 然後中間拍招可不可以也像遊戲一點」
//     → 照本機片庫的出招盤截格 (對照表 C:\code\team\axis-tool\move-colors-1213.md):
//       招式 = 遊戲的屬性色 (MOVE_TYPE_HEX: 一般灰 / 格鬥橘 / 龍藍綠…); 用完 / 不能按 = 暗的藍灰 (遊戲的「0/1」); 計量槽不夠 = 同一個顏色暗一階 (遊戲也是)
//       計量槽格子 = 遊戲的青色小格; 拍招六角 = 遊戲那一顆: 還沒好 = 深色金屬六角 + 屬性圖 + 倒數數字掛在六角下緣 (白字深描邊), 好了 = 彩虹六角 + 亮黃外圈
import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, Lock, Plus, Redo2, TriangleAlert, Undo2, X } from "lucide-react";
import { toast } from "sonner";

import type { AxisDoc } from "@/lib/axis/doc";
import { MOVE_TYPE_HEX, TRAINER_MOVE_HEX, typeGlyphUrl } from "@/lib/axis/move-colors";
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

/** 一招的顏色: 訓練家招式 = 遊戲的藍綠; 寶可夢的招式 = 招式屬性的遊戲色 (變化招式也照屬性; 色票在 lib/axis/move-colors.ts)
 *  typeId = 那一刻真的用的屬性 (被動換過屬性 = 引擎 avail 的 type, 遊戲的鍵也是換過的顏色); 沒給 = 招式原本的 */
export function moveHex(m: Pick<EngineMove, "trainer" | "typeId">, typeId: number | null = m.typeId): string {
  if (m.trainer) return TRAINER_MOVE_HEX;
  const t = typeOfId(typeId);
  return t ? MOVE_TYPE_HEX[t] : TRAINER_MOVE_HEX;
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

  // 計量槽幾格: 只會變多 (照現在的值算的話, 按下去先扣槽 → 少一格 → 引擎算完又多一格 = 整條寬度跳兩次)
  const [cap, setCap] = useState(6);
  const need = Math.ceil(state.gauge ?? 0);
  if (need > cap) setCap(need);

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
          <button type="button" className={cn(iconBtn, "-ml-1")} title="復原 Ctrl+Z" aria-label="復原" disabled={!undo} onClick={onUndo}>
            <Undo2 className="size-4" />
          </button>
          <button type="button" className={iconBtn} title="重做 Ctrl+Shift+Z" aria-label="重做" disabled={!redo} onClick={onRedo}>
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
          {/* 我方全體的場地 / 效果: 前面一條細線, 跟「接在第 N 招後面」分開 (12/13 gym: 兩顆計時的膠囊跟它混在一起, 看不出是誰的) */}
          {fieldIcons && (
            <>
              <span aria-hidden className="mx-1.5 h-4 w-px shrink-0 bg-(--ax-line) lg:mx-3" />
              <span className="flex min-w-0 overflow-hidden">{fieldIcons}</span>
            </>
          )}
          <span className="ml-auto flex shrink-0 items-center gap-0.5">
            {tools}
            <SaveMark save={save} />
            {doc.team.length > 0 && (
              <button
                type="button"
                className={cn(iconBtn, "-mr-1 lg:hidden")}
                onClick={() => setFolded((f) => !f)}
                aria-expanded={!folded}
                title={folded ? "打開出招鍵" : "收起出招鍵"}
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
        <div className={cn("grid grid-cols-3 grid-rows-[auto_auto_auto] gap-x-1.5 gap-y-1.5 sm:gap-x-2.5 lg:gap-x-5", folded && "max-lg:hidden")}>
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
          title={e?.name ?? name}
          data-fx-ally={k}
          className="flex min-w-0 flex-1 items-center gap-1 rounded-xl p-0.5 pr-1 text-left transition-colors duration-150 hover:bg-(--ax-fill-2) pointer-coarse:min-h-10 @[8rem]:gap-1.5 @[8rem]:pr-2 @[11rem]:gap-2"
        >
          <PairFace rec={rec} rarity={e?.state.currentRarity} className="size-6 @[11rem]:size-7" />
          <span className="min-w-0 truncate text-xs font-semibold @[11rem]:text-sm">{name}</span>
        </button>
      </div>
      <div className="min-w-0 self-start">{status}</div>
      {!readOnly && (
        <Keys
          k={k} e={e} state={state} onAdd={onAdd} onInfo={onInfo}
          sync={e && <SyncHex k={k} ok={sync.ok} why={sync.why} cd={cd} type={typeOfId(state.avail?.syncType?.[k] ?? e.sync.typeId)} onPress={() => onAdd({ actor: k, sync: true, wait: true })} onInfo={() => onInfo("sync")} />}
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
function moveOk(state: PadState, k: number, m: EngineMove): { ok: boolean; why: string | null; left: number | null; cost: number; wait: boolean; type: number | null } {
  const a = state.avail?.moves?.[k]?.[m.moveId];
  const gauge = state.avail?.gauge ?? state.gauge;
  if (a) return { ok: a.ok, why: a.why ?? null, left: a.left, cost: a.cost, wait: gauge != null && gauge < a.cost, type: a.type ?? m.typeId };
  const used = state.used.get(`${k}:${m.moveId}`) ?? 0;
  const left = m.uses != null ? Math.max(0, m.uses - used) : null;
  return { ok: left !== 0, why: left === 0 ? "沒有次數" : null, left, cost: m.gauge, wait: gauge != null && gauge < m.gauge, type: m.typeId };
}

/** 一對的四招 + 正中間的拍招六角 (2026-12-12 第四輪 使用者:「拍招擺在中間一定要那麼寬那麼醜嗎? 能不能是有個六角的外框 然後其他四招是切一個斜角跟他切齊的樣式」)
 *  四招 = 2×2 (招式欄 1 左上 / 2 右上 / 3 左下 / 4 右下, 照遊戲), 中間不再多一欄: 六角疊在四格相接的地方, 每一格靠六角的那一角切掉,
 *  切口沿著六角的邊 (幾何在 globals.css 的 .ax-key); 上面兩格 = 名字在上、次數在下, 下面兩格反過來 —— 切口那一角只放得下短的那一行
 *  招式欄以外的 (太晶…) 排在下面一排 */
const CORNERS = ["tl", "tr", "bl", "br"] as const;
type Corner = (typeof CORNERS)[number];
function Keys({ k, e, state, onAdd, onInfo, sync }: { k: number; e: EnginePair | null; state: PadState; onAdd: (cmd: Cmd) => void; onInfo: (m: EngineMove | "sync") => void; sync?: React.ReactNode }) {
  if (!e) {
    return (
      <div className="@container" aria-hidden>
        <div className="ax-keys">
          {CORNERS.map((c) => <span key={c} data-c={c} className="ax-key skeleton h-12 rounded-[9px] lg:h-14 lg:rounded-[11px]" />)}
          <span className="ax-hex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <HexShape className="fill-(--ax-fill) stroke-(--ax-line)" />
          </span>
        </div>
      </div>
    );
  }
  const base = e.moves.filter((m) => !m.extra).slice(0, 4);
  const extra = e.moves.filter((m) => m.extra || !base.includes(m));
  return (
    <div className="@container space-y-1">
      <div className="ax-keys">
        {CORNERS.map((c, i) => {
          const m = base[i];
          return m ? (
            <MoveBar key={m.moveId} corner={c} m={m} s={moveOk(state, k, m)} onPress={() => onAdd({ actor: k, moveId: m.moveId })} onInfo={() => onInfo(m)} />
          ) : (
            <span key={`e${i}`} data-c={c} className="ax-key h-12 rounded-[9px] bg-(--ax-fill) lg:h-14 lg:rounded-[11px]" />
          );
        })}
        {sync}
      </div>
      {/* 招式欄以外的 (極巨 / 太晶…): 在那一對的欄裡置中, 對齊中間的六角 (12/13 使用者「極巨招跟太晶招還是置中 比置左好一點」) */}
      {extra.length > 0 && (
        <div className="flex flex-wrap justify-center gap-1">
          {extra.map((m) => {
            const s = moveOk(state, k, m);
            return (
              <PressButton
                key={m.moveId}
                ok={s.ok}
                why={s.why}
                onPress={() => onAdd({ actor: k, moveId: m.moveId })}
                onInfo={() => onInfo(m)}
                ripple="bg-white/25"
                style={{ "--mv": moveHex(m, s.type) } as React.CSSProperties}
                className={cn("ax-key-fill inline-flex h-7 max-w-full items-center gap-1 rounded-full px-2.5 text-[10px] pointer-coarse:h-9 @[11rem]:text-[11px]", !s.ok && "ax-key-off")}
              >
                <span className="max-w-[9rem] truncate font-semibold">{m.name}</span>
                {s.left != null && m.uses != null && <span className="tabular-nums text-white/75">{s.left}/{m.uses}</span>}
              </PressButton>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** 按下去會「啵」一下 (遊戲按鈕的回饋): pointerdown 那一刻就縮 + 亮, 不等任何計算; 不能按的點了說為什麼; 長按 / 右鍵看說明 */
function PressButton({
  ok, why, onPress, onInfo, className, style, children, label, ripple = "bg-foreground/15", ...rest
}: {
  ok: boolean; why: string | null; onPress: () => void; onInfo: () => void; className?: string; style?: React.CSSProperties; children: React.ReactNode; label?: string;
  /** 漣漪的顏色 (深色的招式鍵用白的) */
  ripple?: string;
  "data-c"?: Corner;
  /** 出招回饋的錨點: 還在倒數的拍招六角 (fx-play.ts 在旁邊跳 −1) */
  "data-fx-cd"?: string;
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
      {...rest}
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
      className={cn(
        "relative outline-none transition-[scale,filter,opacity] duration-150 ease-(--ax-ease) focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/70 active:scale-[0.96] [-webkit-touch-callout:none]",
        !ok && "cursor-not-allowed",
        className,
      )}
    >
      {children}
      {ping > 0 && <span key={ping} aria-hidden className={cn("pointer-events-none absolute inset-0 animate-tap-ripple rounded-[inherit] motion-reduce:hidden", ripple)} />}
    </button>
  );
}

/** 計量槽格數 (遊戲招式上面那一排青色小格, 深色描邊); 槽不夠 = 空心 (會等槽滿再按) */
function Pips({ n, wait }: { n: number; wait?: boolean }) {
  return (
    <span className="inline-flex shrink-0 gap-[1.5px] @[11rem]:gap-[2px]" title={`要 ${n} 格`}>
      {Array.from({ length: Math.min(6, Math.ceil(n)) }, (_, i) => (
        <span key={i} className={cn("ax-pip h-[6px] w-[2.5px] rounded-[1px] @[11rem]:h-[4px] @[11rem]:w-[6px] @[11rem]:rounded-[1.5px]", wait && "ax-pip-wait")} />
      ))}
    </span>
  );
}

/** 一招: 深的屬性色塊 (遊戲的出招盤是深色的招式 + 白字, 不是亮的平塗) —— 名稱 (窄欄兩行) + 計量槽格數 / 威力 (寬欄才寫) / 剩幾次
 *  corner = 在 2×2 的哪一格 (切口在靠六角的那一角) */
function MoveBar({ m, s, corner, onPress, onInfo }: { m: EngineMove; s: ReturnType<typeof moveOk>; corner: Corner; onPress: () => void; onInfo: () => void }) {
  const locked = !s.ok && !!m.unlock;
  const top = corner[0] === "t";
  const left = corner[1] === "l";
  return (
    <PressButton
      ok={s.ok}
      why={s.why}
      onPress={onPress}
      onInfo={onInfo}
      label={m.name}
      ripple="bg-white/25"
      data-c={corner}
      style={{ "--mv": moveHex(m, s.type) } as React.CSSProperties}
      className={cn(
        "ax-key ax-key-fill flex h-12 w-full min-w-0 justify-between rounded-[9px] px-1.5 py-1.5 text-left @[11rem]:px-2.5 pointer-coarse:h-[3.25rem] lg:h-14 lg:rounded-[11px]",
        top ? "flex-col" : "flex-col-reverse",
        !s.ok ? "ax-key-off" : s.wait && "ax-key-wait",
      )}
    >
      <span
        className={cn(
          "line-clamp-2 break-all text-[10px] leading-[1.2] @[7rem]:text-[10.5px] @[11rem]:line-clamp-1 @[11rem]:text-xs @[11rem]:leading-tight lg:@[11rem]:line-clamp-2 lg:@[11rem]:text-[13px]",
          // 寬欄的名字可能兩行, 第二行會碰到切口: 靠六角那一側留切口的平邊那麼寬
          left ? "@[11rem]:pr-(--lx)" : "@[11rem]:pl-(--lx)",
          m.category === "status" ? "font-medium" : "font-semibold",
        )}
      >
        {m.name}
      </span>
      {/* 次數那一行: 剩幾次貼著六角那一側 (讓開切口 --mx), 計量槽格數 / 威力靠外側; 左邊兩格倒過來排 + safe = 放不下時往外側溢出, 不會壓到六角 */}
      <span className={cn("flex h-2.5 items-center gap-[3px] text-[9.5px] tabular-nums leading-none text-white/75 @[11rem]:gap-1.5 @[11rem]:text-[10px]", left ? "flex-row-reverse pr-(--mx)" : "pl-(--mx)", "justify-end-safe")}>
        {s.left != null && m.uses != null && <span className={cn("shrink-0", left ? "ml-auto" : "mr-auto", s.left > 0 && "text-white")}>{s.left}/{m.uses}</span>}
        {locked && <Lock className="size-2.5 shrink-0" />}
        {m.power > 0 && <span className="hidden @[11rem]:inline">{m.power}</span>}
        {s.cost > 0 && <Pips n={s.cost} wait={s.wait} />}
      </span>
    </PressButton>
  );
}

/** 正六角 (平頂, 寬:高 = 2:√3) —— 出招鍵正中間那一顆; 四招的切口照這個形狀算 (globals.css .ax-key) */
function HexShape({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 86.6" className="absolute inset-0 size-full overflow-visible" aria-hidden>
      <polygon points="25,2 75,2 98,43.3 75,84.6 25,84.6 2,43.3" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" className={className} />
    </svg>
  );
}

/** 拍招 = 正中間一顆六角, 照遊戲 (12/13 使用者:「中間拍招可不可以也像遊戲一點」; 截格 C:\code\team\axis-tool\move-colors-1213.md):
 *  還沒好 = 深色金屬六角 + 淺色斜面 + 屬性圖, 倒數數字掛在六角下緣 (白字深描邊, 一半在六角外);
 *  好了 = 彩虹六角 + 亮黃外圈 (剛變成可以按時亮一下, 之後留一圈光), 數字拿掉 */
const HEX_PTS = "25,2 75,2 98,43.3 75,84.6 25,84.6 2,43.3";
const HEX_IN = "28.5,8 71.5,8 91.5,43.3 71.5,78.6 28.5,78.6 8.5,43.3";
function SyncFace({ ok }: { ok: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <svg viewBox="0 0 100 86.6" className="absolute inset-0 size-full overflow-visible" aria-hidden>
      <defs>
        <linearGradient id={`${id}m`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6f8a93" />
          <stop offset="0.5" stopColor="#4a616a" />
          <stop offset="1" stopColor="#33464e" />
        </linearGradient>
        <linearGradient id={`${id}r`} x1="0.05" y1="0" x2="0.95" y2="1">
          <stop offset="0" stopColor="#ffc4e6" />
          <stop offset="0.2" stopColor="#fff1a1" />
          <stop offset="0.4" stopColor="#c4f5b8" />
          <stop offset="0.6" stopColor="#a6e2ff" />
          <stop offset="0.8" stopColor="#d4c1ff" />
          <stop offset="1" stopColor="#ffc4e6" />
        </linearGradient>
        <radialGradient id={`${id}h`} cx="0.5" cy="0.15" r="0.7">
          <stop offset="0" stopColor="#fff" stopOpacity={ok ? 0.55 : 0.28} />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <polygon points={HEX_PTS} fill={`url(#${id}${ok ? "r" : "m"})`} stroke={ok ? "#f2ea5e" : "#24343a"} strokeWidth={ok ? 2.4 : 1.6} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <polygon points={HEX_IN} fill={`url(#${id}h)`} stroke={ok ? "rgb(255 255 255 / 0.7)" : "rgb(178 200 206 / 0.55)"} strokeWidth="1" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
function SyncHex({ k, ok, why, cd, type, onPress, onInfo }: { k: number; ok: boolean; why: string | null; cd: number | null; type: ReturnType<typeof typeOfId>; onPress: () => void; onInfo: () => void }) {
  const counting = !ok && cd != null && cd > 0;
  return (
    <PressButton
      ok={ok}
      why={why}
      onPress={onPress}
      onInfo={onInfo}
      label={counting ? `拍招 倒數 ${cd}` : "拍招"}
      data-fx-cd={counting ? String(k) : undefined}
      className="ax-hex absolute left-1/2 top-1/2 z-10 grid -translate-x-1/2 -translate-y-1/2 place-items-center"
    >
      {/* key 換了 = 重新掛載 = 動畫重播: 只在 ok 變成 true 的那一刻 */}
      <span key={ok ? "on" : "off"} className={cn("absolute inset-0", ok && "ax-sync-ready")}>
        <SyncFace ok={ok} />
      </span>
      {type ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={typeGlyphUrl(type)} alt="" className={cn("relative size-[54%] drop-shadow-[0_1px_1px_rgb(0_0_0/0.4)]", counting && "-translate-y-[9%]")} draggable={false} />
      ) : (
        <span className="relative text-[10px] font-bold text-white">拍</span>
      )}
      {/* 倒數: 掛在六角下緣, 一半在外面 (遊戲的位置) */}
      {counting && <span className="ax-cd absolute left-1/2 top-[64%] -translate-x-1/2 text-[13px] font-extrabold leading-none tabular-nums @[11rem]:text-[16px] lg:@[15rem]:text-lg">{cd}</span>}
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
          <span key={i} className="ax-gauge-slot relative flex-1 overflow-hidden rounded-full">
            <span
              className={cn("absolute inset-0 origin-left rounded-full transition-transform duration-300 ease-(--ax-ease) motion-reduce:transition-none", fill >= 1 ? "ax-gauge-full" : "ax-gauge-part")}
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
