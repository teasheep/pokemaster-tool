"use client";

// 裝備的讀寫 (0098)。自己的 = 兩張表 (RLS 只有本人); 道館的 = gym_pair_gear (同館看得到, 唯讀)
//   ⚠ RPC 一律走 GET: 使用教學進行中會把 POST 的 RPC 擋成錯誤 (tour-writes), 讀取不可以跟著壞
//   ⚠ 新的一套由前端給 id —— 不用等回應拿 id, 教學進行中 (寫入被吞) 畫面也一樣
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { createClient } from "@/lib/supabase/client";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { gearFromDb, gearMissing, gearPairDiff, gearToDb, type GearSetRow, type PairGearView } from "./gear";

/** loading = 還沒讀到; off = 資料庫還沒有這個功能 (整塊不畫); error = 讀取失敗 */
export type GearStatus = "loading" | "ready" | "off" | "error";
export type MyGear = {
  status: GearStatus;
  sets: GearSetRow[];
  /** pairId → 套了哪一套 */
  byPair: ReadonlyMap<string, string>;
  reload: () => void;
  /** 存一套 (新的也是) + 套用到哪些拍組 */
  save: (set: GearSetRow, pairIds: readonly string[]) => void;
  remove: (setId: string) => void;
  /** 一隻換一套; null = 不套 */
  apply: (pairId: string, setId: string | null) => void;
};

const NONE: ReadonlyMap<string, string> = new Map();
const messageOf = (e: unknown) => (e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e));

const must = async (q: PromiseLike<{ error: { message: string } | null }>) => {
  const { error } = await q;
  if (error) throw new Error(error.message);
};

/** 自己的裝備; enabled 每次變成 true (打開側板) 就讀一次, 讀到之前留著舊的 */
export function useMyGear(enabled: boolean): MyGear {
  const supabase = useMemo(() => createClient(), []);
  const [data, setData] = useState<{ sets: GearSetRow[]; byPair: ReadonlyMap<string, string> }>({ sets: [], byPair: NONE });
  const [status, setStatus] = useState<GearStatus>("loading");
  const [turn, setTurn] = useState(0);
  const reload = useCallback(() => setTurn((n) => n + 1), []);
  // 一次一筆照順序送: 連著換兩次時, 後按的不可以先到
  const queue = useRef<Promise<void>>(Promise.resolve());
  const writes = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void (async () => {
      // 還在路上的寫入先送完再讀; 讀的途中又改了 = 這一趟是舊的, 重讀
      await queue.current;
      const at = writes.current;
      try {
        const [sets, pairs] = await Promise.all([
          fetchAllRows<{ id: string; name: string; move_pct: number; sync_pct: number; atk: number; spa: number }>(
            (a, b) => supabase.from("user_gear_sets").select("id, name, move_pct, sync_pct, atk, spa").order("created_at").order("id").range(a, b),
            { firstBatchPages: 1 },
          ),
          fetchAllRows<{ pair_id: string; set_id: string }>(
            (a, b) => supabase.from("user_gear_pairs").select("pair_id, set_id").order("pair_id").range(a, b),
            { firstBatchPages: 1 },
          ),
        ]);
        if (!alive) return;
        if (writes.current !== at) return reload();
        setData({ sets: sets.map((r) => ({ id: r.id, ...gearFromDb(r) })), byPair: new Map(pairs.map((r) => [r.pair_id, r.set_id])) });
        setStatus("ready");
      } catch (e) {
        if (alive) setStatus(gearMissing(messageOf(e)) ? "off" : "error");
      }
    })();
    return () => {
      alive = false;
    };
  }, [enabled, reload, supabase, turn]);

  const write = useCallback(
    (job: () => Promise<void>) => {
      writes.current += 1;
      queue.current = queue.current.then(job).catch(() => {
        toast.error("裝備儲存失敗");
        reload();
      });
    },
    [reload],
  );
  const save = useCallback<MyGear["save"]>(
    (set, pairIds) => {
      const diff = gearPairDiff(data.byPair, set.id, pairIds);
      setData((d) => {
        const byPair = new Map(d.byPair);
        for (const id of diff.remove) byPair.delete(id);
        for (const id of diff.add) byPair.set(id, set.id);
        return { sets: d.sets.some((s) => s.id === set.id) ? d.sets.map((s) => (s.id === set.id ? set : s)) : [...d.sets, set], byPair };
      });
      write(async () => {
        await must(supabase.from("user_gear_sets").upsert(gearToDb(set), { onConflict: "id" }));
        if (diff.add.length) await must(supabase.from("user_gear_pairs").upsert(diff.add.map((pair_id) => ({ pair_id, set_id: set.id })), { onConflict: "user_id,pair_id" }));
        // 刪除的名單寫在網址上, 一次拿掉幾百隻要分批
        for (let i = 0; i < diff.remove.length; i += 200) await must(supabase.from("user_gear_pairs").delete().eq("set_id", set.id).in("pair_id", diff.remove.slice(i, i + 200)));
      });
    },
    [data.byPair, supabase, write],
  );
  const remove = useCallback<MyGear["remove"]>(
    (setId) => {
      setData((d) => ({ sets: d.sets.filter((s) => s.id !== setId), byPair: new Map([...d.byPair].filter(([, s]) => s !== setId)) }));
      write(() => must(supabase.from("user_gear_sets").delete().eq("id", setId)));
    },
    [supabase, write],
  );
  const apply = useCallback<MyGear["apply"]>(
    (pairId, setId) => {
      setData((d) => {
        const byPair = new Map(d.byPair);
        if (setId) byPair.set(pairId, setId);
        else byPair.delete(pairId);
        return { ...d, byPair };
      });
      write(() =>
        must(
          setId
            ? supabase.from("user_gear_pairs").upsert({ pair_id: pairId, set_id: setId }, { onConflict: "user_id,pair_id" })
            : supabase.from("user_gear_pairs").delete().eq("pair_id", pairId),
        ),
      );
    },
    [supabase, write],
  );

  return { status, ...data, reload, save, remove, apply };
}

/** 全館的裝備: 成員 id → 拍組 id → 那一套。enabled 每次變成 true 都重讀一次 (讀到之前留著舊的);
 *  settled = 讀完了 (讀不到也算 —— 裝備是附加的, 不可以擋住寶數) */
export function useGymGear(gymId: string, enabled: boolean): { of: (memberId: string, pairId: string) => PairGearView | undefined; settled: boolean } {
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
  return { of, settled: map !== null };
}
