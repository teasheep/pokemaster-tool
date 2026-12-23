"use client";

// 一套裝備的視窗: 名稱 / 四個數字 (排軸「填數值」那幾列本人) / 套用的拍組 (隊伍庫那一塊搜尋面板)
//   改的是草稿, 按「儲存」才寫進去 (排軸的裝備視窗同一個做法)
import { useMemo, useState } from "react";
import { Plus, X } from "lucide-react";

import { AxisDialog } from "@/components/axis/dialog";
import { FlatEditor } from "@/components/axis/team/gear-set";
import { PairSearchPanel } from "@/components/gym/pair-picker";
import { Sk } from "@/components/skeletons";
import { cardImageUrl } from "@/components/sync-pair-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GEAR_NAME_MAX, gearEmpty, gearFromFlat, gearToFlat, type GearSetRow, type GearValues } from "@/lib/pairs/gear";
import { pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";

const ZERO: GearValues = { move: 0, sync: 0, atk: 0, spa: 0 };

export function GearEditor({ set, pairIds, catalog, loading, onClose, onSave, onRemove }: {
  /** null = 新的一套 */
  set: GearSetRow | null;
  pairIds: string[];
  /** 自己持有的拍組 */
  catalog: ClientPairRecord[];
  loading: boolean;
  onClose: () => void;
  onSave: (set: GearSetRow, pairIds: string[]) => void;
  onRemove?: () => void;
}) {
  const [name, setName] = useState(set?.name ?? "");
  const [vals, setVals] = useState<GearValues>(set ?? ZERO);
  const [ids, setIds] = useState(pairIds);
  const [picking, setPicking] = useState(false);
  const [sure, setSure] = useState(false);
  const byId = useMemo(() => new Map(catalog.map((p) => [p.pairId, p])), [catalog]);
  const chosen = useMemo(() => new Set(ids), [ids]);
  const was = set ?? { name: "", ...ZERO };
  const dirty =
    name.trim() !== was.name || (["move", "sync", "atk", "spa"] as const).some((k) => vals[k] !== was[k]) || [...ids].sort().join() !== [...pairIds].sort().join();
  const toggle = (id: string) => setIds((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));
  const save = () => {
    onSave({ id: set?.id ?? crypto.randomUUID(), name: name.trim(), move: vals.move, sync: vals.sync, atk: vals.atk, spa: vals.spa }, ids);
    onClose();
  };
  return (
    <AxisDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="裝備"
      keepOpen={dirty}
      quietFocus
      className="sm:max-w-xl"
      foot={
        <div className="flex items-center gap-2">
          {onRemove && (
            <Button variant={sure ? "destructive" : "ghost"} className="pointer-coarse:min-h-11" onBlur={() => setSure(false)}
              onClick={() => {
                if (!sure) return setSure(true);
                onRemove();
                onClose();
              }}>
              {sure ? "確定刪除" : "刪除"}
            </Button>
          )}
          <Button variant="outline" className="ml-auto pointer-coarse:min-h-11" onClick={onClose}>取消</Button>
          <Button className="pointer-coarse:min-h-11" disabled={!dirty || gearEmpty(vals)} onClick={save} data-gear-save>儲存</Button>
        </div>
      }
    >
      <Input value={name} maxLength={GEAR_NAME_MAX} placeholder="名稱" aria-label="名稱" onChange={(e) => setName(e.target.value)} />
      <FlatEditor flat={gearToFlat(vals)} pairs={[]} editable atkName="物攻" onChange={(f) => setVals(gearFromFlat(f))} />
      <div className="mt-3 flex items-center gap-2">
        <span className="text-sm font-medium">套用拍組</span>
        <span className="text-xs tabular-nums text-(--ax-sub)">{ids.length}</span>
        {!picking && (
          <Button size="sm" variant="outline" className="ml-auto h-8 pointer-coarse:min-h-11" onClick={() => setPicking(true)}>
            <Plus className="mr-1 size-3.5" />拍組
          </Button>
        )}
      </div>
      {ids.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {ids.map((id) => {
            const rec = byId.get(id);
            return (
              <li key={id}>
                <button type="button" onClick={() => toggle(id)} aria-label={`移除 ${rec ? pairName(rec) : ""}`} title={rec ? pairName(rec) : undefined} className="group relative block size-12">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {rec ? <img src={cardImageUrl(rec)} alt="" draggable={false} className="size-12" /> : <Sk className="size-12 rounded-xl" />}
                  <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-foreground/70 text-background ring-2 ring-background transition-colors group-hover:bg-foreground"><X className="size-2.5" /></span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {picking && (loading ? <Sk className="mt-2 h-40 rounded-xl" /> : (
        <PairSearchPanel className="mt-2" catalog={catalog} chosen={chosen} full={false} countLabel={`已選 ${ids.length}`} onToggle={toggle} onClose={() => setPicking(false)} />
      ))}
    </AxisDialog>
  );
}
