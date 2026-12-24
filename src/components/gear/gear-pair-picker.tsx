"use client";

// 選要套用的拍組: 搜尋 + 三排裝備標籤 (屬性 / 地區 / 身分, 可以多選) + 一鍵加入篩出來的
//   2026-12-23 使用者:「選拍組的地方要做標籤的篩選阿 火阿 主角阿 等等 可以一鍵加入符合標籤的這些拍組」
//   這一套的排最前面; 點過的卡留在原地, 換篩選 / 換一套才重新排。沒有「全部 / 這一套 / 未裝備」那一排 (12/24 使用者:「這一塊好像用不到」)
//   已經套別套的: 卡片下面寫那一套的名字, 一鍵加入跳過牠, 要換就點那張卡
import { useMemo, useState } from "react";

import { SearchBox } from "@/components/axis/filters";
import { useSkillGear } from "@/components/axis/team/skill-gear";
import { typeOfId } from "@/components/axis/team/team-state";
import { chip } from "@/components/axis/ui";
import { Sk } from "@/components/skeletons";
import { SyncPairCard } from "@/components/sync-pair-card";
import { Button } from "@/components/ui/button";
import { typeIconUrl } from "@/data/sync-pairs";
import { bulkPlan, gearTagsOf, matchTags, TAG_KINDS, tagCounts } from "@/lib/pairs/gear-tags";
import { pairHaystack } from "@/lib/pairs/filter";
import { pairComparator, pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";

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
  // 排最前面的 = 打開這一套 / 換篩選那一刻選著的; 點的當下不重排, 不然牆會跳、下一下就點錯張
  const [first, setFirst] = useState(chosen);
  const [forSet, setForSet] = useState(setId);
  if (forSet !== setId) {
    setForSet(setId);
    setFirst(chosen);
  }
  // 延遲載圖要以視窗自己捲的那一層為準
  const [scroller, setScroller] = useState<HTMLElement | null>(null);
  const pool = useMemo(() => {
    const q = query.trim().toLowerCase();
    const cmp = pairComparator("release-desc");
    return catalog
      .filter((p) => !q || pairHaystack(p).includes(q))
      .sort((a, b) => Number(first.has(b.pairId)) - Number(first.has(a.pairId)) || cmp(a, b))
      .map((rec) => ({ rec, tags: data ? gearTagsOf(rec, data) : [] }));
  }, [catalog, data, query, first]);
  const counts = tagCounts(pool.map((p) => p.tags), pick, data?.tags ?? []);
  const shown = pool.filter((p) => matchTags(p.tags, pick, data?.tags ?? [])).map((p) => p.rec);
  const filtering = pick.size > 0 || query.trim() !== "";
  const plan = filtering ? bulkPlan(shown.map((p) => p.pairId), chosen, (id) => otherOf(id) !== undefined) : null;
  const flip = (id: number) => {
    setFirst(chosen);
    setPick((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  return (
    <div ref={(el) => setScroller(el?.closest<HTMLElement>("[data-dialog-scroll]") ?? null)} className="mt-1 space-y-2.5 border-t pt-3" data-gear-picker>
      <SearchBox value={query} onChange={(q) => { setFirst(chosen); setQuery(q); }} placeholder="輸入訓練家或寶可夢名稱" className="lg:max-w-sm" />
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
      {filtering && <div className={cn("sticky z-10 -mx-4 flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1.5 px-4 py-1.5", inDialog ? "top-0 bg-popover" : "top-14 bg-card")} data-gear-bar>
        <button type="button" onClick={() => { setFirst(chosen); setPick(new Set()); setQuery(""); }} className="-ml-1.5 rounded-md px-1.5 py-1 text-xs text-(--ax-sub) hover:bg-(--ax-fill-2) hover:text-foreground pointer-coarse:min-h-11 pointer-coarse:min-w-11">清除</button>
        {plan && (
          <Button size="sm" variant={plan.kind === "add" ? "default" : "outline"} className="ml-auto h-8 tabular-nums pointer-coarse:min-h-11" data-gear-bulk={plan.kind}
            onClick={() => onBulk(plan.kind, plan.ids)}>
            {plan.kind === "add" ? "全部加入" : "全部移除"} {plan.ids.length}
          </Button>
        )}
      </div>}
      <div className="grid grid-cols-4 gap-1 sm:grid-cols-[repeat(auto-fill,minmax(5rem,1fr))]">
        {shown.map((p) => {
          const on = chosen.has(p.pairId);
          const other = on ? undefined : otherOf(p.pairId);
          return (
            <button key={p.pairId} type="button" aria-pressed={on} title={other ? `${pairName(p)}：${other}` : pairName(p)} onClick={() => onToggle(p.pairId)} data-gear-pick={p.pairId} data-other={other}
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
