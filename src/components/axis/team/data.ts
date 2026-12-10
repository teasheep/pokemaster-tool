"use client";

// 排軸工具 · 隊伍要的資料: 整本圖鑑 (挑拍組) / 一般潛能 (引擎的清單) / 自己的收藏 (帶入我的練度)
import { useEffect, useState } from "react";

import { useCatalogWithFullFallback } from "@/components/gym/pair-picker";
import { CATALOG_VERSION } from "@/data/catalog-version";
import type { PotentialGroup } from "@/lib/axis/engine-types";
import { createClient } from "@/lib/supabase/client";
import type { ClientPairRecord } from "@/lib/pairs/types";
import type { CollectionPick } from "./team-state";

const NO_SUBSET: ClientPairRecord[] = [];
/**
 * 排軸挑的是全圖鑑 (不是道館名單) → 一進來就要整本。
 * 借 useCatalogWithFullFallback 的「有缺的 id 就抓整本」: 給一個圖鑑裡一定沒有的 id, 它就去抓 (module 快取, 同分頁只抓一次,
 * 跟隊伍庫勾「全圖鑑」是同一份)。靜態資產抓不到才退到 /api/catalog。
 */
const NEED_ALL = { ids: ["(整本)"], fullCatalogUrl: `/api/catalog?v=${CATALOG_VERSION}` };
export function useFullCatalog(): ClientPairRecord[] {
  return useCatalogWithFullFallback(NO_SUBSET, NEED_ALL);
}

let potCache: Promise<PotentialGroup[]> | null = null;
/** 一般潛能 (引擎認得的; GET /api/axis/potentials) —— 同分頁只抓一次, 失敗下次再試 */
export function useGeneralPotentials(enabled = true): PotentialGroup[] | null {
  const [data, setData] = useState<PotentialGroup[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    potCache ??= fetch("/api/axis/potentials")
      .then((r) => (r.ok ? (r.json() as Promise<PotentialGroup[]>) : Promise.reject(new Error(String(r.status)))))
      .catch((e: unknown) => {
        potCache = null;
        throw e;
      });
    potCache.then((d) => alive && setData(Array.isArray(d) ? d : []), () => alive && setData([]));
    return () => {
      alive = false;
    };
  }, [enabled]);
  return data;
}

/**
 * 自己 /pairs 的收藏裡這幾對的練度 (只讀; 欄位照 lib/collection.ts)。
 * 只撈這幾個 pair_id (最多 3 列), 不是全量 —— 不用分頁。
 * 沒登入 = 丟錯誤 (呼叫端 toast)。
 */
export async function readMyCollection(pairIds: string[]): Promise<Map<string, CollectionPick>> {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getSession();
  const uid = auth.session?.user.id;
  if (!uid) throw new Error("請先登入");
  const { data, error } = await supabase
    .from("user_collection")
    .select("pair_id, level, promotion, potential, super_awakening, sync_grid, ex_role_unlocked, lucky_skills")
    .eq("user_id", uid)
    .in("pair_id", pairIds);
  if (error) throw new Error("讀不到收藏");
  const out = new Map<string, CollectionPick>();
  for (const r of data ?? []) {
    out.set(r.pair_id, {
      level: r.level ?? 1,
      promotion: r.promotion ?? 0,
      potential: r.potential ?? 0,
      superAwakening: r.super_awakening ?? 0,
      syncGrid: r.sync_grid ?? 0,
      exRoleUnlocked: r.ex_role_unlocked ?? false,
      luckySkills: r.lucky_skills ?? [],
    });
  }
  return out;
}
