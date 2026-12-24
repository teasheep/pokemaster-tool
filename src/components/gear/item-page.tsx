"use client";

// 我的資源 · 裝備: 手上的技能裝備, 一筆一件 (2026-12-24 使用者選「一筆一件」; 不計入比較與選人, 只有自己看得到)
//   桌機 = 左邊清單 (篩選 + 卡片) + 右欄直接填; 手機 / 平板 = 清單, 點一件 = 底部抽屜 (右欄同一個元件)
//   改了就存; 新的一件 (draft) 有填東西才寫進資料庫。刪除有「復原」
//   ⚠ 正在填的那一件不管篩選都留在清單上 —— 不然改一下主題牠就從眼前消失
import { useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";

import type { PieceParams } from "@/app/resources/resource-tabs";
import { AxisDialog } from "@/components/axis/dialog";
import { useMedia } from "@/components/axis/face";
import { SearchBox } from "@/components/axis/filters";
import { SkillPieceEditor, useSkillGear } from "@/components/axis/team/skill-gear";
import { segItem, segTrack } from "@/components/axis/ui";
import { ItemPageSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import type { GearSlot } from "@/lib/axis/engine-types";
import { GEAR_ICON, GEAR_SLOT_ZH, GEAR_SLOTS, type SkillGearData } from "@/lib/axis/skill-gear";
import { itemEmpty, itemPiece, itemText, matchText, withPiece, withSlot, type GearItem } from "@/lib/pairs/gear-items";
import { matchTags, tagCounts } from "@/lib/pairs/gear-tags";
import type { MyGearItems } from "@/lib/pairs/use-gear-items";
import { shortId } from "@/lib/url-params";
import { useUrlState } from "@/lib/use-url-state";
import { cn } from "@/lib/utils";
import { RemoveButton } from "./gear-form";
import { GearTagRows } from "./gear-tag-rows";
import { ItemCard } from "./item-card";

const blank = (slot: GearSlot): GearItem => ({ id: crypto.randomUUID(), slot, tags: [], stats: {}, skills: [], at: "" });

export function ItemPage({ mine, shown, initial }: { mine: MyGearItems; /** 現在在這一個分頁 */ shown: boolean; initial: PieceParams }) {
  const data = useSkillGear();
  const wide = useMedia("(min-width: 1024px)");
  const [draft, setDraft] = useState(() => blank(initial.slot === "all" ? "Bracelet" : initial.slot));
  /** 選著哪一件 (id, 剛進來時是網址的短碼); null = 桌機右欄是空的一件、手機沒打開 */
  const [sel, setSel] = useState<string | null>(initial.piece);
  const [slot, setSlot] = useState(initial.slot);
  const [pick, setPick] = useState<ReadonlySet<number>>(new Set(initial.tags));
  const [query, setQuery] = useState("");
  const saved = mine.items.find((x) => x.id === sel || shortId(x.id) === sel);
  const active = saved ?? (wide || sel === draft.id ? draft : undefined);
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
  const list = mine.items.filter((x) => x.id === saved?.id || (inSlot.includes(x) && matchTags(x.tags, pick, data.tags)));
  // 只列手上有的主題 (選著的也留, 才取消得掉)
  const used = new Set([...mine.items.flatMap((x) => x.tags), ...pick]);

  const edit = (x: GearItem) => {
    if (x.id !== draft.id) return mine.change({ [x.id]: x });
    if (itemEmpty(x)) return setDraft(x);
    mine.change({ [x.id]: { ...x, at: new Date().toISOString() } });
    setSel(x.id);
    setDraft(blank(x.slot));
  };
  const add = () => {
    const next = slot === "all" || draft.slot === slot ? draft : withSlot(draft, slot, data.stats);
    setDraft(next);
    setSel(next.id);
  };
  const remove = () => {
    if (!saved) return;
    const old = saved;
    mine.change({ [old.id]: null });
    setSel(null);
    toast.dismiss(note.current);
    note.current = toast(`刪除 ${GEAR_SLOT_ZH[old.slot]}`, { duration: 8000, action: { label: "復原", onClick: () => { mine.change({ [old.id]: old }); setSel(old.id); } } });
  };

  const form = active && <ItemForm key={active.id} item={active} data={data} onEdit={edit} onRemove={saved ? remove : undefined} />;
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]" data-item-page>
      <section aria-label="裝備" className="space-y-3 rounded-xl border bg-card p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="部位" className={cn(segTrack, "w-full sm:w-80")}>
            {(["all", ...GEAR_SLOTS] as const).map((k) => (
              <button key={k} type="button" aria-pressed={slot === k} onClick={() => setSlot(k)} data-item-slot={k} className={segItem(slot === k)}>
                {k === "all" ? "全部" : GEAR_SLOT_ZH[k]}
                <span className="text-[10px] tabular-nums opacity-60">{k === "all" ? found.length : found.filter((x) => x.slot === k).length}</span>
              </button>
            ))}
          </div>
          <SearchBox value={query} onChange={setQuery} placeholder="搜尋主題或詞條" className="min-w-0 flex-1 sm:max-w-xs" />
          <Button variant="outline" className="ml-auto h-9 shrink-0 pointer-coarse:min-h-11" onClick={add} data-item-new><Plus className="mr-1 size-4" />新增</Button>
        </div>
        <GearTagRows tags={data.tags.filter((t) => used.has(t.id))} pick={pick} counts={tagCounts(inSlot.map((x) => x.tags), pick, data.tags)} unit="件"
          onFlip={(id) => setPick((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; })} />
        {list.length > 0 ? (
          <div className="grid items-start gap-2 sm:grid-cols-[repeat(auto-fill,minmax(17rem,1fr))]">
            {list.map((x) => <ItemCard key={x.id} item={x} tagById={maps.tag} skillById={maps.skill} on={x.id === saved?.id} onPick={() => setSel(x.id)} />)}
          </div>
        ) : (
          <p className="py-10 text-center text-sm text-muted-foreground">{mine.items.length ? "無符合的裝備" : "尚無裝備"}</p>
        )}
      </section>
      {wide ? (
        <section aria-label="填寫" className="scroll-fade sticky top-[4.5rem] max-h-[calc(100dvh-5.5rem)] overflow-y-auto rounded-xl border bg-card p-4">{form}</section>
      ) : (
        form && <AxisDialog open onOpenChange={(o) => !o && setSel(null)} title="裝備" quietFocus>{form}</AxisDialog>
      )}
    </div>
  );
}

function ItemForm({ item, data, onEdit, onRemove }: { item: GearItem; data: SkillGearData; onEdit: (x: GearItem) => void; onRemove?: () => void }) {
  return (
    <div className="space-y-3" data-item-form={item.id}>
      <div role="group" aria-label="部位" className={segTrack}>
        {GEAR_SLOTS.map((k) => (
          <button key={k} type="button" aria-pressed={item.slot === k} onClick={() => item.slot !== k && onEdit(withSlot(item, k, data.stats))} data-form-slot={k} className={cn(segItem(item.slot === k), "min-h-11")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={GEAR_ICON[k]} alt="" draggable={false} className="size-7" />{GEAR_SLOT_ZH[k]}
          </button>
        ))}
      </div>
      <SkillPieceEditor slot={item.slot} piece={itemPiece(item)} data={data} pairs={[]} editable real onChange={(p) => onEdit(withPiece(item, p))} />
      {onRemove && <div className="flex justify-end"><RemoveButton onRemove={onRemove} /></div>}
    </div>
  );
}
