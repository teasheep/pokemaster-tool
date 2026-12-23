"use client";

// 選要套用的拍組: 搜尋 + 三排裝備標籤 (屬性 / 地區 / 身分, 可以多選) + 一鍵加入篩出來的
//   2026-12-23 使用者:「選拍組的地方要做標籤的篩選阿 火阿 主角阿 等等 可以一鍵加入符合標籤的這些拍組」
//   三段 全部 / 這一套 / 未裝備 (還沒套任何一套的) 跟標籤一起作用; 點過的卡留在原地, 換篩選 / 換一套才重新排
//   已經套別套的: 卡片下面寫那一套的名字, 一鍵加入跳過牠, 要換就點那張卡
import { useMemo, useState } from "react";

import { SearchBox } from "@/components/axis/filters";
import { useSkillGear } from "@/components/axis/team/skill-gear";
import { typeOfId } from "@/components/axis/team/team-state";
import { chip, segItem, segTrack } from "@/components/axis/ui";
import { Sk } from "@/components/skeletons";
import { SyncPairCard } from "@/components/sync-pair-card";
import { Button } from "@/components/ui/button";
import { typeIconUrl } from "@/data/sync-pairs";
import { bulkPlan, gearTagsOf, matchTags, TAG_KINDS, tagCounts } from "@/lib/pairs/gear-tags";
import { pairHaystack } from "@/lib/pairs/filter";
import { pairComparator, pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";

type Seg = "all" | "on" | "none";
const SEGS: { key: Seg; label: string }[] = [
  { key: "all", label: "全部" },
  { key: "on", label: "這一套" },
  { key: "none", label: "未裝備" },
];
const NONE: ReadonlySet<string> = new Set();

export function GearPairPicker({ setId, catalog, chosen, otherOf, onToggle, onBulk, inDialog }: {
  setId: string;
  /** 自己持有的拍組 */
  catalog: ClientPairRecord[];
  chosen: ReadonlySet<string>;
  /** 這一隻套在別套 = 那一套的名字 */
  otherOf: (pairId: string) => string | undefined;
  onToggle: (pairId: string) => void;
  onBulk: (kind: "add" | "remove", pairIds: string[]) => void;
  /** 在抽屜裡 = 黏在捲動區頂端; 頁面上 = 站名列下面 */
  inDialog: boolean;
}) {
  const data = useSkillGear();
  const [query, setQuery] = useState("");
  const [pick, setPick] = useState<ReadonlySet<number>>(new Set());
  const [seg, setSeg] = useState<Seg>("all");
  // 剛點過的: 就算已經不符合「這一套 / 未裝備」也留在原地, 不然牆會跳、下一下就點錯張
  const [kept, setKept] = useState(NONE);
  const [forSet, setForSet] = useState(setId);
  if (forSet !== setId) {
    setForSet(setId);
    setKept(NONE);
  }
  // 延遲載圖要以視窗自己捲的那一層為準
  const [scroller, setScroller] = useState<HTMLElement | null>(null);
  const pool = useMemo(() => {
    const q = query.trim().toLowerCase();
    const cmp = pairComparator("release-desc");
    return catalog
      .filter((p) => !q || pairHaystack(p).includes(q))
      .sort(cmp)
      .map((rec) => ({ rec, tags: data ? gearTagsOf(rec, data) : [] }));
  }, [catalog, data, query]);
  const inSeg = (id: string, k: Seg) => k === "all" || (k === "on" ? chosen.has(id) : !chosen.has(id) && otherOf(id) === undefined);
  const here = pool.filter((p) => inSeg(p.rec.pairId, seg) || kept.has(p.rec.pairId));
  const counts = tagCounts(here.map((p) => p.tags), pick, data?.tags ?? []);
  const shown = here.filter((p) => matchTags(p.tags, pick, data?.tags ?? [])).map((p) => p.rec);
  const matched = pool.filter((p) => matchTags(p.tags, pick, data?.tags ?? [])).map((p) => p.rec.pairId);
  const filtering = pick.size > 0 || query.trim() !== "";
  const plan = filtering ? bulkPlan(shown.map((p) => p.pairId), chosen, (id) => otherOf(id) !== undefined) : null;
  const flip = (id: number) => {
    setKept(NONE);
    setPick((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };
  const keep = (ids: readonly string[]) => setKept((k) => new Set([...k, ...ids]));

  return (
    <div ref={(el) => setScroller(el?.closest<HTMLElement>("[data-dialog-scroll]") ?? null)} className="mt-1 space-y-2.5 border-t pt-3" data-gear-picker>
      <SearchBox value={query} onChange={(q) => { setKept(NONE); setQuery(q); }} placeholder="輸入訓練家或寶可夢名稱" className="lg:max-w-sm" />
      {!data ? (
        <Sk className="h-32 rounded-xl" />
      ) : (
        TAG_KINDS.map(({ key, label }) => (
          <div key={key} role="group" aria-label={label}
            className={key === "type" ? "grid grid-cols-9 gap-0.5 sm:flex sm:flex-wrap" : "scroll-fade-x -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0"}>
            {key === "type" ? (
              data.tags.filter((t) => t.kind === key).map((t) => {
                const on = pick.has(t.id), n = counts.get(t.id) ?? 0;
                return (
                  <button key={t.id} type="button" aria-pressed={on} aria-label={`${t.name} ${n} 對`} title={`${t.name} · ${n} 對`} onClick={() => flip(t.id)} data-tag={t.name}
                    className={cn("flex h-11 flex-col items-center justify-center rounded-xl transition-[background-color,opacity] duration-150 sm:w-8 xl:w-9", on ? "bg-foreground text-background" : "hover:bg-(--ax-fill-2)", !on && !n && "opacity-35")}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={typeIconUrl(typeOfId(t.type!)!)} alt="" draggable={false} className="size-5" />
                    <span className={cn("mt-1 text-[10px] leading-none tabular-nums", on ? "font-medium" : "text-(--ax-sub)")}>{n}</span>
                  </button>
                );
              })
            ) : (
              <div className="flex w-max gap-1 sm:w-auto sm:flex-wrap">
                {data.tags.filter((t) => t.kind === key).map((t) => {
                  const on = pick.has(t.id), n = counts.get(t.id) ?? 0;
                  return (
                    <button key={t.id} type="button" aria-pressed={on} onClick={() => flip(t.id)} data-tag={t.name} className={cn(chip(on), "shrink-0 whitespace-nowrap", !on && !n && "opacity-40")}>
                      {t.name}
                      <span className="text-[10px] tabular-nums opacity-60">{n}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ))
      )}
      <div className={cn("sticky z-10 -mx-4 flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1.5 px-4 py-1.5", inDialog ? "top-0 bg-popover" : "top-14 bg-card")} data-gear-bar>
        <div role="radiogroup" aria-label="拍組" className={cn(segTrack, "max-sm:w-full")}>
          {SEGS.map(({ key, label }) => (
            <button key={key} type="button" role="radio" aria-checked={seg === key} data-seg={key} className={cn(segItem(seg === key), "whitespace-nowrap px-3")}
              onClick={() => { setKept(NONE); setSeg(key); }}>
              {label}<span className="text-xs tabular-nums opacity-60">{matched.filter((id) => inSeg(id, key)).length}</span>
            </button>
          ))}
        </div>
        {(pick.size > 0 || query) && (
          <button type="button" onClick={() => { setKept(NONE); setPick(new Set()); setQuery(""); }} className="rounded-md px-1.5 py-1 text-xs text-(--ax-sub) hover:bg-(--ax-fill-2) hover:text-foreground pointer-coarse:min-h-11 pointer-coarse:min-w-11">清除</button>
        )}
        {plan && (
          <Button size="sm" variant={plan.kind === "add" ? "default" : "outline"} className="ml-auto h-8 tabular-nums pointer-coarse:min-h-11" data-gear-bulk={plan.kind}
            onClick={() => { keep(plan.ids); onBulk(plan.kind, plan.ids); }}>
            {plan.kind === "add" ? "全部加入" : "全部移除"} {plan.ids.length}
          </Button>
        )}
      </div>
      <div className="grid grid-cols-4 gap-1 sm:grid-cols-[repeat(auto-fill,minmax(5rem,1fr))]">
        {shown.map((p) => {
          const on = chosen.has(p.pairId);
          const other = on ? undefined : otherOf(p.pairId);
          return (
            <button key={p.pairId} type="button" aria-pressed={on} title={other ? `${pairName(p)}：${other}` : pairName(p)} onClick={() => { keep([p.pairId]); onToggle(p.pairId); }} data-gear-pick={p.pairId} data-other={other}
              className="flex min-w-0 flex-col items-center gap-0.5 rounded-lg p-0.5 transition-colors hover:bg-(--ax-fill-2)">
              <SyncPairCard pair={p} size="sm" showName={false} minimal selected={on} scrollRoot={scroller} />
              {other && <span className="max-w-full truncate rounded bg-(--ax-fill-3) px-1 text-[10px] leading-4">{other}</span>}
              <span className="line-clamp-2 text-center text-[10px] leading-tight">{pairName(p)}</span>
            </button>
          );
        })}
        {!shown.length && <p className="col-span-full py-6 text-center text-xs text-(--ax-sub)">無符合的拍組</p>}
      </div>
    </div>
  );
}
