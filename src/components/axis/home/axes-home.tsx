"use client";

// 排軸工具首頁 (mango, 2026-12-10; 規格 C:\code\team\axis-tool\SPEC.md)
//   2026-12-23 使用者:「排軸首頁還是太亂了」「那個分頁的位置 如果不往下滑 完全不會發現」→ 三塊疊在一起改成三個分頁籤 (一次一份清單),
//     頁碼放清單上面那一條 (捲動時黏在站名列下面), 底下另外一份; 種類以外的篩選收進面板 (axes-filter-bar.tsx)
//   三份清單: 我的軸 (可以改名 / 刪) / 道館成員分享的軸 / 影片軸 (只收有公開影片的)
//   2026-12-12 使用者:「不喜歡現在這樣的卡片式 去參考 poma 的一列一列的方式」→ 每一塊是一張清單 (一份軸一列, 列與列之間細線), 不是卡片格
//   「新增軸」= 頁面標題那一行右邊 → 選關卡側板 (?new=1) → /axes/new, 按儲存才建檔 (12/23 使用者:「很棒 照你的走」; 之前一選關卡就建, 帳號底下塞滿空的軸)
//   同一關同一隊收成一列 (filter.ts 的 groupVersions): 顯示分數最高的, 「另有 N 個版本」點開才列其他的; 數字 / 頁碼都照收過的列數
//   影片軸: 點了 = 打開那一份 (/axes/v-<id>, 改了不會存); 要改 = 在那一頁「存到我的軸」。12/23 前點了直接複製一份, 使用者以為在看影片軸卻改得動
//   寫入一律走 lib/axis/rows.ts (gym 的), 不另寫查詢
//   2026-12-13 使用者:「排軸工具進去的地方要做篩選」→ 最上面一條篩選 (axes-filter-bar.tsx / filter.ts), 三塊吃同一組; 篩選進網址
//   2026-12-14 使用者:「篩選要做得好一點 … 之後會有很~多的軸」→ 拍組 / 只看我有的 / 輪 / 券 / 排序; 一塊太長只先畫 PAGE 份 (「再顯示」)
//   同一天「道館賽分數不要跟傷害戰分數混在一起」→ 每一塊照種類分段 (只有一種就不分), 排序只在同一段裡
//   2026-12-27 使用者:「這一塊的UI再重構一下 有人說很難找 跟其他地方的篩選邏輯也有差」→ 黏住的那一條 = 跟拍組頁同順序的 搜尋 / 排序 / 篩選 + 頁碼 + ⋯ (選取 / 最近刪除);
//     自己一份軸都沒有的人打開就在影片軸 (filter.ts 的 defaultTab)
//   2026-12-19 使用者:「把軸展開 然後跟點進去 有一點分別」→ 分數那一格展開傷害明細 (axis-breakdown.tsx; 展開的列進網址 open=);
//     「之後軸也會越來越多 可能要考慮分頁問題」→ 一頁 PAGE_SIZE 份, 第幾頁進網址 pg=; 換篩選 / 換分頁籤回到第 1 頁
import { Fragment, startTransition, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, ListChecks, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Collapse, Glide, Swap } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { AxisMode } from "@/lib/axis/doc";
import { PageHeading } from "@/components/page-shell";
import { copyAxis, deleteAxes, draftPath, restoreAxes, isAxisGone, updateAxis, type AxisRow as AxisRecord } from "@/lib/axis/rows";
import { pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { createClient } from "@/lib/supabase/client";
import { rememberAxesUrl } from "@/lib/axis/nav";
import { useUrlState } from "@/lib/use-url-state";

import { ShareCard, type CardMeta } from "./share-card";
import { StagePickerPanel, type PickedStage } from "../stage-picker";
import { AxisRow } from "./axis-card";
import { NO_ODDS, nextJob, useOdds, withOdds, type OddsMap } from "./use-odds";
import { NO_SCORES, useScores, withScore, type ScoreMap } from "./use-scores";
import { AxesFilterRows, AxesToolbar } from "./axes-filter-bar";
import type { AxisCardData, TrashCard } from "./card-data";
import {
  axesFacets, cardText, clampPage, defaultTab, EMPTY_AXES_FILTER, filterAxes, groupByMode, groupVersions, hasAxesFilter, openToken, PAGE_SIZE, serializeAxesFilter, serializeOpen, soleDmg, sortGroups, versionKey,
  type AxesFilter, type HomeSection,
} from "./filter";
import { cn } from "@/lib/utils";
import { TrashDialog } from "./trash-dialog";
import { defaultTitle, MODE_LABEL, type TrainerNames } from "./stage-text";

export type AxesHomeProps = {
  mine: AxisCardData[];
  shared: AxisCardData[];
  videos: AxisCardData[];
  catalog: ClientPairRecord[];
  /** 卡片上的拍組裡, 我有的 (load-home.ts 讀我的收藏) */
  owned?: string[];
  trainerNames: TrainerNames;
  hasGym: boolean;
  /** 我加入的道館 (分享視窗) */
  gyms?: { id: string; name: string }[];
  /** 網址帶 ?new=1 (重新整理時選關卡側板還開著) */
  initialNew: boolean;
  /** 網址帶的篩選 (?mode= &type= &period= &stage= &q=; page.tsx 用 parseAxesFilter 讀) */
  initialFilter?: AxesFilter;
  /** 網址帶的展開列 (?open=, parseOpen) */
  initialOpen?: string[];
  /** 網址帶的、攤開其他版本的列 (?ver=, parseOpen) */
  initialVersions?: string[];
  /** 網址帶的哪一份清單 / 第幾頁 / 篩選面板開著 (?tab= &pg= &fp=) */
  initialTab?: HomeSection | null;
  initialPage?: number;
  initialPanel?: boolean;
  /** 本機看版面用的假資料: 新增 / 複製 / 改名 / 刪除都不寫資料庫 */
  demo?: boolean;
  /** 現在的引擎版本碼 */
  engine?: string | null;
  /** 最近刪除; null = 資料庫還沒有 */
  trash?: TrashCard[] | null;
  initialTrash?: boolean;
};

const errText = (err: unknown) => String((err as Error)?.message ?? err);

/** 這個分頁看過的清單 (bfcacheId): 再看到同一個 = 按上一頁 / 下一頁回來的 */
const seenLists = new Set<string>();

export function AxesHome({ mine: serverMine, shared, videos, catalog, owned: ownedIds = [], trainerNames, hasGym, gyms = [], initialNew, initialFilter = EMPTY_AXES_FILTER, initialOpen = [], initialVersions = [], initialTab = null, initialPage = 1, initialPanel = false, demo, engine = null, trash = null, initialTrash = false }: AxesHomeProps) {
  const [pickerOpen, setPickerOpen] = useState(initialNew);
  const [filter, setFilter] = useState(initialFilter);
  // 搜尋打字時網址晚一點才寫 (每寫一次 Next 就重算一次路由狀態); 其他篩選點了就寫
  const [urlQ, setUrlQ] = useState(initialFilter.q);
  useEffect(() => {
    const t = setTimeout(() => setUrlQ(filter.q), 300);
    return () => clearTimeout(t);
  }, [filter.q]);
  // 展開的列 (token = openToken) / 第幾頁 (換篩選 = 回到第 1 頁: 記著是哪一組篩選的頁數, 不一樣就不算)
  const [openRows, setOpenRows] = useState<readonly string[]>(initialOpen);
  const toggle = (c: AxisCardData, want?: boolean) => {
    const t = openToken(c);
    setOpenRows((xs) => (xs.includes(t) ? (want ? xs : xs.filter((x) => x !== t)) : [...xs, t]));
  };
  const [openVers, setOpenVers] = useState<readonly string[]>(initialVersions);
  const toggleVers = (t: string) => setOpenVers((xs) => (xs.includes(t) ? xs.filter((x) => x !== t) : [...xs, t]));
  const [tab, setTab] = useState<HomeSection>((initialTab === "shared" && !hasGym ? null : initialTab) ?? defaultTab(serverMine.length));
  const [panel, setPanel] = useState(initialPanel);
  const [trashOpen, setTrashOpen] = useState(initialTrash);
  // 選取 (只有我的軸): null = 沒有在選
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null);
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const selecting = tab === "mine" && picked !== null;
  const pick = (next: ReadonlySet<string> | null) => {
    setArmed(false);
    setPicked(next);
  };
  // 第幾頁: 記著是哪一份清單、哪一組篩選的 (換了就回到第 1 頁)
  const listKey = `${tab} ${JSON.stringify(serializeAxesFilter(filter))}`;
  const [pg, setPg] = useState({ key: listKey, page: initialPage });
  const wantPage = pg.key === listKey ? pg.page : 1;
  useUrlState({
    new: pickerOpen ? "1" : null, ...serializeAxesFilter({ ...filter, q: urlQ }), open: serializeOpen(openRows), ver: serializeOpen(openVers),
    tab: tab === defaultTab(serverMine.length) ? null : tab, pg: wantPage > 1 ? String(wantPage) : null, fp: panel ? "1" : null, trash: trashOpen && trash ? "1" : null,
  });
  // 排軸頁的「返回」回到這一份清單 (分頁籤 / 篩選 / 第幾頁都在); 要排在 useUrlState 後面
  useEffect(() => rememberAxesUrl(window.location.search));
  const byId = useMemo(() => new Map(catalog.map((p) => [p.pairId, p])), [catalog]);
  const owned = useMemo(() => new Set(ownedIds), [ownedIds]);
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();

  // 按上一頁回來時, Next 拿的是離開前留著的那一份 (AGENTS: 頁面只有上一頁 / 下一頁會重用) ——
  // 在排軸頁新增 / 改名 / 刪掉的軸都不會出現, 所以重抓一次。一般點進來的是新的, 不重抓
  const { bfcacheId } = router;
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (handled.current === bfcacheId) return; // dev 的 StrictMode 會把 effect 跑兩次
    handled.current = bfcacheId;
    if (seenLists.has(bfcacheId)) router.refresh();
    seenLists.add(bfcacheId);
  }, [bfcacheId, router]);

  // 我的軸 = server 給的 + 這裡剛改的 (畫面先變; 重抓之後 server 那份就是對的, 兩邊一致)
  const [removed, setRemoved] = useState<ReadonlySet<string>>(() => new Set());
  const [metas, setMetas] = useState<ReadonlyMap<string, Partial<CardMeta>>>(() => new Map());
  const [sharing, setSharing] = useState<string | null>(null);
  /** 剛從這裡存進「我的軸」的: 原本那一份 → 新的 id (重抓回來之前先標「已存」) */
  const [copies, setCopies] = useState<ReadonlyMap<string, string>>(() => new Map());
  const mine = useMemo(
    () => serverMine.filter((c) => !removed.has(c.key)).map((c) => (metas.has(c.key) ? { ...c, ...metas.get(c.key) } : c)),
    [serverMine, removed, metas],
  );

  // 篩選三份清單共用; 打字時輸入框先動, 清單晚一個 frame 跟上 (影片軸一多, 一列三張卡面)
  const [got, setGot] = useState<ScoreMap>(NO_SCORES);
  const [gotOdds, setGotOdds] = useState<OddsMap>(NO_ODDS);
  const lists = useMemo(() => ({ mine: mine.map((c) => withOdds(withScore(c, got), gotOdds)), shared: (hasGym ? shared : []).map((c) => withScore(c, got)), videos: videos.map((c) => withScore(c, got)) }), [mine, shared, videos, hasGym, got, gotOdds]);
  const text = useMemo(() => {
    const nameOf = (id: string) => {
      const r = byId.get(id);
      return r ? pairName(r) : null;
    };
    return new Map(Object.values(lists).flat().map((c) => [c.key, cardText(c, nameOf)]));
  }, [lists, byId]);
  const shown = useDeferredValue(filter);
  // 每個選項的數字只算現在這一份清單
  const facets = useMemo(() => axesFacets(lists[tab], shown, text, owned, versionKey), [lists, tab, shown, text, owned]);
  const hits = useMemo(
    () => ({ mine: filterAxes(lists.mine, shown, text, owned), shared: filterAxes(lists.shared, shown, text, owned), videos: filterAxes(lists.videos, shown, text, owned) }),
    [lists, shown, text, owned],
  );
  // 排序看當下篩選什麼 (12/19): 選了物理 / 特殊 = 「分數」照那一類的傷害; 種類之間不混 (12/14)
  const groups = useMemo(() => sortGroups(groupVersions(hits[tab]), shown.sort, soleDmg(shown)), [hits, tab, shown]);
  const modes = useMemo(() => new Map(groupByMode(groups.map((g) => g.top)).map((g) => [g.mode, g.cards.length])), [groups]);
  /** 分頁籤的數字 = 收過之後的列數 */
  const totals = useMemo(() => {
    const n = (xs: readonly AxisCardData[]) => new Set(xs.map(versionKey)).size;
    return { mine: n(lists.mine), shared: n(lists.shared), videos: n(lists.videos) };
  }, [lists]);
  const openSet = useMemo(() => new Set(openRows), [openRows]);
  const versSet = useMemo(() => new Set(openVers), [openVers]);
  const page = clampPage(wantPage, groups.length);
  const rows = groups.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  // 收起來的版本也要算, 不然不知道哪一份最高
  const scoring = useMemo(() => rows.flatMap((g) => [g.top, ...g.others]), [rows]);
  // 看得到的先, 都好了接著算其他頁自己的軸 (照清單順序, 篩掉的最後) —— 不然機率那三種篩選會漏掉沒翻到的頁
  const rest = useMemo(() => (tab === "mine" ? [...groups.flatMap((g) => [g.top, ...g.others]), ...lists.mine] : []), [tab, groups, lists]);
  const job = useMemo(() => (demo ? null : nextJob(scoring, rest, got, gotOdds, engine)), [demo, scoring, rest, got, gotOdds, engine]);
  useScores(job?.score ?? null, setGot);
  useOdds(job?.odds ?? null, setGotOdds);
  const listRef = useRef<HTMLDivElement>(null);
  const goPage = (n: number) => {
    setPg({ key: listKey, page: n });
    toListTop();
  };
  // 換頁 / 捲下去之後在黏住的那一條改搜尋與排序: 從清單的開頭看起
  const toListTop = () => {
    const el = listRef.current;
    if (el && el.getBoundingClientRect().top < STICKY_BOTTOM) el.scrollIntoView({ block: "start" });
  };
  const filterBy = (f: AxesFilter) => {
    setFilter(f);
    toListTop();
  };
  // 捲下去之後開篩選 (桌機攤在上面): 帶回去看得到的地方
  const filtersRef = useRef<HTMLDivElement>(null);
  const showPanel = (open: boolean) => {
    setPanel(open);
    const el = filtersRef.current;
    if (open && el && el.getBoundingClientRect().top < STICKY_BOTTOM) el.scrollIntoView({ block: "start" });
  };

  /** 建好了 → 進排軸頁。在 transition 裡跳 = 按鈕一路轉圈到新頁面畫出來 (中間不能再按, 不會建兩份);
   *  先把 ?new=1 拿掉 —— 從排軸頁按上一頁回來是清單, 不是又開著的選關卡側板 (篩選留著, 回來還是篩過的那一份) */
  const open = (path: string) => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.has("new") || sp.has("import")) {
      sp.delete("new");
      sp.delete("import");
      const qs = sp.toString();
      window.history.replaceState(null, "", qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
    }
    startTransition(() => router.push(path));
  };

  const onPick = (s: PickedStage) => {
    if (demo) {
      toast(s.title, { description: `${s.dcId} · ${s.stage}` });
      return;
    }
    open(draftPath(s.dcId, s.stage));
  };

  // 改名 / 分享 / 刪除: 畫面先變, 失敗才改回來 (只有自己的軸, RLS 也只讓本人改)
  const patchMeta = (key: string, p: Partial<CardMeta>) => setMetas((m) => new Map(m).set(key, { ...m.get(key), ...p }));
  const rename = async (card: AxisCardData, title: string) => {
    patchMeta(card.key, { title });
    if (demo || !card.id) return;
    try {
      await updateAxis(supabase, card.id, { title });
    } catch (err) {
      patchMeta(card.key, { title: card.title });
      toast.error("名稱變更失敗", { description: errText(err) });
      if (isAxisGone(err)) router.refresh(); // 別的分頁刪掉的那一列跟著不見
    }
  };
  /** 影片軸 / 道館分享 → 存到我的軸 (跟排軸頁同一支 copyAxis) */
  const save = async (card: AxisCardData) => {
    const from = card.id ?? `v:${card.videoId}`;
    try {
      const r = await fetch(`/api/axis/copy?${card.id ? `id=${card.id}` : `video=${encodeURIComponent(card.videoId!)}`}`);
      if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? String(r.status));
      const id = await copyAxis(supabase, (await r.json()) as Pick<AxisRecord, "id" | "title" | "doc" | "videoUrl">, defaultTitle(card.label));
      setCopies((m) => new Map(m).set(from, id));
      toast.success("已存到我的軸", { action: { label: "開啟", onClick: () => open(`/axes/${id}`) } });
      router.refresh();
    } catch (err) {
      toast.error("儲存失敗", { description: errText(err) });
    }
  };
  const mineFrom = useMemo(() => new Map(mine.flatMap((c) => (c.forkedFrom && c.id ? [[c.forkedFrom, c.id] as const] : []))), [mine]);
  const savedAs = (card: AxisCardData) => {
    const from = card.id ?? `v:${card.videoId}`, id = mineFrom.get(from) ?? copies.get(from);
    return id && !removed.has(id) ? id : null;
  };
  const unhide = (keys: readonly string[]) =>
    setRemoved((s) => {
      const n = new Set(s);
      for (const k of keys) n.delete(k);
      return n;
    });
  const restore = async (ids: string[]) => {
    setBusy(true);
    const done = await restoreAxes(supabase, ids).catch(() => [] as string[]);
    setBusy(false);
    unhide(done);
    if (done.length < ids.length) toast.error("還原失敗");
    router.refresh();
  };
  const remove = async (cards: AxisCardData[]) => {
    const keys = cards.map((c) => c.key);
    const ids = cards.flatMap((c) => (c.id ? [c.id] : []));
    setRemoved((s) => new Set([...s, ...keys]));
    pick(null);
    if (demo || !ids.length) return;
    try {
      await deleteAxes(supabase, ids);
      toast.success(`已刪除 ${ids.length} 份`, trash ? { action: { label: "復原", onClick: () => void restore(ids) } } : undefined);
      router.refresh(); // 「最近刪除」多了這幾份
    } catch (err) {
      unhide(keys);
      toast.error("刪除失敗", { description: errText(err) });
    }
  };

  const ops = tab === "mine" ? { onShare: (c: AxisCardData) => setSharing(c.key), onRename: rename, onDelete: (c: AxisCardData) => void remove([c]) } : { onSave: save, savedAs };
  const shareCard = sharing ? mine.find((c) => c.key === sharing) : undefined;
  const selectOf = (c: AxisCardData) => {
    if (!selecting) return undefined;
    const on = picked.has(c.key);
    return {
      on,
      onToggle: () => {
        const n = new Set(picked);
        if (on) n.delete(c.key);
        else n.add(c.key);
        pick(n);
      },
    };
  };
  // 看得到的才算 (選了之後改篩選 / 換頁, 看不到的不會被一起刪掉)
  const onPage = rows.flatMap((g) => [g.top, ...g.others]);
  const chosen = selecting ? onPage.filter((c) => picked.has(c.key)) : [];

  return (
    <div className="axis-ui">
      {/* 新增軸 = 頁面層級的動作, 跟拍組頁一樣放標題那一行 (12/27 使用者:「新增軸那個按鈕位置跟間距都不太行」; 原本貼在分頁籤那條線上) */}
      <PageHeading
        title="排軸工具"
        action={
          <Button onClick={() => setPickerOpen(true)}>
            <Plus />
            新增軸
          </Button>
        }
      />
      <div className="mb-1 flex items-center gap-4 border-b border-foreground/15 sm:mb-3">
        <div role="tablist" aria-label="排軸清單" className="flex min-w-0 gap-4 sm:gap-6">
          {TABS.filter(([k]) => k !== "shared" || hasGym).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => {
                pick(null);
                setTab(k);
              }}
              className={cn(
                "-mb-px flex h-11 items-center gap-1.5 whitespace-nowrap border-b-2 text-[15px] transition-colors duration-150",
                tab === k ? "border-foreground font-semibold" : "border-transparent text-(--ax-sub) hover:text-foreground",
              )}
            >
              {label}
              <span className="text-xs font-normal tabular-nums text-(--ax-sub)"><Swap kind="num" value={totals[k]} /></span>
            </button>
          ))}
          <Glide kind="line" className="bg-foreground" />
        </div>
      </div>

      {/* 搜尋 / 排序 / 篩選 + 頁碼: 黏在站名列 (h-14) 下面, 捲到哪裡都換得了; 底下種類與弱點那兩排跟著捲走 */}
      <div className="sticky top-14 z-20 -mx-3 flex min-h-11 items-center gap-2 bg-background/90 px-3 py-1.5 backdrop-blur pointer-coarse:min-h-14 sm:mx-0 sm:px-0">
        {selecting ? (
          <>
            <Button variant="outline" onClick={() => pick(null)}>取消</Button>
            <Button variant="outline" onClick={() => pick(new Set(chosen.length === onPage.length ? [] : onPage.map((c) => c.key)))}>
              {onPage.length > 0 && chosen.length === onPage.length ? "全不選" : "全選"}
            </Button>
            <span className="ml-auto text-xs tabular-nums text-(--ax-sub)">已選 {chosen.length} 份</span>
            <Button variant="destructive" disabled={!chosen.length} onClick={() => (armed ? void remove(chosen) : setArmed(true))}>
              {armed ? "再按一次刪除" : "刪除"}
            </Button>
          </>
        ) : (
          <>
            <AxesToolbar filter={filter} onChange={filterBy} panel={panel} onPanel={showPanel} />
            <div className={cn("ml-auto flex items-center gap-2 empty:hidden", tab !== "mine" && "max-sm:hidden")}>
              <Stepper total={groups.length} page={page} onPage={goPage} className="max-sm:hidden" />
              {tab === "mine" && (rows.length > 0 || !!trash?.length) && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="icon" aria-label="更多" className="pointer-coarse:size-11">
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-36">
                    {rows.length > 0 && (
                      <DropdownMenuItem onSelect={() => pick(new Set())}>
                        <ListChecks />
                        選取
                      </DropdownMenuItem>
                    )}
                    {!!trash?.length && (
                      <DropdownMenuItem onSelect={() => setTrashOpen(true)}>
                        <Trash2 />
                        最近刪除
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </>
        )}
      </div>

      <div ref={filtersRef} className="scroll-mt-28 sm:pt-1">
        <AxesFilterRows filter={filter} onChange={setFilter} facets={facets} total={groups.length} byId={byId} panel={panel} onPanel={setPanel} />
      </div>

      <div ref={listRef} role="tabpanel" className="scroll-mt-28 border-t border-(--ax-line)">
        {/* 手機: 頁碼放不進上面那一條, 跟第一段的段頭同一行 */}
        {groups.length > PAGE_SIZE && (
          <div className="flex h-9 items-center gap-1.5 text-xs font-medium text-(--ax-sub) pointer-coarse:h-10 sm:hidden">
            {modes.size > 1 && rows[0] && <ModeHead mode={rows[0].top.label.mode} n={modes.get(rows[0].top.label.mode)} />}
            <Stepper total={groups.length} page={page} onPage={goPage} className="ml-auto" />
          </div>
        )}
        {rows.length ? (
          <ul className="divide-y divide-(--ax-line)">
            {rows.map(({ top: c, others, token }, i) => (
              <Fragment key={c.key}>
                {modes.size > 1 && c.label.mode !== rows[i - 1]?.top.label.mode && (
                  <li className={cn("flex h-9 items-end gap-1.5 pb-1.5 text-xs font-medium text-(--ax-sub)", i === 0 && groups.length > PAGE_SIZE && "max-sm:hidden")}>
                    <ModeHead mode={c.label.mode} n={modes.get(c.label.mode)} />
                  </li>
                )}
                <AxisRow card={c} byId={byId} select={selectOf(c)} open={!selecting && openSet.has(openToken(c))} onToggle={selecting ? undefined : toggle} versions={others.length ? { n: others.length, open: versSet.has(token), onToggle: () => toggleVers(token) } : undefined} ops={ops} />
                {others.length > 0 && (
                  <Collapse as="li" open={selecting || versSet.has(token)}>
                    <div className="border-(--ax-line) max-sm:-mx-2 max-sm:rounded-lg max-sm:bg-(--ax-fill) max-sm:px-2 sm:ml-4 sm:border-l-2 sm:pl-4">
                    <ul className="divide-y divide-(--ax-line)">
                      {others.map((v) => (
                        <AxisRow key={v.key} card={v} byId={byId} select={selectOf(v)} open={!selecting && openSet.has(openToken(v))} onToggle={selecting ? undefined : toggle} dated ops={ops} />
                      ))}
                    </ul>
                    </div>
                  </Collapse>
                )}
              </Fragment>
            ))}
          </ul>
        ) : (
          <div className="space-y-3 py-10 text-center text-sm text-(--ax-sub)">
            <p>{lists[tab].length && hasAxesFilter(shown) ? "無符合的排軸" : "尚無排軸"}</p>
            {/* 這個分頁籤沒有、別的有 (預設停在「我的軸」, 貼影片連結時最常遇到) */}
            {hasAxesFilter(shown) && (
              <div className="flex justify-center gap-2 empty:hidden">
                {TABS.filter(([k]) => k !== tab && hits[k].length).map(([k, label]) => (
                  <button key={k} type="button" onClick={() => { pick(null); setTab(k); }} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-(--ax-fill-2) px-3 text-foreground transition-colors duration-150 hover:bg-(--ax-fill-3) pointer-coarse:h-11">
                    {label}
                    <span className="text-xs tabular-nums text-(--ax-sub)">{groupVersions(hits[k]).length}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <Pager total={groups.length} page={page} onPage={goPage} />
      </div>

      <StagePickerPanel open={pickerOpen} onClose={() => setPickerOpen(false)} onPick={onPick} trainerNames={trainerNames} />
      {shareCard && (
        <ShareCard
          key={shareCard.key}
          card={shareCard}
          gyms={gyms}
          demo={demo}
          onMeta={(p) => patchMeta(shareCard.key, p)}
          onClose={() => setSharing(null)}
          onDelete={async () => {
            setSharing(null);
            await remove([shareCard]);
          }}
        />
      )}
      {trash && <TrashDialog open={trashOpen} onOpenChange={setTrashOpen} cards={trash} byId={byId} busy={busy} onRestore={(id) => void restore([id])} />}
    </div>
  );
}

const TABS: readonly (readonly [HomeSection, string])[] = [["mine", "我的軸"], ["shared", "道館分享"], ["videos", "影片軸"]];

/** 站名列 + 黏住的那一條的下緣 (scroll-mt-28) */
const STICKY_BOTTOM = 112;

function ModeHead({ mode, n }: { mode: AxisMode; n?: number }) {
  return (
    <>
      <h2>{MODE_LABEL[mode]}</h2>
      <span className="tabular-nums text-(--ax-faint)">{n}</span>
    </>
  );
}

/** 清單上面的頁碼: 21–40 / 78 ‹ › (只有一頁不畫) */
function Stepper({ total, page, onPage, className }: { total: number; page: number; onPage: (n: number) => void; className?: string }) {
  const last = Math.ceil(total / PAGE_SIZE);
  if (last <= 1) return null;
  const btn = "grid size-8 place-items-center rounded-lg bg-(--ax-fill-2) transition-colors duration-150 hover:bg-(--ax-fill-3) disabled:opacity-35 pointer-coarse:size-10";
  return (
    <nav aria-label="頁碼" className={cn("flex shrink-0 items-center gap-1.5", className)}>
      <span className="mr-1 text-xs tabular-nums text-(--ax-sub)">
        <b className="font-semibold text-foreground">{(page - 1) * PAGE_SIZE + 1}–{Math.min(total, page * PAGE_SIZE)}</b> / {total}
      </span>
      <button type="button" aria-label="上一頁" disabled={page <= 1} onClick={() => onPage(page - 1)} className={btn}>
        <ChevronLeft className="size-4" />
      </button>
      <button type="button" aria-label="下一頁" disabled={page >= last} onClick={() => onPage(page + 1)} className={btn}>
        <ChevronRight className="size-4" />
      </button>
    </nav>
  );
}

/** 頁碼: ‹ 1 … 4 5 6 … 12 › (目前那一頁墨色; 只有一頁不畫) */
function Pager({ total, page, onPage }: { total: number; page: number; onPage: (n: number) => void }) {
  const last = Math.ceil(total / PAGE_SIZE);
  if (last <= 1) return null;
  const nums = [...new Set([1, page - 1, page, page + 1, last].filter((n) => n >= 1 && n <= last))].sort((a, b) => a - b);
  const btn = "grid h-8 min-w-8 place-items-center rounded-lg px-1.5 text-xs tabular-nums transition-colors duration-150 pointer-coarse:h-11 pointer-coarse:min-w-11";
  return (
    <nav aria-label="頁碼" className="mt-1 flex items-center justify-center gap-0.5">
      <button type="button" aria-label="上一頁" disabled={page <= 1} onClick={() => onPage(page - 1)} className={cn(btn, "text-(--ax-sub) hover:bg-(--ax-fill) disabled:opacity-30 disabled:hover:bg-transparent")}>
        <ChevronLeft className="size-4" />
      </button>
      {nums.map((n, i) => (
        <span key={n} className="contents">
          {i > 0 && n - nums[i - 1] > 1 && <span className="px-0.5 text-xs text-(--ax-faint)">…</span>}
          <button
            type="button"
            aria-current={n === page ? "page" : undefined}
            onClick={() => n !== page && onPage(n)}
            className={cn(btn, n === page ? "bg-foreground font-medium text-background" : "text-(--ax-sub) hover:bg-(--ax-fill) hover:text-foreground")}
          >
            {n}
          </button>
        </span>
      ))}
      <button type="button" aria-label="下一頁" disabled={page >= last} onClick={() => onPage(page + 1)} className={cn(btn, "text-(--ax-sub) hover:bg-(--ax-fill) disabled:opacity-30 disabled:hover:bg-transparent")}>
        <ChevronRight className="size-4" />
      </button>
    </nav>
  );
}

