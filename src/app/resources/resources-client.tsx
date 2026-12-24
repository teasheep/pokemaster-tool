"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { Glide } from "@/components/motion";
import { CANDY_GROUPS, CandyBar, useMyCandies } from "@/components/gym/candy";
import { TYPE_FOCUS_KINDS, TypeFocusBlock, useMyTypeFocus } from "@/components/gym/type-focus";
import { GearPage } from "@/components/gear/gear-page";
import { ItemPage } from "@/components/gear/item-page";
import { CandyBarSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import { CANDY_WIDE_GROUP } from "@/lib/gym/candy-grid";
import { useMyGear } from "@/lib/pairs/use-gear";
import { useMyGearItems } from "@/lib/pairs/use-gear-items";
import { useUrlState } from "@/lib/use-url-state";
import { cn } from "@/lib/utils";
import { PIECES_IN_TABS, type ResourceParams, type ResourceTab } from "./resource-tabs";

const TABS: { key: ResourceTab; label: string }[] = [
  { key: "items", label: "道具" },
  { key: "gear", label: "裝備套裝" },
  { key: "pieces", label: "裝備" },
  { key: "types", label: "屬性" },
];

/**
 * 我的資源 — 四個分頁, 「裝備」的入口先隱藏 (PIECES_IN_TABS) (2026-12-23 使用者:「把我的背包改成我的資源 然後道具一頁 裝備一頁 屬性一頁
 * 這樣子 layout 也改成跟其他頁一樣寬版的」):
 *   道具 = 有幾個 (member_candies) / 裝備套裝 = 四個數字, 給比較與選人看的 (0098) /
 *   裝備 = 手上的一件一件 (0099, 只有自己看得到; 12/24 使用者:「不會計入比較、選人」) / 屬性 = 想投入・已投入較多 (0056)
 * 裝備套裝與裝備跟帳號走, 沒加入道館也能填。分頁名就是標題, 裡面不再寫一次。
 */
export function ResourcesClient({ gymId, memberId, initialTab, initialSet, initialPair, initialPieces }: {
  /** 沒加入道館 = null: 道具與屬性是「這一館的這個人」的, 沒有地方可以記 */
  gymId: string | null;
  memberId: string | null;
} & ResourceParams) {
  const res = useMyCandies(gymId, memberId);
  const focus = useMyTypeFocus(gymId, memberId);
  const gear = useMyGear(true);
  const pieces = useMyGearItems();
  const [picked, setPicked] = useState<ResourceTab>(initialTab);
  // 資料庫還沒有那張表 (0098 / 0099 沒套) = 沒有那個分頁; 「裝備」的入口先隱藏, 從網址進來的才有
  const tabs = TABS.filter((t) => (t.key !== "gear" || gear.status !== "off") && (t.key !== "pieces" || (pieces.status !== "off" && (PIECES_IN_TABS || initialTab === "pieces"))));
  const tab = tabs.some((t) => t.key === picked) ? picked : "items";
  // 裝備開過就留著 (切走再回來, 填到一半的還在)
  const [moved, setMoved] = useState(false);
  const [seen, setSeen] = useState<ReadonlySet<ResourceTab>>(new Set([initialTab]));
  useUrlState({ tab: tab === "items" ? null : tab });
  // 抓取一律在 effect: 寫在 render 階段的話第一次 render 必定沒資料。
  useEffect(() => {
    void res.load();
    void focus.load();
    // deps 只認 memberId — 兩個 hook 的 load 每次 render 都是新函式, 放進 deps 會無限重抓。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memberId]);
  const counts = res.counts;
  // 點過分頁才演 (第一次打開頁面不演); 收著的那一頁打開時 display 一變就會重播
  const page = moved ? "t-page" : undefined;

  return (
    <div className="space-y-4">
      {/* 與 /pairs 的子分頁同一個長相 */}
      <nav className="flex gap-1 border-b" aria-label="我的資源">
        {tabs.map(({ key, label }) => (
          <button key={key} type="button" aria-current={tab === key ? "page" : undefined} data-tab={key}
            onClick={() => { setPicked(key); setMoved(true); setSeen((s) => new Set(s).add(key)); }}
            className={cn(
              "inline-flex min-h-11 flex-1 items-center justify-center border-b-2 px-2 text-sm transition-colors sm:min-h-0 sm:flex-none sm:px-4 sm:py-2 pointer-coarse:min-h-11",
              tab === key ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
            )}>
            {label}
          </button>
        ))}
        <Glide kind="line" className="bg-primary" />
      </nav>

      {(tab === "items" || tab === "types") && !memberId ? (
        <div className="rounded-xl border border-dashed bg-card/50 p-10 text-center">
          <p className="text-sm text-muted-foreground">加入道館後即可登記道具與屬性</p>
          <Button asChild className="mt-4">
            <Link href="/gyms">前往道館</Link>
          </Button>
        </div>
      ) : tab === "items" ? (
        // 分組顯示 —— 19 種擠成一排看不出哪些是同一類。寬螢幕 = 七欄對齊, 突破界限與其他同一排
        <section className={cn("rounded-xl border bg-card p-3 sm:p-4", page)}>
          {counts ? (
            <div className="grid gap-x-2 gap-y-3 xl:grid-cols-7">
              {CANDY_GROUPS.map((g, i) => (
                <div key={g.key} className={cn("min-w-0 space-y-1.5", CANDY_WIDE_GROUP[i])}>
                  <div className="text-xs font-medium text-muted-foreground">{g.label}</div>
                  <CandyBar counts={counts} onChange={res.change} editable types={g.types} wide />
                </div>
              ))}
            </div>
          ) : (
            <CandyBarSkeleton wide />
          )}
        </section>
      ) : tab === "types" ? (
        <div className={cn("grid gap-3 sm:gap-4 lg:grid-cols-2", page)}>
          {TYPE_FOCUS_KINDS.map((kind) => (
            <section key={kind} className="rounded-xl border bg-card p-3 sm:p-4">
              <TypeFocusBlock kind={kind} selected={focus.focus?.[kind] ?? null} onToggle={focus.toggle} half />
            </section>
          ))}
        </div>
      ) : null}

      {seen.has("gear") && gear.status !== "off" && (
        <div hidden={tab !== "gear"} className={page}>
          <GearPage gear={gear} shown={tab === "gear"} initialSet={initialSet} initialPair={initialPair} />
        </div>
      )}
      {seen.has("pieces") && pieces.status !== "off" && (
        <div hidden={tab !== "pieces"} className={page}>
          <ItemPage mine={pieces} shown={tab === "pieces"} initial={initialPieces} />
        </div>
      )}
    </div>
  );
}
