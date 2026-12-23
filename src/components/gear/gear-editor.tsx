"use client";

// 一套裝備的視窗: 名稱 / 四個數字 (排軸「填數值」本人) / 套用的拍組 (搜尋 + 裝備標籤, gear-pair-picker.tsx)
//   改的是草稿, 按「儲存」才寫進去 (排軸的裝備視窗同一個做法)
import { useMemo, useState } from "react";
import { ChevronUp, Plus, X } from "lucide-react";

import { AxisDialog } from "@/components/axis/dialog";
import { FlatEditor } from "@/components/axis/team/gear-set";
import { Sk } from "@/components/skeletons";
import { cardImageUrl } from "@/components/sync-pair-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GEAR_NAME_MAX, gearEmpty, gearFromFlat, gearToFlat, type GearSetRow, type GearValues } from "@/lib/pairs/gear";
import { pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { GearPairPicker } from "./gear-pair-picker";

const ZERO: GearValues = { move: 0, sync: 0, atk: 0, spa: 0 };

export function GearEditor({ set, pairIds, otherOf, catalog, loading, onClose, onSave, onRemove }: {
  /** null = 新的一套 */
  set: GearSetRow | null;
  pairIds: string[];
  /** 這一隻套在別套 = 那一套的名字 */
  otherOf: (pairId: string) => string | undefined;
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
  const [picking, setPicking] = useState(pairIds.length === 0);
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
      <FlatEditor flat={gearToFlat(vals)} pairs={[]} editable onChange={(f) => setVals(gearFromFlat(f))} />
      <div className="mt-3 flex items-center gap-2">
        <span className="text-sm font-medium">套用拍組</span>
        <span className="text-xs tabular-nums text-(--ax-sub)">{ids.length}</span>
        <Button size="sm" variant="outline" className="ml-auto h-8 pointer-coarse:min-h-11" aria-expanded={picking} onClick={() => setPicking(!picking)}>
          {picking ? <ChevronUp className="mr-1 size-3.5" /> : <Plus className="mr-1 size-3.5" />}
          {picking ? "收起" : "拍組"}
        </Button>
      </div>
      {ids.length > 0 && (
        <ul className="scroll-fade -mx-1 mt-1 flex max-h-[7.25rem] flex-wrap gap-1.5 overflow-y-auto p-1" data-gear-chosen>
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
        <GearPairPicker catalog={catalog} chosen={chosen} otherOf={otherOf} onToggle={toggle}
          onAdd={(add) => setIds((v) => [...new Set([...v, ...add])])} onRemove={(gone) => { const g = new Set(gone); setIds((v) => v.filter((x) => !g.has(x))); }} />
      ))}
    </AxisDialog>
  );
}
