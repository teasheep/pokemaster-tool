"use client";

// 排軸工具首頁 (mango, 2026-12-10; 規格 C:\code\team\axis-tool\SPEC.md)
//   2026-12-23 使用者:「排軸首頁還是太亂了」「那個分頁的位置 如果不往下滑 完全不會發現」→ 三塊疊在一起改成三個分頁籤 (一次一份清單),
//     頁碼放清單上面那一條 (捲動時黏在站名列下面), 底下另外一份; 種類以外的篩選收進面板 (axes-filter-bar.tsx)
//   三份清單: 我的軸 (可以改名 / 刪) / 道館成員分享的軸 / 影片軸 (只收有公開影片的)
//   2026-12-12 使用者:「不喜歡現在這樣的卡片式 去參考 poma 的一列一列的方式」→ 每一塊是一張清單 (一份軸一列, 列與列之間細線), 不是卡片格
//   「新增軸」= 我的軸標題右邊那一顆 → 選關卡側板 (?new=1) → createAxis (只有自己看得到) → /axes/<id>
//   影片軸: 點了 = 打開唯讀的那一份 (/axes/v-<id>); 要改 = 在那一頁「存到我的軸」。12/23 前點了直接複製一份, 使用者以為在看影片軸卻改得動
//   寫入一律走 lib/axis/rows.ts (gym 的), 不另寫查詢
//   2026-12-13 使用者:「排軸工具進去的地方要做篩選」→ 最上面一條篩選 (axes-filter-bar.tsx / filter.ts), 三塊吃同一組; 篩選進網址
//   2026-12-14 使用者:「篩選要做得好一點 … 之後會有很~多的軸」→ 拍組 / 只看我有的 / 輪 / 券 / 排序; 一塊太長只先畫 PAGE 份 (「再顯示」)
//   同一天「道館賽分數不要跟傷害戰分數混在一起」→ 每一塊照種類分段 (只有一種就不分), 排序只在同一段裡
//   2026-12-19 使用者:「把軸展開 然後跟點進去 有一點分別」→ 分數那一格展開傷害明細 (axis-breakdown.tsx; 展開的列進網址 open=);
//     「之後軸也會越來越多 可能要考慮分頁問題」→ 一頁 PAGE_SIZE 份, 第幾頁進網址 pg=; 換篩選 / 換分頁籤回到第 1 頁
//   ?import=<…> (MCP 給 AI 的「在排軸工具打開」, lib/axis/import-link.ts): 跳一個「建立」→ createAxis (只有自己看得到) → /axes/<id>; 取消 = 只拿掉網址那一段
import { Fragment, startTransition, useDeferredValue, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";

import { emptyDoc, type AxisDoc } from "@/lib/axis/doc";
import { createAxis, deleteAxis, updateAxis } from "@/lib/axis/rows";
import { pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { createClient } from "@/lib/supabase/client";
import { rememberAxesUrl } from "@/lib/axis/nav";
import { useUrlState } from "@/lib/use-url-state";

import { AxisDialog } from "../dialog";
import { segItem, segTrack } from "../ui";
import { StagePickerPanel, type PickedStage } from "../stage-picker";
import { AxisRow } from "./axis-card";
import { NO_SCORES, useScores, withScore, type ScoreMap } from "./use-scores";
import { AxesFilterBar } from "./axes-filter-bar";
import type { AxisCardData } from "./card-data";
import {
  axesFacets, AXES_SORTS, cardText, clampPage, EMPTY_AXES_FILTER, filterAxes, groupByMode, hasAxesFilter, openToken, orderByMode, PAGE_SIZE, serializeAxesFilter, serializeOpen, sortAxes, sortLabel,
  type AxesFilter, type HomeSection,
} from "./filter";
import { cn } from "@/lib/utils";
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
  /** 網址帶 ?new=1 (重新整理時選關卡側板還開著) */
  initialNew: boolean;
  /** 網址帶的篩選 (?mode= &type= &period= &stage= &q=; page.tsx 用 parseAxesFilter 讀) */
  initialFilter?: AxesFilter;
  /** 網址帶的展開列 (?open=, parseOpen) */
  initialOpen?: string[];
  /** 網址帶的哪一份清單 / 第幾頁 / 篩選面板開著 (?tab= &pg= &fp=) */
  initialTab?: HomeSection;
  initialPage?: number;
  initialPanel?: boolean;
  /** 本機看版面用的假資料: 新增 / 複製 / 改名 / 刪除都不寫資料庫 */
  demo?: boolean;
  /** 現在的引擎版本碼 */
  engine?: string | null;
  /** 網址帶進來的一份軸 (?import=, load-home.ts 解好、照我的軸那一列畫) */
  imported?: { card: AxisCardData; doc: AxisDoc } | null;
};

const errText = (err: unknown) => String((err as Error)?.message ?? err);

/** 這個分頁看過的清單 (bfcacheId): 再看到同一個 = 按上一頁 / 下一頁回來的 */
const seenLists = new Set<string>();

export function AxesHome({ mine: serverMine, shared, videos, catalog, owned: ownedIds = [], trainerNames, hasGym, initialNew, initialFilter = EMPTY_AXES_FILTER, initialOpen = [], initialTab = "mine", initialPage = 1, initialPanel = false, demo, engine = null, imported = null }: AxesHomeProps) {
  const [pickerOpen, setPickerOpen] = useState(initialNew);
  const [importOpen, setImportOpen] = useState(!!imported);
  const [importing, startImport] = useTransition();
  const [filter, setFilter] = useState(initialFilter);
  // 搜尋打字時網址晚一點才寫 (每寫一次 Next 就重算一次路由狀態); 其他篩選點了就寫
  const [urlQ, setUrlQ] = useState(initialFilter.q);
  useEffect(() => {
    const t = setTimeout(() => setUrlQ(filter.q), 300);
    return () => clearTimeout(t);
  }, [filter.q]);
  // 展開的列 (token = openToken) / 第幾頁 (換篩選 = 回到第 1 頁: 記著是哪一組篩選的頁數, 不一樣就不算)
  const [openRows, setOpenRows] = useState<readonly string[]>(initialOpen);
  const toggle = (c: AxisCardData) => {
    const t = openToken(c);
    setOpenRows((xs) => (xs.includes(t) ? xs.filter((x) => x !== t) : [...xs, t]));
  };
  const [tab, setTab] = useState<HomeSection>(initialTab === "shared" && !hasGym ? "mine" : initialTab);
  const [panel, setPanel] = useState(initialPanel);
  // 第幾頁: 記著是哪一份清單、哪一組篩選的 (換了就回到第 1 頁)
  const listKey = `${tab} ${JSON.stringify(serializeAxesFilter(filter))}`;
  const [pg, setPg] = useState({ key: listKey, page: initialPage });
  const wantPage = pg.key === listKey ? pg.page : 1;
  useUrlState({
    new: pickerOpen ? "1" : null, ...serializeAxesFilter({ ...filter, q: urlQ }), open: serializeOpen(openRows),
    tab: tab === "mine" ? null : tab, pg: wantPage > 1 ? String(wantPage) : null, fp: panel ? "1" : null,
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
  const [titles, setTitles] = useState<ReadonlyMap<string, string>>(() => new Map());
  const mine = useMemo(
    () => serverMine.filter((c) => !removed.has(c.key)).map((c) => (titles.has(c.key) ? { ...c, title: titles.get(c.key)! } : c)),
    [serverMine, removed, titles],
  );

  // 篩選三份清單共用; 打字時輸入框先動, 清單晚一個 frame 跟上 (影片軸一多, 一列三張卡面)
  const [got, setGot] = useState<ScoreMap>(NO_SCORES);
  const lists = useMemo(() => ({ mine: mine.map((c) => withScore(c, got)), shared: (hasGym ? shared : []).map((c) => withScore(c, got)), videos: videos.map((c) => withScore(c, got)) }), [mine, shared, videos, hasGym, got]);
  const text = useMemo(() => {
    const nameOf = (id: string) => {
      const r = byId.get(id);
      return r ? pairName(r) : null;
    };
    return new Map(Object.values(lists).flat().map((c) => [c.key, cardText(c, nameOf)]));
  }, [lists, byId]);
  const shown = useDeferredValue(filter);
  // 每個選項的數字只算現在這一份清單
  const facets = useMemo(() => axesFacets(lists[tab], shown, text, owned), [lists, tab, shown, text, owned]);
  const hits = useMemo(
    () => ({ mine: filterAxes(lists.mine, shown, text, owned), shared: filterAxes(lists.shared, shown, text, owned), videos: filterAxes(lists.videos, shown, text, owned) }),
    [lists, shown, text, owned],
  );
  // 排序看當下篩選什麼 (12/19): 選了物理 / 特殊 = 「分數」照那一類的傷害; 種類之間不混 (12/14)
  const cards = useMemo(() => orderByMode(sortAxes(hits[tab], shown.sort, shown.dmg)), [hits, tab, shown]);
  const modes = useMemo(() => new Map(groupByMode(cards).map((g) => [g.mode, g.cards.length])), [cards]);
  const openSet = useMemo(() => new Set(openRows), [openRows]);
  const page = clampPage(wantPage, cards.length);
  const rows = cards.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  useScores(rows, got, setGot, !demo, engine);
  const listRef = useRef<HTMLDivElement>(null);
  const goPage = (n: number) => {
    setPg({ key: listKey, page: n });
    // 換頁從這一頁的開頭看起
    const el = listRef.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start" });
  };

  /** 建好了 → 進排軸頁。在 transition 裡跳 = 按鈕一路轉圈到新頁面畫出來 (中間不能再按, 不會建兩份);
   *  先把 ?new=1 拿掉 —— 從排軸頁按上一頁回來是清單, 不是又開著的選關卡側板 (篩選留著, 回來還是篩過的那一份) */
  const open = (id: string) => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.has("new") || sp.has("import")) {
      sp.delete("new");
      sp.delete("import");
      const qs = sp.toString();
      window.history.replaceState(null, "", qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
    }
    startTransition(() => router.push(`/axes/${id}`));
  };

  const onPick = async (s: PickedStage) => {
    if (demo) {
      toast(s.title, { description: `${s.dcId} · ${s.stage}` });
      return;
    }
    try {
      open(await createAxis(supabase, emptyDoc(s.dcId, s.stage), { title: s.title }));
    } catch (err) {
      toast.error("建立失敗", { description: errText(err) });
    }
  };

  /** 網址帶進來的那一份: 建立 = 存成自己的軸 (只有自己看得到) 再進排軸頁; 取消 = 拿掉網址那一段 (重新整理不會再問) */
  const dropImport = () => {
    setImportOpen(false);
    const sp = new URLSearchParams(window.location.search);
    if (!sp.has("import")) return;
    sp.delete("import");
    const qs = sp.toString();
    window.history.replaceState(null, "", qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
  };
  const onImport = () => {
    if (!imported || importing) return;
    startImport(async () => {
      if (demo) {
        toast(defaultTitle(imported.card.label), { description: `${imported.doc.team.length} 對 · ${imported.doc.script.length} 招` });
        return;
      }
      try {
        open(await createAxis(supabase, imported.doc, { title: defaultTitle(imported.card.label) }));
      } catch (err) {
        toast.error("建立失敗", { description: errText(err) });
      }
    });
  };

  // 改名 / 刪除: 畫面先變, 失敗才改回來 (只有自己的軸, RLS 也只讓本人改)
  const rename = async (card: AxisCardData, title: string) => {
    const had = titles.has(card.key);
    const prev = titles.get(card.key);
    setTitles((m) => new Map(m).set(card.key, title));
    if (demo || !card.id) return;
    try {
      await updateAxis(supabase, card.id, { title });
    } catch (err) {
      setTitles((m) => {
        const n = new Map(m);
        if (had) n.set(card.key, prev!);
        else n.delete(card.key);
        return n;
      });
      toast.error("改名失敗", { description: errText(err) });
    }
  };
  const remove = async (card: AxisCardData) => {
    setRemoved((s) => new Set(s).add(card.key));
    if (demo || !card.id) return;
    try {
      await deleteAxis(supabase, card.id);
    } catch (err) {
      setRemoved((s) => {
        const n = new Set(s);
        n.delete(card.key);
        return n;
      });
      toast.error("刪除失敗", { description: errText(err) });
    }
  };

  return (
    <div className="axis-ui">
      <div className="mb-3 flex items-center gap-4 border-b border-foreground/15">
        <div role="tablist" aria-label="排軸清單" className="flex min-w-0 gap-4 sm:gap-6">
          {TABS.filter(([k]) => k !== "shared" || hasGym).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={cn(
                "-mb-px flex h-11 items-center gap-1.5 whitespace-nowrap border-b-2 text-[15px] transition-colors duration-150",
                tab === k ? "border-foreground font-semibold" : "border-transparent text-(--ax-sub) hover:text-foreground",
              )}
            >
              {label}
              <span className="text-xs font-normal tabular-nums text-(--ax-sub)">{lists[k].length}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-label="新增軸"
          onClick={() => setPickerOpen(true)}
          className="ml-auto inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-foreground px-2.5 text-xs font-medium text-background transition-[opacity,scale] duration-150 hover:opacity-90 active:scale-95 max-sm:size-10 max-sm:justify-center max-sm:px-0 sm:pr-3.5 pointer-coarse:h-10"
        >
          <Plus className="size-4" />
          <span className="max-sm:sr-only">新增軸</span>
        </button>
      </div>

      <AxesFilterBar filter={filter} onChange={setFilter} facets={facets} total={cards.length} byId={byId} panel={panel} onPanel={setPanel} />

      <div ref={listRef} role="tabpanel" className="scroll-mt-14">
        {/* 排序 + 頁碼: 黏在站名列 (h-14) 下面, 捲到哪裡都換得了頁 */}
        <div className="sticky top-14 z-20 -mx-3 flex min-h-12 items-center gap-3 border-b border-(--ax-line) bg-background/90 px-3 py-1.5 backdrop-blur sm:mx-0 sm:px-0">
          <div role="radiogroup" aria-label="排序" className={segTrack}>
            {AXES_SORTS.map((k) => (
              <button key={k} type="button" role="radio" aria-checked={filter.sort === k} onClick={() => setFilter({ ...filter, sort: k })} className={cn(segItem(filter.sort === k), "flex-none whitespace-nowrap px-2.5 text-xs")}>
                {sortLabel(k, filter)}
              </button>
            ))}
          </div>
          <Stepper total={cards.length} page={page} onPage={goPage} />
        </div>
        {rows.length ? (
          <ul className="divide-y divide-(--ax-line)">
            {rows.map((c, i) => (
              <Fragment key={c.key}>
                {modes.size > 1 && c.label.mode !== rows[i - 1]?.label.mode && (
                  <li className="flex h-9 items-end gap-1.5 pb-1.5 text-xs font-medium text-(--ax-sub)">
                    <h2>{MODE_LABEL[c.label.mode]}</h2>
                    <span className="tabular-nums text-(--ax-faint)">{modes.get(c.label.mode)}</span>
                  </li>
                )}
                <AxisRow card={c} byId={byId} open={openSet.has(openToken(c))} onToggle={toggle} {...(tab === "mine" ? { onRename: rename, onDelete: remove } : {})} />
              </Fragment>
            ))}
          </ul>
        ) : (
          <p className="py-10 text-center text-sm text-(--ax-sub)">{lists[tab].length && hasAxesFilter(shown) ? "無符合項目" : "尚無排軸"}</p>
        )}
        <Pager total={cards.length} page={page} onPage={goPage} />
      </div>

      <StagePickerPanel open={pickerOpen} onClose={() => setPickerOpen(false)} onPick={onPick} trainerNames={trainerNames} />

      {imported && (
        <AxisDialog open={importOpen} onOpenChange={(o) => (o ? setImportOpen(true) : dropImport())} title="建立排軸">
          <ul>
            <AxisRow card={imported.card} byId={byId} />
          </ul>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={dropImport} disabled={importing} className="h-9 rounded-full px-4 text-sm text-(--ax-sub) transition-colors hover:bg-(--ax-fill) disabled:opacity-50">
              取消
            </button>
            <button
              type="button"
              onClick={onImport}
              disabled={importing}
              className="h-9 rounded-full bg-foreground px-4 text-sm font-medium text-background transition-[opacity,scale] duration-150 hover:opacity-90 active:scale-95 disabled:opacity-60"
            >
              建立
            </button>
          </div>
        </AxisDialog>
      )}
    </div>
  );
}

const TABS: readonly (readonly [HomeSection, string])[] = [["mine", "我的軸"], ["shared", "道館分享"], ["videos", "影片軸"]];

/** 清單上面的頁碼: 21–40 / 78 ‹ › (只有一頁不畫) */
function Stepper({ total, page, onPage }: { total: number; page: number; onPage: (n: number) => void }) {
  const last = Math.ceil(total / PAGE_SIZE);
  if (last <= 1) return null;
  const btn = "grid size-8 place-items-center rounded-lg bg-(--ax-fill-2) transition-colors duration-150 hover:bg-(--ax-fill-3) disabled:opacity-35 pointer-coarse:size-10";
  return (
    <nav aria-label="頁碼" className="ml-auto flex items-center gap-1.5">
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

