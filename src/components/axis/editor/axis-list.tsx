"use client";

// 排軸頁: 出招列表 (2026-12-10 使用者:「是不是沒有一定需要時間軸 因為只要套用就好」)
//   一列一招, 照時間排: 我方的招 + 敵方的出手 (插在中間, 跟遊戲裡看到的順序一樣)
//   2026-12-11 使用者:「不要那麼多框框」「整個頁面不要那麼多資訊 排軸的軸要簡單易懂 隨機RNG的部分要標清楚」→
//   - 一列沒有框: 時間 / 頭像 / 招式 / 傷害, 選中那一列才有底色
//   - 收起來的一列只寫「跟引擎不一樣的」效果: 差一點點沒吃到的 (點 = 套用) 與自己動過的 (手動 / 關掉);
//     照引擎吃到的效果點開那一列才列 (點 = 這一招不套用) —— 規則都在 lib/axis/spans.ts (動一招 = 那個效果整條釘下來, 沒動的照引擎)
//   - 會隨機的一律掛骰子 (要害的機率 / 指定要害 / 機率效果當作發生 / 麻痺不能動 / 傷害區間); 點開那一列, 隨機的開關收在同一區
//   2026-12-11 使用者:「每一招的廢話太多了 還要輸入幾秒 … 使用者不可能知道幾秒 … 系統怎麼算 就幫他排動就好」
//   「很多效果如果拍組沒有不需要顯示讓他加 … 對面麻痺不能動那要先前面有某一張讓他麻痺才可以」→
//   - 不給輸入秒數 (「倒數幾秒才按」12/11 拿掉; 「時機」—— 照影片晚按 / 等對面出招 —— 12/13 拿掉, 改成對手的招上下移); 時間欄只到秒、灰色, 只拿來看順序
//   - 「差一點」不寫差幾秒, 寫「晚一點才開始 / 剛結束」(使用者看不懂「中麻痺 差一點」); 點了就當作吃到 (引擎照樣算時間, 使用者只決定吃不吃得到)
//     只對引擎說會影響這一招的效果出 (rows[i].uses, sim 8d867ead); 點開那一招的「吃到的效果」也一樣
//   - 開關只在「這一招真的可能」時出現 (lib/axis/row-hints.ts): 要害 = 有機率才給; 機率效果 = 這一招 (或它的被動) 有機率效果才給, 上面寫是什麼;
//     麻痺不能動 = 引擎說輪到這一招時這一對麻痺中 (或可能麻痺中) 才給 (rows[i].para); 道館戰這類只有提示的模式, 收著那一列灰字寫「可能麻痺 30%」(滑過去 = 誰的哪一招)
//   - 天氣 / 場地 / 領域 / 鬥陣: 引擎給 rows[i].fx 就寫在那一列 (開 / 重新計時 / EX 延長 / 沒開成) —— 一般版重開 = 重新計時, EX 期間補同屬性的一般版 = 延長
//   - 招式說明與傷害怎麼算的收在「詳細」裡
//   點一列 = 選它 (新的一招接在它後面) + 看細節
//   2026-12-12 使用者:「排軸可以用 但非常不容易閱讀 重點 主次 體驗都很糟糕」→ 記錄紙的排法:
//   - 主次: 一級 = 招式名 + 傷害 (14px); 二級 = 頭像 (訓練家胸像, 不再是縮小的卡面); 三級 = 時間 / 效果 (11px, 淡)
//   - 傷害右邊一條細長條 = 這一招佔「這一份軸裡最痛的那一招」幾成 (拍招金色), 一路看下來就看得出節奏; 區間收進 title 與細節 (有區間 = 骰子)
//   - 敵方的出手 = 一條細分隔線 (磚紅字), 把我方的招切成一段一段 (= 遊戲裡的一巡)
//   - 選中 = 底色 + 底下一條「接在這裡」的線 (從左邊畫出來); 新的一招滑進來、底色亮一下再退掉
//   - 點開的那一招: 展開在那一列底下 (那一列 + 細節 = 一張卡); 手機 (< sm) = 底部抽屜 —— 出招列表在手機上只有 100-150px 高, 攤開就是小框捲動
//     (抽屜關掉照舊選著 = 新的一招接在它後面; 再點一下那一列 = 再打開)
//     2026-12-13 使用者:「中間這塊的使用體驗很差 沒有確實把層級還有跟其他東西分開 … 這個區域還要上下拉動的體驗真的很爛欸」
//     —— 原本桌機畫在右邊對手與出招鍵中間 (inspector portal): 1440×900 只有 150px 高, 在裡面捲、跟對手那一排黏在一起; 不要搬回去
//   2026-12-12 使用者:「麻毒燒睡凍 那些 都用icon 不要文字 文字真的好醜」→ 狀態 / 場地 / 領域 / 鬥陣 / 天氣一律畫遊戲的圖 (lib/axis/status-icons.ts), 名字在 title:
//   「龍之領域 沒開成」=「[龍之領域圖] 沒開成」、「可能麻痺 30%」=「🎲[麻痺圖] 30%」、「麻痺沒動」=「[麻痺圖] 沒動」
import { useEffect, useMemo, useRef, useState } from "react";
import { Popover } from "radix-ui";
import { ArrowRight, ChevronDown, Clapperboard, Dices, Hourglass, Plus, RotateCcw, RotateCw, X } from "lucide-react";

import { Collapse, Glide } from "@/components/motion";
import { followsVideoEnemy, forceOf, noShow, setForce, type AxisDoc } from "@/lib/axis/doc";
import { addFoe, canResetFoe, dragAddedFoe, dragAiFoe, dragVideoFoe, editsMove, hasAiFoes, removeAiFoe, removeAiFoeAdd, removeVideoFoe, resetVideoFoe, sentFoes, unplayedFoes, videoFoeIndex } from "@/lib/axis/foe-order";
import type { CancelRow, Chance, Cmd, EffectWindow, EnemyEdit, EnemyRow, EnginePair, EngineResult, EngineStageInfo, FoeMoves, FoeRow, Row, Span } from "@/lib/axis/engine-types";
import { amountOf, chanceName, chanceShown, chanceSource, critRunKey, critRuns, groupAllTargets, legacyForced, pickCounts, pickRunKey, pickRuns, screenOrder, setChances, setCmdChances, setFoeChances, setOpenChances, type ChanceGroup, type CritChance, type PickChance, possibleChances } from "@/lib/axis/chances";
import { colId, columnsOf, covers, effectiveSpans, isPinned, moveCmd, paint, patchCmd, removeCmd, resetEffect, type SpanCol } from "@/lib/axis/spans";
import { playedMove } from "@/lib/axis/pair-move";
import { fxText, fxWhy, paraHint, procsOf, skipView, usesEffect, zeroHit, type ParaHint, type Proc } from "@/lib/axis/row-hints";
import { battleIconSrc, effectIconFile, iconFileOf } from "@/lib/axis/status-icons";
import { aimable, nextTarget, SCREEN_ORDER } from "@/lib/axis/target";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";
import { PairFace, useMedia } from "../face";
import { AxisDialog } from "../dialog";
import { DialogTitle } from "@/components/ui/dialog";
import { chip, iconBtn, segGlide, segItem, segTrack } from "../ui";
import { moveColor, pairFullName } from "./battle-pad";
import { useRowDrag, type DragSrc } from "./row-drag";
import { MoveInfoDialog, type MoveInfoOf } from "./move-info";
import { clockS, rowRange, videoOff, wan, wanRange } from "./format";
import { rowVideoOff } from "@/lib/axis/video-gap";
import { StatusBadge, statusItem, type StatusItem } from "./live-state";

/** 引擎的敵人順序 */
const FOE_POS = ["中", "右", "左"];
/** 差幾毫秒以內算「差一點點」 */
const NEAR_MS = 3000;
/** 一列的欄: 時間 / 頭像 / 內容 / 傷害 (敵方那一列也照這個對齊) */
//   第 5 欄 = 每一列右邊固定的 × (12/14 「垃圾桶改成X 固定在右邊」; 列表可以改才有寬度: --ax-xcol 掛在 <ol> 上, 細節 / 抽屜的標題沒有)
const GRID = "grid grid-cols-[2rem_1.5rem_minmax(0,1fr)_auto_var(--ax-xcol,0px)] items-center gap-x-2.5 lg:grid-cols-[2.5rem_1.75rem_minmax(0,1fr)_auto_var(--ax-xcol,0px)] lg:gap-x-3.5";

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
  | { kind: "foe"; key: string; t: number; foe: number; n?: number; name: string; sync: boolean; enemy: EnemyRow | null; skipped: string | null; chances?: Chance[];
      /** 引擎說落在我方第幾招後面 (AI 軸, 引擎 7e64b713) / 使用者移過 / 影片軸: 對回 doc.enemy 的第幾筆 */
      after?: number; pinned?: boolean; vj?: number | null;
      /** AI 軸使用者多加的那一動 (doc.foeAdds 的 id) */
      addId?: string }
  | { kind: "cancel"; key: string; t: number; c: CancelRow };

export function AxisList({ doc, pairs, result, info, stale, catalogById, editable, sel, onSel, onDoc, flash }: Props) {
  const engineSpans = useMemo(() => result?.spans ?? [], [result]);
  const zeroWhy = zeroRules(info?.gym?.rules);
  // 卡面的星數 = 這一對的練度 (自己設的 → 引擎預設), 跟隊伍那一條 / 出招鍵同一張
  const rarityOf = (k: number) => doc.team[k]?.state?.currentRarity ?? pairs[k]?.state.currentRarity;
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
  // 傷害條的基準 = 這一份軸裡最痛的那一招
  const maxDmg = useMemo(() => Math.max(0, ...(result?.rows ?? []).map((r) => r.dmg || 0)), [result]);
  // 手機: 那一招的細節開在底部抽屜 (關掉照舊選著)
  const narrow = useMedia("(max-width: 639.98px)");
  const [sheet, setSheet] = useState(false);
  // 招式說明 (點開那一招最下面的 ⓘ; 跟出招鍵的長按同一個 modal)
  const [moveInfo, setMoveInfo] = useState<MoveInfoOf | null>(null);

  // 打開頁面時就在的敵方行動 (之後才長出來的 = 引擎算完多出來的那幾動: 淡入, 不要啪一下冒出來; 一開始就在的不動)
  const [bornKeys] = useState(() => new Set(foeKeysOf(result, doc)));
  const fresh = (key: string) => !bornKeys.has(key);

  // 我方 + 敵方排在一起 (我方的順序不動): 引擎有給每一動落在我方第幾招後面 (after, AI 軸) 就照它擺; 沒有 (影片軸 / 舊引擎) 照時間 ——
  //   敵方插在「時間比它早的那一招」前面
  const items = useMemo<Item[]>(() => {
    const foes: Exclude<Item, { kind: "me" }>[] = [];
    const er = result?.enemyRows;
    if (er?.length) {
      const sent = sentFoes(doc);
      for (const e of er) {
        // 拿掉的那一格不畫 (要改回 = 復原); 多加的一動用 id 認 (n 是 null), 改不了招
        if (e.removed) continue;
        // 影片軸改過出招: 照影片的那幾動 (v = doc.enemy 的第幾筆) 照影片軸那一套改, 後面引擎接著排的跟 AI 軸一樣
        if (e.v != null) {
          const vj = sent[e.v] ?? null;
          foes.push({ kind: "foe", key: `v${vj ?? `?${e.v}`}`, t: e.t, foe: e.foe, name: e.name, sync: !!e.sync, enemy: null, skipped: e.skipped ?? null, after: e.after, vj, pinned: vj != null && !!doc.enemy?.[vj]?.pinned });
        }
        else if (e.added) foes.push({ kind: "foe", key: `a${e.id}`, t: e.t, foe: e.foe, name: e.name, sync: !!e.sync, enemy: null, skipped: e.skipped ?? null, after: e.after, pinned: true, addId: e.id });
        else foes.push({ kind: "foe", key: `e${e.foe}:${e.n}`, t: e.t, foe: e.foe, n: e.n, name: e.name, sync: !!e.sync, enemy: e.avail ? e : null, skipped: e.skipped ?? null, chances: e.chances, after: e.after, pinned: !!e.pinned });
      }
    } else {
      const fr = result?.foes ?? [];
      const vIdx = followsVideoEnemy(doc) ? videoFoeIndex(doc, fr) : [];
      fr.forEach((f: FoeRow, k) => {
        const vj = vIdx[k] ?? null;
        foes.push({ kind: "foe", key: vj != null ? `v${vj}` : `f${k}`, t: f.t, foe: f.foe, name: f.move, sync: f.sync, enemy: null, skipped: null, vj, pinned: vj != null && !!doc.enemy?.[vj]?.pinned });
      });
      (result?.cancels ?? []).forEach((c, k) => foes.push({ kind: "cancel", key: `c${k}`, t: c.t, c }));
    }
    foes.sort((a, b) => a.t - b.t);
    // 自己加的那一動輪不到 (加在我方最後一招之後戰鬥就結束了 / 那一隻倒下): 引擎不會回它, 照樣畫一列 (時間「—」、淡掉) —— 不然按了「＋ 對手」像沒反應, 也沒得拖
    const have = new Set(foes.map((x) => x.key));
    const idle = !result ? [] : unplayedFoes(doc, have).map((x): Extract<Item, { kind: "foe" }> => {
      const fm = info?.foeMoves?.[x.foe];
      const sync = x.sync || (x.moveId != null && fm?.sync?.moveId === x.moveId);
      return { kind: "foe", key: x.key, t: Infinity, foe: x.foe, name: (sync ? fm?.sync?.name : fm?.moves.find((m) => m.moveId === x.moveId)?.name) ?? "", sync, enemy: null, skipped: null, after: x.after, pinned: true, vj: x.vj, addId: x.addId };
    });
    const withIdle = (list: Item[]) => {
      for (const x of idle) {
        const at = list.findIndex((it) => it.kind === "me" && it.i > x.after!);
        list.splice(at < 0 ? list.length : at, 0, x);
      }
      return list;
    };
    const out: Item[] = [];
    if (er?.length && er.every((e) => Number.isInteger(e.after))) {
      const gapOf = (x: (typeof foes)[number]) => (x.kind === "foe" ? x.after! : -1);
      for (let i = 0; i < n; i++) {
        out.push(...foes.filter((x) => gapOf(x) === i - 1));
        out.push({ kind: "me", i, t: rowsByI.get(i)?.t ?? null });
      }
      out.push(...foes.filter((x) => gapOf(x) >= n - 1 || gapOf(x) < -1));
      return withIdle(out);
    }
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
    return withIdle(out);
  }, [result, rowsByI, n, doc, info]);
  // 敵方每一動現在落在我方第幾招後面 (= 畫面上它上面有幾招我方 − 1) —— 上 / 下移從這裡算 (跟看到的一樣)
  const gapOf = useMemo(() => {
    const m = new Map<string, number>();
    let mine = -1;
    for (const it of items) {
      if (it.kind === "me") mine = it.i;
      else m.set(it.key, mine);
    }
    return m;
  }, [items]);
  // 對手那一列點開的是哪一格 (提到這一層: 移了之後那一列換到別的位置 / 別的「對手 N 動」裡, 照樣開著)
  const [openFoe, setOpenFoe] = useState<string | null>(null);

  // 敵方行動收成一條 (2026-12-12 使用者看 d45622ee:「為什麼敵人那麼多動」—— 16 招我方、29 列敵方, 整個列表被洗掉):
  //   我方兩招之間連續的敵方行動 = 一條「對手 N 動」(名字一行帶過, 拍招粗體 / 沒動是圖 / 改過的琥珀點), 點開才是一列一列 (照舊點得到、改得到)
  //   只有一動的照舊一列; 引擎那邊另外在修敵方太常動 (sim)
  const blocks = useMemo(() => {
    const out: (Item | { kind: "foes"; key: string; items: Extract<Item, { kind: "foe" }>[] })[] = [];
    let run: Extract<Item, { kind: "foe" }>[] = [];
    const flush = () => {
      if (run.length > 1) out.push({ kind: "foes", key: `g${run[0]!.key}`, items: run });
      else out.push(...run);
      run = [];
    };
    for (const it of items) {
      if (it.kind === "foe") run.push(it);
      else {
        flush();
        out.push(it);
      }
    }
    flush();
    return out;
  }, [items]);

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
  // 隊友的名字一律跟出招鍵頁籤同一支 (pairFullName: 訓練家名, 服裝 / 季節括號切掉) —— 「給X」與點開那一招的「給」才不會寫成兩個名字
  const teamNames = doc.team.map((p, k) => pairFullName(catalogById.get(p.id), pairs[k]?.name, k));
  const offKeys = [...new Set(doc.spans.filter((s) => s.value === false).map((s) => s.effect))].filter((k) => !cols.some((c) => c.effect === k));

  // 那一招的說明: 顏色照那一刻真的用的屬性 (被動換過屬性 = avail 的 type)
  const infoFor = (i: number) => {
    const cmd = doc.script[i];
    const pair = cmd ? pairs[cmd.actor] : undefined;
    const r = rowsByI.get(i) ?? null;
    const m = !cmd || !pair ? null : cmd.sync ? ("sync" as const) : playedMove(pair, cmd, r);
    if (!cmd || !pair || !m) return undefined;
    const typeId = m === "sync" ? r?.avail?.syncType?.[cmd.actor] : r?.avail?.moves?.[cmd.actor]?.[m.moveId]?.type;
    return () => setMoveInfo({ pair, m, color: moveColor(pair, m, typeId), row: r });
  };

  // 選中那一招的細節 (那一列底下)
  const detailOf = (i: number, inSheet = false) => {
    const cmd = doc.script[i];
    if (!cmd) return null;
    const r = rowsByI.get(i) ?? null;
    return (
      <RowDetail
        sheet={inSheet}
        i={i}
        cmd={cmd}
        r={r}
        pair={pairs[cmd.actor]}
        team={teamNames}
        faces={doc.team.map((p, k) => <PairFace key={k} rec={catalogById.get(p.id)} rarity={rarityOf(k)} className="size-9" />)}
        nFoes={nFoes}
        downFoes={downFoes}
        random={randomOf(i, 19, !r?.chances, false, false)}
        editable={editable}
        offKeys={offKeys}
        userSpans={doc.spans}
        effects={chipsOf(i, true, 19)}
        onDoc={edit}
      />
    );
  };
  const chipsOf = (i: number, all: boolean, size?: number) => {
    const r = rowsByI.get(i) ?? null;
    return effectToggles({
      i,
      all,
      hit: r?.hitAt ?? r?.t ?? null,
      cols,
      eff,
      engineSpans,
      userSpans: doc.spans,
      windowsOf,
      uses: r?.uses,
      editable,
      size,
      onPaint: (c, on) => edit((d) => ({ ...d, spans: paint(d.spans, engineSpans, c, i, i, on, d.script.length) })),
    });
  };
  // 我方那一對的小卡面 (敵方的機率事件打到誰 / 我方那一招讓對手反過來中的狀態)
  const allyTag = (t: number | undefined): Tag | null =>
    t != null && teamNames[t] ? { node: <PairFace rec={catalogById.get(doc.team[t]?.id ?? "")} rarity={rarityOf(t)} className="size-[15px]" />, name: teamNames[t]! } : null;
  // 隨機的開關 (收著那一列; 點開的那一招也是同一排)
  //   withForce = 碼錶 (當作有出手) 也排進來; 點開那一招時碼錶留在那一列本身 (桌機) / 抽屜的標題那一列 (手機), 不在隨機
  const randomOf = (i: number, size?: number, noCrit?: boolean, withForce = true, group = true) => {
    const force = withForce ? forceToggle(i, size) : [];
    const cmd = doc.script[i]!;
    const r = rowsByI.get(i) ?? null;
    const pair = pairs[cmd.actor];
    // 新引擎 (chance: "majority"): 每一個機率事件一顆開關, 預設 = 機率大的那一邊 (2026-12-12 使用者); 舊的強制旗標另外一顆「改回照機率」
    if (r?.chances) {
      const procs = procsOf(r, cmd.sync ? pair?.sync.desc : playedMove(pair, cmd, r)?.desc);
      return [
        ...force,
        ...legacyToggles(cmd, procs, editable, size, (p) => edit((d) => patchCmd(d, i, p))),
        ...chanceToggles({
          list: possibleChances(r.chances, cmd, pair, r),
          tagOf: (t) => (nFoes > 1 && t != null ? { node: <FoePosDots foe={t} />, name: FOE_POS[t] ?? String(t) } : null),
          allyTagOf: allyTag,
          editable,
          size,
          group,
          onSet: (xs) => edit((d) => setCmdChances(d, i, setChances(d.script[i]?.chances, xs))),
        }),
      ];
    }
    const para = cmd.sync ? null : paraHint(r);
    return [...force, ...randomToggles({
      cmd,
      r,
      pair,
      procs: procsOf(r, cmd.sync ? pair?.sync.desc : playedMove(pair, cmd, r)?.desc),
      para,
      paraWhy: paraWhyOf(para, nFoes, limit),
      editable,
      size,
      noCrit,
      onPatch: (p) => edit((d) => patchCmd(d, i, p)),
    })];
  };
  // 對手的一動往上 / 往下 = 跨過我方的一招 (after ∓ 1; 12/13 使用者:「就讓使用者可以手動調整對手的招式上下就好」)
  //   AI 軸寫 enemyEdit 的 after (對手之間的先後是輪序, 不給換 —— 引擎 7e64b713); 影片軸改 doc.enemy 的 after (第一次移 = 整份補上)
  const foeMover = (x: Extract<Item, { kind: "foe" }>): ((to: number) => void) | undefined => {
    const e = x.enemy;
    if (e) return (to) => edit((d) => dragAiFoe(d, e.foe, e.n, to));
    const id = x.addId;
    if (id) return (to) => edit((d) => dragAddedFoe(d, id, to, x.sync));
    if (x.vj == null) return undefined;
    const vj = x.vj;
    return (to) =>
      edit((d) => {
        const shown = (d.enemy ?? []).map(() => null as number | null);
        for (const it of items) if (it.kind === "foe" && it.vj != null) shown[it.vj] = gapOf.get(it.key) ?? null;
        return dragVideoFoe(d, vj, to, shown);
      });
  };
  // 拿掉對手的一動 (那一列的 ×): 影片軸 = 從 doc.enemy 拿掉; AI 軸 = 多加的那一動整筆拿掉 / AI 本來的那一格 enemyEdit remove (12/14)
  const foeRemover = (x: Extract<Item, { kind: "foe" }>): (() => void) | undefined => {
    if (x.vj != null) return () => edit((d) => removeVideoFoe(d, x.vj!));
    const id = x.addId;
    if (id) return () => edit((d) => removeAiFoeAdd(d, id));
    const e = x.enemy;
    if (e && hasAiFoes(doc)) return () => edit((d) => removeAiFoe(d, e.foe, e.n));
    return undefined;
  };
  // 引擎判沒出手 (時間到 / 沒有出手) 或因為「當作有出手」才算的那一招: 一顆碼錶開關 (亮 = 當作有出手, 引擎照樣算傷害)
  //   12/13 使用者:「系統沒有出手的招式 我也沒辦法改成有成功出手阿 秒數不要那麼相信系統 只是輔助用」; 影片上的招 (有 vt) 預設亮
  const forceToggle = (i: number, size?: number) => {
    const cmd = doc.script[i];
    const r = rowsByI.get(i) ?? null;
    if (!cmd || !(noShow(r) || r?.forced)) return [];
    const on = forceOf(cmd);
    return [
      <IconToggle
        key="force"
        marks={[{ name: FORCE_NAME }]}
        on={on}
        struck={cmd.force === false}
        changed={cmd.force !== undefined}
        title={on ? FORCE_NAME : skipView(r?.skip ?? "未出手").title}
        disabled={!editable}
        size={size}
        onToggle={() => edit((d) => ({ ...d, script: setForce(d.script, i, !on) }))}
      />,
    ];
  };

  // 點開有沒有東西 (跟 RowDetail 畫的那幾區同一組條件): 沒有 = 那一列不給點開 (2026-12-23 使用者:「點開沒東西十分問號」)
  const canOpen = (i: number) => {
    const cmd = doc.script[i];
    if (!cmd) return false;
    const r = rowsByI.get(i) ?? null;
    const p = detailParts(cmd, r, pairs[cmd.actor], nFoes, downFoes, teamNames.length);
    // 手機: 收著的那一列只顯示, 碼錶也在抽屜裡才按得到 (2026-12-23 使用者選「手機點開才能按」)
    return p.showCrit || p.showTargets || p.showAlly || (editable && offKeys.length > 0) || (narrow && forceToggle(i).length > 0) || chipsOf(i, true).length > 0 || randomOf(i, undefined, !r?.chances, false, false).length > 0;
  };
  const sheetOpen = narrow && sheet && sel != null && canOpen(sel);

  // 刪一招 (那一列右邊的 ×): 選著的那一招跟著挪
  const removeAt = (i: number) => {
    edit((d) => removeCmd(d, i));
    if (sel === i) {
      onSel(null);
      setSheet(false);
    } else if (sel != null && sel > i) onSel(sel - 1);
  };
  // 影片軸的敵方出招: 畫面上每一動現在落在我方第幾招後面 (第一次移 / 加 = 整份補上 after)
  const shownOf = (d: AxisDoc) => {
    const shown = (d.enemy ?? []).map(() => null as number | null);
    for (const it of items) if (it.kind === "foe" && it.vj != null) shown[it.vj] = gapOf.get(it.key) ?? null;
    return shown;
  };
  // 拖曳換位置 (row-drag.ts; 12/14 拿掉往前 / 往後): 我方的招 = moveCmd; 對手的一動 = 落在我方第幾招後面 (foeMover, AI 軸 / 影片軸各一條)
  const lineRef = useRef<HTMLLIElement>(null);
  const { start: dragStart, onClickCapture, pressing: dragPressing } = useRowDrag({
    listRef,
    lineRef,
    // 觸控長按沒有移動就放開 = 招式說明 (滑鼠 = 右鍵, MoveLine 的 onInfo)
    onHold: (src) => void (src.kind === "me" && infoFor(src.i)?.()),
    onDrop: (src: DragSrc, to: number) => {
      if (src.kind === "me") {
        const a = src.i;
        if (to === a) return;
        edit((d) => moveCmd(d, a, to));
        if (sel != null) onSel(sel === a ? to : a < sel && sel <= to ? sel - 1 : to <= sel && sel < a ? sel + 1 : sel);
        return;
      }
      if (to === src.gap) return;
      const x = items.find((it): it is Extract<Item, { kind: "foe" }> => it.kind === "foe" && it.key === src.key);
      if (x) foeMover(x)?.(to);
    },
  });

  return (
    <>
      <ol ref={listRef} onClickCapture={onClickCapture} className={cn("relative py-1.5", editable && "[--ax-xcol:1.25rem]")} aria-label="出招">
        {/* 拖曳的落點 (row-drag.ts 直接寫 top / opacity) */}
        <li ref={lineRef} aria-hidden role="presentation" className="pointer-events-none absolute inset-x-2 z-40 h-[2px] rounded-full bg-foreground opacity-0 transition-[top] duration-100 ease-out" />
        {result?.openChances?.some(chanceShown) && (
          <li className={cn(GRID, "px-2 py-1 text-xs")}>
            <span className="text-right text-[11px] text-(--ax-faint)">開場</span>
            <span />
            <span className="flex min-w-0 flex-wrap items-center gap-2.5">
              {chanceToggles({
                list: result.openChances,
                tagOf: () => null,
                allyTagOf: allyTag,
                editable,
                onSet: (xs) => edit((d) => setOpenChances(d, setChances(d.openChances, xs))),
              })}
            </span>
          </li>
        )}
        {blocks.map((it) => {
          const foeLine = (x: Extract<Item, { kind: "foe" }>, nested = false) => (
            <FoeLine
              key={x.key}
              nested={nested}
              it={x}
              fresh={fresh(x.key)}
              limit={limit}
              label={nFoes > 1 ? FOE_POS[x.foe] ?? String(x.foe) : null}
              foeName={foeNames[x.foe] ?? ""}
              names={info?.foeMoves?.[x.foe]?.moves ?? []}
              edits={doc.enemyEdit ?? []}
              editable={editable && hasAiFoes(doc)}
              onEdit={(e) => onDoc((d) => setEnemyEdit(d, e))}
              open={openFoe === x.key}
              onOpen={(o) => setOpenFoe(o ? x.key : null)}
              onReset={editable && x.vj != null && canResetFoe(doc, x.vj) ? () => edit((d) => resetVideoFoe(d, x.vj!)) : undefined}
              onRemove={editable ? foeRemover(x) : undefined}
              onDragStart={editable && foeMover(x) ? (e) => dragStart(e, { kind: "foe", key: x.key, gap: gapOf.get(x.key) ?? -1 }) : undefined}
              chanceEditable={editable}
              tagOf={allyTag}
              onChance={(xs) => edit((d) => setFoeChances(d, `${x.foe}:${x.n}`, setChances(d.foeChances?.[`${x.foe}:${x.n}`], xs)))}
            />
          );
          if (it.kind === "foe") return foeLine(it);
          if (it.kind === "foes")
            return (
              <FoeGroup key={it.key} items={it.items} limit={limit} pos={nFoes > 1} edits={doc.enemyEdit ?? []} fresh={fresh(it.items[0]!.key)} hold={it.items.some((x) => x.key === openFoe)} onRelease={() => setOpenFoe(null)}>
                {it.items.map((x) => foeLine(x, true))}
              </FoeGroup>
            );
          if (it.kind === "cancel")
            return (
              <li key={it.key} className={cn(GRID, FOE_ROW, "px-2 py-1 text-[11px] text-(--ax-sub)", fresh(it.key) && FRESH)}>
                <span className="text-right tabular-nums text-(--ax-faint)">{clockS(limit, it.t)}</span>
                <FoeTick />
                <span className="col-span-2 flex min-w-0 items-center gap-2">
                  {nFoes > 1 && <span className="shrink-0">{it.c.pos}</span>}
                  <CancelMark why={it.c.why} />
                  <span className="h-px min-w-4 flex-1 bg-(--ax-line)" />
                </span>
              </li>
            );
          const i = it.i;
          const cmd = doc.script[i];
          const r = rowsByI.get(i) ?? null;
          const openable = canOpen(i);
          const open = openable && sel === i;
          return (
            <li key={`m${i}`} data-row={i} className={cn("relative", flash?.i === i && "ax-row-in rounded-xl")} >
              {/* 點開 = 那一列 + 細節一張卡 (同一塊底色; 底色放在裡面這一層 —— li 的 ax-row-flash 動畫最後把底色停在透明) */}
              <div className={cn(open && "rounded-xl bg-(--ax-fill-2)")}>
              <MoveLine
                vtOk={doc.vtKind !== "press"}
                zeroWhy={zeroWhy}
                rarity={rarityOf(cmd.actor)}
                cmd={cmd}
                r={r}
                pair={pairs[cmd.actor]}
                rec={catalogById.get(doc.team[cmd.actor]?.id ?? "")}
                ally={
                  cmd.allyTarget != null && teamNames[cmd.allyTarget]
                    ? { name: teamNames[cmd.allyTarget]!, face: <PairFace rec={catalogById.get(doc.team[cmd.allyTarget]?.id ?? "")} rarity={rarityOf(cmd.allyTarget)} className="size-4" /> }
                    : undefined
                }
                target={
                  nFoes > 1 && aimable(cmd, pairs[cmd.actor], r)
                    ? (() => {
                        const cur = cmd.target ?? 0;
                        const nx = nextTarget(cur, nFoes, downFoes);
                        const nameOf = (f: number) => `${FOE_POS[f] ?? f}${foeNames[f] ? ` ${foeNames[f]}` : ""}`;
                        return (
                          <TargetDots
                            foe={cur}
                            nFoes={nFoes}
                            title={`目標：${nameOf(cur)}`}
                            onClick={editable && nx !== cur ? () => edit((d) => patchCmd(d, i, { target: nx === 0 ? undefined : nx })) : undefined}
                          />
                        );
                      })()
                    : null
                }
                limit={limit}
                stale={stale}
                open={open}
                maxDmg={maxDmg}
                // 點開的那一招: 開關全部在底下的細節裡 (含吃到的), 這一行只留碼錶 (當作有出手 —— 那一列本身的事, 12/13 拿掉「時機」那一區);
                //   手機的細節在抽屜裡, 這一行照舊
                toggles={open && !narrow ? forceToggle(i) : [...randomOf(i), ...chipsOf(i, false)]}
                onClick={openable ? () => {
                  if (!narrow) return onSel(open ? null : i);
                  if (!open) onSel(i);
                  setSheet(true);
                } : undefined}
                onRemove={editable ? () => removeAt(i) : undefined}
                onDragStart={editable ? (e) => dragStart(e, { kind: "me", i }) : undefined}
                onInfo={(() => { const f = infoFor(i); return f && (() => !dragPressing() && f()); })()}
              />
              {open && !narrow && detailOf(i)}
              </div>
            </li>
          );
        })}
        {/* ＋ 對手: 影片軸加進 doc.enemy (added); AI 軸加進 doc.foeAdds (引擎 enemyEdit add, sim 892d73a8) —— 都加在最後, 再拖到要的位置 */}
        {editable && (
          <AddFoe
            nFoes={nFoes}
            foeNames={foeNames}
            moves={info?.foeMoves}
            onAdd={(foe, m) => {
              edit((d) => addFoe(d, { t: (rowsByI.get(n - 1)?.t ?? 0) / 1000 + 0.1, foe, ...m }, n - 1, shownOf(d)));
              // 加的那一列在最後: 捲到底才不會被黏在底下的「＋ 對手」蓋住
              requestAnimationFrame(() => requestAnimationFrame(() => revealEnd(listRef.current)));
            }}
          />
        )}
      </ol>
      {sheetOpen && (() => {
        const i = sel!;
        const cmd = doc.script[i]!;
        const r = rowsByI.get(i) ?? null;
        return (
          <AxisDialog
            open
            onOpenChange={(o) => !o && setSheet(false)}
            title={moveTexts(cmd, r, pairs[cmd.actor], undefined, zeroWhy).name}
            // 多選一的選單在抽屜裡展開: 只有一項的招抽屜太矮, 選單會被切掉
            className="has-[[data-pick]]:min-h-[19rem]"
            head={
              <DetailHead
                cmd={cmd}
                r={r}
                pair={pairs[cmd.actor]}
                rec={catalogById.get(doc.team[cmd.actor]?.id ?? "")}
                rarity={rarityOf(cmd.actor)}
                who={teamNames[cmd.actor] ?? ""}
                limit={limit}
                zeroWhy={zeroWhy}
                extra={forceToggle(i, 17)}
              />
            }
          >
            {detailOf(i, true)}
          </AxisDialog>
        );
      })()}
      <MoveInfoDialog of={moveInfo} onClose={() => setMoveInfo(null)} />
    </>
  );
}

/** 可能麻痺 (只有提示的模式): 滑過去 =「從 中 放電 2:21 開始」(paraBy = 上次解除之後的第一發; 時間寫遊戲上的倒數, 跟左邊那一欄同一套) */
function paraWhyOf(para: ParaHint | null, nFoes: number, limit: number): string {
  return para?.move ? `從 ${nFoes > 1 ? `${FOE_POS[para.foe ?? 0] ?? ""} ` : ""}${para.move}${para.tMs != null ? ` ${clockS(limit, para.tMs)}` : ""} 開始` : "";
}

/** 改一次敵方出手; clear = 那一格整個回到照 AI (招式與位置) —— 改招式時移過的位置 (after) 與打誰 (target) 留著 */
function setEnemyEdit(d: AxisDoc, e: EnemyEdit | { foe: number; n: number; clear: true }): AxisDoc {
  const same = (x: EnemyEdit) => x.foe === e.foe && x.n === e.n;
  const cur = (d.enemyEdit ?? []).find(same);
  const rest = (d.enemyEdit ?? []).filter((x) => !same(x));
  const next = "clear" in e ? rest : [...rest, { ...e, ...(cur?.after != null ? { after: cur.after } : {}), ...(cur?.target != null && !("target" in e) ? { target: cur.target } : {}) }].sort((a, b) => a.foe - b.foe || a.n - b.n);
  const out: AxisDoc = { ...d, enemyEdit: next };
  if (!next.length) delete out.enemyEdit;
  return out;
}

/** 把第 i 列捲進出招列表看得到的範圍 (只捲最近的那一層捲動框; 比框還高就對齊上緣) */
function scrollBoxOf(el: HTMLElement | null | undefined): HTMLElement | null {
  let box = el?.parentElement ?? null;
  while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
  return box;
}
/** 出招列表捲到最底 */
function revealEnd(list: HTMLElement | null) {
  const box = scrollBoxOf(list);
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  box?.scrollTo({ top: box.scrollHeight, behavior: still ? "auto" : "smooth" });
}
function revealRow(list: HTMLElement | null, i: number) {
  const el = list?.querySelector<HTMLElement>(`[data-row="${i}"]`);
  const box = scrollBoxOf(el);
  if (!el || !box) return;
  const bb = box.getBoundingClientRect(), r = el.getBoundingClientRect();
  const b = { top: bb.top, bottom: bb.bottom };
  let dy = r.bottom > b.bottom ? r.bottom - b.bottom + 8 : 0;
  if (r.top - dy < b.top) dy = r.top - b.top - 8;
  if (Math.abs(dy) < 1) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  box.scrollBy({ top: dy, behavior: still ? "auto" : "smooth" });
}

/** 能力的名字 → 引擎的 key (「特防↓」這種機率效果要畫能力圖) */
const STAT_KEY: Record<string, string> = { 攻擊: "atk", 防禦: "def", 特攻: "spa", 特防: "spd", 速度: "spe", 命中: "acc", 閃避: "eva", 要害: "crit" };
/** 一個效果名字 → 遊戲的圖 (沒有圖 = null, 呼叫端照舊寫字)
 *  對手身上的效果引擎會在前面加位置 (「中灼傷」「右束縛」): 拿掉位置再找圖, 位置寫進 title —— 2026-12-12 使用者看到的「中束縛 晚一點才開始」就是這個沒找到圖 */
function iconItem(name: string): StatusItem | null {
  const pos = name.match(/^([中右左])(\S.*)$/);
  if (pos && !iconFileOf(name) && iconItem(pos[2]!)) return { ...iconItem(pos[2]!)!, key: name, name: `${pos[1]} ${pos[2]}` };
  if (iconFileOf(name)) return statusItem(name);
  const m = name.match(/^(攻擊|防禦|特攻|特防|速度|命中|閃避|要害)\s*(↓|↑)$/);
  if (m) return { key: name, name, icon: { kind: "img", src: `/reference/ui/battle/stat_${STAT_KEY[m[1]!]}${m[2] === "↓" ? "_down" : ""}.webp` } };
  return null;
}
/** 開關上的圖: 一定是圖 (狀態圖 → 關鍵字分類 → 補的 effect_*), 不寫字 —— gym 12/12:「看得到的只能是圖示 + %」 */
function toggleItem(name: string): StatusItem {
  if (name === FORCE_NAME) return FORCE_ITEM;
  if (name === "要害") return CRIT_ITEM;
  if (name === "命中") return HIT_ITEM;
  return iconItem(name) ?? { key: name, name, icon: { kind: "img", src: battleIconSrc(effectIconFile(name.replace(/^[中右左](?=\S)/, ""))) } };
}
/** 多選一的一個選項: 「抽到幾階」的圖右下角畫層數 (amountOf), 其他只有圖 */
function PickBadge({ id, option, size }: { id: string; option: string; size: number }) {
  const a = amountOf(id, option);
  return <StatusBadge it={{ ...toggleItem(a?.base ?? option), name: option, ...(a ? { n: a.n } : {}) }} size={size} plain={!a} zero />;
}
/** 名字有圖就畫圖 (名字進 title), 沒有就寫字 */
function Named({ name, size = 15, title }: { name: string; size?: number; title?: string }) {
  const it = iconItem(name);
  return it ? <StatusBadge it={title ? { ...it, name: title } : it} size={size} plain /> : <span>{name}</span>;
}
const FORCE_NAME = "視為出手";
const FORCE_ITEM: StatusItem = { key: FORCE_NAME, name: FORCE_NAME, icon: { kind: "img", src: battleIconSrc("effect_timer") } };
const CRIT_ITEM: StatusItem = { key: "要害", name: "要害", icon: { kind: "img", src: "/reference/ui/battle/stat_crit.webp" } };
const HIT_ITEM: StatusItem = { key: "命中", name: "命中", icon: { kind: "img", src: "/reference/ui/battle/stat_acc.webp" } };
const pct = (p: number) => `${Math.round(p * 100)}%`;

/** 開關上的一個記號: 圖 (一定是圖) + 機率; tag = 全體招式打好幾個對象時是哪一個 (也是圖: 對手位置的三個點 / 那一對的卡面, 名字進 title) */
type Tag = { node: React.ReactNode; name: string };
type Mark = { name: string; p?: number | null; tag?: Tag | null };
/** 對手位置 = 三個點 (左 中 右, 照遊戲站位), 實心的是牠 (全體招式收成一顆時 = 好幾個實心); FOE_POS 的序號是 中 / 右 / 左 */
function FoePosDots({ foe }: { foe: number | number[] }) {
  const on = new Set(Array.isArray(foe) ? foe : [foe]);
  return (
    <span aria-hidden className="inline-flex items-center gap-[2px]">
      {[2, 0, 1].map((f) => (
        <span key={f} className={cn("size-[4px] rounded-full", on.has(f) ? "bg-(--ax-foe)" : "bg-(--ax-line)")} />
      ))}
    </span>
  );
}
/** 我方好幾對收成一顆時: 那幾對的小卡面疊在一起 (名字進 title) */
function stackTag(tags: (Tag | null)[]): Tag | null {
  const xs = tags.filter((t): t is Tag => !!t);
  if (!xs.length) return null;
  return {
    node: (
      <span className="inline-flex items-center -space-x-1.5">
        {xs.map((t, k) => (
          <span key={k} className="flex rounded-[3px] ring-1 ring-background">{t.node}</span>
        ))}
      </span>
    ),
    name: xs.map((t) => t.name).join("、"),
  };
}

/** 單體招式打誰 = 三個點 (左 中 右, 實心的是牠; 對手那一排的準星同一個意思); 點了 = 換下一隻 (倒下的跳過)
 *  2026-12-12 使用者:「攻擊招式要可以選打對面哪一隻欸」—— 收著那一列就看得到、改得到, 不用點開 */
function TargetDots({ foe, nFoes, title, onClick }: { foe: number; nFoes: number; title: string; onClick?: () => void }) {
  const order = nFoes === 3 ? [...SCREEN_ORDER] : Array.from({ length: nFoes }, (_, f) => f);
  const dots = (
    <span aria-hidden className="inline-flex items-center gap-[3px]">
      {order.map((f) => (
        <span key={f} className={cn("size-[5px] rounded-full transition-colors duration-150", f === foe ? "bg-(--ax-foe)" : "bg-(--ax-line)")} />
      ))}
    </span>
  );
  if (!onClick) return <span title={title} aria-label={title} className="inline-flex h-4 items-center">{dots}</span>;
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      className={cn(
        "relative inline-flex h-4 items-center rounded-md px-1 outline-none transition-colors duration-150 hover:bg-(--ax-fill-2) focus-visible:ring-2 focus-visible:ring-foreground/30",
        "after:absolute after:-inset-x-1 after:-inset-y-1.5 after:content-[''] pointer-coarse:after:-inset-2",
      )}
    >
      {dots}
    </button>
  );
}

/** 不確定的東西 = 一顆遊戲圖示的開關 (2026-12-12 使用者:「那些中束縛 晚一點才開始 差一點就吃到 這類的通通拿掉 你加一個icon 讓我點
 *  有束縛 或沒束縛就好 旁邊寫個機率 我自己按開關這樣 不需要那麼多文字」)
 *  亮 = 當作有; 灰 = 當作沒有 (照機率 / 照引擎的時間); 斜線 = 指定沒有 (不要害); 右上角琥珀點 = 自己改過的 (跟引擎判斷的不一樣)
 *  機率 (有的話) 寫在圖的右邊; 名字與「點了會怎樣」在 title —— 畫面上不寫字
 *  亮起來那一下彈一下 (只有自己按的那一次; 載入時不會整排一起彈) */
function IconToggle({ marks, on, struck, changed, title, disabled, size = 17, onToggle }: {
  marks: Mark[]; on: boolean; struck?: boolean; changed?: boolean; title: string; disabled?: boolean; size?: number; onToggle: () => void;
}) {
  const [bump, setBump] = useState(0);
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      title={title}
      aria-label={marks.map((m) => (m.tag ? `${m.name} (${m.tag.name})` : m.name)).join("、")}
      onClick={(e) => {
        e.stopPropagation();
        setBump((n) => n + 1);
        onToggle();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      className={cn(
        "group/tg relative inline-flex shrink-0 items-center gap-1 rounded-md leading-none outline-none transition-[scale] duration-150 ease-(--ax-ease)",
        // 點得到的範圍比圖大一圈 (手機再大一點); 一列三四顆, 撐成 44px 會把整張表撐成兩倍高
        "after:absolute after:-inset-x-1 after:-inset-y-1.5 after:content-[''] pointer-coarse:after:-inset-2",
        "focus-visible:ring-2 focus-visible:ring-foreground/30 enabled:active:scale-90 disabled:cursor-default",
      )}
    >
      {marks.map((m) => {
        const it = toggleItem(m.name);
        return (
          <span key={m.name} className="inline-flex items-center gap-[3px]">
            {m.tag?.node}
            <span
              key={on && bump ? `on${bump}` : "s"}
              className={cn(
                "relative flex transition-[opacity,filter] duration-200",
                on ? bump > 0 && "ax-pop" : "opacity-40 grayscale group-hover/tg:opacity-75",
              )}
            >
              <StatusBadge it={{ ...it, name: m.name }} size={size} plain />
              {struck && <span aria-hidden className="absolute left-1/2 top-1/2 h-[1.5px] w-[130%] -translate-x-1/2 -translate-y-1/2 -rotate-45 rounded-full bg-foreground/70" />}
            </span>
            {m.p != null && <span className={cn("text-[10.5px] font-medium tabular-nums", on ? "text-foreground" : "text-(--ax-sub)")}>{pct(m.p)}</span>}
          </span>
        );
      })}
      {changed && <span aria-hidden className="absolute -right-1 -top-1 size-[5px] rounded-full bg-amber-500 ring-[1.5px] ring-background" />}
    </button>
  );
}
/** 場地 / 領域 / 鬥陣 / 天氣這一招做了什麼: 只有圖 + 記號 —— 開 = 圖 / 重置 = 圖 ↻ / 維持 = 淡掉的圖 / 延長 = 圖 + / 換成 = (原本的) → 圖 / 無效 = 灰圖 🚫;
 *  名字與那一句在 title (2026-12-15 使用者:「太白話了 很掉價 … 沒開成 這種 都換掉 我寧願你只用 icon」—— 原本是 圖 + 「重新計時 / 沒重算 / 沒開成」) */
function FxMark({ f }: { f: NonNullable<Row["fx"]>[number] }) {
  const icon = iconItem(f.name);
  const from = f.op === "replace" && f.from ? iconItem(f.from) : null;
  const why = fxWhy(f);
  const dim = f.op === "fail" || f.op === "keep";
  return (
    <span
      title={why ? `${fxText(f)}\n${why}` : fxText(f)}
      aria-label={fxText(f)}
      className={cn("inline-flex items-center gap-0.5 whitespace-nowrap", f.op === "fail" ? "text-destructive dark:text-red-400" : "text-(--ax-sub)")}
    >
      {f.op === "replace" && (
        <>
          {from && (
            <span className="flex opacity-45 grayscale">
              <StatusBadge it={{ ...from, name: f.from! }} size={15} plain />
            </span>
          )}
          <ArrowRight className="size-3" aria-hidden />
        </>
      )}
      {icon ? (
        <span className={cn("flex", dim && "opacity-45 grayscale")}>
          <StatusBadge it={{ ...icon, name: f.name }} size={15} plain />
        </span>
      ) : (
        <span className={cn(f.op === "fail" && "line-through")}>{f.name}</span>
      )}
      {f.op === "refresh" && <RotateCw className="size-3" aria-hidden />}
      {(f.op === "exExtend" || f.op === "extend") && <Plus className="size-3" strokeWidth={2.5} aria-hidden />}
    </span>
  );
}

/** 引擎的略過 / 延後原因 (skipView): 拍招倒數 = 拍招圖 (+ 沙漏 = 等歸零再放) + 數字; 其他 = 短名詞 */
function SkipMark({ s, wait = false }: { s: string; wait?: boolean }) {
  const v = skipView(s);
  const tone = wait ? "text-amber-800 dark:text-amber-300" : "text-destructive dark:text-red-400";
  if ("sync" in v)
    return (
      <span title={v.title} aria-label={v.title} className={cn("inline-flex items-center gap-0.5 font-medium tabular-nums", tone)}>
        <SyncMark className="size-3.5" />
        {v.wait && <Hourglass className="size-3" aria-hidden />}
        {v.sync}
      </span>
    );
  return <span title={v.title} className={cn("font-medium", tone)}>{v.text}</span>;
}

/** 這一招的要害機率 (0..1); 沒有傷害 / 一定要害 / 不會要害 = null (那就不是隨機) */
function critOdds(r: Row | null): number | null {
  if (!r || !(r.dmg > 0) || r.crit == null) return null;
  return r.crit > 0 && r.crit < 1 ? r.crit : null;
}

/** 拍招 = 遊戲的拍招圖示 (彩虹星星六角; 列表 / 細節共用) —— 12/14 使用者「用原本遊戲的那個icon 不要用自己話的醜醜六邊形」 */
function SyncMark({ className }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/reference/ui/sync_icon.webp" alt="拍招" title="拍招" draggable={false} className={cn("size-[18px] shrink-0 select-none", className)} />;
}

/** 每一列右邊固定的 × (刪掉這一招 / 這一動) */
function RowX({ title, onClick }: { title: string; onClick: () => void }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="relative -mr-0.5 grid size-5 place-items-center pointer-coarse:after:absolute pointer-coarse:after:-inset-2 pointer-coarse:after:content-[''] justify-self-end rounded-full text-(--ax-faint) transition-colors duration-150 hover:bg-destructive/10 hover:text-destructive pointer-coarse:size-7"
    >
      <X className="size-3.5" />
    </button>
  );
}

/** 機率事件的開關 (新引擎, chance: "majority"; 我方那一招 / 敵方那一格 / 開場共用):
 *  一個事件一顆 = 遊戲的圖 + 機率; 亮 = 這次算發生、灰 = 沒發生; 預設 = 機率大的那一邊 (剛好 50% 算發生), 改過的右上角琥珀點
 *  同一種事件打好幾個對象 (全體招式) 才在圖前面標是哪一隻 / 哪一對 (也是圖, 名字在 title)
 *  kind "foe" (對手讓我方中的: 中毒 / 劇毒 / 灼傷, 掛在我方那一招底下) 一律標那一對的小卡面 —— 不標的話看起來像是我方讓對手中毒 (12/13 sim 25t2) */
type ChanceEdit = [Chance, boolean | number];
function chanceToggles({ list, tagOf, allyTagOf, editable, size, group = false, onSet }: {
  list: Chance[]; tagOf: (target: number | undefined) => Tag | null; allyTagOf?: (target: number | undefined) => Tag | null; editable: boolean; size?: number;
  /** 全體招式的同一個事件收成一顆 (收著的那一列; 點開那一招 / 抽屜照舊一隻一顆, 要逐隻改在那裡) */
  group?: boolean;
  /** 指定這幾個事件這次算什麼 (一次寫 = 復原一步) */
  onSet: (xs: ChanceEdit[]) => void;
}): React.ReactNode[] {
  // 同一種事件落在好幾隻身上: 照畫面 左 中 右 (對手那一排的順序)
  const shown = screenOrder(list.filter(chanceShown));
  const count = new Map<string, number>();
  for (const c of shown) count.set(`${c.what}|${chanceName(c)}`, (count.get(`${c.what}|${chanceName(c)}`) ?? 0) + 1);
  // 同一隻連抽好幾次的多選一收成一格 (排在第一次的位置)
  const runs = pickRuns(shown);
  // 連續攻擊的要害: 同一招打同一隻的那幾段收成一格 (排在第一段的位置; 打好幾隻才標是哪一隻)
  const cruns = critRuns(shown);
  const crunFoes = new Set([...cruns.values()].map((g) => g.foe));
  // 全體招式: 一樣的那幾隻收成一顆 (排在第一隻的位置; 2026-12-14 使用者:「三個都寫 看起來很冗」)
  const grouped = new Map<Chance, ChanceGroup>();
  if (group) for (const g of groupAllTargets(shown)) if (g.members.length > 1) for (const m of g.members) grouped.set(m, g);
  return shown.flatMap((c) => {
    const ck = critRunKey(c);
    const crun = ck ? cruns.get(ck) : undefined;
    if (crun) {
      if (crun.hits[0] !== c) return [];
      return [<CritCell key={ck} hits={crun.hits} tag={crunFoes.size > 1 ? tagOf(crun.foe) : null} editable={editable} size={size} onSet={onSet} />];
    }
    const rk = pickRunKey(c);
    const run = rk ? runs.get(rk) : undefined;
    if (run) {
      if (run.picks[0] !== c) return [];
      return [<PickCell key={rk} picks={run.picks} tag={run.ally ? (allyTagOf?.(run.foe) ?? null) : tagOf(run.foe)} editable={editable} size={size} onSet={onSet} />];
    }
    const name = chanceName(c);
    const g = grouped.get(c);
    if (g && c.what !== "pick") {
      if (g.members[0] !== c) return [];
      const tag = g.ally
        ? stackTag(g.targets.map((t) => allyTagOf?.(t) ?? null))
        : { node: <FoePosDots foe={g.targets} />, name: g.targets.map((t) => FOE_POS[t] ?? String(t)).join("、") };
      const src = chanceSource(c);
      return [
        <IconToggle
          key={`g:${c.id}`}
          size={size}
          marks={[{ name, p: c.p, tag }]}
          on={c.on}
          changed={c.set}
          disabled={!editable}
          title={`${c.what === "effect" ? name : c.label}${tag ? ` ${tag.name}` : ""} ${pct(c.p)}${src ? `\n${src}` : ""}`}
          onToggle={() => onSet(g.members.map((m): ChanceEdit => [m, !c.on]))}
        />,
      ];
    }
    if (c.what === "pick") {
      const tag = c.side === "ally" ? (allyTagOf?.(c.target) ?? null) : (count.get(`${c.what}|${name}`) ?? 0) > 1 || c.target != null ? tagOf(c.target) : null;
      return [<PickCell key={c.id} picks={[c]} tag={tag} editable={editable} size={size} onSet={onSet} />];
    }
    const tag = c.kind === "foe" && allyTagOf ? allyTagOf(c.target) : (count.get(`${c.what}|${name}`) ?? 0) > 1 ? tagOf(c.target) : null;
    const src = chanceSource(c);
    return (
      <IconToggle
        key={c.id}
        size={size}
        marks={[{ name, p: c.p, tag }]}
        on={c.on}
        changed={c.set}
        disabled={!editable}
        title={`${c.what === "effect" ? name : c.label}${tag ? ` ${tag.name}` : ""} ${pct(c.p)}${src ? `\n${src}` : ""}`}
        onToggle={() => onSet([[c, !c.on]])}
      />
    );
  });
}

/** 多選一 = 一格 + 一個選單 (2026-12-13 使用者:「這個隨機要手動選到需要的也太難選 這種細節都幫我改好」;
 *    原本點一下 = 換下一個選項, 七選一要點到第六下, 而且看不到有哪些選項)
 *  格子 = 對象 (對手的點 / 那一對的卡面) + 現在算的那個 (圖; 只有一次的寫機率, 連抽好幾次的寫 × 次數); 改過的一個琥珀點
 *  點格子 = 選單: 每一次一排, 每個選項 = 圖 + 機率 (≥44px, 手機點得到), 點一下就是它; 只有一次的選完就收起來;
 *  改過才有右上角一顆 ↺ = 整格改回預設 (一次寫 = 復原一步)。同一隻連抽好幾次的 (sim fyxi: 娜姿拍招「隨機降 10 次能力」) 一樣是一格 */
function PickCell({ picks, tag, editable, size = 17, onSet }: {
  picks: PickChance[]; tag: Tag | null; editable: boolean; size?: number; onSet: (xs: ChanceEdit[]) => void;
}) {
  const [open, setOpen] = useState(false);
  // 在手機的底部抽屜 (modal) 裡: 選單掛進那個抽屜、也不超出它 —— 掛在 body 的話抽屜的捲動鎖會讓選單捲不動、焦點也會被搶回去
  const trigger = useRef<HTMLButtonElement>(null);
  const [box, setBox] = useState<HTMLElement | null>(null);
  const one = picks.length === 1 ? picks[0]! : null;
  const counts = pickCounts(picks);
  const label = picks[0]?.label ?? "隨機";
  const changed = picks.some((c) => c.set);
  const title = `${label}${tag ? ` ${tag.name}` : ""}：${counts.map((x) => (one ? `${x.option} ${pct(one.probs[one.pick] ?? 0)}` : `${x.option} ×${x.n}`)).join("、")}`;
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <Popover.Root
      open={open}
      onOpenChange={(o) => {
        if (o) setBox(trigger.current?.closest<HTMLElement>("[role=dialog]") ?? null);
        setOpen(o);
      }}
    >
      <Popover.Trigger asChild>
        <button
          ref={trigger}
          type="button"
          data-pick=""
          title={title}
          aria-label={title}
          onClick={stop}
          onKeyDown={stop}
          className={cn(
            // 窄的那一欄 (手機) 放不下就在格子裡換行, 不要壓到右邊的傷害
            "relative inline-flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-1 rounded-md leading-none outline-none transition-colors duration-150",
            "after:absolute after:-inset-x-1 after:-inset-y-1.5 after:content-[''] pointer-coarse:after:-inset-2",
            "hover:bg-(--ax-fill-2) focus-visible:ring-2 focus-visible:ring-foreground/30 data-[state=open]:bg-(--ax-fill-2)",
          )}
        >
          {tag?.node}
          {counts.map((x) => (
            <span key={x.option} className="inline-flex items-center gap-[3px]">
              <PickBadge id={picks[0]!.id} option={x.option} size={size} />
              {one ? (
                <span className="text-[10.5px] font-medium tabular-nums text-foreground">{pct(one.probs[one.pick] ?? 0)}</span>
              ) : (
                x.n > 1 && <span className="text-[10.5px] font-medium tabular-nums text-foreground">×{x.n}</span>
              )}
            </span>
          ))}
          {changed && <span aria-hidden className="absolute -right-1 -top-1 size-[5px] rounded-full bg-amber-500 ring-[1.5px] ring-background" />}
        </button>
      </Popover.Trigger>
      <Popover.Portal container={box ?? undefined}>
        <Popover.Content
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={8}
          collisionBoundary={box ?? undefined}
          onClick={stop}
          onKeyDown={stop}
          className={cn(
            "scroll-fade z-50 max-h-[min(26rem,var(--radix-popover-content-available-height))] w-max max-w-[calc(100vw-16px)] overflow-y-auto overscroll-contain",
            "animate-fade-in rounded-xl bg-popover p-1.5 text-popover-foreground shadow-[0_8px_30px_-8px_rgb(0_0_0/0.3)] ring-1 ring-(--ax-line)",
          )}
        >
          <div className="flex min-h-8 items-center gap-2 pl-1.5">
            {tag?.node}
            <span className="min-w-0 flex-1 truncate text-xs font-medium">{label}</span>
            {editable && changed && (
              <button
                type="button"
                className={cn(iconBtn, "size-8 shrink-0 pointer-coarse:size-11")}
                title="改回預設"
                aria-label="改回預設"
                onClick={() => onSet(picks.map((c) => [c, c.def]))}
              >
                <RotateCcw className="size-3.5" />
              </button>
            )}
          </div>
          <div className="grid gap-1">
            {picks.map((c) => (
              <div key={c.id} className="flex">
                <div className="flex max-w-[22rem] flex-wrap gap-1 pointer-coarse:gap-0.5">
                  {c.options.map((o, j) => (
                    <button
                      key={j}
                      type="button"
                      disabled={!editable}
                      aria-pressed={c.pick === j}
                      title={`${o} ${pct(c.probs[j] ?? 0)}`}
                      aria-label={`${o} ${pct(c.probs[j] ?? 0)}`}
                      onClick={() => {
                        onSet([[c, j]]);
                        if (one) setOpen(false);
                      }}
                      className={cn(
                        "flex h-10 min-w-10 flex-col items-center justify-center gap-[3px] rounded-lg px-1 outline-none transition-[background-color,scale] duration-150 ease-(--ax-ease)",
                        "pointer-coarse:h-11 pointer-coarse:min-w-11 focus-visible:ring-2 focus-visible:ring-foreground/30 enabled:active:scale-95 disabled:cursor-default",
                        c.pick === j ? "bg-(--ax-fill-3) ring-1 ring-inset ring-foreground/30" : "enabled:hover:bg-(--ax-fill)",
                      )}
                    >
                      <span className={cn("flex", c.pick !== j && "opacity-55")}>
                        <PickBadge id={c.id} option={o} size={20} />
                      </span>
                      <span className={cn("text-[10px] font-medium leading-none tabular-nums", c.pick === j ? "text-foreground" : "text-(--ax-sub)")}>{pct(c.probs[j] ?? 0)}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** 連續攻擊的要害 = 一格 (2026-12-18 gym: 飛水手裡劍 5 段只有第 1 段要害 —— 引擎每一段一個事件, sim)
 *  格子 = 對象 (打好幾隻才有) + 要害圖 (一段都沒有 = 灰) + 幾段有要害 (1/5); 改過的一個琥珀點
 *  點格子 = 跟多選一同一個選單: 一段一顆開關 (要害圖 + 機率, 照第幾段排); 改過才有 ↺ = 整格改回預設
 *  一次送那一格的每一段 (沒點的那幾段照現在的值): 舊的整招開關 (crit|…#0) 在 setChances 一起拿掉, 每一段才都寫得到自己的值 */
function CritCell({ hits, tag, editable, size = 17, onSet }: {
  hits: CritChance[]; tag: Tag | null; editable: boolean; size?: number; onSet: (xs: ChanceEdit[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const [box, setBox] = useState<HTMLElement | null>(null);
  const on = hits.filter((c) => c.on).length;
  const changed = hits.some((c) => c.set);
  const name = chanceName(hits[0]!);
  const title = `${name}${tag ? ` ${tag.name}` : ""}：${on}/${hits.length} ${pct(hits[0]!.p)}`;
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  const send = (pick: (c: CritChance, k: number) => boolean) => onSet(hits.map((c, k): ChanceEdit => [c, pick(c, k)]));
  return (
    <Popover.Root
      open={open}
      onOpenChange={(o) => {
        if (o) setBox(trigger.current?.closest<HTMLElement>("[role=dialog]") ?? null);
        setOpen(o);
      }}
    >
      <Popover.Trigger asChild>
        <button
          ref={trigger}
          type="button"
          title={title}
          aria-label={title}
          onClick={stop}
          onKeyDown={stop}
          className={cn(
            "relative inline-flex max-w-full items-center gap-x-1.5 rounded-md leading-none outline-none transition-colors duration-150",
            "after:absolute after:-inset-x-1 after:-inset-y-1.5 after:content-[''] pointer-coarse:after:-inset-2",
            "hover:bg-(--ax-fill-2) focus-visible:ring-2 focus-visible:ring-foreground/30 data-[state=open]:bg-(--ax-fill-2)",
          )}
        >
          {tag?.node}
          <span className="inline-flex items-center gap-[3px]">
            <span className={cn("flex transition-[opacity,filter] duration-200", !on && "opacity-40 grayscale")}>
              <StatusBadge it={{ ...toggleItem(name), name }} size={size} plain />
            </span>
            <span className={cn("text-[10.5px] font-medium tabular-nums", on ? "text-foreground" : "text-(--ax-sub)")}>{on}/{hits.length}</span>
          </span>
          {changed && <span aria-hidden className="absolute -right-1 -top-1 size-[5px] rounded-full bg-amber-500 ring-[1.5px] ring-background" />}
        </button>
      </Popover.Trigger>
      <Popover.Portal container={box ?? undefined}>
        <Popover.Content
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={8}
          collisionBoundary={box ?? undefined}
          onClick={stop}
          onKeyDown={stop}
          className={cn(
            "z-50 w-max max-w-[calc(100vw-16px)]",
            "animate-fade-in rounded-xl bg-popover p-1.5 text-popover-foreground shadow-[0_8px_30px_-8px_rgb(0_0_0/0.3)] ring-1 ring-(--ax-line)",
          )}
        >
          <div className="flex min-h-8 items-center gap-2 pl-1.5">
            {tag?.node}
            <span className="min-w-0 flex-1 truncate text-xs font-medium">{name}</span>
            {editable && changed && (
              <button
                type="button"
                className={cn(iconBtn, "size-8 shrink-0 pointer-coarse:size-11")}
                title="改回預設"
                aria-label="改回預設"
                onClick={() => send((c) => c.def)}
              >
                <RotateCcw className="size-3.5" />
              </button>
            )}
          </div>
          <div className="flex max-w-[22rem] flex-wrap gap-2.5 px-1.5 pb-1 pt-0.5 pointer-coarse:gap-3.5">
            {hits.map((c, j) => (
              <IconToggle
                key={c.id}
                size={20}
                marks={[{ name, p: c.p }]}
                on={c.on}
                changed={c.set}
                disabled={!editable}
                title={`${j + 1}/${hits.length} ${name} ${pct(c.p)}`}
                onToggle={() => send((x, k) => (k === j ? !x.on : x.on))}
              />
            ))}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** 舊的強制旗標 (影片軸 / 機率開關之前存的軸) —— 引擎照舊尊重, 那些事件不會出現在 chances; 一顆琥珀點的開關, 點了 = 拿掉旗標、回到照機率 */
function legacyToggles(cmd: Cmd, procs: Proc[], editable: boolean, size: number | undefined, onPatch: (p: Partial<Record<keyof Cmd, unknown>>) => void): React.ReactNode[] {
  const f = legacyForced(cmd);
  const out: React.ReactNode[] = [];
  if (f.crit)
    out.push(<IconToggle key="lcrit" size={size} marks={[{ name: "要害" }]} on={cmd.crit === true} struck={cmd.crit === false} changed disabled={!editable}
      title={cmd.crit ? "必定要害" : "非要害"} onToggle={() => onPatch({ crit: undefined })} />);
  if (f.procs) {
    const seen = new Set<string>();
    const marks = procs.filter((x) => (seen.has(x.name) ? false : (seen.add(x.name), true))).map((x) => ({ name: x.name }));
    out.push(<IconToggle key="lprocs" size={size} marks={marks.length ? marks : [{ name: "機率效果" }]} on changed disabled={!editable}
      title="必定發生" onToggle={() => onPatch({ procs: undefined, passiveProcs: undefined })} />);
  }
  if (f.para)
    out.push(<IconToggle key="lpara" size={size} marks={[{ name: "麻痺" }]} on changed disabled={!editable}
      title="麻痺：無法行動" onToggle={() => onPatch({ paraSkip: undefined })} />);
  return out;
}

/** 隨機的開關 (收著那一列 = 點開那一招都是這一排): 要害 / 機率效果 / 麻痺不能動 —— 只給這一招真的可能的 (lib/axis/row-hints.ts)
 *  要害: 灰 + 機率 = 照機率, 亮 = 一定要害, 斜線 = 不要害 (點開那一招的三段切換才選得到); 點一下在「照機率 ↔ 一定要害」之間切
 *  機率效果: 灰 + 機率 = 照機率, 亮 = 當作有發生 (passiveProcs + procs 一起設)
 *  麻痺: 灰 (+ 可能麻痺的機率) = 照常出招, 亮 = 這一招麻痺不能動 (paraSkip) */
function randomToggles({ cmd, r, pair, procs, para, paraWhy, editable, onPatch, size, noCrit }: {
  cmd: Cmd; r: Row | null; pair: EnginePair | undefined; procs: Proc[]; para: ParaHint | null; paraWhy: string; editable: boolean;
  onPatch: (p: Partial<Record<keyof Cmd, unknown>>) => void; size?: number;
  /** 點開的那一招: 要害另外是三段切換 */
  noCrit?: boolean;
}): React.ReactNode[] {
  const move = cmd.sync ? null : playedMove(pair, cmd, r);
  const odds = critOdds(r);
  const out: React.ReactNode[] = [];
  if (!noCrit && !cmd.sync && (move?.power ?? 0) > 0 && (odds != null || cmd.crit != null))
    out.push(
      <IconToggle
        key="crit"
        size={size}
        marks={[{ name: "要害", p: odds }]}
        on={cmd.crit === true}
        struck={cmd.crit === false}
        disabled={!editable}
        title={
          cmd.crit === true ? "必定要害" : cmd.crit === false ? "非要害" : `要害 ${odds != null ? pct(odds) : ""}`
        }
        onToggle={() => onPatch({ crit: cmd.crit === undefined ? true : undefined })}
      />,
    );
  const procsOn = !!(cmd.passiveProcs || cmd.procs);
  if (procs.length || procsOn) {
    const seen = new Set<string>();
    const marks = procs.filter((x) => (seen.has(x.name) ? false : (seen.add(x.name), true))).map((x) => ({ name: x.name, p: x.p }));
    const src = [...new Set(procs.flatMap((x) => (x.source ? [x.source] : [])))];
    out.push(
      <IconToggle
        key="procs"
        size={size}
        marks={marks.length ? marks : [{ name: "機率效果" }]}
        on={procsOn}
        disabled={!editable}
        title={`${marks.map((m) => `${m.name} ${m.p != null ? pct(m.p) : ""}`).join("、") || "機率效果"}${src.length ? `\n${src.join("、")}` : ""}`}
        onToggle={() => onPatch({ passiveProcs: !procsOn, procs: !procsOn })}
      />,
    );
  }
  if ((para && !cmd.sync && !move?.trainer) || cmd.paraSkip)
    out.push(
      <IconToggle
        key="para"
        size={size}
        marks={[{ name: "麻痺", p: para && para.p < 1 ? para.p : null }]}
        on={!!cmd.paraSkip}
        disabled={!editable}
        title={[cmd.paraSkip ? "麻痺：無法行動" : para?.label ?? "麻痺", paraWhy].filter(Boolean).join("\n")}
        onToggle={() => onPatch({ paraSkip: !cmd.paraSkip })}
      />,
    );
  return out;
}

/** 一招的名字 / 旁邊那一行 (失敗 / 延後 / 場地 / 指令) —— 列表與細節共用; 隨機的開關另外是 randomToggles
 *  ally = 指定給哪一位隊友 (人名, 收著那一列寫「給X」—— 跟「打X」一樣不點開也看得到; mango 的匯出圖卡同一套) */
/** 有威力的招打中了卻是 0 (2026-12-12 使用者看 d45622ee: 爆裂拳打了 15 下全是 0, 畫面上什麼都沒寫):
 *  道館戰的每一輪規則 (「僅限一般屬性或效果絕佳」「特殊傷害0」…) 寫出來; 不是道館戰 / 找不到那一條就寫「打不出傷害」 */
export function zeroRules(rules: readonly string[] | undefined): string | null {
  const hit = (rules ?? []).filter((x) => /傷害\s*0|不會受到|僅限|無效/.test(x));
  return hit.length ? hit.join("、") : null;
}

type Ally = { name: string; face: React.ReactNode };
/** 打 0 的原因 (引擎 rows[i].zero; rule = 那一輪的規則 zeroRules) */
const ZERO_WHY: Record<Exclude<NonNullable<Row["zero"]>, "rule">, string> = { type: "非弱點屬性", miss: "未命中", charge: "蓄力", down: "對手已倒下" };
function moveTexts(cmd: Cmd, r: Row | null, pair: EnginePair | undefined, ally?: Ally, zeroWhy?: string | null, target?: React.ReactNode) {
  const move = cmd.sync ? null : playedMove(pair, cmd, r);
  const name = cmd.sync ? pair?.sync.name || "拍招" : move?.name ?? `招式 ${cmd.moveId ?? "?"}`;
  const fx = r?.fx ?? [];
  // 麻痺不能動的那一招引擎記 miss: 不再寫「沒打中」, 後面的麻痺圖 + 沒動已經講了原因 (跟 mango 的匯出圖卡同一套)
  const bad = (noShow(r) ? null : r?.skip) ?? (r?.miss && !cmd.paraSkip ? "未命中" : null);
  const lateLand = !!r?.late && !r.forced;
  // 有威力、打中了、還是 0 = 規則擋掉: 傷害那一欄寫 0 (Dmg), 那一輪的規則原文放 title —— 12/15 起不畫 🚫
  const zero = !!r && r.t != null && !bad && !cmd.paraSkip && (cmd.sync || (move?.power ?? 0) > 0) && !(r.dmg > 0);
  const zeroNote = r?.zero && r.zero !== "rule" ? ZERO_WHY[r.zero] : zeroWhy;
  const zeroTitle = zero ? (zeroNote ? `傷害 0：${zeroNote}` : "傷害 0") : null;
  const meta =
    bad || lateLand || r?.defer || fx.length > 0 || target || ally ? (
      <>
        {/* 打誰 / 給誰排最前面 (接在場地的「換成 X」後面會讀成換給誰; 0 傷害的原因會被截斷, 放前面才一定看得到) */}
        {target}
        {ally && (
          <span className="inline-flex items-center gap-0.5 text-(--ax-sub)" title={`對象：${ally.name}`} aria-label={`對象：${ally.name}`}>
            <ArrowRight className="size-3" aria-hidden />
            {ally.face}
          </span>
        )}
        {bad && <SkipMark s={bad} />}
        {lateLand && (
          <span className="inline-flex opacity-60">
            <StatusBadge it={{ ...FORCE_ITEM, name: "時間到後命中" }} size={13} plain />
          </span>
        )}
        {r?.defer && <SkipMark s={r.defer} wait />}
        {fx.map((f, k) => (
          <FxMark key={`fx${k}`} f={f} />
        ))}
      </>
    ) : null;
  return { name, meta, zeroTitle };
}

const VD_POS = { L: "左", C: "中", R: "右" } as const;

/** 傷害: 區間 (低–高, 沒有亂數才是單值) + 底下一條 (= 照中間值, 佔這一份軸最痛那一招的幾成; 拍招金色)
 *  2026-12-12 使用者:「傷害要是區間 區間 怎麼又不見了呢」—— 收著的這一列就要看得到區間, 不要只寫平均 */
function Dmg({ r, sync, max, pending, vd, zero }: { r: Row | null; sync: boolean; max: number; pending: boolean; vd?: Cmd["vd"]; zero?: string | null }) {
  // 還沒算到的那一招 (剛按的): 跟數字一樣大的灰條在那裡等, 數字來了直接換上 —— 不佔位置的話整列會在結果回來時長高
  if (!r && pending)
    return (
      <span aria-label="計算中" className="flex w-[5.25rem] flex-col items-end self-center lg:w-28">
        <span className="skeleton my-[4px] h-3 w-14 rounded-full lg:w-16" />
        <span className="mt-[3px] block h-[3px] w-6 rounded-full bg-(--ax-fill-2)" />
      </span>
    );
  // 有出手、有威力、還是 0 (沒打中 / 規則擋掉) = 寫 0 (12/15 使用者:「禁止符號其實有點莫名其妙 是不是寫0就好了」); 原因放 title
  if (r && zero)
    return (
      <span className="flex w-[5.25rem] justify-end self-center text-[13px] font-semibold tabular-nums leading-5 text-(--ax-sub) lg:w-28 lg:text-sm" title={zero}>
        0
      </span>
    );
  if (!r || !(r.dmg > 0)) return <span />;
  const k = max > 0 ? Math.max(0.04, Math.min(1, r.dmg / max)) : 0;
  // 骰子浮動 (要害 / 降對手能力 / 隨機挑能力 全好時, 2026-12-16 使用者「在UI裡面標註顯示」): 細條後面淡淡一段畫到最高那一頭; 數字在 title 與點開那一招的「隨機」
  const dk = r.dice && max > 0 ? Math.min(1, r.dice[1] / max) : 0;
  const [lo, hi] = rowRange(r);
  // 影片軸: 影片上的數字有一隻落在引擎區間外 = 數字前面一個琥珀點 (12/14 使用者:「這種跑完有落差的 要做出提示」); 數字進 title
  const off = pending ? [] : rowVideoOff(vd, r);
  const offTitle = off.map((o) => `\n影片 ${VD_POS[o.pos]} ${o.video.toLocaleString("en-US")} / ${o.lo === o.hi ? o.lo.toLocaleString("en-US") : `${o.lo.toLocaleString("en-US")}–${o.hi.toLocaleString("en-US")}`}`).join("");
  return (
    // 算的期間不淡 (2026-12-12 使用者:「畫面閃一下」—— 原本每一列淡到 40% 再亮回來); 數字照舊, 新的一來直接換
    <span className="ax-num-in flex w-[5.25rem] flex-col items-end self-center tabular-nums lg:w-28" key={`${r.lo}-${r.hi}`} title={`平均 ${wan(r.dmg)}${r.dice ? `\n骰子 ${wanRange(r.dice[0], r.dice[1])}` : ""}${offTitle}`}>
      <span className="flex items-center gap-1 whitespace-nowrap text-[13px] font-semibold leading-5 lg:text-sm">
        {off.length > 0 && <span aria-label="與影片不同" className="size-[5px] shrink-0 rounded-full bg-amber-500" />}
        {wanRange(lo, hi)}
      </span>
      <span className="relative mt-[3px] block h-[3px] w-full">
        {dk > k && (
          <span
            aria-hidden
            className={cn("absolute inset-0 origin-right rounded-full transition-transform duration-500 ease-(--ax-ease) motion-reduce:transition-none", sync ? "bg-(--ax-sync)/30" : "bg-foreground/15")}
            style={{ transform: `scaleX(${dk})` }}
          />
        )}
        <span
          className={cn("relative block h-full origin-right rounded-full transition-transform duration-500 ease-(--ax-ease) motion-reduce:transition-none", sync ? "bg-(--ax-sync)" : "bg-foreground/45")}
          style={{ transform: `scaleX(${k})` }}
        />
      </span>
    </span>
  );
}

/** 影片軸: 時鐘底下一行影片上這一招的時間 (12/12 sim / gym: 不給輸入秒數, 但要看得出來跟影片差多少);
 *  差超過 2 秒或引擎裡沒出手 (時間到) 才畫 (12/23 W10: 每一列兩個時間讀不懂)。還在算 (rowMs undefined) 不畫 */
function VideoClock({ vt, rowMs, limit }: { vt: number; rowMs: number | null | undefined; limit: number }) {
  const off = rowMs !== undefined && videoOff(vt, rowMs);
  if (!off) return null;
  const v = clockS(limit, vt * 1000);
  return (
    <span className="mt-0.5 inline-flex items-center gap-px text-[10px] font-semibold text-amber-600 dark:text-amber-400" title={`影片 ${v}`}>
      <Clapperboard className="size-2.5 shrink-0" aria-label="影片" />
      {v}
    </span>
  );
}

/** 我方的一招: 遊戲時間 / 頭像 / 招式 + 旁邊那一行 / 傷害
 *  toggles = 這一招的開關 (隨機的 + 跟引擎不一樣的效果), 跟場地 / 指令排在同一行 —— 2026-12-12 起不再另起一行 */
function MoveLine({
  cmd, r, pair, rec, rarity, ally, target, zeroWhy, limit, stale, open, maxDmg, toggles, vtOk, onClick, onRemove, onDragStart, onInfo,
}: {
  cmd: Cmd; r: Row | null; pair: EnginePair | undefined; rec: ClientPairRecord | undefined; rarity?: number; ally?: Ally; target?: React.ReactNode; zeroWhy?: string | null;
  limit: number; stale: boolean; open: boolean; maxDmg: number; toggles: React.ReactNode[];
  /** 影片秒數可以拿來比 (doc.vtKind 不是 press) */
  vtOk: boolean;
  /** 沒給 = 點開也沒有東西, 不是按鈕 (拖曳 / 右鍵說明 / × 照舊) */
  onClick?: () => void;
  onRemove?: () => void; onDragStart?: (e: React.PointerEvent<HTMLElement>) => void;
  /** 右鍵 (觸控長按由拖曳那一支判斷) = 招式說明 */
  onInfo?: () => void;
}) {
  const { name, meta, zeroTitle } = moveTexts(cmd, r, pair, ally, zeroWhy, target);
  // 還沒算到 (剛按的那一招): 有威力的招幾乎都會有一行開關 (要害…), 先把那一行的高度留著, 結果回來時這一列不會長高、下面不會被推
  const power = cmd.sync ? 1 : (playedMove(pair, cmd, r)?.power ?? 0);
  const pending = stale && !r;
  return (
    <div
      role={onClick && "button"}
      tabIndex={onClick && 0}
      onClick={onClick}
      onPointerDown={onDragStart}
      onContextMenu={onInfo && ((e) => (e.preventDefault(), onInfo()))}
      onKeyDown={onClick && ((e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onClick()))}
      aria-expanded={onClick && open}
      className={cn(
        GRID,
        "select-none rounded-xl px-2 py-1 outline-none transition-colors duration-150 [-webkit-touch-callout:none] focus-visible:ring-2 focus-visible:ring-foreground/30 lg:py-2",
        // 拍招 = 淺淺的金色底 (12/14 「加個淺淺的底色 讓視覺上清晰地看到拍招」)
        onClick && "cursor-pointer",
        !open && cmd.sync && "bg-(--ax-sync)/12",
        !open && onClick && (cmd.sync ? "hover:bg-(--ax-sync)/20" : "hover:bg-(--ax-fill)"),
        r?.skip && "opacity-55",
      )}
    >
      <span className="flex flex-col items-end text-[11px] tabular-nums leading-tight text-(--ax-faint)">
        {clockS(limit, r?.t ?? null)}
        {vtOk && cmd.vt != null && <VideoClock vt={cmd.vt} rowMs={pending ? undefined : r?.t ?? null} limit={limit} />}
      </span>
      <PairFace rec={rec} rarity={rarity} className={cn("size-6 lg:size-7", cmd.sync && "ring-2 ring-(--ax-sync) ring-offset-1 ring-offset-background")} />
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-sm leading-5">
          {cmd.sync && <SyncMark />}
          <span className={cn("truncate", cmd.sync ? "font-semibold" : "font-medium", r?.skip && "line-through decoration-foreground/40")} title={name}>
            {name}
          </span>
        </span>
        {meta || toggles.length > 0 || (pending && power > 0) ? (
          // 手機 (< sm) 這一行只顯示、按不到: 點哪裡都是點開那一招 (2026-12-23 使用者選「手機點開才能按」—— 想看細節卻按到開關, 軸就被改掉); 桌機照舊收著就能按
          <span className="mt-0.5 flex min-h-[18px] flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] leading-4 text-(--ax-sub) max-sm:pointer-events-none lg:mt-1">
            {meta}
            {toggles}
          </span>
        ) : null}
      </span>
      <Dmg r={r} sync={!!cmd.sync} max={maxDmg} pending={pending && power > 0} vd={cmd.vd} zero={zeroHit(cmd, r, pair) ? zeroTitle ?? "傷害 0" : null} />
      {onRemove && <RowX title="刪除" onClick={onRemove} />}
    </div>
  );
}

/** 這一招的效果。all = 點開那一列: 全部列 (吃到的點 = 不套用); 收起來: 只列跟引擎不一樣的 (差一點點 / 手動 / 關掉)
 *  uses = 引擎說會影響這一招的效果 (rows[i].uses): 一律只列這些 —— 輔助招吃到晴天、沒有麻痺加成的招差一點吃到麻痺, 都沒意義;
 *  手動 / 關掉的也一樣 (引擎是把「命中時生效的 + 使用者釘的 + 前後幾秒內的」逐一開關重算出 uses, 不在裡面 = 開或關分數都一樣;
 *  沒出手的那一招 (麻痺不能動) 原本會把整條釘下來的效果全列成「手動」) */
function effectToggles({
  i, all, hit, cols, eff, engineSpans, userSpans, windowsOf, uses, editable, size, onPaint,
}: {
  i: number; all: boolean; hit: number | null; cols: SpanCol[]; eff: Span[]; engineSpans: Span[]; userSpans: Span[]; windowsOf: Map<string, EffectWindow[]>;
  uses: string[] | undefined; editable: boolean; size?: number; onPaint: (c: SpanCol, on: boolean) => void;
}): React.ReactNode[] {
  const chips: { c: SpanCol; state: "on" | "manual" | "off" | "near"; title: string }[] = [];
  const onEffects = new Set(cols.filter((c) => covers(eff, c, i)).map((c) => c.effect));
  for (const c of cols) {
    if (!usesEffect(uses, c.effect)) continue;
    const on = covers(eff, c, i);
    // 「本來會不會吃到」: 沒動過的效果照引擎的 spans; 動過的 (整條釘下來了) 引擎回的 spans 已經是使用者的 → 改看引擎算的時間區間
    const engOn = isPinned(userSpans, c.effect) ? hit != null && (windowsOf.get(c.id) ?? []).some((w) => w.from <= hit && hit <= w.to) : covers(engineSpans, c, i);
    if (on) {
      if (engOn) {
        if (all) chips.push({ c, state: "on", title: "生效" });
      } else chips.push({ c, state: "manual", title: "設為生效" });
    } else if (engOn) chips.push({ c, state: "off", title: "設為不生效" });
    else if (hit != null && !onEffects.has(c.effect)) {
      // 差一點 (前後 3 秒內): 灰的圖, 點了 = 當作有吃到 —— 不寫「晚一點才開始 / 剛結束」(使用者: 通通拿掉), 原因在 title
      const near = nearMiss(windowsOf.get(c.id), hit);
      if (near) chips.push({ c, state: "near", title: near.late ? "未開始" : "已結束" });
    }
  }
  return chips.map(({ c, state, title }) => (
    <IconToggle
      key={c.id}
      size={size}
      marks={[{ name: c.label }]}
      on={state === "on" || state === "manual"}
      changed={state === "manual" || state === "off"}
      disabled={!editable}
      title={`${shortLabel(iconItem(c.label)?.name ?? c.label)}\n${title}`}
      onToggle={() => onPaint(c, state === "off" || state === "near")}
    />
  ));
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

/** 引擎算完才多出來的敵方行動: 淡入 (只有透明度, reduced-motion 也沒問題; 只在掛上去那一次播) */
const FRESH = "animate-[fade-in_0.24s_ease-out_both]";
/** 敵方那幾列的 key (跟 items 裡的同一套) */
function foeKeysOf(result: EngineResult | null, doc: AxisDoc): string[] {
  const sent = sentFoes(doc);
  if (result?.enemyRows?.length) return result.enemyRows.filter((e) => !e.removed).map((e) => (e.v != null ? `v${sent[e.v] ?? `?${e.v}`}` : e.added ? `a${e.id}` : `e${e.foe}:${e.n}`));
  const fr = result?.foes ?? [];
  const vIdx = followsVideoEnemy(doc) ? videoFoeIndex(doc, fr) : [];
  return [...fr.map((_, k) => (vIdx[k] != null ? `v${vIdx[k]}` : `f${k}`)), ...(result?.cancels ?? []).map((_, k) => `c${k}`)];
}

/** 影片軸: 對手那一次沒出手 (「畏縮沒出手」「麻痺不動」) = 那個狀態的圖, 跟 AI 軸同一種畫法; 認不得的才寫字 */
function CancelMark({ why }: { why: string }) {
  const status = why.match(/^(畏縮|麻痺|睡眠|冰凍|混亂)/)?.[1];
  return status ? <Named name={status} title={`${status}：無法行動`} /> : <span className="truncate">{why}</span>;
}

/** 連續的敵方行動 = 一條: 時間 | 菱形 | 「對手 N 動」+ 名字一行 (拍招粗體、沒動 = 圖、改過的琥珀點) | 展開鈕; 點開 = 底下一列一列 (FoeLine) */
function FoeGroup({ items, limit, pos, edits, fresh, hold, onRelease, children }: {
  items: Extract<Item, { kind: "foe" }>[]; limit: number; pos: boolean; edits: EnemyEdit[]; fresh: boolean;
  /** 裡面有一格點開著 (剛移進來的那一格) = 展開 */
  hold?: boolean; onRelease?: () => void; children: React.ReactNode;
}) {
  const [own, setOpen] = useState(false);
  const open = own || !!hold;
  const edited = items.some((x) => (x.enemy && edits.some((e) => e.foe === x.enemy!.foe && e.n === x.enemy!.n)) || x.pinned || x.chances?.some((c) => c.set));
  return (
    <li className={cn(FOE_ROW, "transition-colors duration-150", open && "bg-(--ax-foe)/10", fresh && FRESH)}>
      <button
        type="button"
        onClick={() => {
          if (open && hold) onRelease?.(); // 收起 = 裡面點開的那一格一起關
          setOpen(!open);
        }}
        aria-expanded={open}
        title={open ? "收起" : "展開"}
        className={cn(GRID, "group/fg w-full rounded-xl px-2 py-[5px] text-left text-xs hover:bg-(--ax-foe)/8")}
      >
        <span className="text-right text-[11px] tabular-nums text-(--ax-faint)">{clockS(limit, items[0]!.t)}</span>
        <FoeTick />
        <span className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 tabular-nums text-(--ax-sub)" aria-label={`對手行動 ×${items.length}`}>×{items.length}</span>
          <span className="flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap text-(--ax-foe)">
            {items.map((x) => (
              <span key={x.key} className="inline-flex shrink-0 items-center gap-0.5">
                {pos && <span className="text-[10px] text-(--ax-faint)">{FOE_POS[x.foe] ?? x.foe}</span>}
                {x.skipped ? <Named name={x.skipped} size={14} /> : <span className={cn("inline-flex items-center gap-0.5", x.sync ? "font-semibold" : "opacity-80")}>{x.sync && <SyncMark className="size-3.5" />}{x.name}</span>}
              </span>
            ))}
          </span>
          {edited && <span className="size-1.5 shrink-0 rounded-full bg-amber-500" aria-label="已變更" />}
          <span className="h-px min-w-3 flex-1 bg-(--ax-line)" />
        </span>
        <span className="grid w-4 place-items-center">
          <ChevronDown className={cn("size-3.5 text-(--ax-faint) transition-transform duration-200 ease-(--ax-ease) group-hover/fg:text-foreground", open && "rotate-180")} />
        </span>
      </button>
      {open && <ol className="animate-fade-in pb-1">{children}</ol>}
    </li>
  );
}

/** 敵方的一列 / 一條: 淺淺的磚紅底 + 上下多留一點 —— 跟我方那一招底下的效果分得開
 *  (2026-12-15 使用者:「敵人出招可以用淺淺的紅底嗎? 比較好看懂 然後稍微間距再大一點 不然很容易以為是我方的招式效果被忽略了」);
 *  收在「對手 N 動」裡面的那幾列 (nested) 不再各墊一層, 底色是外面那一條的 */
const FOE_ROW = "my-1.5 rounded-xl bg-(--ax-foe)/[0.06]";

/** 敵方那一列在頭像那一欄的記號: 磚紅的小菱形 */
function FoeTick() {
  return (
    <span className="grid place-items-center" aria-label="對手">
      <span className="size-[7px] rotate-45 rounded-[1.5px] bg-(--ax-foe)" />
    </span>
  );
}

/** 敵方的一次行動 = 一條細分隔線 (把我方的招切成一巡一巡): 自動照 AI 排; 點了可以改 —— 只給「那一刻真的可能」的 (引擎的 avail):
 *  那一關牠會的招 (還有次數的) / 麻痺沒動 (牠那一刻麻痺中) / 畏縮沒動 (前面我方有一招擲過畏縮沒中) / 回到照 AI
 *  2026-12-10 使用者:「要可以編輯對面的招式 … 能編輯的範圍就是關卡有的範圍」「對方每一次都麻痺 或者畏縮到一招都沒有開出來 這種是有可能的」 */
function FoeLine({
  it, nested = false, fresh, limit, label, foeName, names, edits, editable, onEdit, open, onOpen, onReset, onRemove, onDragStart, chanceEditable, tagOf, onChance,
}: {
  it: Extract<Item, { kind: "foe" }>; nested?: boolean; fresh: boolean; limit: number; label: string | null; foeName: string;
  names: { moveId: number; name: string }[]; edits: EnemyEdit[]; editable: boolean;
  onEdit: (e: EnemyEdit | { foe: number; n: number; clear: true }) => void;
  open: boolean; onOpen: (o: boolean) => void;
  /** onReset = 影片軸移過的那一動改回照影片; onRemove = 影片軸拿掉這一動 (×); 上 / 下 = 拖曳 (onDragStart, 12/14) */
  onReset?: () => void; onRemove?: () => void; onDragStart?: (e: React.PointerEvent<HTMLElement>) => void;
  /** 那一格的機率事件 (麻痺沒動 / 命中 / 追加效果 / 混亂自傷) 改得動嗎 / 對象叫什麼 / 點了 */
  chanceEditable: boolean; tagOf: (t: number | undefined) => Tag | null; onChance: (xs: ChanceEdit[]) => void;
}) {
  const e = it.enemy;
  const edited = e ? edits.find((x) => x.foe === e.foe && x.n === e.n) : undefined;
  const av = e?.avail;
  const canEdit = editable && !!e && !!av && (av.moves.length > 0 || av.para || av.flinch || !!edited);
  // 點得開 = 改得了招式, 或影片軸移過 (可以改回照影片)
  // 手機: 收著時機率開關只顯示 (跟我方那一列同一條), 所以有開關的也要點得開
  const narrow = useMedia("(max-width: 639.98px)");
  const canOpen = canEdit || !!onReset || (narrow && chanceEditable && !!it.chances?.some(chanceShown));
  const nameOf = (id: number) => names.find((m) => m.moveId === id)?.name ?? `招式 ${id}`;
  const pick = (x: EnemyEdit | { foe: number; n: number; clear: true }) => {
    onEdit(x);
    onOpen(false);
  };
  const what = it.skipped ? null : it.name;
  const toggles = chanceToggles({ list: it.chances ?? [], tagOf, allyTagOf: tagOf, editable: chanceEditable, size: 15, group: !open, onSet: onChance });
  const flip = () => canOpen && onOpen(!open);
  return (
    <li className={cn("rounded-xl transition-colors duration-150", !nested && FOE_ROW, open ? "bg-(--ax-foe)/12" : it.sync && !it.skipped && "bg-(--ax-foe)/12", !Number.isFinite(it.t) && "opacity-55", fresh && FRESH)}>
      <div
        onPointerDown={onDragStart}
        className={cn(GRID, "group/foe w-full select-none rounded-xl px-2 py-[5px] text-left text-xs [-webkit-touch-callout:none]", canOpen && "hover:bg-(--ax-foe)/8", onDragStart && !canOpen && "cursor-grab")}
      >
        <span className="text-right text-[11px] tabular-nums text-(--ax-faint)">{clockS(limit, it.t)}</span>
        <FoeTick />
        <span className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            disabled={!canOpen}
            onClick={flip}
            data-drag-ok
            aria-expanded={canOpen ? open : undefined}
            title={foeName || undefined}
            className={cn("flex min-w-0 items-center gap-2 text-left", !canOpen && "cursor-default")}
          >
            {label && <span className="shrink-0 text-(--ax-sub)">{label}</span>}
            {it.skipped ? (
              <span className="inline-flex shrink-0 items-center text-(--ax-sub)" title={`${it.skipped}：無法行動`}>
                <Named name={it.skipped} title={`${it.skipped}：無法行動`} />
              </span>
            ) : (
              <>
                {it.sync && <SyncMark className="size-4" />}
                <span className={cn("truncate text-(--ax-foe)", it.sync ? "font-semibold" : "font-medium")}>{what}</span>
              </>
            )}
            {editsMove(edited) &&
              (e?.edited ? (
                <span className="size-1.5 shrink-0 rounded-full bg-amber-500" title="已變更" aria-label="已變更" />
              ) : (
                <span className="size-1.5 shrink-0 rounded-full ring-[1.5px] ring-amber-500" title="變更無效" aria-label="變更無效" />
              ))}
            {it.pinned && <span className="size-1.5 shrink-0 rounded-full bg-amber-500" aria-label="已移動" />}
          </button>
          {toggles.length > 0 && (
            <span onClick={narrow && !open ? flip : undefined} className="flex shrink-0 items-center gap-2">
              <span className={cn("flex items-center gap-2", !open && "max-sm:pointer-events-none")}>{toggles}</span>
            </span>
          )}
          <span className="h-px min-w-4 flex-1 bg-(--ax-line)" />
        </span>
        <button type="button" disabled={!canOpen} onClick={flip} tabIndex={-1} aria-hidden data-drag-ok className={cn("grid w-4 place-items-center", !canOpen && "cursor-default")}>
          {canOpen && <ChevronDown className={cn("size-3.5 text-(--ax-faint) transition-transform duration-200 ease-(--ax-ease) group-hover/foe:text-foreground", open && "rotate-180")} />}
        </button>
        {onRemove && <RowX title="刪除" onClick={onRemove} />}
      </div>
      {open && canEdit && e && av && (
        <div className="flex animate-fade-in flex-wrap gap-1 px-2 pb-2 pl-[5rem] max-lg:pl-[4.5rem]">
          {av.moves.map((id) => (
            <button key={id} type="button" className={chip(e.moveId === id && !e.skipped)} onClick={() => pick({ foe: e.foe, n: e.n, moveId: id })}>
              {nameOf(id)}
            </button>
          ))}
          {av.para && !it.chances?.some((c) => c.what === "para") && <button type="button" title="麻痺：無法行動" aria-label="麻痺：無法行動" className={chip(e.skipped === "麻痺")} onClick={() => pick({ foe: e.foe, n: e.n, skip: "para" })}><Named name="麻痺" size={16} title="麻痺：無法行動" /></button>}
          {av.flinch && <button type="button" title="畏縮：無法行動" aria-label="畏縮：無法行動" className={chip(e.skipped === "畏縮")} onClick={() => pick({ foe: e.foe, n: e.n, skip: "flinch" })}><Named name="畏縮" size={16} title="畏縮：無法行動" /></button>}
          {edited && (
            <button type="button" title="還原" onClick={() => pick({ foe: e.foe, n: e.n, clear: true })} className={cn(chip(false), "bg-transparent text-(--ax-sub)")}>
              <RotateCcw className="size-3" />AI
            </button>
          )}
        </div>
      )}
      {/* 影片軸移過的那一動: 改回照影片 (往上 / 往下 12/14 改成在列表上拖曳) */}
      {open && onReset && (
        <div className="flex min-h-9 animate-fade-in items-center px-2 pb-1 text-xs text-(--ax-sub)">
          <button type="button" title="還原為影片" aria-label="還原為影片" onClick={onReset} className={cn(chip(false), "ml-[4.5rem] bg-transparent text-(--ax-sub) lg:ml-[5rem]")}>
            <RotateCcw className="size-3" />
            <Clapperboard className="size-3.5" />
          </button>
        </div>
      )}
    </li>
  );
}

/** 加一動對手 (12/14 使用者「可以自己根據這個關卡的對手技能增加或減少對面的出招」; 影片軸 / AI 軸都有) —— 這一關牠會的招 + 拍招; 加在最後, 再拖到要的位置 */
function AddFoe({ nFoes, foeNames, moves, onAdd }: {
  nFoes: number; foeNames: string[]; moves: FoeMoves[] | undefined;
  onAdd: (foe: number, m: { moveId: number; sync?: true }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [foe, setFoe] = useState(0);
  const order = SCREEN_ORDER.filter((f) => f < nFoes);
  const fm = moves?.[foe];
  const pick = (m: { moveId: number; sync?: true }) => {
    onAdd(foe, m);
    setOpen(false);
  };
  return (
    // 桌機黏在列表最底 (不用捲到底才找得到, 12/23 W29); 打開時列表的下緣不淡出 (axis-editor 的 has-[])
    <li data-add-foe={open ? "open" : ""} className={cn("transition-colors duration-150 lg:sticky lg:bottom-0 lg:z-30 lg:bg-background", open && "rounded-xl bg-(--ax-fill-2) lg:bg-(--ax-fill-2)")}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={cn(GRID, "w-full rounded-xl px-2 py-2 text-left text-sm font-medium text-(--ax-foe) hover:bg-(--ax-fill) pointer-coarse:min-h-11")}>
        <span />
        <span className="grid place-items-center">
          <Plus className="size-3.5 text-(--ax-foe)" />
        </span>
        <span>對手</span>
      </button>
      <Collapse open={open}>
        <div className="flex flex-col items-start gap-1.5 px-2 pb-2 pl-[4.5rem] lg:pl-[5rem]">
          {order.length > 1 && (
            <div className={segTrack}>
              {order.map((f) => (
                <button key={f} type="button" data-on={f === foe} className={segItem(f === foe)} onClick={() => setFoe(f)}>
                  {FOE_POS[f]}
                  {foeNames[f] ? ` ${foeNames[f]}` : ""}
                </button>
              ))}
              <Glide className={segGlide} />
            </div>
          )}
          <div className="flex flex-wrap gap-1">
            {fm?.moves.map((m) => (
              <button key={m.moveId} type="button" className={chip(false)} onClick={() => pick({ moveId: m.moveId })}>
                {m.name}
              </button>
            ))}
            {fm?.sync && (
              <button type="button" className={chip(false)} onClick={() => pick({ moveId: fm.sync!.moveId, sync: true })}>
                <SyncMark className="size-4" />
                {fm.sync.name}
              </button>
            )}
          </div>
        </div>
      </Collapse>
    </li>
  );
}

/** 點開那一招要畫哪幾區 (效果 / 隨機的開關另外算) —— RowDetail 與「點不點得開」(canOpen) 同一份 */
function detailParts(cmd: Cmd, r: Row | null, pair: EnginePair | undefined, nFoes: number, downFoes: number[], nTeam: number) {
  const move = cmd.sync ? null : playedMove(pair, cmd, r);
  const odds = critOdds(r);
  // 打誰: 開場就倒下的那隻 (道館戰接力) 不給選; 已經選了的照樣列 (才改得回來)
  const targets = (nFoes === 3 ? [...SCREEN_ORDER] : Array.from({ length: nFoes }, (_, f) => f)).filter((f) => !downFoes.includes(f) || (cmd.target ?? 0) === f);
  return {
    odds,
    targets,
    // 要害: 有機率才給選 (一定 / 不會要害的招, 選了也沒有意義); 已經指定的照樣給 (才改得回來)
    showCrit: !r?.chances && !cmd.sync && (move?.power ?? 0) > 0 && (odds != null || cmd.crit != null),
    showTargets: aimable(cmd, pair, r) && targets.length > 1,
    showAlly: !!move?.ally && nTeam > 1,
  };
}

/** 選中那一招的細節 (桌機手機同一份, 展開在那一列底下; 那一列本身就是標題: 時間 / 誰 / 招式 / 傷害)
 *  中間 = 改得到的, 一項一列 (效果 / 隨機 / 打 / 給 / 已關), 標籤對齊左邊的時間欄、開關對齊招式名 (「時機」12/13 拿掉, 碼錶留在那一列本身);
 *  招式說明 = 那一列長按 / 右鍵 (12/14 使用者「右邊點開招式不需要再有info icon 就統一長按或右鍵跳 modal」, 跟出招鍵同一個手勢)。不設高度、不在裡面捲 (12/13 使用者:「不用這麼擠阿 這個區域還要上下拉動的體驗真的很爛欸」) */
function RowDetail({
  sheet, i, cmd, r, pair, team, faces, nFoes, downFoes, random, editable, offKeys, userSpans, effects, onDoc,
}: {
  /** 手機的底部抽屜 (標題那一列是 DetailHead, 這裡只畫下面) */
  sheet?: boolean;
  i: number; cmd: Cmd; r: Row | null; pair: EnginePair | undefined;
  team: string[];
  /** 三對的卡面 (給誰 = 點卡面, 12/14 使用者「開招可以選自己的其他拍組的時候 用拍組圖 不要只有文字」) */
  faces: React.ReactNode[];
  nFoes: number; downFoes: number[];
  /** 隨機的開關 (機率事件 / 麻痺; 舊引擎的要害在這裡是三段切換) */
  random: React.ReactNode[];
  editable: boolean; offKeys: string[]; userSpans: Span[]; effects: React.ReactNode[];
  onDoc: Props["onDoc"];
}) {
  const patch = (p: Partial<Record<keyof Cmd, unknown>>) => onDoc((d) => patchCmd(d, i, p));
  const { odds, targets, showCrit, showTargets, showAlly } = detailParts(cmd, r, pair, nFoes, downFoes, team.length);
  return (
    <div className={cn("border-t border-(--ax-line) pt-3", sheet ? "pb-0" : "animate-fade-in mx-2 pb-1.5")}>
      <div className={cn(GRID, "gap-y-2.5")}>
        {effects.length > 0 && <Section label="效果">{effects}</Section>}
        {(showCrit || random.length > 0 || r?.dice) && (
          <Section label={<><Dices className="size-3.5" aria-hidden />隨機</>}>
            {showCrit && (
              <Tri
                value={cmd.crit}
                labels={[odds != null ? `要害 ${pct(odds)}` : "要害依機率", "必定要害", "非要害"]}
                disabled={!editable}
                onChange={(v) => patch({ crit: v })}
              />
            )}
            {random}
            {/* 骰子全好 ~ 全壞時這一招的傷害 (引擎 diceRange) */}
            {r?.dice && <span className="text-xs font-semibold tabular-nums">{wanRange(r.dice[0], r.dice[1])}</span>}
          </Section>
        )}
        {showTargets && (
          <Section label="目標">
            <span className={cn(segTrack, "inline-flex")}>
              {targets.map((f) => (
                <button key={f} type="button" disabled={!editable} data-on={(cmd.target ?? 0) === f} className={cn(segItem((cmd.target ?? 0) === f), "min-h-7 flex-none px-3 text-xs")} onClick={() => patch({ target: f === 0 ? undefined : f })}>
                  {FOE_POS[f]}
                </button>
              ))}
              <Glide className={segGlide} />
            </span>
          </Section>
        )}
        {showAlly && (
          <Section label="對象">
            {/* 給誰 = 那一對的卡面 (選著的 = 墨色外框, 其他淡一點); 名字放 title */}
            {team.map((t, k) => {
              const on = (cmd.allyTarget ?? -1) === k;
              return (
                <button
                  key={k}
                  type="button"
                  title={t}
                  aria-label={t}
                  aria-pressed={on}
                  disabled={!editable}
                  onClick={() => patch({ allyTarget: cmd.allyTarget === k ? undefined : k })}
                  className={cn(
                    "rounded-lg p-0.5 ring-2 transition-[opacity,box-shadow] duration-150 disabled:cursor-default",
                    on ? "ring-foreground" : "opacity-55 ring-transparent hover:opacity-90",
                  )}
                >
                  {faces[k]}
                </button>
              );
            })}
          </Section>
        )}
        {editable && offKeys.length > 0 && (
          <Section label="停用">
            {offKeys.map((k) => (
              <button key={k} type="button" onClick={() => onDoc((d) => ({ ...d, spans: resetEffect(d.spans, k) }))} className={cn(chip(false), "text-(--ax-sub)")}>
                <RotateCcw className="size-3" />
                {userSpans.find((s) => s.effect === k)?.label ?? k}
              </button>
            ))}
          </Section>
        )}
      </div>
    </div>
  );
}

/** 手機抽屜的標題: 跟出招列表那一列同一個格線 (時間 / 誰 / 招式 / 傷害), 字大一階 */
function DetailHead({ cmd, r, pair, rec, rarity, who, limit, zeroWhy, extra }: {
  cmd: Cmd; r: Row | null; pair: EnginePair | undefined; rec: ClientPairRecord | undefined; rarity?: number; who: string; limit: number; zeroWhy?: string | null;
  /** 那一列本身的開關 (碼錶 = 當作有出手) */
  extra?: React.ReactNode;
}) {
  const { name, meta, zeroTitle } = moveTexts(cmd, r, pair, undefined, zeroWhy);
  return (
    <div className={cn(GRID, "items-start")}>
      <span className="text-right text-[11px] tabular-nums leading-5 text-(--ax-sub)">{clockS(limit, r?.t ?? null)}</span>
      <PairFace rec={rec} rarity={rarity} className={cn("size-6", cmd.sync && "ring-2 ring-(--ax-sync) ring-offset-1 ring-offset-background")} />
      <span className="min-w-0">
        <DialogTitle className="flex items-center gap-1.5 text-[15px] font-semibold leading-5">
          {cmd.sync && <SyncMark />}
          <span className={cn(r?.skip && "line-through decoration-foreground/40")}>{name}</span>
        </DialogTitle>
        <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] leading-4 text-(--ax-sub)">
          <span>{who}</span>
          {meta}
          {extra}
        </span>
      </span>
      {r && r.dmg > 0 ? (
        <span className="whitespace-nowrap text-[15px] font-semibold leading-5 tabular-nums">{wanRange(...rowRange(r))}</span>
      ) : zeroHit(cmd, r, pair) ? (
        <span className="text-[15px] font-semibold leading-5 tabular-nums text-(--ax-sub)" title={zeroTitle ?? "傷害 0"}>0</span>
      ) : (
        <span />
      )}
    </div>
  );
}

/** 細節的一項: 標籤在時間 + 頭像那兩欄 (靠右, 貼著開關), 開關在招式名那一欄起 */
function Section({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      <span className="col-span-2 flex min-h-8 items-center justify-end gap-0.5 self-start text-[11px] text-(--ax-sub)">{label}</span>
      <div className="col-span-2 flex min-h-8 min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">{children}</div>
    </>
  );
}

function Tri({ value, labels, onChange, disabled }: { value: boolean | undefined; labels: [string, string, string]; onChange: (v: boolean | undefined) => void; disabled?: boolean }) {
  const opts: [boolean | undefined, string][] = [[undefined, labels[0]], [true, labels[1]], [false, labels[2]]];
  return (
    <span className={cn(segTrack, "inline-flex")}>
      {opts.map(([v, l]) => (
        <button key={l} type="button" disabled={disabled} onClick={() => onChange(v)} aria-pressed={value === v} className={cn(segItem(value === v), "min-h-7 flex-none px-2.5 text-xs")}>
          {l}
        </button>
      ))}
      <Glide className={segGlide} />
    </span>
  );
}
