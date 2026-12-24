"use client";

// 裝備的讀寫 (0098)。自己的 = 兩張表 (RLS 只有本人); 道館的 = gym_pair_gear (同館看得到, 唯讀)
//   ⚠ RPC 一律走 GET: 使用教學進行中會把 POST 的 RPC 擋成錯誤 (tour-writes), 讀取不可以跟著壞
//   改了就存: 一次變更 = 一份 GearPatch, 連著改的合成一份, 全部排同一條隊照順序送 (跟糖果同一個坑, 見 useMyCandies)
//   ⚠ 新的一套由前端給 id —— 不用等回應拿 id, 教學進行中 (寫入被吞) 畫面也一樣
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { createClient } from "@/lib/supabase/client";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { applyGear, gearFromDb, gearMissing, gearToDb, mergeGear, type DbSet, type GearData, type GearPatch, type PairGearView } from "./gear";
import { useCoalescedWrite } from "./use-coalesced-write";

/** loading = 還沒讀到; off = 資料庫還沒有這個功能 (整塊不畫); error = 讀取失敗 */
export type GearStatus = "loading" | "ready" | "off" | "error";
export type MyGear = GearData & {
  status: GearStatus;
  reload: () => void;
  /** 改了就存 (畫面先變) */
  change: (patch: GearPatch) => void;
};

const NONE: GearData = { sets: [], byPair: new Map() };
const messageOf = (e: unknown) => (e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e));

const must = async (q: PromiseLike<{ error: { message: string } | null }>) => {
  const { error } = await q;
  if (error) throw new Error(error.message);
};

// 一條隊放在模組層: 從拍組側板走到裝備頁時, 上一頁還在送的要先送完, 這一頁才讀
let queue: Promise<void> = Promise.resolve();
/** 已經排進隊、還沒送完的有幾份 */
let sending = 0;

/** 自己的裝備; enabled 每次變成 true (打開側板) 就讀一次, 讀到之前留著舊的 */
export function useMyGear(enabled: boolean): MyGear {
  const supabase = useMemo(() => createClient(), []);
  const [data, setData] = useState<GearData>(NONE);
  const [status, setStatus] = useState<GearStatus>("loading");
  const [turn, setTurn] = useState(0);
  const reload = useCallback(() => setTurn((n) => n + 1), []);
  const writes = useRef(0);
  /** 還在等合併、沒送出去的 */
  const waiting = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void (async () => {
      // 還沒送 / 還在路上的先送完再讀; 讀的途中又改了 = 這一趟是舊的, 重讀
      for (let i = 0; waiting.current && i < 30; i++) await new Promise((r) => setTimeout(r, 100));
      await queue;
      if (!alive) return;
      const at = writes.current;
      try {
        const [sets, pairs] = await Promise.all([
          fetchAllRows<DbSet>(
            (a, b) => supabase.from("user_gear_sets").select("id, name, move_pct, sync_pct, atk, spa, created_at").order("created_at").order("id").range(a, b),
            { firstBatchPages: 1 },
          ),
          fetchAllRows<{ pair_id: string; set_id: string }>(
            (a, b) => supabase.from("user_gear_pairs").select("pair_id, set_id").order("pair_id").range(a, b),
            { firstBatchPages: 1 },
          ),
        ]);
        if (!alive) return;
        if (writes.current !== at) return reload();
        setData({ sets: sets.map((r) => ({ id: r.id, at: r.created_at, ...gearFromDb(r) })), byPair: new Map(pairs.map((r) => [r.pair_id, r.set_id])) });
        setStatus("ready");
      } catch (e) {
        if (alive) setStatus(gearMissing(messageOf(e)) ? "off" : "error");
      }
    })();
    return () => {
      alive = false;
    };
  }, [enabled, reload, supabase, turn]);

  // 還沒存完就重新整理 / 關網頁: 請求來不及送, 那一下會不見 → 瀏覽器內建的離開提醒 (存完就沒有; 站內換頁不會跳, 那條路送得完)
  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      if (waiting.current || sending > 0) e.preventDefault();
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, []);

  const flush = useCallback(
    (_key: string, p: GearPatch) => {
      waiting.current = false;
      sending += 1;
      queue = queue
        .then(async () => {
          const rows = Object.values(p.sets).filter((s) => s !== null).map(gearToDb);
          const gone = Object.keys(p.sets).filter((id) => !p.sets[id]);
          const on = Object.entries(p.pairs).flatMap(([pair_id, set_id]) => (set_id ? [{ pair_id, set_id }] : []));
          const off = Object.keys(p.pairs).filter((id) => !p.pairs[id]);
          // 順序不能換: 先有那一套才套得上去; 換到別套的先換走, 才刪舊的那一套
          if (rows.length) await must(supabase.from("user_gear_sets").upsert(rows, { onConflict: "id" }));
          if (on.length) await must(supabase.from("user_gear_pairs").upsert(on, { onConflict: "user_id,pair_id" }));
          // 刪除的名單寫在網址上, 一次拿掉幾百隻要分批
          for (let i = 0; i < off.length; i += 200) await must(supabase.from("user_gear_pairs").delete().in("pair_id", off.slice(i, i + 200)));
          if (gone.length) await must(supabase.from("user_gear_sets").delete().in("id", gone));
        })
        .catch(() => {
          toast.error("裝備套裝儲存失敗");
          reload();
        })
        .finally(() => {
          sending -= 1;
        });
    },
    [reload, supabase],
  );
  const schedule = useCoalescedWrite<GearPatch>(flush, mergeGear);
  const change = useCallback<MyGear["change"]>(
    (patch) => {
      if (!Object.keys(patch.sets).length && !Object.keys(patch.pairs).length) return;
      writes.current += 1;
      waiting.current = true;
      setData((d) => applyGear(d, patch));
      schedule("gear", patch);
    },
    [schedule],
  );

  return { status, ...data, reload, change };
}

/** 全館的裝備: 成員 id → 拍組 id → 那一套。enabled 每次變成 true 都重讀一次 (讀到之前留著舊的);
 *  settled = 讀完了 (讀不到也算 —— 裝備是附加的, 不可以擋住寶數) */
export function useGymGear(gymId: string, enabled: boolean): { of: (memberId: string, pairId: string) => PairGearView | undefined; settled: boolean; /** 這一館有沒有人填了裝備 */ any: boolean } {
  const supabase = useMemo(() => createClient(), []);
  const [map, setMap] = useState<ReadonlyMap<string, ReadonlyMap<string, PairGearView>> | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void (async () => {
      let next: Map<string, Map<string, PairGearView>> | null = null;
      try {
        const rows = await fetchAllRows<{ member_id: string; pair_id: string; name: string; move_pct: number; sync_pct: number; atk: number; spa: number }>(
          (a, b) => supabase.rpc("gym_pair_gear", { p_gym: gymId }, { get: true }).order("member_id").order("pair_id").range(a, b),
        );
        const got = new Map<string, Map<string, PairGearView>>();
        for (const r of rows) {
          const mine = got.get(r.member_id) ?? new Map<string, PairGearView>();
          mine.set(r.pair_id, gearFromDb(r));
          got.set(r.member_id, mine);
        }
        next = got;
      } catch {
        // 讀不到 = 不畫裝備 (有舊的就留著), 其他照常
      }
      if (alive) setMap((old) => (next ?? old ?? new Map()));
    })();
    return () => {
      alive = false;
    };
  }, [enabled, gymId, supabase]);
  const of = useCallback((memberId: string, pairId: string) => map?.get(memberId)?.get(pairId), [map]);
  return { of, settled: map !== null, any: (map?.size ?? 0) > 0 };
}
