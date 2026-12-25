"use client";

// 一套裝備的填寫: 名稱 / 刪除 / 四個數值 (排軸「填數值」本人) / 選拍組
//   裝備頁右欄與手機的底部抽屜是同一個; 改了就存, 沒有「儲存」鈕 (道具 / 屬性 / 練度全站都是)
import { useState } from "react";

import { Swap } from "@/components/motion";
import { FlatEditor } from "@/components/axis/team/gear-set";
import { Sk } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GEAR_NAME_MAX, GEAR_NOTE_MAX, gearFromFlat, gearToFlat, type GearSetRow } from "@/lib/pairs/gear";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";
import { GearPairPicker } from "./gear-pair-picker";

const NO_PAIRS: never[] = [];

export type GearFormProps = {
  set: GearSetRow;
  /** 沒取名時叫什麼 (套裝 N) */
  label: string;
  onEdit: (set: GearSetRow) => void;
  /** 沒有 = 還是空的一套, 沒東西可以刪 */
  onRemove?: () => void;
  /** 自己持有的拍組 */
  catalog: ClientPairRecord[];
  loading: boolean;
  chosen: ReadonlySet<string>;
  /** 這一隻套在別套 = 那一套的名字 */
  otherOf: (pairId: string) => string | undefined;
  onToggle: (pairId: string) => void;
  onBulk: (kind: "add" | "remove", pairIds: string[]) => void;
  /** 篩選那一條黏在哪: 頁面 = 站名列下面, 抽屜 = 捲動區的頂端 */
  inDialog?: boolean;
};

export function RemoveButton({ onRemove, className }: { onRemove: () => void; className?: string }) {
  const [sure, setSure] = useState(false);
  return (
    <Button variant={sure ? "destructive" : "ghost"} className={cn("shrink-0 pointer-coarse:min-h-11", className)} onBlur={() => setSure(false)}
      onClick={() => (sure ? onRemove() : setSure(true))} data-gear-remove>
      <Swap value={sure ? "確定刪除" : "刪除"} />
    </Button>
  );
}

export function GearForm({ set, label, onEdit, onRemove, catalog, loading, chosen, otherOf, onToggle, onBulk, inDialog = false }: GearFormProps) {
  return (
    <div data-gear-form={set.id}>
      <div className="grid items-start gap-x-8 xl:grid-cols-[15rem_minmax(0,34rem)_1fr]">
        <div className="flex items-center gap-2 xl:flex-col xl:items-stretch">
          <Input value={set.name} maxLength={GEAR_NAME_MAX} placeholder={label} aria-label="名稱" className="min-w-0 flex-1 lg:max-w-60 pointer-coarse:h-11" onChange={(e) => onEdit({ ...set, name: e.target.value })} />
          <Input value={set.note ?? ""} maxLength={GEAR_NOTE_MAX} placeholder="備註" aria-label="備註" className="w-28 shrink-0 xl:w-full xl:max-w-60 pointer-coarse:h-11" onChange={(e) => onEdit({ ...set, note: e.target.value })} />
          {onRemove && <RemoveButton key={set.id} onRemove={onRemove} className="ml-auto xl:hidden" />}
        </div>
        <div className="max-w-[34rem] xl:-mt-3">
          <FlatEditor flat={gearToFlat(set)} pairs={NO_PAIRS} editable onChange={(f) => onEdit({ ...set, ...gearFromFlat(f) })} />
        </div>
        {onRemove && <RemoveButton key={set.id} onRemove={onRemove} className="justify-self-end max-xl:hidden" />}
      </div>
      {loading ? <Sk className="mt-2 h-72 rounded-xl" /> : (
        <GearPairPicker setId={set.id} catalog={catalog} chosen={chosen} otherOf={otherOf} onToggle={onToggle} onBulk={onBulk} inDialog={inDialog} />
      )}
    </div>
  );
}
