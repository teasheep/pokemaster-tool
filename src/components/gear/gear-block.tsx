"use client";

// 我的背包 · 裝備 (2026-12-23 使用者:「招式+0~45% 拍招+0~45% 物攻白質 0~100 特攻白質 0~100 … 然後可以選套用到哪些拍組」)
//   一套一列: 名稱 · 四個數字 · 套用的拍組卡面; 點一列 = 改那一套, 「新增」= 新的一套 (按儲存才會有, 沒存不留空的)
//   只列自己持有的拍組: 套過的拍組後來變成未持有 = 那一列留著、畫面不畫
import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";

import { useCatalogWithFullFallback } from "@/components/gym/pair-picker";
import { Sk } from "@/components/skeletons";
import { cardImageUrl } from "@/components/sync-pair-card";
import { Button } from "@/components/ui/button";
import { gearLabel, type GearSetRow } from "@/lib/pairs/gear";
import { pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { useMyGear } from "@/lib/pairs/use-gear";
import { createClient } from "@/lib/supabase/client";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { GearValuesFull } from "./gear-line";

const GearEditor = dynamic(() => import("./gear-editor").then((m) => m.GearEditor), { ssr: false });
const EMPTY: ClientPairRecord[] = [];
/** 一列最多畫幾張卡面, 其他的寫 +N */
const FACES = 14;

/** 自己持有的拍組 (寶1 以上) */
function useOwnedPairs(enabled: boolean): { ids: ReadonlySet<string> | null; failed: boolean } {
  const [ids, setIds] = useState<ReadonlySet<string> | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const supabase = createClient();
    fetchAllRows<{ pair_id: string }>(
      (a, b) => supabase.from("user_collection").select("pair_id").or("potential.gt.0,super_awakening.gt.0").order("pair_id").range(a, b),
      { firstBatchPages: 1 },
    ).then(
      (rows) => alive && setIds(new Set(rows.map((r) => r.pair_id))),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [enabled]);
  return { ids, failed };
}

export function GearBlock({ className }: { className?: string }) {
  const gear = useMyGear(true);
  const owned = useOwnedPairs(gear.status === "ready");
  const [editing, setEditing] = useState<GearSetRow | "new" | null>(null);
  // 卡面要的圖鑑 = 靜態檔 (有套用的拍組 / 打開編輯才抓, 瀏覽器會快取)
  const need = useMemo(() => ({ ids: editing && owned.ids ? owned.ids : [...gear.byPair.keys()] }), [editing, gear.byPair, owned.ids]);
  const catalog = useCatalogWithFullFallback(EMPTY, need);
  const byId = useMemo(() => new Map(catalog.map((p) => [p.pairId, p])), [catalog]);
  const mine = useMemo(() => catalog.filter((p) => owned.ids?.has(p.pairId)), [catalog, owned.ids]);
  const pairsOf = (id: string) => [...gear.byPair].filter(([p, s]) => s === id && owned.ids?.has(p)).map(([p]) => p);

  if (gear.status === "off") return null;
  return (
    <section className={className} data-gear-block>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">裝備</h2>
        {gear.status === "ready" && gear.sets.length > 0 && (
          <Button size="sm" variant="outline" className="h-8 pointer-coarse:min-h-11" onClick={() => setEditing("new")}>
            <Plus className="mr-1 size-3.5" />新增
          </Button>
        )}
      </div>
      {gear.status === "error" || owned.failed ? (
        <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
          裝備讀取失敗
          <button type="button" className="underline underline-offset-2 hover:text-foreground pointer-coarse:min-h-11" onClick={() => (owned.failed ? window.location.reload() : gear.reload())}>重試</button>
        </p>
      ) : gear.status === "loading" || !owned.ids ? (
        <Sk className="mt-3 h-14 rounded-lg" />
      ) : gear.sets.length === 0 ? (
        <button type="button" onClick={() => setEditing("new")}
          className="mt-3 flex h-14 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
          <Plus className="size-4" />新增裝備
        </button>
      ) : (
        <ul className="mt-2 divide-y">
          {gear.sets.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => setEditing(s)} data-gear-set={s.id}
                className="-mx-2 flex w-[calc(100%+1rem)] flex-wrap items-center gap-x-3 gap-y-2 rounded-lg px-2 py-2.5 text-left transition-colors hover:bg-accent">
                <span className="min-w-0 truncate text-sm font-medium max-sm:w-full sm:w-24">{gearLabel(gear.sets, s.id)}</span>
                <GearValuesFull gear={s} className="shrink-0" />
                <span className="flex min-w-0 flex-1 basis-48 flex-wrap items-center gap-0.5">
                  {pairsOf(s.id).slice(0, FACES).map((id) => {
                    const rec = byId.get(id);
                    return rec ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={id} src={cardImageUrl(rec)} alt={pairName(rec)} title={pairName(rec)} loading="lazy" draggable={false} className="size-9" />
                    ) : (
                      <Sk key={id} className="size-9 rounded-lg" />
                    );
                  })}
                  {pairsOf(s.id).length > FACES && <span className="px-1 text-xs tabular-nums text-muted-foreground">+{pairsOf(s.id).length - FACES}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <GearEditor
          key={editing === "new" ? "new" : editing.id}
          set={editing === "new" ? null : editing}
          pairIds={editing === "new" ? [] : pairsOf(editing.id)}
          otherOf={(id) => {
            const at = gear.byPair.get(id);
            return at && at !== (editing === "new" ? "" : editing.id) ? gearLabel(gear.sets, at) : undefined;
          }}
          catalog={mine}
          loading={!!owned.ids && mine.length < Math.min(1, owned.ids.size)}
          onClose={() => setEditing(null)}
          onSave={(set, ids) => {
            // 畫面上沒列出來的 (套過、後來變成未持有的) 留著
            const hidden = [...gear.byPair].filter(([p, x]) => x === set.id && !owned.ids?.has(p)).map(([p]) => p);
            gear.save(set, [...ids, ...hidden]);
          }}
          onRemove={editing === "new" ? undefined : () => gear.remove(editing.id)}
        />
      )}
    </section>
  );
}
