"use client";

// 我的資源 · 裝備套裝 (2026-12-23 使用者:「主要是呈現方式跟填寫位置 我覺得值得全面性的考慮一下」)
//   桌機 = 左欄一套一列 + 右欄直接填選著的那一套; 手機 / 平板 = 清單, 點一套 = 底部抽屜 (右欄同一個元件)
//   改了就存; 一次動很多的 (一鍵加入 / 移除 / 從別套換過來 / 刪除) 提示上有「復原」
//   新的一套 (draft) 有填數字才寫進資料庫: 之前選的拍組先記在這一頁, 寫的時候一起套上去; 什麼都沒填的不留
//   只列自己持有的拍組: 套過的拍組後來變成未持有 = 那一列留著、畫面不畫
import { useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";

import { AxisDialog } from "@/components/axis/dialog";
import { useMedia } from "@/components/axis/face";
import { useCatalogWithFullFallback } from "@/components/gym/pair-picker";
import { GearPageSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import { applyGear, dropGear, gearEmpty, gearLabel, undoGear, type GearData, type GearPatch, type GearSetRow } from "@/lib/pairs/gear";
import { pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";
import type { MyGear } from "@/lib/pairs/use-gear";
import { createClient } from "@/lib/supabase/client";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { shortId } from "@/lib/url-params";
import { useUrlState } from "@/lib/use-url-state";
import { cn } from "@/lib/utils";
import { GearForm } from "./gear-form";
import { GearLine, NOTE_COLOR } from "./gear-line";

const EMPTY: ClientPairRecord[] = [];
/** 還沒寫進資料庫的那一套排在最後面 */
const LAST = "9999";
const blank = (pairs: readonly string[] = []) => ({
  row: { id: crypto.randomUUID(), name: "", move: 0, sync: 0, atk: 0, spa: 0, at: LAST } as GearSetRow,
  pairs: new Set(pairs) as ReadonlySet<string>,
});

/** 自己持有的拍組 (寶1 以上) */
function useOwnedPairs(enabled: boolean): { ids: ReadonlySet<string> | null; failed: boolean } {
  const [ids, setIds] = useState<ReadonlySet<string> | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const supabase = createClient();
    fetchAllRows<{ pair_id: string }>(
      (a, b) => supabase.from("user_collection").select("pair_id").or("potential.gt.0,super_awakening.gt.0").order("pair_id").range(a, b),
      { firstBatchPages: 1 },
    ).then(
      (rows) => alive && setIds(new Set(rows.map((r) => r.pair_id))),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [enabled]);
  return { ids, failed };
}

export function GearPage({ gear, shown, initialSet, initialPair }: {
  gear: MyGear;
  /** 現在在這一個分頁 (切走時留著不拆, 填到一半的才不會不見) */
  shown: boolean;
  /** ?set= 的短碼 */
  initialSet: string | null;
  /** ?new= 從拍組側板過來: 開新的一套, 這一隻先套上 */
  initialPair: string | null;
}) {
  const owned = useOwnedPairs(gear.status === "ready");
  const wide = useMedia("(min-width: 1024px)");
  const [draft, setDraft] = useState(() => blank(initialPair ? [initialPair] : []));
  /** 選著哪一套 (id, 剛進來時是網址的短碼); null = 桌機第一套、手機沒打開 */
  const [sel, setSel] = useState<string | null>(initialPair ? draft.row.id : initialSet);

  const saved = gear.sets.find((s) => s.id === sel || shortId(s.id) === sel);
  const onDraft = sel === draft.row.id || (wide && !saved && !gear.sets.length);
  const active = onDraft ? draft.row : (saved ?? (wide ? gear.sets[0] : undefined));
  // 畫面上的樣子 = 資料庫的 + 還沒寫進去的那一套
  const view = useMemo<GearData>(
    () => applyGear(gear, { sets: onDraft || draft.pairs.size || draft.row.name.trim() || draft.row.note?.trim() ? { [draft.row.id]: draft.row } : {}, pairs: Object.fromEntries([...draft.pairs].map((p) => [p, draft.row.id])) }),
    [draft, gear, onDraft],
  );
  useUrlState({ set: !shown ? null : gear.status !== "ready" ? initialSet : saved ? shortId(saved.id) : null, new: null });

  const catalog = useCatalogWithFullFallback(EMPTY, useMemo(() => ({ ids: owned.ids ?? [] }), [owned.ids]));
  const mine = useMemo(() => catalog.filter((p) => owned.ids?.has(p.pairId)), [catalog, owned.ids]);
  const byId = useMemo(() => new Map(mine.map((p) => [p.pairId, p])), [mine]);
  const countOf = useMemo(() => {
    const n = new Map<string, number>();
    for (const [p, s] of view.byPair) if (owned.ids?.has(p)) n.set(s, (n.get(s) ?? 0) + 1);
    return n;
  }, [owned.ids, view.byPair]);
  const activeId = active?.id;
  const chosen = useMemo(() => new Set([...view.byPair].filter(([p, s]) => s === activeId && owned.ids?.has(p)).map(([p]) => p)), [activeId, owned.ids, view.byPair]);

  /** 每一隻最後套哪一套。換到還沒寫進去的那一套 = 先記在這裡; 從那裡拿掉 = 回到原本那一套 */
  const put = (pairs: GearPatch["pairs"]) => {
    const wait = new Set(draft.pairs);
    const now: GearPatch["pairs"] = {};
    for (const [id, to] of Object.entries(pairs)) {
      if (to === draft.row.id) wait.add(id);
      else if (wait.delete(id) && to === null) continue;
      else if ((gear.byPair.get(id) ?? null) !== to) now[id] = to;
    }
    if (wait.size !== draft.pairs.size || [...wait].some((id) => !draft.pairs.has(id))) setDraft({ ...draft, pairs: wait });
    gear.change({ sets: {}, pairs: now });
  };

  // 「復原」按下去的時候畫面早就換過好幾輪 → 照按下去那一刻的資料算
  const last = useRef({ view, put, change: gear.change });
  useEffect(() => {
    last.current = { view, put, change: gear.change };
  });
  const note = useRef<string | number | undefined>(undefined);
  useEffect(() => () => void toast.dismiss(note.current), []);
  const undoable = (text: string, done: GearPatch, after?: () => void) => {
    const before = view;
    toast.dismiss(note.current);
    note.current = toast(text, {
      duration: 8000,
      action: {
        label: "復原",
        onClick: () => {
          const back = undoGear(before, done, last.current.view);
          if (Object.keys(back.sets).length) last.current.change(back);
          else last.current.put(back.pairs);
          after?.();
        },
      },
    });
  };

  const edit = (row: GearSetRow) => {
    if (row.id !== draft.row.id) return gear.change({ sets: { [row.id]: row }, pairs: {} });
    if (gearEmpty(row)) return setDraft({ ...draft, row });
    gear.change({ sets: { [row.id]: { ...row, at: new Date().toISOString() } }, pairs: Object.fromEntries([...draft.pairs].filter((p) => owned.ids?.has(p)).map((p) => [p, row.id])) });
    setDraft(blank());
    setSel(row.id);
  };
  const toggle = (id: string) => {
    if (!active) return;
    const at = view.byPair.get(id) ?? null;
    const pairs = { [id]: at === active.id ? null : active.id };
    put(pairs);
    const rec = byId.get(id);
    if (at && at !== active.id && rec) undoable(`${pairName(rec)}：${gearLabel(view.sets, at)} → ${gearLabel(view.sets, active.id)}`, { sets: {}, pairs });
  };
  const bulk = (kind: "add" | "remove", ids: string[]) => {
    if (!active) return;
    const pairs = Object.fromEntries(ids.map((id) => [id, kind === "add" ? active.id : null]));
    put(pairs);
    undoable(`${kind === "add" ? "裝備" : "卸下"} ${ids.length} 對`, { sets: {}, pairs });
  };
  const remove = () => {
    if (!active) return;
    if (active.id === draft.row.id) {
      const old = draft;
      setDraft(blank());
      setSel(null);
      toast.dismiss(note.current);
      note.current = toast(`刪除 ${gearLabel(view.sets, active.id)}`, { duration: 8000, action: { label: "復原", onClick: () => { setDraft(old); setSel(old.row.id); } } });
      return;
    }
    const done = dropGear(gear, active.id);
    const i = gear.sets.findIndex((s) => s.id === active.id);
    gear.change(done);
    setSel(wide ? ((gear.sets[i + 1] ?? gear.sets[i - 1])?.id ?? null) : null);
    undoable(`刪除 ${gearLabel(view.sets, active.id)}`, done, () => setSel(active.id));
  };

  if (gear.status === "error" || owned.failed)
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        裝備套裝讀取失敗
        <button type="button" className="underline underline-offset-2 hover:text-foreground pointer-coarse:min-h-11" onClick={() => (owned.failed ? window.location.reload() : gear.reload())}>重試</button>
      </p>
    );
  if (gear.status !== "ready" || !owned.ids) return <GearPageSkeleton />;

  const form = active && (
    <GearForm
      set={active}
      label={gearLabel(view.sets.map((s) => ({ ...s, name: "" })), active.id)}
      onEdit={edit}
      onRemove={active.id !== draft.row.id || draft.pairs.size || draft.row.name || draft.row.note ? remove : undefined}
      catalog={mine}
      loading={mine.length < Math.min(1, owned.ids.size)}
      chosen={chosen}
      otherOf={(id) => {
        const at = view.byPair.get(id);
        return at && at !== active.id ? gearLabel(view.sets, at) : undefined;
      }}
      onToggle={toggle}
      onBulk={bulk}
      inDialog={!wide}
    />
  );
  return (
    <div className="lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-4 xl:grid-cols-[20rem_minmax(0,1fr)]" data-gear-page>
      <section aria-label="裝備套裝" className="flex flex-col rounded-xl border bg-card p-2 lg:sticky lg:top-[4.5rem] lg:max-h-[calc(100dvh-5.5rem)]">
        <Button variant="outline" className="h-9 w-full shrink-0 pointer-coarse:min-h-11" onClick={() => setSel(draft.row.id)} data-gear-new>
          <Plus className="mr-1 size-4" />新增
        </Button>
        {view.sets.length > 0 && (
          <ul className="scroll-fade mt-2 min-h-0 space-y-0.5 lg:overflow-y-auto">
            {view.sets.map((s) => {
              const on = s.id === activeId;
              return (
                <li key={s.id} ref={on && wide ? intoView : undefined}>
                  <button type="button" aria-pressed={on} onClick={() => setSel(s.id)} data-gear-set={s.id}
                    className={cn("flex min-h-14 w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors", on ? "bg-(--ax-fill-3)" : "hover:bg-(--ax-fill-2)")}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{gearLabel(view.sets, s.id)}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs tabular-nums text-muted-foreground">{countOf.get(s.id) ?? 0} 對{s.note?.trim() ? <span className={cn("whitespace-nowrap text-[11px]", NOTE_COLOR)} data-gear-note>{s.note}</span> : null}</span>
                    </span>
                    <GearLine gear={s} big className="shrink-0" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {wide ? (
        <section className="rounded-xl border bg-card p-4">{form}</section>
      ) : (
        form && (
          <AxisDialog open onOpenChange={(o) => !o && setSel(null)} title="裝備套裝" quietFocus className="h-[92dvh] sm:max-w-2xl">
            {form}
          </AxisDialog>
        )
      )}
    </div>
  );
}

/** 選著的那一列捲進左欄看得到的地方 (只捲左欄自己) */
export function intoView(el: HTMLLIElement | null) {
  const box = el?.parentElement;
  if (!el || !box || box.scrollHeight <= box.clientHeight) return;
  const top = el.offsetTop - box.offsetTop;
  if (top < box.scrollTop) box.scrollTop = top;
  else if (top + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top + el.offsetHeight - box.clientHeight;
}
