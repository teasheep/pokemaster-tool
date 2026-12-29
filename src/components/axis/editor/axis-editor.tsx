"use client";

// 排軸頁本體 (2026-12-10, gym): 持有一份 AxisDoc
//   手機照遊戲 (使用者 12/10 重做): 一整塊「戰鬥畫面」剛好一個螢幕高 —— 關卡卡片 + 分數 / 出招列表 / 場上狀態一行 / 出招鍵 (三對 + 計量槽)
//   桌機左右對調 (2026-12-11 使用者:「整體的版面左右對調跟現在的工具比較吻合」= sim 的排招頁: 左邊隊伍 + 招式盤, 右邊分數 + 出招清單):
//     左欄 = 場上狀態 (天氣 / 場地 / 領域 / 鬥陣 + 每一隻對手的能力 / 抵抗↓ / 異常) + 出招鍵; 右欄 (黏著) = 關卡卡片 + 出招列表
//     同一份 DOM: 外層 section 在桌機是 display:contents, 兩欄各自的那一層在手機是 contents —— 手機的順序 = 關卡 / 列表 / 狀態 / 出招鍵
//   隊伍那一塊拆掉了 (使用者:「拍組相關的 就放下面跟招式部分結合」): 每一對的設定圖示 / 迎擊 / 打了幾成 / 這一刻的能力 = 出招鍵上那一對的 pairBar
//     一對的設定 (PairDialog) / 挑拍組 (PickPairDialog) / 隊伍 (整隊裝備 + 帶入我的練度) 都是 modal, 由這裡開
//   分享 = 最上面右上角那一顆開 modal (share-dialog.tsx); 道館戰的開場狀態 = HP 那一排右邊開 modal (opening-dialog.tsx)
//   改了就重算 (/api/axis/run, 80ms 合併); 打開就能改, 不會自己存 —— 按儲存才寫 (別人的軸 = 存到我的軸, 新的一份), 有沒存的要離開時問一次
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, ChevronRight, CopyPlus, History, Redo2, Undo2, Users } from "lucide-react";
import { toast } from "sonner";

import { errText } from "@/lib/error-text";
import { AxisDialog } from "@/components/axis/dialog";
import { useFullCatalog, useGeneralPotentials } from "@/components/axis/team/data";
import { GearSetDialog, type GearPairInfo } from "@/components/axis/team/gear-set";
import { PairDialog, type PairTab } from "@/components/axis/team/pair-settings";
import { useSkillGear } from "@/components/axis/team/skill-gear";
import { cardImageUrl } from "@/components/sync-pair-card";
import { PickPairDialog } from "@/components/axis/team/pick-pair";
import { idOfType, ordersOf, typeOfId } from "@/components/axis/team/team-state";
import { Button } from "@/components/ui/button";
import { askSaveAfterLogin, takeSaveAfterLogin } from "@/lib/axis/save-after-login";
import { CALC_FAIL, calcErrorText } from "@/lib/axis/calc-error";
import { foeFullName } from "@/lib/axis/foe-name";
import { defaultOrders, followsVideoEnemy, modeOf, type AxisDoc, type AxisPair } from "@/lib/axis/doc";
import type { Cmd, EnginePair, EngineResult, EngineStageInfo } from "@/lib/axis/engine-types";
import { axisUpdatedAt, copyAxis, createAxis, deleteAxis, DRAFT_ID, isAxisGone, myCopyOf, saveAxisStats, setAxisShares, updateAxis, VISIBILITY_LABELS, type AxisRow } from "@/lib/axis/rows";
import { clearDraft, draftId, dropOldDrafts, readDraft, writeDraft } from "@/lib/axis/draft";
import { damageSplit, type AxisStats } from "@/lib/axis/damage-split";
import { axisDetail, type GymPassives } from "@/lib/axis/detail";
import type { AxisOdds } from "@/lib/axis/odds";
import { moveIn } from "@/lib/axis/pair-move";
import { readAxesUrl } from "@/lib/axis/nav";
import { listVersions, snapshotAxis, type AxisVersion } from "@/lib/axis/history";
import { insertCmd, removePair, replacePair } from "@/lib/axis/spans";
import { alignResult, alignScript, optimisticAvail, pendingBefore } from "@/lib/axis/stale";
import { aimAt, liveAim, withAim } from "@/lib/axis/target";
import { createClient } from "@/lib/supabase/client";
import { foeCarryParts, rebuffZh } from "@/lib/axis/carry";
import { fxEvents, hasFx } from "@/lib/axis/fx";
import { liveDerived } from "@/lib/axis/derived";
import { effectiveGearSet, flatNotes, GEAR_VALUE_KEYS, GEAR_VALUES, gearTotals, SET_SLOTS } from "@/lib/axis/gear-set";
import { rowVideoOff } from "@/lib/axis/video-gap";
import { cn } from "@/lib/utils";
import { UserMenu } from "@/components/user-menu";
import type { MemberCardData } from "@/components/gym/member-card";
import { docFaces } from "../home/card-data";
import { iconBtn } from "../ui";
import { AxisList } from "./axis-list";
import { BattlePad, pairFullName, ResetButton, SaveMark, type PadState, type SaveState } from "./battle-pad";
import { AllyHp, AllyStatus, FieldPills, FoeRow, liveStateAt } from "./live-state";
import { AxisCardButton } from "./axis-card-button";
import { AxisDetailsButton } from "./axis-details";
import { AxisInfoButton, type AxisBuildInfo, type AxisInfoData } from "./axis-info";
import { SaveButton, SavedCopyDialog } from "./save-bar";
import { playFx } from "./fx-play";
import { HistoryDialog } from "./history-dialog";
import { LeaveDialog, useLeaveGuard } from "./leave-guard";
import { CarrySummary, OpeningDialog } from "./opening-dialog";
import { PairHead, TeamPanel, TeamTools } from "./team-panel";
import { ShareDialog, VISIBILITY_ICON, type AxisMeta } from "./share-dialog";
import { StageHero, type StageHeroData } from "./stage-hero";

type Computed = { pairs: EnginePair[]; result: EngineResult | null; error?: string };
/** 復原最多幾步 */
const HISTORY = 100;

type Meta = AxisMeta;

export function AxisEditor({
  row, stageLabel, hero, initial, gyms, loggedIn, email = null, me = null, start = null, unsavedKey = null, userId = null, odds = null, passives = null,
}: {
  row: AxisRow;
  /** 關卡的預設標題 (沒取名字 = 這一句) */
  stageLabel: string;
  hero: StageHeroData;
  initial: Computed;
  gyms: { id: string; name: string }[];
  loggedIn: boolean;
  /** 已登入的信箱 (手機關卡那一行的頭像選單用; 訪客 = null) */
  email?: string | null;
  /** 名冊上的那一顆頭像 (手機的縮小版選單) */
  me?: MemberCardData | null;
  /** 網址帶進來的一份 (/axes/new?import=, MCP 的「在排軸工具打開」): 打開就是還沒存的 */
  start?: AxisDoc | null;
  /** 沒存的那一份在瀏覽器裡叫什麼 (新的軸一關一格; 沒給 = 軸的 id) */
  unsavedKey?: string | null;
  /** 登入的人 (沒存的那一份照帳號分開留) */
  userId?: string | null;
  /** 存著的那一份算過的操作 / 運氣 (明細用; 還沒算 = 沒有) */
  odds?: AxisOdds | null;
  /** 道館對戰這一輪的被動 (明細用) */
  passives?: GymPassives | null;
}) {
  const router = useRouter();
  // 新增軸還沒有資料庫那一列 (axisId = null), 按儲存才建檔
  const isDraft = row.id === DRAFT_ID;
  const [axisId, setAxisId] = useState<string | null>(isDraft ? null : row.id);
  useEffect(() => {
    // 建檔之後網址換成 /axes/<id>; 離開再按上一頁, Next 留著的是空的草稿 → 整頁重讀那一份
    if (isDraft && window.location.pathname !== `/axes/${DRAFT_ID}`) window.location.reload();
  }, [isDraft]);
  const sb = useMemo(() => createClient(), []);
  // 打開就能改, 不分是誰的; 訪客不行 —— 沒登入叫不了引擎, 改了也沒有數字
  const editable = loggedIn;
  const [historyOpen, setHistoryOpen] = useState(false);
  const [doc, setDoc] = useState<AxisDoc>(start ?? row.doc);
  const [sel, setSel] = useState<number | null>(null);
  /** 出招鍵現在展開哪一對 (手機只攤開這一對) */
  /** 挑拍組的 modal: "add" = 加 (連選到滿); 0..2 = 換掉那一對; null = 關著 */
  const [pickSlot, setPickSlot] = useState<"add" | number | null>(row.mine && !start && !row.doc.team.length ? "add" : null);
  /** 一對的設定 modal (關起來時 open = false, 內容留著讓關閉的動畫有東西畫) */
  const [pairDlg, setPairDlg] = useState<{ k: number; tab: PairTab; open: boolean } | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  /** 剛加進來的那一招 (列表滑進來 + 捲過去) */
  const [flash, setFlash] = useState<{ i: number; n: number } | null>(null);
  // ── 復原 / 重做: 每一次修改都經過 edit() ──
  //   docRef 同步更新 → 同一個 tick 裡連續好幾次修改會一個接一個疊上去 (隊伍的「帶入我的練度」一次改三對), 而且只算一步
  //   docTouched = 隊伍 / 出招動過 (沒動過就不重算; 第一次的結果是 server 算好的)
  const docRef = useRef(start ?? row.doc);
  const hist = useRef<{ past: AxisDoc[]; future: AxisDoc[]; batching: boolean }>({ past: [], future: [], batching: false });
  const docTouched = useRef(false);
  const [steps, setSteps] = useState({ undo: 0, redo: 0 });
  const apply = useCallback((n: AxisDoc) => {
    docRef.current = n;
    docTouched.current = true;
    setDoc(n);
    setSteps({ undo: hist.current.past.length, redo: hist.current.future.length });
  }, []);
  const edit = useCallback(
    (f: (d: AxisDoc) => AxisDoc) => {
      const cur = docRef.current;
      const n = f(cur);
      if (n === cur) return;
      const h = hist.current;
      if (!h.batching) {
        h.past.push(cur);
        if (h.past.length > HISTORY) h.past.shift();
        h.batching = true;
        queueMicrotask(() => (h.batching = false));
      }
      h.future = [];
      apply(n);
    },
    [apply],
  );
  const travel = useCallback(
    (dir: -1 | 1) => {
      const h = hist.current;
      const [from, to] = dir < 0 ? [h.past, h.future] : [h.future, h.past];
      const n = from.pop();
      if (!n) return;
      to.push(docRef.current);
      h.batching = false;
      apply(n);
      setSel((x) => (x != null && x >= n.script.length ? null : x));
    },
    [apply],
  );
  useEffect(() => {
    if (!editable) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      if ((e.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable=true]")) return;
      const k = e.key.toLowerCase();
      if (k === "z" || k === "y") {
        e.preventDefault();
        travel(k === "y" || e.shiftKey ? 1 : -1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editable, travel]);
  const [meta, setMeta] = useState<Meta>({ title: row.title, visibility: row.visibility, shares: row.shares, note: row.note, videoUrl: row.videoUrl });
  const [calc, setCalc] = useState<Computed>(initial);
  /** 這份結果是哪一份軸算出來的 (引擎還在算時, 舊結果照「哪一招還是同一招」對到現在的軸上: lib/axis/stale.ts) */
  const [calcDoc, setCalcDoc] = useState<AxisDoc>(start ?? row.doc);
  const [computing, setComputing] = useState(false);
  const [info, setInfo] = useState<EngineStageInfo | null>(null);
  const metaTouched = useRef(false);
  const changeMeta = (p: Partial<Meta>) => {
    metaTouched.current = true;
    setMeta((m) => ({ ...m, ...p }));
  };

  const catalog = useFullCatalog();
  const catalogById = useMemo(() => new Map(catalog.map((p) => [p.pairId, p])), [catalog]);

  // ── 重算 ──
  const seq = useRef(0);
  useEffect(() => {
    if (!docTouched.current || !loggedIn) return;
    const my = ++seq.current;
    setComputing(true);
    // 合併 80ms (原本 300ms: 點一招到看到結果的 1.2 秒裡有 0.3 秒是白等) —— 連點時新的一次出去, 舊的那一趟直接取消
    const ac = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch("/api/axis/run", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ doc }), signal: ac.signal });
        const j = (await r.json()) as Computed & { error?: string };
        if (my !== seq.current) return;
        if (r.ok) {
          setCalc({ pairs: j.pairs ?? [], result: j.result ?? null });
          setCalcDoc(doc);
        } else setCalc((c) => ({ ...c, error: calcErrorText(r.status, j.error) }));
      } catch (e) {
        if (my === seq.current && (e as Error)?.name !== "AbortError") setCalc((c) => ({ ...c, error: errText(e) ?? CALC_FAIL }));
      } finally {
        if (my === seq.current) setComputing(false);
      }
    }, 80);
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [doc, loggedIn]);

  // 這一關的資訊 (潛能 / 裝備選項; 隊伍設定用)
  useEffect(() => {
    if (!loggedIn) return;
    let alive = true;
    fetch(`/api/axis/stage?dc=${encodeURIComponent(doc.dcId)}&s=${doc.stage}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => alive && setInfo(j as EngineStageInfo | null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [doc.dcId, doc.stage, loggedIn]);

  // ── 儲存 (2026-12-23 使用者:「反正不幫他存 或要存 要離開的時候提示他 那他就應該要可以隨便改」「一起改 該推翻的東西就要推翻」) ──
  //   打開就能改、內容不會自己存; 按儲存才寫 (自己的 = 蓋掉這一份, 改之前那一版進歷史 / 新的 = 這時才建檔 / 別人的 = 存到我的軸)
  /** 存著的那一份 (新的軸 = 空的) */
  const [base, setBase] = useState<AxisDoc>(row.doc);
  const dirty = useMemo(() => doc !== base && JSON.stringify(doc) !== JSON.stringify(base), [doc, base]);
  const guard = useLeaveGuard(dirty);
  const [saving, setSaving] = useState(false);
  const score = calc.result?.score == null ? null : Math.round(calc.result.score);
  const fp = calc.result?.engine ?? null;
  // 傷害明細 (0094, 排軸清單展開那一列 + 物理 / 特殊篩選): 跟分數一起存
  const statsJson = useMemo(() => JSON.stringify(damageSplit(calc.result, calc.pairs.length || doc.team.length)), [calc.result, calc.pairs.length, doc.team.length]);
  /** 存著的那一份現在記的分數 */
  const [savedScore, setSavedScore] = useState<number | null>(row.score);
  /** 這一頁知道的最後一次存檔時間: 補分數時帶著, 別的分頁之後又存過新內容 = 對不上 = 不寫 (舊分數不可以配到新內容) */
  const savedAt = useRef(row.updatedAt);
  /** 分數與明細已經補好的是哪一份 */
  const statsOf = useRef<AxisDoc | null>(null);
  /** anew = 不蓋掉原本那一份, 存成新的一份 (原本的已經在別的分頁刪掉) */
  const saveMine = async (anew = false): Promise<string | null> => {
    const d = docRef.current;
    const fresh = calcDoc === d && calc.result ? { score, engine: fp, stats: JSON.parse(statsJson) } : null; // 還在算 = 先存內容, 分數算好再補
    setSaving(true);
    try {
      let id = anew ? null : axisId;
      if (id) {
        // 改之前那一版先進歷史; 留不成不擋存檔, 但要講 (存檔本身失敗就只講那一句)
        const kept = await snapshotAxis(sb, id);
        savedAt.current = await updateAxis(sb, id, { doc: d, ...(fresh ?? { score: null, engine: null, stats: null }) });
        if (!kept) toast.error("歷史紀錄儲存失敗");
        if (fresh) statsOf.current = d;
        setSavedScore(fresh?.score ?? null);
      } else {
        id = await createAxis(sb, d, { title: (anew && meta.title) || stageLabel, ...(anew ? { note: meta.note, videoUrl: meta.videoUrl, forkedFrom: row.forkedFrom } : {}) });
        savedAt.current = await axisUpdatedAt(sb, id);
        // 新的一份只有自己看得到
        setMeta((m) => ({ ...m, title: m.title || stageLabel, ...(anew ? { visibility: "private" as const, shares: [] } : {}) }));
        if (anew) toast.success("已存到我的軸");
        setAxisId(id);
        window.history.replaceState(null, "", `/axes/${id}`);
      }
      clearDraft(draftKey);
      // 還在存的時候又改了: 那幾招還沒存, 保險留著 (L71)
      if (docRef.current !== d) writeDraft(draftId(userId ?? "", id), docRef.current);
      setBase(d);
      return id;
    } catch (e) {
      // 改的內容還在畫面上 (「未儲存」) 與這台瀏覽器的草稿裡
      toast.error("儲存失敗", { description: errText(e), ...(isAxisGone(e) ? { duration: 15_000, action: { label: "另存一份", onClick: () => void saveMineRef.current(true) } } : {}) });
      return null;
    } finally {
      setSaving(false);
    }
  };
  // 提示上的「另存一份」按下去時用當下的那一份 (提示出來之後可能又改了)
  const saveMineRef = useRef(saveMine);
  useEffect(() => {
    saveMineRef.current = saveMine;
  });
  const settled = row.mine && !!axisId && !dirty && !computing && calcDoc === doc;
  // 分數 / 明細不算內容, 自己補 —— 引擎換版後分數不一樣也直接換 (12/23 使用者:「不用 直接換」「我不想再去按重算」); updated_at 不動 (rows.ts saveAxisStats)
  //   只在沒有未儲存的改動、算完的就是這一份時才寫: 試排的分數不可以寫進存著的那一份
  useEffect(() => {
    if (!settled || !axisId || statsOf.current === doc || score == null || statsJson === "null") return;
    if (doc === row.doc && row.stats && row.engine === fp && row.score === score) return;
    statsOf.current = doc;
    void saveAxisStats(sb, axisId, { stats: JSON.parse(statsJson), score, engine: fp }, savedAt.current).then((ok) => ok && setSavedScore(score));
  }, [settled, axisId, doc, score, statsJson, fp, row, sb]);

  // 名稱 / 分享不算內容: 在分享那個視窗裡改了就存 (0.7 秒合併, 離開前立刻送)
  const pending = useRef<null | (() => Promise<void>)>(null);
  const savedMeta = useRef(meta);
  useEffect(() => {
    if (!axisId || !metaTouched.current || meta === savedMeta.current) return;
    const run = async () => {
      pending.current = null;
      try {
        // 別的分頁存過新內容的話名稱照改, 但 savedAt 不往前推 (那份內容不是這一頁的, 這一頁的分數不可以配上去)
        const same = (await axisUpdatedAt(sb, axisId)) === savedAt.current;
        const at = await updateAxis(sb, axisId, { title: meta.title, visibility: meta.visibility, note: meta.note, videoUrl: meta.videoUrl });
        if (same) savedAt.current = at;
        // 分享到哪幾館另外一張表 (0092), 有改才送
        if (JSON.stringify(meta.shares) !== JSON.stringify(savedMeta.current.shares)) await setAxisShares(sb, axisId, meta.shares);
        savedMeta.current = meta;
      } catch (e) {
        toast.error("儲存失敗", { description: errText(e) });
      }
    };
    pending.current = run;
    const t = setTimeout(run, 700);
    return () => clearTimeout(t);
  }, [axisId, meta, sb]);
  useEffect(() => {
    const flush = () => void pending.current?.();
    const onHide = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  // 沒存的那一份留在這台瀏覽器 (lib/axis/draft.ts): 分頁被收掉 / 當機之後再打開還在; 當成一步修改, 還原 ↺ 就丟掉
  const draftKey = draftId(userId ?? "", axisId ?? unsavedKey ?? row.id);
  const loaded = useRef(false);
  useEffect(() => {
    if (!editable || loaded.current) return;
    loaded.current = true;
    dropOldDrafts();
    const d = readDraft(draftId(userId ?? "", unsavedKey ?? row.id));
    if (!d) return;
    queueMicrotask(() => {
      edit(() => d);
      if (d.team.length) setPickSlot(null);
    });
  }, [editable, edit, row.id, unsavedKey, userId]);
  useEffect(() => {
    if (!docTouched.current) return;
    if (dirty) writeDraft(draftKey, doc);
    else clearDraft(draftKey);
  }, [doc, dirty, draftKey]);

  const pairsOk = calc.pairs.length === doc.team.length && calc.pairs.every((p, k) => p.id === doc.team[k].id);
  // 引擎還在算: 舊結果對到現在的軸 (沒動到的列照舊有數字, 新加 / 改過的那幾招 = 還沒算); 算完就是引擎的
  const view = useMemo(() => alignResult(calc.result, calcDoc, doc), [calc.result, calcDoc, doc]);
  const toOld = useMemo(() => alignScript(calcDoc.script, doc.script), [calcDoc.script, doc.script]);
  /** 畫面上的結果還不是這一份軸的 —— 按下去那一刻就是 true (computing 要等 effect 跑過才變, 晚一個 frame: 新的一列先長出來、灰條下一個 frame 才補上 = 那一列長高一下) */
  const behind = computing || (calcDoc.script !== doc.script && !calc.error);

  // 下一招接在哪裡 + 那一刻的狀態 (出招鍵照這個亮 / 暗、寫倒數)
  //   一律接在最後 —— 要放到中間 = 在出招列表上拖曳 (12/14 使用者: 「接在第 N 招後面」「這種顯示方式跟表示方式都不要 … 改成右邊全部的技能是可以拖曳的」)
  const at = doc.script.length;
  const pad = useMemo<PadState>(() => {
    const r = view;
    const rowAt = r?.rows.find((x) => x.i === at) ?? null;
    const atEnd = at >= doc.script.length;
    // 剛按的那幾招還沒算: 從它們前面那一刻的狀態, 照它們扣掉次數 / 計量槽 / 拍招 (按下去那一刻出招鍵就對, 不用等引擎)
    const pend = pendingBefore(toOld, at);
    const first = pend[0] ?? at;
    const baseEnd = atEnd && (first === 0 ? calcDoc.script.length === 0 : toOld[first - 1] === calcDoc.script.length - 1);
    const base = rowAt?.avail ?? (baseEnd ? (calcDoc.script.length ? r?.end.avail : r?.start) : null) ?? null;
    const avail = optimisticAvail(base, pend.map((i) => doc.script[i]!));
    const used = new Map<string, number>();
    for (const c of doc.script.slice(0, at)) if (!c.sync && c.moveId != null) used.set(`${c.actor}:${c.moveId}`, (used.get(`${c.actor}:${c.moveId}`) ?? 0) + 1);
    return {
      avail,
      cd: avail?.cd ?? rowAt?.cd ?? (atEnd ? r?.end.cd ?? null : null),
      gauge: avail?.gauge ?? rowAt?.gauge ?? (atEnd ? r?.end.gauge ?? null : null),
      used,
      t: avail?.t ?? rowAt?.t ?? null,
      limit: r?.limit ?? 180_000,
      stale: behind,
    };
  }, [view, at, doc.script, behind, toOld, calcDoc.script.length]);


  const [dupId, setDupId] = useState<string | null>(null);
  const mark: SaveState = !dirty ? "saved" : row.mine ? "dirty" : "trial";
  /** 回到存著的那一份 (影片軸的對手也回到照影片); 當成一步, 復原得回來 */
  const reset = () => {
    setSel(null);
    edit(() => base);
  };
  // 新的軸沒有「原本那一份」可以回
  const onReset = dirty && (!row.mine || axisId) ? reset : undefined;
  /** 別人的軸 / 影片軸: 存成自己的一份 (畫面上現在這一份) → 新的 id (沒存成 = null) */
  const saveCopy = async (): Promise<string | null> => {
    setSaving(true);
    try {
      const d = docRef.current;
      const id = await copyAxis(sb, { id: axisId ?? row.id, title: meta.title, doc: d, videoUrl: meta.videoUrl }, stageLabel);
      clearDraft(draftKey);
      // 還在存的時候又改了: 帶到新的那一份 (打開就是「未儲存」), 不要跟著換頁不見
      if (docRef.current !== d) writeDraft(draftId(userId ?? "", id), docRef.current);
      toast.success("已存到我的軸");
      return id;
    } catch (e) {
      toast.error("儲存失敗", { description: errText(e) });
      return null;
    } finally {
      setSaving(false);
    }
  };
  const fork = async (again = false) => {
    if (!loggedIn) {
      askSaveAfterLogin(row.id, Date.now());
      return router.push(`/login?redirect=/axes/${row.id}`);
    }
    // 同一支影片已經存過: 先問, 不然清單上會堆好幾份一樣的 (改過的不問 —— 開啟舊的那一份, 剛改的就沒了)
    const had = !again && !dirty && row.id.startsWith("v:") ? await myCopyOf(sb, row.id).catch(() => null) : null;
    if (had) return setDupId(had);
    const id = await saveCopy();
    if (!id) return;
    if (dirty) guard.go({ href: `/axes/${id}` });
    else router.push(`/axes/${id}`);
  };

  // 剛剛還是訪客時按了「存到我的軸」: 登入回來接著存
  const forkRef = useRef(fork);
  useEffect(() => {
    forkRef.current = fork;
  });
  useEffect(() => {
    if (loggedIn && takeSaveAfterLogin(row.id, Date.now()) && !row.mine) void Promise.resolve().then(() => forkRef.current());
  }, [loggedIn, row.id, row.mine]);

  const loadVersions = useCallback(() => (axisId ? listVersions(sb, axisId) : Promise.resolve([])), [sb, axisId]);
  /** 還原歷史 = 放回畫面, 一樣要按儲存才生效 */
  const restore = (v: AxisVersion) => {
    setHistoryOpen(false);
    setSel(null);
    edit(() => v.doc);
  };

  const customTitle = meta.title.trim() && meta.title.trim() !== stageLabel ? meta.title.trim() : "";

  const [shareOpen, setShareOpen] = useState(false);
  const [openingOpen, setOpeningOpen] = useState(false);
  const isGym = doc.dcId.startsWith("gvg-");
  const POS = ["中", "右", "左"];
  const gymFoes = info?.gym?.foes ?? [];
  const nFoes = gymFoes.length || calc.result?.gym?.hpMax.length || info?.nFoes || hero.foes?.length || 1;
  // 名字: 引擎的關卡資訊 (登入才叫得到) → server 從關卡清單帶下來的 (訪客也有) → 頭目
  //   名字一律寫完整的「訓練家 & 寶可夢」(12/14 使用者:「文字部分一律是拍組的完整名稱」), 查不到訓練家就只寫寶可夢; 臉 = 訓練家立繪 + 寶可夢 (FoeRow)
  const foes = Array.from({ length: nFoes }, (_, i) => {
    const g = gymFoes[i];
    const ff = hero.foeFaces?.[i];
    const mon = (g ? g.pokemon : "") || hero.foes?.[i] || "";
    const tr = (g ? g.trainer : "") || ff?.trainerName || "";
    return {
      pos: nFoes > 1 ? POS[i] ?? "" : "",
      name: foeFullName(tr, mon) || (nFoes === 1 ? hero.boss.replace(/^VS\s*/, "") : "") || `第 ${i + 1} 隻`,
      face: ff && (ff.trainer || ff.monster) ? { trainer: ff.trainer, monster: ff.monster } : null,
    };
  });
  // 這一刻的場上狀態 (= 出招鍵的那一刻)
  const live = useMemo(() => liveStateAt(view, pad.avail, pad.t ?? (at === 0 ? 0 : null), at, nFoes, doc.team.length, modeOf(doc.dcId)), [view, pad.avail, pad.t, at, nFoes, doc.team.length, doc.dcId]);

  // 目標 (2026-12-12 使用者:「攻擊招式要可以選打對面哪一隻欸」): 照遊戲先點對手 = 之後的單體招式打牠 (lib/axis/target.ts)
  //   沒點過 = 前面最後一招單體招式打的那隻 (遊戲裡選了就一直是牠); 點了只記在「這個位置」—— 換到別的位置 (選了別的招) 就回到照軸推的
  //   牠倒下了 = 還活著的第一隻 (跟引擎的 retarget 同一條)
  const enginePairsAll = pairsOk ? calc.pairs : [];
  const [aimPick, setAimPick] = useState<{ at: number; foe: number } | null>(null);
  const fainted = Array.from({ length: nFoes }, (_, f) => !!live?.foeHp?.[f]?.fainted);
  const aim = liveAim(aimPick?.at === at ? aimPick.foe : aimAt(doc.script, at, enginePairsAll), fainted, nFoes);
  // 出招回饋 (lib/axis/fx.ts + fx-play.ts): 記住剛按的那一招, 它的結果回來的那一刻播一次 (樂觀列不播; 復原 / 重做不播)
  const fxPending = useRef<Cmd | null>(null);
  const add = (cmd: Cmd) => {
    const c = withAim(cmd, aim, enginePairsAll[cmd.actor]);
    fxPending.current = c;
    edit((d) => insertCmd(d, at, c));
    // 點過的目標跟著往後帶 (中間夾了一招輔助, 下一招單體照樣打牠)
    if (aimPick?.at === at) setAimPick({ at: at + 1, foe: aimPick.foe });
    setFlash((f) => ({ i: at, n: (f?.n ?? 0) + 1 }));
  };

  //   layout effect: 新的狀態圖這一次 commit 才長出來, 要在 paint 之前藏起來 (換成從起點飛進去), 不然會先原地彈一下再飛
  useLayoutEffect(() => {
    const c = fxPending.current;
    const res = calc.result;
    if (!c || !res || calcDoc.script !== doc.script) return;
    fxPending.current = null;
    const i = calcDoc.script.indexOf(c);
    const row = i >= 0 ? res.rows.find((r) => r.i === i) : undefined;
    if (!row) return;
    const next = res.rows.find((r) => r.i === i + 1)?.avail ?? res.end.avail ?? null;
    const mode = modeOf(doc.dcId);
    const before = row.avail ? liveStateAt(res, row.avail, row.avail.t, i, nFoes, doc.team.length, mode) : null;
    //   之後 = 這一招結算完那一刻 (引擎的 rows[i].after); 舊引擎沒有 → 下一招那一刻 (中間敵方 / 別的被動做的也會算進來)
    const afterAvail = row.after && (next ?? row.avail) ? { ...(next ?? row.avail)!, state: row.after } : next;
    const after = afterAvail ? liveStateAt(res, afterAvail, afterAvail.t, i + 1, nFoes, doc.team.length, mode) : null;
    const ev = fxEvents(before, after, row, row.avail?.cd ?? null, next?.cd ?? res.end.cd ?? null, nFoes);
    if (hasFx(ev)) playFx(ev);
  }, [calc.result, calcDoc, doc.script, doc.dcId, doc.team.length, nFoes]);

  // ── 隊伍 (原本 team-builder 那一塊; 現在拆到出招鍵上 + 幾個 modal) ──
  const general = useGeneralPotentials();
  const common = info?.potentials ?? [];
  const enginePairs = pairsOk ? calc.pairs : null;
  const ord = ordersOf(doc.orders, doc.team.length);
  const onPair = (k: number, patch: Partial<Omit<AxisPair, "id">>) => edit((d) => ({ ...d, team: d.team.map((p, i) => (i === k ? ({ ...p, ...patch } as AxisPair) : p)) }));
  const onPick = (k: number, id: string) =>
    edit((d) => (k >= d.team.length ? (d.team.length >= 3 ? d : { ...d, team: [...d.team, { id, state: null, grid: null }], orders: [] }) : replacePair(d, k, id)));
  // ── 裝備: 整隊一套三件 (沒改過 = 三件弱點屬性 ★3; 不知道弱點 = 交給引擎) ──
  const weak = info?.weak ?? hero.weakId ?? null;
  const gearSet = effectiveGearSet(doc.gearSet, weak);
  const [gearOpen, setGearOpen] = useState(false);
  // 技能裝備的主題 (判斷每一件對誰有效) 用到才載
  const gearData = useSkillGear(gearOpen || (!!gearSet && SET_SLOTS.some((s) => gearSet[s]?.kind === "skill")));
  const gearPairs = useMemo<GearPairInfo[]>(
    () =>
      doc.team.map((p, k) => {
        const rec = catalogById.get(p.id);
        return { key: String(k), pairId: p.id, name: pairFullName(rec, calc.pairs[k]?.name, k), face: rec ? cardImageUrl(rec) : null, type: idOfType(rec?.type), themes: gearData?.pairs[p.id] ?? [] };
      }),
    [doc.team, catalogById, calc.pairs, gearData],
  );
  const gearProps = { gearSet, gearPairs, themesReady: !!gearData, onGear: () => setGearOpen(true) };
  const onRemove = (k: number) => {
    edit((d) => removePair(d, k));
  };
  const onOrder = (k: number) =>
    edit((d) => {
      const n = d.team.length;
      const cur = d.orders.length === n ? d.orders : defaultOrders(n);
      const rest = cur.map((o, i) => [o, i] as const).filter(([, i]) => i !== k).sort((a, b) => a[0] - b[0]);
      const next = Array.from({ length: n }, () => 1);
      rest.forEach(([, i], r) => (next[i] = r + 2));
      return { ...d, orders: next };
    });
  // 明細 (axis-details.tsx): 傷害 / 裝備 / 開場照這一刻的軸; 操作 / 運氣只有沒改過的那一份才有
  const stats = useMemo(() => JSON.parse(statsJson) as AxisStats | null, [statsJson]);
  const faces = useMemo(() => docFaces(doc), [doc]);
  const detail = useMemo(
    () => ({ passives, ...axisDetail(doc, (id) => gearPairs.find((p) => p.pairId === id)?.name, gearData?.skills, (m) => calc.pairs.map((p) => moveIn(p, m)?.name).find(Boolean)) }),
    [passives, doc, gearPairs, gearData, calc.pairs],
  );
  // 資訊卡 (axis-info.tsx): 作者 / 提醒 / 備註 / 訪客的登入 —— 原本散在最上面那一條底下、分數旁邊、整塊底下
  const gridIssues = calc.result?.gridIssues;
  // 影片軸的練度那一塊 (derived.ts): 每一項怎麼來的 + 影片每一下對上幾下 —— 算的期間 (behind) 不比, 免得數字跳
  const build = useMemo<AxisBuildInfo | null>(() => {
    const live = liveDerived(doc.derived, doc.gearSet, doc.team);
    const POS = { L: "左", C: "中", R: "右" } as const;
    let n = 0, total = 0;
    const off: string[] = [];
    if (calc.result && !behind) {
      const byI = new Map(calc.result.rows.map((r) => [r.i, r]));
      doc.script.forEach((c, i) => {
        if (!c.vd) return;
        const k = Object.keys(c.vd).length;
        const bad = rowVideoOff(c.vd, byI.get(i));
        total += k;
        n += k - bad.length;
        for (const o of bad) off.push(`#${i + 1} ${POS[o.pos]} ${o.video.toLocaleString("en-US")} / ${o.lo === o.hi ? o.lo.toLocaleString("en-US") : `${o.lo.toLocaleString("en-US")}–${o.hi.toLocaleString("en-US")}`}`);
      });
    }
    const hits = total ? { n, total, title: off.join("\n") } : null;
    if (!live && !hits) return null;
    let gear: AxisBuildInfo["gear"] = null;
    if (live?.gear) {
      const t = gearTotals(doc.gearSet, gearData?.skills, doc.team.map((p) => p.id));
      const v = { atk: t.stats.atk ?? 0, spa: t.stats.spa ?? 0, move: t.move, sync: t.sync };
      // 固定四格; 傷害定不出來的那一項白值 (物理隊的特攻) 寫「—」, 不寫隨便填的數字
      const known = live.gear.stats;
      gear = {
        src: live.gear.src,
        values: GEAR_VALUE_KEYS.map((k) => `${GEAR_VALUES[k].name} ${known && (k === "atk" || k === "spa") && !known.includes(k) ? "—" : `+${v[k]}${GEAR_VALUES[k].unit}`}`),
        notes: doc.gearSet?.flat ? flatNotes(doc.gearSet.flat, (id) => gearPairs.find((p) => p.pairId === id)?.name) : [],
      };
    }
    const pairs = doc.team.map((p, k) => {
      const rec = catalogById.get(p.id);
      return { key: String(k), face: rec ? cardImageUrl(rec) : null, name: pairFullName(rec, calc.pairs[k]?.name, k), grid: live?.pairs[k]?.grid ?? null, potential: live?.pairs[k]?.potential ?? null };
    });
    return { hits, gear, pairs };
  }, [doc.derived, doc.gearSet, doc.team, doc.script, calc.result, behind, calc.pairs, gearData, catalogById, gearPairs]);
  const axisInfo: AxisInfoData = {
    author: editable ? null : row.author,
    authorKey: row.id,
    videoUrl: meta.videoUrl || null,
    gridIssue: gridIssues?.length ? ["石盤超出練度", ...gridIssues.map((x) => x.errors.join("\n"))].join("\n") : null,
    videoTitle: row.videoTitle,
    // 影片軸本來就是照影片, 不用寫
    videoEnemy: followsVideoEnemy(doc) && !row.id.startsWith("v:"),
    note: meta.note?.trim() || null,
    loginHref: loggedIn ? null : `/login?redirect=/axes/${row.id}`,
    onLogin: () => askSaveAfterLogin(row.id, Date.now()),
    build,
  };
  const openPair = (k: number, tab: PairTab = "level") => {
    setPairDlg({ k, tab, open: true });
  };
  const closePair = () => setPairDlg((d) => (d ? { ...d, open: false } : d));
  const dlgAxis = pairDlg ? doc.team[pairDlg.k] : undefined;
  const dlgRec = dlgAxis ? catalogById.get(dlgAxis.id) : undefined;
  // 屬性抵抗只列「這一隊打得出來的屬性」+ 弱點屬性 (使用者:「很多效果如果拍組沒有不需要顯示讓他加」)
  const rebuffTypes = useMemo(() => {
    const ids = new Set<number>();
    if (info?.weak) ids.add(info.weak);
    if (pairsOk) for (const p of calc.pairs) {
      for (const m of p.moves) if (m.power > 0 && m.category !== "status" && m.typeId) ids.add(m.typeId);
      if (p.sync.typeId) ids.add(p.sync.typeId);
    }
    return [...ids].filter((x) => rebuffZh(x) != null);
  }, [info?.weak, pairsOk, calc.pairs]);
  // 開場狀態: 最上面那一行只寫 HP 與狀態 (短版), 滑過去 (title) 才是全部
  const perFoe = (f: (c: NonNullable<AxisDoc["carry"]>[number]) => string[]) =>
    (doc.carry ?? []).flatMap((c, i) => {
      const p = f(c);
      return p.length ? [foes.length > 1 ? `${foes[i]?.pos ?? ""} ${p.join(" ")}` : p.join(" ")] : [];
    });
  const carryParts = perFoe(foeCarryParts);
  const VisIcon = VISIBILITY_ICON[meta.visibility];

  // ── 手機: 排軸那一塊放不下時 (對手狀態多 = 對手那一塊長高) 整塊捲, 出招鍵黏在底下 (12/13 gym) ——
  //   黏底的出招鍵會蓋住出招列表的下半, 所以預設停在最底下 (標題先捲走, 列表與出招鍵都看得到); 使用者往上滑過就不再自動往下, 滑回底部才又黏住
  const shellRef = useRef<HTMLElement>(null);
  const pinBottom = useRef(true);
  const onShellScroll = useCallback(() => {
    const el = shellRef.current;
    if (el) pinBottom.current = el.scrollHeight - el.clientHeight - el.scrollTop < 4;
  }, []);
  useEffect(() => {
    const el = shellRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (!pinBottom.current || getComputedStyle(el).overflowY !== "auto") return; // 桌機是 hidden
      if (el.scrollHeight > el.clientHeight) el.scrollTop = el.scrollHeight;
    });
    for (const c of el.children) ro.observe(c);
    return () => ro.disconnect();
  }, []);

  return (
    <div>
      {/* 排軸畫面 (剛好一個螢幕高; 2026-12-12 使用者:「整個畫面不需要再一層東西包著 攤開到原本的版面上」→ 沒有外框 / 底色 / 陰影, 各塊之間只有細線)
          手機 = 遊戲的戰鬥畫面, 由上而下: 關卡 + 分數 / 對手 (HP + 頭上的狀態圖) / 出招列表 (自己捲) / 出招鍵 (三對並排)
          桌機 (2026-12-11 使用者第三版:「左邊是排招 整個流程 從上到下 右邊是對手 還有按技能的區塊」「標題阿 三隻拍組的練度那些 直接全部移到上面一塊」;
            12/12:「左邊可以小一點 右邊可以再大一點 上面不重要的內容可以縮很小」→ 左 30rem (窄的桌機 2/5), 右邊吃剩下的; 最上面一條細的):
            ┌ 關卡 + 分數 + 三對的練度 (一塊) ──────────────┐
            │ 對手 (HP + 狀態)   │ 出招列表 (從上到下, 自己捲)  │
            │ 出招鍵 (三對並排)  │                               │
            │ (空)               │                               │
            └────────────────────┴───────────────────────────────┘
          12/14 使用者:「左右對調更好看一點欸 幫我試試看」→ 出招列表換到右邊, 對手 + 出招鍵在左邊; 同日「UI左邊只占一半試試呢」→「左邊剩1/3呢」→ 看了說「箭頭的部分要加寬一點 不然看起來太擠」→ 左 2/5、右 3/5
          桌機一律到畫面底, 不設高度上限 —— 原本 max-h 64rem, 高的螢幕 (1440p) 下面空一塊 207px + 頁尾 (12/12 使用者:「底部的空間我覺得蠻大的 … 空著一塊bottom不知道是什麼意思」)
          而且是**剛好**到底 (12/13 使用者:「layout為什麼不到底 看起來很奇怪」): 原本離視窗底差 11px (手機反而壓到底部分頁列 5px), 底下還有頁尾可以捲 →
            高度 = 視窗 − 上面那一段 (站名列 57 + 頁面上留白 24 − 12; 手機站名列收起來 = 16 − 4) − 底部分頁列 (手機 57 + 安全區), 頁尾不畫 (globals.css 的 data-hide-site-footer), 頁面下留白拿掉 (page.tsx)
          DOM 順序 = 手機的順序; 桌機只靠 grid 的位置排, 兩邊同一份元件 */}
      <section
        ref={shellRef}
        onScroll={onShellScroll}
        aria-label="排軸"
        className={cn("axis-ui -mt-1 flex min-h-[30rem]", loggedIn ? "h-[calc(100dvh-4.25rem-1px-env(safe-area-inset-bottom))]" : "h-[calc(100dvh-7.75rem-2px-env(safe-area-inset-bottom))]", " flex-col overflow-y-auto sm:-mt-3 lg:overflow-hidden sm:h-[calc(100dvh-4.25rem-1px)] lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:grid-rows-[auto_auto_minmax(0,max-content)_minmax(0,1fr)]")}
      >
        <div className="flex shrink-0 flex-col lg:col-span-2 lg:row-start-1">
        {/* 手機不畫站名列 (globals.css); 訪客照舊有 (登入鈕的保底入口) */}
        {loggedIn && <span data-hide-site-header hidden />}
        <span data-hide-site-footer hidden />
        <StageHero
          hero={hero}
          // 手機: 站名列收起來了 (globals.css 的 data-hide-site-header) → 「‹」回排軸工具 + 右邊的頭像選單; 訪客照舊有站名列 (登入鈕的保底入口)
          lead={
            loggedIn && (
              <Link
                href="/axes"
                data-back=""
                aria-label="返回"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                  e.preventDefault();
                  router.push(readAxesUrl());
                }}
                className="-ml-1.5 -mr-2 flex h-10 shrink-0 items-center justify-center rounded-lg text-(--ax-sub) transition-colors hover:text-foreground max-sm:w-6 sm:mr-0 sm:h-8 sm:gap-0.5 sm:bg-(--ax-fill-2) sm:pl-1.5 sm:pr-2.5 sm:text-sm sm:hover:bg-(--ax-fill-3) lg:ml-0"
              >
                <ChevronLeft className="size-5 sm:size-4" />
                <span className="max-sm:hidden">返回</span>
              </Link>
            )
          }
          title={customTitle}
          info={
            <>
              <AxisInfoButton d={axisInfo} className="-my-1.5 size-7 shrink-0 text-(--ax-sub) pointer-coarse:size-8" />
              {/* 手機: 標在標題旁邊 —— 出招鍵上面那一條放不下 (360 寬會把場地圖擠到剩半顆) */}
              <SaveMark save={mark} className="shrink-0 sm:hidden" />
            </>
          }
          result={calc.result}
          error={calc.error}
          computing={behind}
          doc={doc}
          showHp={false}
          details={<AxisDetailsButton faces={faces} stats={stats} score={score} odds={!dirty && base === row.doc ? odds : null} detail={detail} byId={catalogById} />}
          // 右上角: 匯出圖卡 (mango) + 分享 / 存到我的軸
          //   最右邊一律是有框的鈕 (儲存 / 存到我的軸), 不往外推: 會被外面那一塊 overflow 切掉右邊框 (12/15 使用者:「複製一份的按鈕會被右邊裁切到」)
          action={
            <span className="flex min-w-0 items-center gap-0.5">
            {/* 整隊裝備 (桌機): 原本在出招鍵上面那一條, 那一條只剩它 = 對手與三對中間一大塊空白 (12/14 使用者截圖打 X) → 搬上來 */}
            {doc.team.length > 0 && (
              <span className="mr-1.5 flex items-center border-r border-(--ax-line) pr-1.5 max-lg:hidden">
                <TeamTools team={doc.team} gearSet={gearProps.gearSet} onGear={gearProps.onGear} gearPairs={gearPairs} />
              </span>
            )}
            {/* 復原 / 重做 / 存檔 = 這個系統的東西, 桌機放最上面 (12/14 使用者:「上下一步是這個系統的東西 應該要放到最上面」); 手機照舊在出招鍵上面那一條 */}
            {editable && (
              <span className="mr-1.5 flex items-center gap-0.5 border-r border-(--ax-line) pr-1.5 max-lg:hidden">
                <button type="button" className={iconBtn} title="復原 Ctrl+Z" aria-label="復原" disabled={!steps.undo} onClick={() => travel(-1)}>
                  <Undo2 className="size-4" />
                </button>
                <button type="button" className={iconBtn} title="重做 Ctrl+Shift+Z" aria-label="重做" disabled={!steps.redo} onClick={() => travel(1)}>
                  <Redo2 className="size-4" />
                </button>
                <SaveMark save={mark} />
                {onReset && <ResetButton onReset={onReset} />}
              </span>
            )}
            {/* 新的軸還沒有存檔: 歷史 / 分享等建檔了才有 */}
            {row.mine && axisId && (
              <button type="button" className={cn(iconBtn, "max-lg:hidden")} title="歷史紀錄" aria-label="歷史紀錄" onClick={() => setHistoryOpen(true)}>
                <History className="size-4" />
              </button>
            )}
            <AxisCardButton
              doc={doc}
              pairs={pairsOk ? calc.pairs : []}
              result={calc.result}
              hero={hero}
              info={info}
              general={general}
              title={customTitle}
              axisId={axisId ?? row.id}
              visibility={meta.visibility}
              videoUrl={meta.videoUrl}
              author={row.author}
              catalogById={catalogById}
            />
            {row.mine ? axisId && (
              <button
                type="button"
                data-axis="share"
                onClick={() => setShareOpen(true)}
                title={`分享：${VISIBILITY_LABELS[meta.visibility]}`}
                aria-label={`分享 (${VISIBILITY_LABELS[meta.visibility]})`}
                className="relative grid size-8 place-items-center rounded-lg text-(--ax-sub) transition-colors after:absolute after:-inset-1.5 after:content-[''] hover:bg-(--ax-fill-3) hover:text-foreground"
              >
                <VisIcon className="size-4" />
              </button>
            ) : (
              // 12/15 使用者:「複製一份 這四個字也不太直觀」→ 講結果: 存進「我的軸」, 之後在那裡改
              <Button size="sm" variant="outline" className="h-8 pointer-coarse:min-h-10" disabled={saving} onClick={() => void fork()}>
                <CopyPlus className="mr-1 size-3.5" />
                存到我的軸
              </Button>
            )}
            {row.mine && <SaveButton dirty={dirty} saving={saving} onSave={() => void saveMine()} />}
            </span>
          }
          // 手機: 站名列收起來了, 頭像選單 (同一個 UserMenu) 縮成這一顆
          corner={email != null ? <UserMenu email={email} me={me} compact /> : null}
          opening={
            isGym && (editable || carryParts.length || doc.cheer) ? (
              <button
                type="button"
                data-axis="opening"
                onClick={() => setOpeningOpen(true)}
                title={carryParts.length || doc.cheer ? [doc.cheer ? "聲援" : "", ...carryParts].filter(Boolean).join("\n") : "開場狀態"}
                className={cn(
                  "-mx-1.5 -my-1 inline-flex min-h-7 max-w-full min-w-0 items-center gap-2 rounded-md px-1.5 py-1 text-[11px] transition-colors hover:bg-(--ax-fill-3) pointer-coarse:min-h-10",
                  carryParts.length || doc.cheer ? "text-foreground" : "text-(--ax-sub)",
                )}
              >
                {carryParts.length || doc.cheer ? (
                  <>
                    <span className="shrink-0 text-(--ax-sub)">開場</span>
                    <CarrySummary carry={doc.carry} cheer={!!doc.cheer} foes={foes} />
                  </>
                ) : (
                  <span>開場狀態</span>
                )}
                <ChevronRight className="size-3 shrink-0" />
              </button>
            ) : undefined
          }
        />

        </div>

        {/* 桌機: 左右中間那一條直線 (右邊上下有留白, 線畫在這裡才連得起來) */}
        <div aria-hidden className="pointer-events-none max-lg:hidden lg:col-start-2 lg:row-span-3 lg:row-start-2 lg:border-l lg:border-(--ax-line)" />

        {/* 對手: 遊戲畫面上方 (桌機: 右邊那一組的最上面) —— 左上角的天氣 / 場地 / 領域 + 每一隻的 HP 與頭上那一排狀態圖 (出招鍵那一刻) */}
        <FoeRow live={live} foes={foes} aim={editable && nFoes > 1 ? aim : null} onAim={(f) => setAimPick({ at, foe: f })} className="lg:col-start-1 lg:row-start-2 lg:pl-2 lg:pr-6" />

        {/* 桌機: 左邊一欄到底 = 出招列表 + 資訊卡 (手機 contents: 列表照舊是 section 的一塊, 資訊卡在出招鍵上面那一條) */}
        <div className="contents lg:col-start-2 lg:row-span-3 lg:row-start-2 lg:flex lg:min-h-0 lg:flex-col">

        {/* 出招列表 (桌機: 左邊, 從上到下) */}
        {/* 手機: 最少留 3 招多一點的高度 —— 對手那一塊再高也不會把列表擠沒; 放不下就整塊捲 (出招鍵黏在底下) */}
        <div className={cn("scroll-fade min-h-[9rem] flex-1 overflow-y-auto lg:min-h-0 lg:pl-4", editable && doc.script.length > 0 && "lg:[--ax-fade-inset-b:2.25rem] has-[[data-add-foe=open]]:[mask-image:none]")}>
          {doc.script.length ? (
            <AxisList
              doc={doc}
              pairs={pairsOk ? calc.pairs : []}
              result={view}
              info={info}
              stale={behind}
              catalogById={catalogById}
              editable={editable}
              sel={sel}
              onSel={setSel}
              onDoc={edit}
              flash={flash}
            />
          ) : (
            <div className="grid h-full min-h-24 place-items-center p-6 text-center text-sm text-(--ax-sub)">
              {!editable || doc.team.length ? "尚未設定出招" : "選擇拍組"}
            </div>
          )}
        </div>

        </div>

        {/* 出招鍵 (桌機: 右邊那一組, 接在對手底下 —— 三對 (大卡) 站在自己的招式上面, 照遊戲) */}
        <div className="shrink-0 border-t border-(--ax-line) px-1 pb-2 max-lg:sticky max-lg:bottom-0 max-lg:z-20 max-lg:bg-background lg:col-start-1 lg:row-start-3 lg:flex lg:min-h-0 lg:flex-col lg:border-t-0 lg:pb-3 lg:pl-2 lg:pr-6 lg:pt-1">
          <BattlePad
            className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col"
            doc={doc}
            pairs={pairsOk ? calc.pairs : []}
            catalogById={catalogById}
            state={pad}
            onAdd={add}
            onEmpty={(k) => setPickSlot(k < doc.team.length ? k : "add")}
            undo={steps.undo}
            redo={steps.redo}
            onUndo={() => travel(-1)}
            onRedo={() => travel(1)}
            save={mark}
            onReset={onReset}
            readOnly={!editable}
            onOpenPair={(k) => openPair(k)}
            // 出招鍵上面那一條 (只有手機): 天氣 / 場地 / 領域 + 我方全體 (只有圖); 桌機兩層都在對手那一塊的左上角 (FoeRow)
            fieldIcons={live && live.field.length + live.side.length > 0 ? <FieldPills items={[...live.field, ...live.side]} iconsOnly /> : null}
            status={(k) => <AllyStatus live={live} k={k} />}
            hp={(k) => <AllyHp live={live} k={k} />}
            head={(k) => (
              <PairHead
                k={k}
                team={doc.team}
                catalogById={catalogById}
                enginePairs={enginePairs}
                {...gearProps}
                common={common}
                general={general}
                orders={ord}
                gridIssues={calc.result?.gridIssues}
                editable={editable}
                onOpenPair={(kk, tab) => openPair(kk, tab)}
                onOrder={onOrder}
              />
            )}
            tools={
              <>
              {row.mine && axisId && (
                <button type="button" className={cn(iconBtn, "lg:hidden")} title="歷史紀錄" aria-label="歷史紀錄" onClick={() => setHistoryOpen(true)}>
                  <History className="size-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setToolsOpen(true)}
                title="隊伍"
                className="inline-flex h-8 items-center gap-1 rounded-lg px-2 transition-colors duration-150 hover:bg-(--ax-fill-2) hover:text-foreground pointer-coarse:h-10 lg:hidden"
              >
                <Users className="size-3.5" />
                {/* 手機改過存著的軸時那一條多一顆還原, 字拿掉免得場地圖被切掉; 新的軸沒有還原與歷史, 字留著 (裝備在這裡面, 只剩圖示的話找不到) */}
                <span className={cn((sel != null || (dirty && axisId)) && "max-sm:sr-only")}>隊伍</span>
              </button>
              </>
            }
          />
        </div>
      </section>

      {pairDlg && dlgAxis && dlgRec && (
        <PairDialog
          key={`${pairDlg.k}:${dlgAxis.id}`}
          open={pairDlg.open}
          onOpenChange={(o) => (o ? setPairDlg({ ...pairDlg, open: true }) : closePair())}
          tab={pairDlg.tab}
          onTab={(tab) => setPairDlg({ ...pairDlg, tab })}
          rec={dlgRec}
          axis={dlgAxis}
          engine={enginePairs?.[pairDlg.k] ?? null}
          common={common}
          general={general}
          editable={editable}
          onPair={(patch) => onPair(pairDlg.k, patch)}
          onReplace={() => {
            closePair();
            setPickSlot(pairDlg.k);
          }}
          onRemove={() => {
            closePair();
            onRemove(pairDlg.k);
          }}
        />
      )}
      {editable && (
        <PickPairDialog slot={pickSlot} onClose={() => setPickSlot(null)} team={doc.team} weakType={typeOfId(info?.weak)} onPick={onPick} onRemove={onRemove} />
      )}
      <AxisDialog open={toolsOpen} onOpenChange={setToolsOpen} title="隊伍">
        <TeamPanel
          team={doc.team}
          catalogById={catalogById}
          enginePairs={enginePairs}
          {...gearProps}
          onGear={() => {
            setToolsOpen(false);
            setGearOpen(true);
          }}
          common={common}
          general={general}
          orders={ord}
          gridIssues={calc.result?.gridIssues}
          editable={editable}
          onOpenPair={(k, tab) => {
            setToolsOpen(false);
            openPair(k, tab);
          }}
          onOrder={onOrder}
          onEmpty={(k) => {
            setToolsOpen(false);
            setPickSlot(k < doc.team.length ? k : "add");
          }}
        />
      </AxisDialog>
      <GearSetDialog
        open={gearOpen}
        onOpenChange={setGearOpen}
        set={gearSet}
        custom={doc.gearSet !== undefined}
        weak={weak}
        pairs={gearPairs}
        editable={editable}
        onChange={(set) =>
          edit((d) => {
            const { gearSet: _old, ...rest } = d;
            void _old;
            return set ? { ...rest, gearSet: set } : rest;
          })
        }
      />
      <SavedCopyDialog open={dupId != null} onOpenChange={(o) => !o && setDupId(null)} onOpen={() => router.push(`/axes/${dupId}`)} onAgain={() => { setDupId(null); void fork(true); }} />
      <LeaveDialog
        open={guard.leaving != null}
        saving={saving}
        mine={row.mine}
        onOpenChange={(o) => !o && guard.cancel()}
        onDiscard={() => {
          clearDraft(draftKey);
          if (guard.leaving) guard.go(guard.leaving);
        }}
        onSave={async () => {
          const to = guard.leaving;
          if (to && (await (row.mine ? saveMine() : saveCopy()))) guard.go(to);
        }}
      />
      {row.mine && <HistoryDialog open={historyOpen} onOpenChange={setHistoryOpen} doc={base} score={savedScore} load={loadVersions} onRestore={restore} />}
      {row.mine && axisId && (
        <ShareDialog
          open={shareOpen}
          onOpenChange={setShareOpen}
          id={axisId}
          meta={meta}
          stageLabel={stageLabel}
          gyms={gyms}
          onMeta={changeMeta}
          onDelete={async () => {
            pending.current = null;
            await deleteAxis(sb, axisId);
            clearDraft(draftKey);
            guard.go({ href: "/axes" });
          }}
        />
      )}
      {isGym && (
        <OpeningDialog
          open={openingOpen}
          onOpenChange={setOpeningOpen}
          foes={foes}
          carry={doc.carry}
          cheer={!!doc.cheer}
          types={rebuffTypes}
          editable={editable}
          onChange={(carry, cheer) => edit((d) => ({ ...d, carry, cheer: cheer || undefined }))}
        />
      )}
    </div>
  );
}

/** 別人的軸的備註 + 沒登入的「登入後存到我的軸」 */
