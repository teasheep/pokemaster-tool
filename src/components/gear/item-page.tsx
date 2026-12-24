"use client";

// 我的資源 · 裝備: 手上的技能裝備, 一筆一件 (2026-12-24 使用者選「一筆一件」; 不計入比較與選人, 只有自己看得到)
//   跟裝備套裝同一種用法: 桌機 = 左邊窄清單選一件, 右邊寬的直接填; 手機 / 平板 = 清單, 點一件 = 底部抽屜 (右邊同一個元件)
//   ⚠ 不要左右對調 (同日使用者:「左右的用法為什麼是反過來的 不太能理解」)
//   改了就存; 新的一件 (draft) 有填東西才寫進資料庫。刪除有「復原」
//   ⚠ 改到一半的那一件 (hold) 不管篩選都留在清單上 —— 不然改一下主題牠就從眼前消失; 換篩選就只列符合的
import { useEffect, useMemo, useRef, useState } from "react";
import { ListFilter, Plus } from "lucide-react";
import { toast } from "sonner";

import type { PieceParams } from "@/app/resources/resource-tabs";
import { Collapse, Glide } from "@/components/motion";
import { AxisDialog } from "@/components/axis/dialog";
import { useMedia } from "@/components/axis/face";
import { SearchBox } from "@/components/axis/filters";
import { useSkillGear } from "@/components/axis/team/skill-gear";
import { chip, segGlide, segItem, segTrack } from "@/components/axis/ui";
import { ItemPageSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import type { GearSlot } from "@/lib/axis/engine-types";
import { GEAR_SLOT_ZH, GEAR_SLOTS } from "@/lib/axis/skill-gear";
import { itemEmpty, itemText, matchText, withSlot, type GearItem } from "@/lib/pairs/gear-items";
import { matchTags, tagCounts } from "@/lib/pairs/gear-tags";
import type { MyGearItems } from "@/lib/pairs/use-gear-items";
import { shortId } from "@/lib/url-params";
import { useUrlState } from "@/lib/use-url-state";
import { cn } from "@/lib/utils";
import { intoView } from "./gear-page";
import { GearTagRows } from "./gear-tag-rows";
import { ItemCard } from "./item-card";
import { ItemForm } from "./item-form";

const blank = (slot: GearSlot): GearItem => ({ id: crypto.randomUUID(), slot, tags: [], stats: {}, skills: [], at: "" });

export function ItemPage({ mine, shown, initial }: { mine: MyGearItems; /** 現在在這一個分頁 */ shown: boolean; initial: PieceParams }) {
  const data = useSkillGear();
  const wide = useMedia("(min-width: 1024px)");
  const [draft, setDraft] = useState(() => blank(initial.slot === "all" ? "Bracelet" : initial.slot));
  /** 選著哪一件 (id, 剛進來時是網址的短碼); null = 桌機是清單第一件、手機沒打開 */
  const [sel, setSel] = useState<string | null>(initial.piece);
  const [hold, setHold] = useState<string | null>(null);
  const [slot, setSlot] = useState(initial.slot);
  const [pick, setPick] = useState<ReadonlySet<number>>(new Set(initial.tags));
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(initial.tags.length > 0);
  const saved = mine.items.find((x) => x.id === sel || shortId(x.id) === sel);
  useUrlState({
    piece: !shown ? null : mine.status !== "ready" ? initial.piece : saved ? shortId(saved.id) : null,
    slot: shown && slot !== "all" ? slot : null,
    tags: shown && pick.size ? [...pick].join("_") : null,
  });
  const note = useRef<string | number | undefined>(undefined);
  useEffect(() => () => void toast.dismiss(note.current), []);
  const maps = useMemo(() => data && { tag: new Map(data.tags.map((t) => [t.id, t])), skill: new Map(data.skills.map((s) => [s.id, s])) }, [data]);
  const texts = useMemo(() => new Map(data ? mine.items.map((x) => [x.id, itemText(x, data)]) : []), [data, mine.items]);

  if (mine.status === "error")
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        裝備讀取失敗
        <button type="button" className="underline underline-offset-2 hover:text-foreground pointer-coarse:min-h-11" onClick={mine.reload}>重試</button>
      </p>
    );
  if (mine.status !== "ready" || !data || !maps) return <ItemPageSkeleton />;

  const found = mine.items.filter((x) => matchText(texts.get(x.id) ?? "", query));
  const inSlot = found.filter((x) => slot === "all" || x.slot === slot);
  const list = mine.items.filter((x) => x.id === hold || (inSlot.includes(x) && matchTags(x.tags, pick, data.tags)));
  // 只列手上有的主題 (選著的也留, 才取消得掉)
  const active = sel === draft.id ? draft : wide ? (list.find((x) => x === saved) ?? list[0] ?? draft) : saved;
  const onDraft = active === draft;
  const used = new Set([...mine.items.flatMap((x) => x.tags), ...pick]);

  const edit = (x: GearItem) => {
    if (x.id !== draft.id) {
      setSel(x.id);
      setHold(x.id);
      return mine.change({ [x.id]: x });
    }
    if (itemEmpty(x)) return setDraft(x);
    mine.change({ [x.id]: { ...x, at: new Date().toISOString() } });
    setSel(x.id);
    setHold(x.id);
    setDraft(blank(x.slot));
  };
  const add = () => {
    const next = slot === "all" || draft.slot === slot ? draft : withSlot(draft, slot, data.stats);
    setDraft(next);
    setSel(next.id);
  };
  const remove = () => {
    if (!active || onDraft) return;
    const old = active;
    const i = list.indexOf(old);
    mine.change({ [old.id]: null });
    setSel(wide ? ((list[i + 1] ?? list[i - 1])?.id ?? null) : null);
    toast.dismiss(note.current);
    note.current = toast(`刪除 ${GEAR_SLOT_ZH[old.slot]}`, { duration: 8000, action: { label: "復原", onClick: () => { mine.change({ [old.id]: old }); setSel(old.id); setHold(old.id); } } });
  };

  const form = active && <ItemForm key={active.id} item={active} data={data} onEdit={edit} onRemove={onDraft ? undefined : remove} />;
  return (
    <div className="lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-4 xl:grid-cols-[20rem_minmax(0,1fr)]" data-item-page>
      <section aria-label="裝備" className="flex flex-col gap-2 rounded-xl border bg-card p-2 lg:sticky lg:top-[4.5rem] lg:max-h-[calc(100dvh-5.5rem)]">
        <Button variant="outline" aria-pressed={wide && onDraft} className={cn("h-9 w-full shrink-0 pointer-coarse:min-h-11", wide && onDraft && "bg-(--ax-fill-3)")} onClick={add} data-item-new>
          <Plus className="mr-1 size-4" />新增
        </Button>
        {mine.items.length > 0 && (
          <div className="shrink-0 space-y-2" data-item-filter>
            <div role="group" aria-label="部位" className={cn(segTrack, "w-full")}>
              {(["all", ...GEAR_SLOTS] as const).map((k) => (
                <button key={k} type="button" aria-pressed={slot === k} onClick={() => { setHold(null); setSlot(k); }} data-item-slot={k} className={cn(segItem(slot === k), "px-1")}>
                  {k === "all" ? "全部" : GEAR_SLOT_ZH[k]}
                  <span className="text-[10px] tabular-nums opacity-60">{k === "all" ? found.length : found.filter((x) => x.slot === k).length}</span>
                </button>
              ))}
              <Glide className={segGlide} />
            </div>
            <div className="flex items-center gap-2">
              <SearchBox value={query} onChange={(q) => { setHold(null); setQuery(q); }} placeholder="搜尋主題或詞條" className="min-w-0 flex-1" />
              <button type="button" aria-expanded={open} aria-pressed={pick.size > 0} onClick={() => setOpen((o) => !o)} data-item-more className={cn(chip(pick.size > 0), "shrink-0")}>
                <ListFilter className="size-3.5" />主題{pick.size > 0 && <span className="text-[10px] tabular-nums">{pick.size}</span>}
              </button>
            </div>
            <Collapse open={open} className="-mt-2">
              <div className="mt-2 space-y-2 max-sm:px-2">
                <GearTagRows narrow tags={data.tags.filter((t) => used.has(t.id))} pick={pick} counts={tagCounts(inSlot.map((x) => x.tags), pick, data.tags)} unit="件"
                  onFlip={(id) => { setHold(null); setPick((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; }); }} />
              </div>
            </Collapse>
          </div>
        )}
        {list.length > 0 ? (
          <ul className="scroll-fade grid min-h-0 content-start gap-0.5 sm:max-lg:grid-cols-2 lg:overflow-y-auto">
            {list.map((x) => {
              const on = x.id === active?.id;
              return (
                <li key={x.id} ref={on && wide ? intoView : undefined}>
                  <ItemCard item={x} tagById={maps.tag} skillById={maps.skill} on={on} onPick={() => setSel(x.id)} />
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">{mine.items.length ? "無符合的裝備" : "尚無裝備"}</p>
        )}
      </section>
      {wide ? (
        <section aria-label="填寫" className="rounded-xl border bg-card p-4">{form}</section>
      ) : (
        form && <AxisDialog open onOpenChange={(o) => !o && setSel(null)} title="裝備" quietFocus className="sm:max-w-2xl">{form}</AxisDialog>
      )}
    </div>
  );
}
