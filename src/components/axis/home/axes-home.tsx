"use client";

// 排軸工具首頁 (mango, 2026-12-10; 規格 C:\code\team\axis-tool\SPEC.md)
//   三塊: 我的軸 (可以改名 / 刪) / 道館成員分享的軸 / 影片軸 (只收有公開影片的)
//   「新增軸」= 我的軸的第一格 → 選關卡側板 (?new=1) → createAxis (只有自己看得到) → /axes/<id>
//   影片軸沒有 id: 點了 = 複製一份變成自己的 (docFromVideo, forkedFrom = v:<id>, 影片連結跟著帶) → /axes/<id>
//   寫入一律走 lib/axis/rows.ts (gym 的), 不另寫查詢
import { startTransition, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";

import { docFromVideo, emptyDoc } from "@/lib/axis/doc";
import type { VideoAxis } from "@/lib/axis/engine-types";
import { createAxis, deleteAxis, updateAxis } from "@/lib/axis/rows";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { createClient } from "@/lib/supabase/client";
import { useUrlState } from "@/lib/use-url-state";
import { cn } from "@/lib/utils";

import { StagePickerPanel, type PickedStage } from "../stage-picker";
import { AxisCard } from "./axis-card";
import type { AxisCardData } from "./card-data";
import type { TrainerNames } from "./stage-text";

export type AxesHomeProps = {
  mine: AxisCardData[];
  shared: AxisCardData[];
  videos: AxisCardData[];
  catalog: ClientPairRecord[];
  trainerNames: TrainerNames;
  hasGym: boolean;
  /** 網址帶 ?new=1 (重新整理時選關卡側板還開著) */
  initialNew: boolean;
  /** 本機看版面用的假資料: 新增 / 複製 / 改名 / 刪除都不寫資料庫 */
  demo?: boolean;
};

const errText = (err: unknown) => String((err as Error)?.message ?? err);

/** 這個分頁看過的清單 (bfcacheId): 再看到同一個 = 按上一頁 / 下一頁回來的 */
const seenLists = new Set<string>();

export function AxesHome({ mine: serverMine, shared, videos, catalog, trainerNames, hasGym, initialNew, demo }: AxesHomeProps) {
  const [pickerOpen, setPickerOpen] = useState(initialNew);
  useUrlState({ new: pickerOpen ? "1" : null });
  const byId = useMemo(() => new Map(catalog.map((p) => [p.pairId, p])), [catalog]);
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

  /** 建好了 → 進排軸頁。在 transition 裡跳 = 按鈕一路轉圈到新頁面畫出來 (中間不能再按, 不會建兩份);
   *  先把 ?new=1 拿掉 —— 從排軸頁按上一頁回來是清單, 不是又開著的選關卡側板 */
  const open = (id: string) => {
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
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
    <div className="space-y-6">
      <Section title="我的軸" bar="bg-primary" count={mine.length}>
        <Grid>
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="flex min-h-14 items-center justify-center gap-1.5 rounded-xl border-2 border-dashed text-sm font-medium text-muted-foreground transition-[color,border-color,transform] hover:border-primary/60 hover:text-foreground active:scale-[0.99] sm:min-h-60 sm:flex-col sm:gap-2"
          >
            <Plus className="size-5 sm:size-8" />
            新增軸
          </button>
          {mine.map((c) => (
            <AxisCard key={c.key} card={c} byId={byId} onRename={rename} onDelete={remove} />
          ))}
        </Grid>
      </Section>

      {hasGym ? (
        <Section title="道館成員分享的軸" bar="bg-sky-500" count={shared.length}>
          {shared.length ? (
            <Grid>
              {shared.map((c) => (
                <AxisCard key={c.key} card={c} byId={byId} />
              ))}
            </Grid>
          ) : (
            <Empty>還沒有</Empty>
          )}
        </Section>
      ) : null}

      <Section title="影片軸" bar="bg-red-500" count={videos.length}>
        {videos.length ? (
          <Grid>
            {videos.map((c) => (
              <AxisCard key={c.key} card={c} byId={byId} onFork={onFork} forking={forking && forkKey === c.key} locked={forking} />
            ))}
          </Grid>
        ) : (
          <Empty>還沒有</Empty>
        )}
      </Section>

      <StagePickerPanel open={pickerOpen} onClose={() => setPickerOpen(false)} onPick={onPick} trainerNames={trainerNames} />
    </div>
  );
}

/** 一塊: 色條 + 標題 + 幾份 (跟隊伍庫的分類同一個長相) */
function Section({ title, bar, count, children }: { title: string; bar: string; count: number; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-1.5 flex items-center gap-2">
        <span className={cn("h-4 w-1 rounded-full", bar)} />
        <h2 className="text-sm font-semibold">{title}</h2>
        {count > 0 ? <span className="tabular-nums text-xs text-muted-foreground">{count} 份</span> : null}
      </div>
      {children}
    </section>
  );
}

/** 卡片格: 一張卡 = 三張 96px 拍組卡的寬度 (手機一欄) */
function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-[repeat(auto-fill,minmax(20.5rem,1fr))] gap-2 max-sm:grid-cols-1">{children}</div>;
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">{children}</p>;
}
