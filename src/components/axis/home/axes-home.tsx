"use client";

// 排軸工具首頁 (mango, 2026-12-10; 規格 C:\code\team\axis-tool\SPEC.md)
//   三塊: 我的軸 (可以改名 / 刪) / 道館成員分享的軸 / 影片軸 (只收有公開影片的)
//   2026-12-12 使用者:「不喜歡現在這樣的卡片式 去參考 poma 的一列一列的方式」→ 每一塊是一張清單 (一份軸一列, 列與列之間細線), 不是卡片格
//   「新增軸」= 我的軸標題右邊那一顆 → 選關卡側板 (?new=1) → createAxis (只有自己看得到) → /axes/<id>
//   影片軸沒有 id: 點了 = 複製一份變成自己的 (docFromVideo, forkedFrom = v:<id>, 影片連結跟著帶) → /axes/<id>
//   寫入一律走 lib/axis/rows.ts (gym 的), 不另寫查詢
//   2026-12-13 使用者:「排軸工具進去的地方要做篩選」→ 最上面一條篩選 (axes-filter-bar.tsx / filter.ts), 三塊吃同一組; 篩選進網址
//   2026-12-14 使用者:「篩選要做得好一點 … 之後會有很~多的軸」→ 拍組 / 只看我有的 / 輪 / 券 / 排序; 一塊太長只先畫 PAGE 份 (「再顯示」)
//   同一天「道館賽分數不要跟傷害戰分數混在一起」→ 每一塊照種類分段 (只有一種就不分), 排序只在同一段裡
//   2026-12-19 使用者:「把軸展開 然後跟點進去 有一點分別」→ 分數那一格展開傷害明細 (axis-breakdown.tsx; 展開的列進網址 open=);
//     「之後軸也會越來越多 可能要考慮分頁問題」→「再顯示」換成分頁 (一段 30 份, 第幾頁進網址 pg=; 換篩選回到第 1 頁)
//   ?import=<…> (MCP 給 AI 的「在排軸工具打開」, lib/axis/import-link.ts): 跳一個「建立」→ createAxis (只有自己看得到) → /axes/<id>; 取消 = 只拿掉網址那一段
import { startTransition, useDeferredValue, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";

import { docFromVideo, emptyDoc, type AxisDoc } from "@/lib/axis/doc";
import type { VideoAxis } from "@/lib/axis/engine-types";
import { createAxis, deleteAxis, updateAxis } from "@/lib/axis/rows";
import { pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { createClient } from "@/lib/supabase/client";
import { useUrlState } from "@/lib/use-url-state";

import { AxisDialog } from "../dialog";
import { StagePickerPanel, type PickedStage } from "../stage-picker";
import { AxisRow } from "./axis-card";
import { AxesFilterBar } from "./axes-filter-bar";
import type { AxisCardData } from "./card-data";
import {
  axesFacets, cardText, clampPage, EMPTY_AXES_FILTER, filterAxes, groupByMode, hasAxesFilter, openToken, PAGE_SIZE, pageKeyOf, serializeAxesFilter, serializeOpen, serializePages, sortAxes,
  type AxesFilter, type HomeSection, type Pages,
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
  /** 網址帶的第幾頁 (?pg=, parsePages) */
  initialPages?: Pages;
  /** 本機看版面用的假資料: 新增 / 複製 / 改名 / 刪除都不寫資料庫 */
  demo?: boolean;
  /** 網址帶進來的一份軸 (?import=, load-home.ts 解好、照我的軸那一列畫) */
  imported?: { card: AxisCardData; doc: AxisDoc } | null;
};

const errText = (err: unknown) => String((err as Error)?.message ?? err);

/** 這個分頁看過的清單 (bfcacheId): 再看到同一個 = 按上一頁 / 下一頁回來的 */
const seenLists = new Set<string>();

export function AxesHome({ mine: serverMine, shared, videos, catalog, owned: ownedIds = [], trainerNames, hasGym, initialNew, initialFilter = EMPTY_AXES_FILTER, initialOpen = [], initialPages = {}, demo, imported = null }: AxesHomeProps) {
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
  const filterKey = JSON.stringify(serializeAxesFilter(filter));
  const [pg, setPg] = useState<{ key: string; pages: Pages }>({ key: filterKey, pages: initialPages });
  const pages = pg.key === filterKey ? pg.pages : {};
  const setPage = (k: string, n: number) => setPg({ key: filterKey, pages: { ...pages, [k]: n } });
  useUrlState({ new: pickerOpen ? "1" : null, ...serializeAxesFilter({ ...filter, q: urlQ }), open: serializeOpen(openRows), pg: serializePages(pages) });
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

  // 篩選: 三塊吃同一組; 打字時輸入框先動, 清單晚一個 frame 跟上 (影片軸一多, 一列三張卡面)
  const all = useMemo(() => [...mine, ...(hasGym ? shared : []), ...videos], [mine, shared, videos, hasGym]);
  const text = useMemo(() => {
    const nameOf = (id: string) => {
      const r = byId.get(id);
      return r ? pairName(r) : null;
    };
    return new Map(all.map((c) => [c.key, cardText(c, nameOf)]));
  }, [all, byId]);
  const shown = useDeferredValue(filter);
  const facets = useMemo(() => axesFacets(all, shown, text, owned), [all, shown, text, owned]);
  const filtering = hasAxesFilter(shown);
  // 排序看當下篩選什麼 (12/19): 選了物理 / 特殊 = 「分數」照那一類的傷害
  const mineShown = useMemo(() => sortAxes(filterAxes(mine, shown, text, owned), shown.sort, shown.dmg), [mine, shown, text, owned]);
  const sharedShown = useMemo(() => sortAxes(filterAxes(shared, shown, text, owned), shown.sort, shown.dmg), [shared, shown, text, owned]);
  const videosShown = useMemo(() => sortAxes(filterAxes(videos, shown, text, owned), shown.sort, shown.dmg), [videos, shown, text, owned]);
  const openSet = useMemo(() => new Set(openRows), [openRows]);
  const groups = (section: HomeSection, cards: AxisCardData[], row: (c: AxisCardData) => React.ReactNode) => (
    <Groups section={section} cards={cards} pages={pages} onPage={setPage} row={row} />
  );
  const rowProps = (c: AxisCardData) => ({ open: openSet.has(openToken(c)), onToggle: toggle });
  const emptyText = (total: number) => (total && filtering ? "無符合項目" : "尚無");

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

  // 影片軸: 清單只帶卡片要的東西, 複製時才去拿那一份的完整內容 (/api/axis/videos 有 5 分鐘快取)
  const [forking, startFork] = useTransition();
  const [forkKey, setForkKey] = useState<string | null>(null);
  const onFork = (card: AxisCardData) => {
    if (forking || !card.videoId) return;
    setForkKey(card.key);
    startFork(async () => {
      try {
        const res = await fetch("/api/axis/videos");
        if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `HTTP ${res.status}`);
        const v = ((await res.json()) as { axes?: VideoAxis[] }).axes?.find((a) => a.id === card.videoId);
        const doc = v ? docFromVideo(v) : null;
        if (!v || !doc) throw new Error("找不到這份影片軸");
        if (demo) {
          toast(card.title, { description: `${doc.team.length} 對 · ${doc.script.length} 招` });
          return;
        }
        open(await createAxis(supabase, doc, { title: v.title, forkedFrom: `v:${v.id}`, videoUrl: v.source.url }));
      } catch (err) {
        toast.error("複製失敗", { description: errText(err) });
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
    <div className="axis-ui space-y-8">
      <AxesFilterBar filter={filter} onChange={setFilter} facets={facets} byId={byId} className="mb-5" />

      <Section
        title="我的軸"
        count={mineShown.length}
        action={
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="inline-flex h-8 items-center gap-1 rounded-full bg-foreground pl-2.5 pr-3.5 text-xs font-medium text-background transition-[opacity,scale] duration-150 hover:opacity-90 active:scale-95 pointer-coarse:h-10"
          >
            <Plus className="size-4" />
            新增軸
          </button>
        }
      >
        {mineShown.length ? (
          groups("mine", mineShown, (c) => <AxisRow key={c.key} card={c} byId={byId} onRename={rename} onDelete={remove} {...rowProps(c)} />)
        ) : (
          <Empty>{emptyText(mine.length)}</Empty>
        )}
      </Section>

      {hasGym ? (
        <Section title="道館成員分享的軸" count={sharedShown.length}>
          {sharedShown.length ? (
            groups("shared", sharedShown, (c) => <AxisRow key={c.key} card={c} byId={byId} {...rowProps(c)} />)
          ) : (
            <Empty>{emptyText(shared.length)}</Empty>
          )}
        </Section>
      ) : null}

      <Section title="影片軸" count={videosShown.length}>
        {videosShown.length ? (
          groups("videos", videosShown, (c) => <AxisRow key={c.key} card={c} byId={byId} onFork={onFork} forking={forking && forkKey === c.key} locked={forking} {...rowProps(c)} />)
        ) : (
          <Empty>{emptyText(videos.length)}</Empty>
        )}
      </Section>

      <StagePickerPanel open={pickerOpen} onClose={() => setPickerOpen(false)} onPick={onPick} trainerNames={trainerNames} />

      {imported && (
        <AxisDialog open={importOpen} onOpenChange={(o) => (o ? setImportOpen(true) : dropImport())} title="建立這份軸">
          <List>
            <AxisRow card={imported.card} byId={byId} />
          </List>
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

/** 一塊: 標題 + 幾份 (+ 右邊的動作) + 一條線 (pomatools 清單的段頭) */
function Section({ title, count, action, children }: { title: string; count: number; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <div className="flex h-10 items-center gap-2 border-b border-foreground/15">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {count > 0 ? <span className="rounded-full bg-(--ax-fill-2) px-1.5 py-0.5 text-[11px] leading-none tabular-nums text-(--ax-sub)">{count}</span> : null}
        {action ? <span className="ml-auto">{action}</span> : null}
      </div>
      {children}
    </section>
  );
}

/** 一塊裡照種類分段 (道館戰 / 傷害挑戰 / 激鬥訓練; 只有一種就不寫段頭): 道館戰的分數是打倒分數、其他是傷害, 不排在一起
 *  一段超過 PAGE_SIZE 份 = 分頁 (12/19 使用者:「之後軸也會越來越多 可能要考慮分頁問題」; 第幾頁進網址) */
function Groups({ section, cards, pages, onPage, row }: { section: HomeSection; cards: AxisCardData[]; pages: Pages; onPage: (key: string, n: number) => void; row: (c: AxisCardData) => React.ReactNode }) {
  const groups = groupByMode(cards);
  return (
    <div className="space-y-3">
      {groups.map((g) => {
        const k = pageKeyOf(section, g.mode);
        const n = clampPage(pages[k], g.cards.length);
        return (
          <GroupBlock key={g.mode} title={groups.length > 1 ? MODE_LABEL[g.mode] : null} total={g.cards.length} page={n} onPage={(p) => onPage(k, p)}>
            {g.cards.slice((n - 1) * PAGE_SIZE, n * PAGE_SIZE).map(row)}
          </GroupBlock>
        );
      })}
    </div>
  );
}

function GroupBlock({ title, total, page, onPage, children }: { title: string | null; total: number; page: number; onPage: (n: number) => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const go = (n: number) => {
    onPage(n);
    // 換頁時這一段的開頭捲進畫面 (在下面那一排按的, 不然新的一頁從中間開始看)
    const el = ref.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start" });
  };
  return (
    <div ref={ref} className="scroll-mt-20">
      {title && (
        <h3 className="flex h-8 items-end gap-1.5 pb-1 text-xs font-medium text-(--ax-sub)">
          {title}
          <span className="tabular-nums text-(--ax-faint)">{total}</span>
        </h3>
      )}
      <List>{children}</List>
      <Pager total={total} page={page} onPage={go} />
    </div>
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
      <span className="ml-2 text-[11px] tabular-nums text-(--ax-faint)">{total}</span>
    </nav>
  );
}

/** 清單: 一份軸一列, 列與列之間一條細線 */
function List({ children }: { children: React.ReactNode }) {
  return <ul className="divide-y divide-(--ax-line)">{children}</ul>;
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-center text-xs text-(--ax-sub)">{children}</p>;
}
