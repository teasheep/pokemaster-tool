"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { CANDY_GROUPS, CandyBar, useMyCandies } from "@/components/gym/candy";
import { TYPE_FOCUS_KINDS, TypeFocusBlock, useMyTypeFocus } from "@/components/gym/type-focus";
import { GearPage } from "@/components/gear/gear-page";
import { CandyBarSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import { CANDY_WIDE_GROUP } from "@/lib/gym/candy-grid";
import { useMyGear } from "@/lib/pairs/use-gear";
import { useUrlState } from "@/lib/use-url-state";
import { cn } from "@/lib/utils";
import type { ResourceTab } from "./resource-tabs";

const TABS: { key: ResourceTab; label: string }[] = [
  { key: "items", label: "道具" },
  { key: "gear", label: "裝備" },
  { key: "types", label: "屬性" },
];

/**
 * 我的資源 — 三個分頁 (2026-12-23 使用者:「把我的背包改成我的資源 然後道具一頁 裝備一頁 屬性一頁
 * 這樣子 layout 也改成跟其他頁一樣寬版的」):
 *   道具 = 有幾個 (member_candies) / 裝備 = 跟帳號走 (0098, 沒加入道館也能填) / 屬性 = 想投入・已投入較多 (0056)
 * 分頁名就是標題, 裡面不再寫一次。
 */
export function ResourcesClient({ gymId, memberId, initialTab, initialSet, initialPair }: {
  /** 沒加入道館 = null: 道具與屬性是「這一館的這個人」的, 沒有地方可以記 */
  gymId: string | null;
  memberId: string | null;
  initialTab: ResourceTab;
  /** ?set= 選著哪一套裝備 */
  initialSet: string | null;
  /** ?new= 從拍組側板過來開新的一套 */
  initialPair: string | null;
}) {
  const res = useMyCandies(gymId, memberId);
  const focus = useMyTypeFocus(gymId, memberId);
  const gear = useMyGear(true);
  const [picked, setPicked] = useState<ResourceTab>(initialTab);
  // 資料庫還沒有裝備 (0098 沒套) = 沒有這個分頁
  const tabs = TABS.filter((t) => t.key !== "gear" || gear.status !== "off");
  const tab = tabs.some((t) => t.key === picked) ? picked : "items";
  // 裝備開過就留著 (切走再回來, 填到一半的還在)
  const [gearSeen, setGearSeen] = useState(initialTab === "gear");
  useUrlState({ tab: tab === "items" ? null : tab });
  // 抓取一律在 effect: 寫在 render 階段的話第一次 render 必定沒資料。
  useEffect(() => {
    void res.load();
    void focus.load();
    // deps 只認 memberId — 兩個 hook 的 load 每次 render 都是新函式, 放進 deps 會無限重抓。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memberId]);
  const counts = res.counts;

  return (
    <div className="space-y-4">
      {/* 與 /pairs 的子分頁同一個長相 */}
      <nav className="flex gap-1 border-b" aria-label="我的資源">
        {tabs.map(({ key, label }) => (
          <button key={key} type="button" aria-current={tab === key ? "page" : undefined} data-tab={key}
            onClick={() => { setPicked(key); if (key === "gear") setGearSeen(true); }}
            className={cn(
              "inline-flex min-h-11 flex-1 items-center justify-center border-b-2 px-2 text-sm transition-colors sm:min-h-0 sm:flex-none sm:px-4 sm:py-2 pointer-coarse:min-h-11",
              tab === key ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
            )}>
            {label}
          </button>
        ))}
      </nav>

      {tab !== "gear" && !memberId ? (
        <div className="rounded-xl border border-dashed bg-card/50 p-10 text-center">
          <p className="text-sm text-muted-foreground">加入道館後才會有資源可以記。</p>
          <Button asChild className="mt-4">
            <Link href="/gyms">去道館</Link>
          </Button>
        </div>
      ) : tab === "items" ? (
        // 分組顯示 —— 19 種擠成一排看不出哪些是同一類。寬螢幕 = 七欄對齊, 突破界限與其他同一排
        <section className="rounded-xl border bg-card p-3 sm:p-4">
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
        <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
          {TYPE_FOCUS_KINDS.map((kind) => (
            <section key={kind} className="rounded-xl border bg-card p-3 sm:p-4">
              <TypeFocusBlock kind={kind} selected={focus.focus?.[kind] ?? null} onToggle={focus.toggle} half />
            </section>
          ))}
        </div>
      ) : null}

      {gearSeen && gear.status !== "off" && (
        <div hidden={tab !== "gear"}>
          <GearPage gear={gear} shown={tab === "gear"} initialSet={initialSet} initialPair={initialPair} />
        </div>
      )}
    </div>
  );
}
