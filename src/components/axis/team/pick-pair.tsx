"use client";

// 排軸頁: 挑拍組 (點了空的拍組格 / 一對的設定裡「換一對」)
//   2026-12-12 使用者:「那個挑隊伍的UI也不太合理 看看這個 pomadb.com/tower … 至少UI簡潔 一層一層的順序合理」→ 一層一層:
//   1. 最上面 = 這一隊的三格, 現在要填 (或要換) 的那一格是黑框; 點別格 = 改填那一格; 格子右上角的 × = 拿掉那一對
//   2. 篩選: 屬性 (預設 = 這一關的弱點) / 體系 / 名字 / 只看我有的
//   3. 卡片: 左下角 = 我收藏裡的寶數 (跟 /pairs 卡牆同一顆六角); 已經在隊伍裡的卡右上角寫第幾格, 再點一次 = 拿掉
//   點卡 = 放進黑框那一格 (那一格彈一下), 黑框自動跳到下一個空格; 加滿三對 / 換完那一對就關掉
//   排序: 我有的在前 (寶數高的先), 其餘新的在前 —— 排軸大多是拿自己的拍組在排
//   開始打名字 = 屬性回到「全部」(找的是特定那一對); 卡片那一塊有最低高度, 篩到剩幾張時 modal 不會一直縮放
//   取代原本的 PairSearchPanel (隊伍庫那一塊): 那一塊是「一次勾好幾組」的設計, 沒有「三格各自是誰」這一層, 換一對時看不出換的是哪一格
//   2026-12-12 (lamb) 照 pomadb 的「先選屬性 → 再看那一層的紀錄」再收一次:
//   - 屬性那一排每一顆底下寫「這個屬性有幾對」(照目前的體系 / 只看我有的算), 一眼看得出往哪一層找; 選中的那一顆是墨色
//   - 卡片分兩段: 我有的 (寶數高的先) / 其他 —— 段頭一行小字 + 細線, 跟 pomadb 的表頭一樣只是分層, 不是說明
import { useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";

import { Sk } from "@/components/skeletons";
import { cardImageUrl, SyncPairCard } from "@/components/sync-pair-card";
import { ALL_TYPES, ROLE_LABELS, roleAssetToRole, TYPE_LABELS, typeIconUrl } from "@/data/sync-pairs";
import type { AxisPair } from "@/lib/axis/doc";
import { pairHaystack } from "@/lib/pairs/filter";
import { pairComparator, pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";
import type { SyncPairRole, SyncPairType } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";
import { AxisDialog } from "../dialog";
import { chip } from "../ui";
import { useFullCatalog, useMyGrades } from "./data";

/** 一隊最多幾對 */
const MAX = 3;
/** 體系 → 遊戲的圖 (攻擊用物理那張) */
const ROLE_ICON: Record<SyncPairRole, string> = {
  strike: "ROLE_001P", tech: "ROLE_004", support: "ROLE_002", field: "ROLE_016", sprint: "ROLE_008", multi: "ROLE_032",
};
const ROLES = Object.keys(ROLE_ICON) as SyncPairRole[];
const byNewest = pairComparator("release-desc");

export function PickPairDialog({
  slot, onClose, team, weakType, onPick, onRemove,
}: {
  /** "add" = 加拍組 (填第一個空格); 0..2 = 換掉那一對; null = 關著 */
  slot: "add" | number | null;
  onClose: () => void;
  team: AxisPair[];
  weakType: SyncPairType | null | undefined;
  onPick: (k: number, id: string) => void;
  onRemove: (k: number) => void;
}) {
  const open = slot != null;
  return (
    <AxisDialog open={open} onOpenChange={(o) => !o && onClose()} title={slot === "add" ? "挑拍組" : "換一對"} className="sm:max-w-3xl">
      {/* 每次打開重新來 (框在哪一格 / 篩選 都回到預設) */}
      {open && <Picker key={String(slot)} slot={slot} onClose={onClose} team={team} weakType={weakType} onPick={onPick} onRemove={onRemove} />}
    </AxisDialog>
  );
}

function Picker({
  slot, onClose, team, weakType, onPick, onRemove,
}: {
  slot: "add" | number;
  onClose: () => void;
  team: AxisPair[];
  weakType: SyncPairType | null | undefined;
  onPick: (k: number, id: string) => void;
  onRemove: (k: number) => void;
}) {
  const catalog = useFullCatalog();
  const grades = useMyGrades();
  const byId = useMemo(() => new Map(catalog.map((c) => [c.pairId, c])), [catalog]);
  const [active, setActive] = useState(() => Math.min(slot === "add" ? team.length : slot, MAX - 1));
  const [query, setQuery] = useState("");
  const [type, setType] = useState<SyncPairType | "all">(weakType ?? "all");
  const [role, setRole] = useState<SyncPairRole | null>(null);
  const [mine, setMine] = useState(false);
  const [popped, setPopped] = useState<number | null>(null);
  const closing = useRef(false);
  const slotOf = useMemo(() => new Map(team.map((p, k) => [p.id, k])), [team]);
  // 黑框只能在「已經有人的格子」或「第一個空格」(遊戲裡隊伍是從左邊排起)
  const target = Math.min(active, team.length);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const g = (c: ClientPairRecord) => grades?.get(c.pairId) ?? 0;
    return catalog
      .filter((c) => type === "all" || c.type === type)
      .filter((c) => !role || roleAssetToRole(c.roleAsset) === role)
      .filter((c) => !mine || g(c) > 0)
      .filter((c) => !q || pairHaystack(c).includes(q))
      .sort((a, b) => g(b) - g(a) || byNewest(a, b));
  }, [catalog, grades, query, type, role, mine]);

  // 每個屬性有幾對 (照目前的體系 / 只看我有的 / 名字算, 不看屬性本身)
  const perType = useMemo(() => {
    const q = query.trim().toLowerCase();
    const m = new Map<SyncPairType | "all", number>();
    for (const c of catalog) {
      if (role && roleAssetToRole(c.roleAsset) !== role) continue;
      if (mine && !((grades?.get(c.pairId) ?? 0) > 0)) continue;
      if (q && !pairHaystack(c).includes(q)) continue;
      m.set(c.type as SyncPairType, (m.get(c.type as SyncPairType) ?? 0) + 1);
      m.set("all", (m.get("all") ?? 0) + 1);
    }
    return m;
  }, [catalog, grades, query, role, mine]);
  const ownedCount = grades ? results.filter((c) => (grades.get(c.pairId) ?? 0) > 0).length : 0;
  // 卡片分兩段 (我有的 / 其他); 全部都有或全部都沒有 = 一段, 不畫段頭
  const groups: { label: string | null; list: ClientPairRecord[] }[] =
    ownedCount > 0 && ownedCount < results.length
      ? [
          { label: "我有的", list: results.slice(0, ownedCount) },
          { label: "其他", list: results.slice(ownedCount) },
        ]
      : [{ label: null, list: results }];

  function pick(id: string) {
    if (closing.current) return;
    const at = slotOf.get(id);
    if (at != null) {
      // 已經在隊伍裡: 再點一次 = 拿掉
      onRemove(at);
      setActive(Math.min(at, team.length - 1));
      return;
    }
    const k = target;
    onPick(k, id);
    setPopped(k);
    const filled = k >= team.length ? team.length + 1 : team.length;
    // 換一對 = 換完就關; 加拍組 = 填滿三格才關 (留一下下讓那一格彈完)
    if (slot !== "add" || filled >= MAX) {
      closing.current = true;
      setTimeout(onClose, 240);
      return;
    }
    setActive(filled);
  }

  return (
    <div className="space-y-3 pt-1">
      {/* 1. 這一隊的三格 */}
      <ol className="grid grid-cols-3 gap-2.5 sm:gap-4" aria-label="隊伍">
        {[0, 1, 2].map((k) => {
          const p = team[k];
          const rec = p ? byId.get(p.id) : undefined;
          const on = k === target;
          const reachable = k <= team.length;
          return (
            <li key={k} className="relative min-w-0">
              <button
                type="button"
                disabled={!reachable}
                onClick={() => setActive(k)}
                aria-current={on ? "true" : undefined}
                className={cn(
                  "flex w-full min-w-0 flex-col items-center gap-1.5 rounded-xl p-1.5 text-center transition-[background-color,box-shadow] duration-200 ease-(--ax-ease) sm:flex-row sm:gap-2 sm:text-left",
                  on ? "bg-card shadow-[0_0_0_2px_var(--foreground)]" : "hover:bg-(--ax-fill)",
                  !reachable && "opacity-40",
                )}
              >
                {rec ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={p!.id} src={cardImageUrl(rec)} alt="" draggable={false} className={cn("size-11 shrink-0 rounded-lg object-cover object-top sm:size-12", popped === k && "ax-pop")} />
                ) : (
                  <span className={cn("grid size-11 shrink-0 place-items-center rounded-lg border border-dashed text-xs tabular-nums sm:size-12", on ? "border-foreground/40 text-foreground" : "border-foreground/15 text-(--ax-faint)")}>
                    {k + 1}
                  </span>
                )}
                <span className="w-full min-w-0 flex-1 text-[11px] leading-tight sm:text-xs">
                  {rec ? (
                    <span className="line-clamp-2 font-medium">{pairName(rec)}</span>
                  ) : (
                    <span className={on ? "font-medium text-foreground" : "text-(--ax-faint)"}>{on ? "挑一對" : "空"}</span>
                  )}
                </span>
              </button>
              {p && (
                <button
                  type="button"
                  onClick={() => {
                    onRemove(k);
                    setActive(Math.min(k, team.length - 1));
                  }}
                  title="拿掉這一對"
                  aria-label="拿掉這一對"
                  className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-foreground text-background shadow-sm transition-transform duration-150 hover:scale-110 pointer-coarse:size-7"
                >
                  <X className="size-3" />
                </button>
              )}
            </li>
          );
        })}
      </ol>

      {/* 2. 篩選 */}
      <div className="space-y-2 border-t border-(--ax-line) pt-3">
        <div className="flex items-center gap-2">
          <label className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-(--ax-sub)" />
            <input
              value={query}
              onChange={(e) => {
                // 打名字 = 找特定那一對: 屬性的篩選 (預設是弱點) 一起放掉, 不然「小光」在地面那一頁找不到 —— 要的話再點回去
                if (!query && e.target.value) setType("all");
                setQuery(e.target.value);
              }}
              placeholder="訓練家或寶可夢"
              className="h-9 w-full rounded-lg bg-(--ax-fill-2) pl-8 pr-8 text-sm outline-none transition-shadow duration-150 placeholder:text-(--ax-faint) focus:shadow-[0_0_0_1.5px_var(--foreground)]"
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} aria-label="清掉" className="absolute right-1.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-(--ax-sub) hover:bg-(--ax-fill-3)">
                <X className="size-3.5" />
              </button>
            )}
          </label>
          {grades && grades.size > 0 && (
            <button type="button" className={cn(chip(mine), "h-9 shrink-0 px-3")} aria-pressed={mine} onClick={() => setMine((m) => !m)}>
              只看我有的
            </button>
          )}
        </div>
        {/* 屬性: 一排圖 + 底下這個屬性有幾對 (手機橫捲); 弱點那一顆右上角一個點; 0 對的淡掉 */}
        <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
          <div className="flex w-max gap-0.5 sm:w-auto sm:flex-wrap">
            <button
              type="button"
              onClick={() => setType("all")}
              aria-pressed={type === "all"}
              className={cn("flex h-11 shrink-0 flex-col items-center justify-center rounded-xl px-2.5 text-xs leading-none transition-colors duration-150", type === "all" ? "bg-foreground font-medium text-background" : "text-(--ax-sub) hover:bg-(--ax-fill-2)")}
            >
              全部
              <span className="mt-1 text-[10px] tabular-nums opacity-70">{perType.get("all") ?? 0}</span>
            </button>
            {ALL_TYPES.map((t) => {
              const n = perType.get(t) ?? 0;
              const on = type === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setType(t)}
                  title={`${TYPE_LABELS[t]} · ${n} 對${t === weakType ? " (這一關的弱點)" : ""}`}
                  aria-label={`${TYPE_LABELS[t]} ${n} 對`}
                  aria-pressed={on}
                  className={cn(
                    "group/type relative flex h-11 w-9 shrink-0 flex-col items-center justify-center rounded-xl transition-[background-color,opacity] duration-150",
                    on ? "bg-foreground text-background" : "hover:bg-(--ax-fill-2)",
                    !on && !n && "opacity-35",
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={typeIconUrl(t)} alt="" draggable={false} className={cn("size-5 transition-[filter,opacity] duration-150", !on && "opacity-70 grayscale-[0.6] group-hover/type:opacity-100 group-hover/type:grayscale-0")} />
                  <span className={cn("mt-1 text-[10px] leading-none tabular-nums", on ? "font-medium" : "text-(--ax-sub)")}>{n}</span>
                  {t === weakType && <span className={cn("absolute right-1 top-1 size-1.5 rounded-full", on ? "bg-background" : "bg-foreground")} aria-hidden />}
                </button>
              );
            })}
          </div>
        </div>
        <div className="-mx-4 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
          {ROLES.map((r) => (
            <button key={r} type="button" aria-pressed={role === r} onClick={() => setRole((x) => (x === r ? null : r))} className={cn(chip(role === r), "shrink-0 pl-1.5")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/reference/ui/${ROLE_ICON[r]}.webp`} alt="" className="size-4" draggable={false} />
              {ROLE_LABELS[r]}
            </button>
          ))}
        </div>
      </div>

      {/* 3. 卡片 (最低高度: 篩到剩幾張 / 沒有時 modal 不跟著縮) */}
      <div className="min-h-[45dvh]">
      {catalog.length ? (
        results.length ? (
          <div className="space-y-4">
            {groups.map((grp) => (
              <section key={grp.label ?? "all"} aria-label={grp.label ?? undefined}>
                {grp.label && (
                  <h3 className="mb-2 flex items-center gap-2 text-[11px] text-(--ax-sub)">
                    <span className="font-medium text-foreground/80">{grp.label}</span>
                    <span className="tabular-nums">{grp.list.length}</span>
                    <span className="h-px flex-1 bg-(--ax-line)" />
                  </h3>
                )}
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(4.75rem,1fr))] gap-x-2 gap-y-3 sm:grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))]">
                  {grp.list.map((c) => {
                    const at = slotOf.get(c.pairId);
                    const g = grades?.get(c.pairId) ?? 0;
                    return (
                      <li key={c.pairId} className="min-w-0">
                        <button
                          type="button"
                          onClick={() => pick(c.pairId)}
                          title={at != null ? `${pairName(c)} —— 在第 ${at + 1} 格, 點一下拿掉` : pairName(c)}
                          className="group/card flex w-full flex-col items-center gap-1 rounded-xl text-center outline-none focus-visible:ring-2 focus-visible:ring-foreground/40"
                        >
                          <span className={cn("relative block w-full max-w-24 rounded-xl transition-[transform,box-shadow] duration-200 ease-(--ax-ease) group-hover/card:-translate-y-0.5 group-active/card:scale-[0.96]", at != null && "shadow-[0_0_0_2px_var(--card),0_0_0_4px_var(--foreground)]")}>
                            <SyncPairCard pair={c} size="sm" showName={false} potential={g > 0 ? Math.min(g, 5) : null} superAwakening={g > 5 ? g - 5 : 0} awakenable={c.hasAwakening} className="w-full" />
                            {at != null && (
                              <span className="absolute -right-1.5 -top-1.5 grid size-5 animate-fade-in place-items-center rounded-full bg-foreground text-[11px] font-semibold tabular-nums text-background">{at + 1}</span>
                            )}
                          </span>
                          <span className={cn("line-clamp-2 text-[11px] leading-tight", at != null ? "font-medium" : "text-foreground/80")}>{pairName(c)}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <p className="py-10 text-center text-sm text-(--ax-sub)">
            沒有符合的拍組
            {(type !== "all" || role || mine) && (
              <button type="button" className="ml-2 underline underline-offset-4 hover:text-foreground" onClick={() => { setType("all"); setRole(null); setMine(false); }}>
                清掉篩選
              </button>
            )}
          </p>
        )
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(4.75rem,1fr))] gap-x-2 gap-y-3 sm:grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))]" aria-busy>
          {Array.from({ length: 12 }, (_, i) => (
            <div key={i} className="flex flex-col items-center gap-1">
              <Sk className="aspect-square w-full max-w-24 rounded-xl" delay={i * 80} />
              <Sk className="h-2 w-14" delay={i * 80} />
            </div>
          ))}
        </div>
      )}
      </div>
    </div>
  );
}
