"use client";

// 裝備清單的讀寫 (0099, 只有本人)。改了就存: 連著改的合成一份, 全部排同一條隊照順序送 (同 use-gear.ts, 前科見 useMyCandies)
//   ⚠ 新的一件由前端給 id —— 不用等回應拿 id, 教學進行中 (寫入被吞) 畫面也一樣
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { createClient } from "@/lib/supabase/client";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { gearMissing } from "./gear";
import { applyItems, itemFromDb, itemToDb, type DbItem, type GearItem, type ItemPatch } from "./gear-items";
import { useCoalescedWrite } from "./use-coalesced-write";
import type { GearStatus } from "./use-gear";

export type MyGearItems = { status: GearStatus; items: readonly GearItem[]; reload: () => void; change: (patch: ItemPatch) => void };

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e));
const must = async (q: PromiseLike<{ error: { message: string } | null }>) => {
  const { error } = await q;
  if (error) throw new Error(error.message);
};

let queue: Promise<void> = Promise.resolve();
let sending = 0;

export function useMyGearItems(): MyGearItems {
  const supabase = useMemo(() => createClient(), []);
  const [items, setItems] = useState<readonly GearItem[]>([]);
  const [status, setStatus] = useState<GearStatus>("loading");
  const [turn, setTurn] = useState(0);
  const reload = useCallback(() => setTurn((n) => n + 1), []);
  const writes = useRef(0);
  const waiting = useRef(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      // 還沒送 / 還在路上的先送完再讀; 讀的途中又改了 = 這一趟是舊的, 重讀
      for (let i = 0; waiting.current && i < 30; i++) await new Promise((r) => setTimeout(r, 100));
      await queue;
      if (!alive) return;
      const at = writes.current;
      try {
        const rows = await fetchAllRows<DbItem>(
          (a, b) => supabase.from("user_gear_items").select("id, slot, tags, skills, hp, atk, def, spa, spd, spe, created_at").order("created_at").order("id").range(a, b),
          { firstBatchPages: 1 },
        );
        if (!alive) return;
        if (writes.current !== at) return reload();
        setItems(applyItems(rows.map(itemFromDb), {}));
        setStatus("ready");
      } catch (e) {
        if (alive) setStatus(gearMissing(messageOf(e)) ? "off" : "error");
      }
    })();
    return () => {
      alive = false;
    };
  }, [reload, supabase, turn]);

  // 還沒存完就重新整理 / 關網頁 = 瀏覽器內建的離開提醒
  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      if (waiting.current || sending > 0) e.preventDefault();
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, []);

  const flush = useCallback(
    (_key: string, p: ItemPatch) => {
      waiting.current = false;
      sending += 1;
      queue = queue
        .then(async () => {
          const rows = Object.values(p).filter((x) => x !== null).map(itemToDb);
          const gone = Object.keys(p).filter((id) => !p[id]);
          if (rows.length) await must(supabase.from("user_gear_items").upsert(rows, { onConflict: "id" }));
          if (gone.length) await must(supabase.from("user_gear_items").delete().in("id", gone));
        })
        .catch(() => {
          toast.error("裝備儲存失敗");
          reload();
        })
        .finally(() => {
          sending -= 1;
        });
    },
    [reload, supabase],
  );
  const schedule = useCoalescedWrite<ItemPatch>(flush, merge);
  const change = useCallback<MyGearItems["change"]>(
    (patch) => {
      writes.current += 1;
      waiting.current = true;
      setItems((l) => applyItems(l, patch));
      schedule("items", patch);
    },
    [schedule],
  );
  return { status, items, reload, change };
}
const merge = (a: ItemPatch, b: ItemPatch): ItemPatch => ({ ...a, ...b });
