// 拍組頁的篩選 / 排序 ↔ 網址 (2026-12-23: 重新整理要留在同一個畫面)。
// **不可以標 "use client"** —— page.tsx (server) 要呼叫 parsePairFilters。
// 不認得的值一律丟掉: 留著的話會篩到一張都沒有, 而畫面上沒有那顆 chip 可以關。
import { GENDER_TAGS, TAG_ORDER, THEME_ORDER } from "@/data/pair-facets";
import { ALL_TYPES, REGION_LABELS, ROLE_LABELS } from "@/data/sync-pairs";
import type { PairFilters } from "@/lib/pairs/filter";
import { PAIR_SORT_ORDER, SERIES_LABELS, type PairSortKey } from "@/lib/pairs/name";

type Raw = Record<string, string | string[] | undefined>;
type ListKey = "types" | "roles" | "series" | "regions" | "weaks" | "moves" | "themes" | "tags";

const LISTS: { key: ListKey; param: string; allowed: readonly string[] }[] = [
  { key: "types", param: "type", allowed: ALL_TYPES },
  { key: "roles", param: "role", allowed: Object.keys(ROLE_LABELS) },
  { key: "series", param: "series", allowed: Object.keys(SERIES_LABELS) },
  { key: "regions", param: "region", allowed: Object.keys(REGION_LABELS) },
  { key: "weaks", param: "weak", allowed: ALL_TYPES },
  { key: "moves", param: "move", allowed: ALL_TYPES },
  { key: "themes", param: "theme", allowed: THEME_ORDER },
  { key: "tags", param: "tag", allowed: [...TAG_ORDER, ...GENDER_TAGS] },
];
const DEFAULT_SORT: PairSortKey = "release-desc";
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const split = (v: string | string[] | undefined) => [...new Set(first(v).split(",").filter(Boolean))];

export function parsePairFilters(sp: Raw): PairFilters {
  const list = (k: ListKey) => {
    const f = LISTS.find((l) => l.key === k)!;
    return split(sp[f.param]).filter((v) => f.allowed.includes(v));
  };
  return {
    search: first(sp.q).slice(0, 50),
    types: list("types"),
    roles: list("roles"),
    series: list("series"),
    regions: list("regions"),
    weaks: list("weaks"),
    moves: list("moves"),
    themes: list("themes"),
    tags: list("tags"),
    stars: split(sp.star).map(Number).filter((n) => [3, 4, 5].includes(n)),
    awakenOnly: sp.awaken === "1",
  };
}

export function parsePairSort(raw: string | string[] | undefined): PairSortKey {
  const v = first(raw) as PairSortKey;
  return PAIR_SORT_ORDER.includes(v) ? v : DEFAULT_SORT;
}

/** 沒選 = null (不寫進網址) */
export function pairFilterParams(f: PairFilters, sort: PairSortKey): Record<string, string | null> {
  return {
    q: f.search.trim() || null,
    ...Object.fromEntries(LISTS.map((l) => [l.param, f[l.key].join(",") || null])),
    star: f.stars.join(",") || null,
    awaken: f.awakenOnly ? "1" : null,
    sort: sort === DEFAULT_SORT ? null : sort,
  };
}
