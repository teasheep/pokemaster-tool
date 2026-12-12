"use client";

// 排軸工具 · 隊伍要的資料: 整本圖鑑 (挑拍組) / 一般潛能 (引擎的清單) / 自己的收藏 (帶入我的練度)
import { useEffect, useState } from "react";

import { useCatalogWithFullFallback } from "@/components/gym/pair-picker";
import { CATALOG_VERSION } from "@/data/catalog-version";
import type { PotentialGroup } from "@/lib/axis/engine-types";
import { loadPotentials } from "@/lib/pairs/potentials";
import { createClient } from "@/lib/supabase/client";
import type { ClientPairRecord } from "@/lib/pairs/types";
import type { GridBoard } from "./grid-state";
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

/**
 * 訪客 (沒登入, /api/axis 叫不到) 的退路: 站上自己的潛能資料 (src/data/pair-potentials.json, 跟引擎同一套潛能 id, 官方繁中名)。
 * 只用來「認得名字」(看別人的軸時卡片寫得出他帶了什麼潛能); 挑潛能本來就要登入。走 loadPotentials 的 dynamic import, 登入的人不會載
 */
async function sitePotentials(): Promise<PotentialGroup[]> {
  const d = await loadPotentials();
  return d.general.map((g) => ({
    key: g.key, label: g.label, cookie: g.key,
    options: g.skills.flatMap((id) => (d.skills[id] ? [{ id: Number(id), name: d.skills[id][0], desc: d.skills[id][1] }] : [])),
  }));
}

let potCache: Promise<PotentialGroup[]> | null = null;
/** 一般潛能 (引擎認得的; GET /api/axis/potentials) —— 同分頁只抓一次, 失敗下次再試; 沒登入 (訪客) = 站上自己的那一份 */
export function useGeneralPotentials(enabled = true): PotentialGroup[] | null {
  const [data, setData] = useState<PotentialGroup[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    potCache ??= fetch("/api/axis/potentials", { redirect: "manual" })
      .then((r) => (r.type === "opaqueredirect" || r.status === 401 ? sitePotentials() : r.ok ? (r.json() as Promise<PotentialGroup[]>) : Promise.reject(new Error(String(r.status)))))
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

const gridCache = new Map<string, Promise<GridBoard>>();
export type GridLoad = { board: GridBoard | null; error: string | null };
/**
 * 一對的整張石盤 (GET /api/axis/grid?id=&b=): 自動格 / 可點的格子跟著寶數變 (超覺醒一律當寶5), 所以 key = 拍組 + 寶數。
 * 同分頁快取, 失敗下次再試。沒登入 (訪客用連結打開的唯讀軸): middleware 把 /api/axis 307 到 /login →
 *   redirect: "manual" 不跟過去 (不然會抓一整頁登入頁的 HTML 回來, 再說「石盤讀不到」), 直接說要登入
 */
export function useGridBoard(pairId: string, bonusLevel: number | null): GridLoad {
  const b = bonusLevel == null ? null : Math.min(5, Math.max(1, bonusLevel));
  const key = b == null ? "" : `${pairId}:${b}`;
  const [got, setGot] = useState<{ key: string } & GridLoad>({ key: "", board: null, error: null });
  useEffect(() => {
    if (!key) return;
    let alive = true;
    let p = gridCache.get(key);
    if (!p) {
      p = fetch(`/api/axis/grid?id=${encodeURIComponent(pairId)}&b=${b}`, { redirect: "manual" }).then(async (r) => {
        if (r.type === "opaqueredirect" || r.status === 401) throw new Error("登入後才看得到石盤");
        const j = (await r.json().catch(() => null)) as (GridBoard & { error?: string }) | null;
        if (!r.ok || !j || !Array.isArray(j.cells)) throw new Error(j?.error ?? "石盤讀不到");
        return j;
      });
      p.catch(() => gridCache.delete(key));
      gridCache.set(key, p);
    }
    p.then(
      (board) => alive && setGot({ key, board, error: null }),
      (e: unknown) => alive && setGot({ key, board: null, error: e instanceof Error ? e.message : "石盤讀不到" })
    );
    return () => {
      alive = false;
    };
  }, [key, pairId, b]);
  return got.key === key ? got : { board: null, error: null };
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

let gradesCache: Promise<Map<string, number>> | null = null;
/**
 * 挑拍組用: 我 /pairs 收藏裡每一對的寶數 (0-10, 超覺醒N = 5+N; 跟道館的 grade 同一條軸)。
 * 整份收藏 —— 一個人最多就是整本圖鑑 (六百多列), 照 AGENTS「全量要分頁」還是一頁一頁撈 (1000 列一頁, order 決勝)。
 * 沒登入 / 讀不到 = 空的 (挑拍組照常能用, 只是沒有「我有的」)。同分頁只撈一次。
 */
export function useMyGrades(enabled = true): Map<string, number> | null {
  const [got, setGot] = useState<Map<string, number> | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    gradesCache ??= (async () => {
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getSession();
      const uid = auth.session?.user.id;
      const out = new Map<string, number>();
      if (!uid) return out;
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase
          .from("user_collection")
          .select("pair_id, potential, super_awakening")
          .eq("user_id", uid)
          .order("pair_id")
          .range(from, from + 999);
        if (error) throw error;
        for (const r of data ?? []) {
          const g = (r.super_awakening ?? 0) > 0 ? 5 + Math.min(5, r.super_awakening) : Math.max(0, Math.min(5, r.potential ?? 0));
          if (g > 0) out.set(r.pair_id, g);
        }
        if (!data || data.length < 1000) break;
      }
      return out;
    })().catch(() => {
      gradesCache = null;
      return new Map<string, number>();
    });
    gradesCache.then((m) => alive && setGot(m));
    return () => {
      alive = false;
    };
  }, [enabled]);
  return got;
}
