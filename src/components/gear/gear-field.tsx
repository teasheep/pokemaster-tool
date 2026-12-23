"use client";

// 拍組側板的「裝備」那一格: 自己的 = 換成別套 / 不套; 看別人的 = 只看得到 (沒套就不畫)
import Link from "next/link";
import { Plus } from "lucide-react";

import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { gearLabel, type PairGearView } from "@/lib/pairs/gear";
import type { MyGear } from "@/lib/pairs/use-gear";
import { GearLine, GearValuesFull } from "./gear-line";

export type GearFieldProps =
  | { mine: MyGear }
  | { view: PairGearView | undefined };

const NONE = "none";

export function GearField({ pairId, owned, ...p }: GearFieldProps & { pairId: string; /** 未持有不給套 (套過的留著, 不顯示) */ owned: boolean }) {
  if ("view" in p) {
    if (!p.view || !owned) return null;
    return (
      <div className="space-y-1" data-gear-field="view">
        <Label className="text-xs">裝備</Label>
        <div className="space-y-1.5 rounded-lg border px-2.5 py-2 text-sm">
          {p.view.name && <div className="truncate font-medium">{p.view.name}</div>}
          <GearValuesFull gear={p.view} />
        </div>
      </div>
    );
  }
  const { status, sets, byPair, apply } = p.mine;
  if (status !== "ready") return null;
  const cur = owned ? sets.find((s) => s.id === byPair.get(pairId)) : undefined;
  return (
    <div className="space-y-1" data-gear-field="mine">
      <Label className="text-xs">裝備</Label>
      {sets.length === 0 ? (
        <Link href="/resources" className="flex min-h-9 w-full items-center gap-1.5 rounded-lg border border-dashed px-2.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground pointer-coarse:min-h-11">
          <Plus className="size-4" />到我的背包新增
        </Link>
      ) : (
        <Select value={cur?.id ?? NONE} disabled={!owned} onValueChange={(v) => apply(pairId, v === NONE ? null : v)}>
          <SelectTrigger className="w-full" aria-label="裝備"><SelectValue>{cur ? gearLabel(sets, cur.id) : "未裝備"}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>未裝備</SelectItem>
            {sets.map((s) => <SelectItem key={s.id} value={s.id}><span className="flex items-center gap-2">{gearLabel(sets, s.id)}<GearLine gear={s} inline /></span></SelectItem>)}
          </SelectContent>
        </Select>
      )}
      {cur && <GearValuesFull gear={cur} className="px-0.5 pt-1.5" />}
    </div>
  );
}
