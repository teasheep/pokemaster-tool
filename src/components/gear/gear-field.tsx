"use client";

// 拍組側板的「裝備套裝」那一格: 自己的 = 換成別套 / 不套; 看別人的 = 只看得到 (沒套就不畫)
//   數字只在裝備頁填 (/resources 的裝備套裝分頁): 「新增」= 過去開新的一套、這一隻先套上; 鉛筆 = 到那一套
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { gearLabel, type PairGearView } from "@/lib/pairs/gear";
import type { MyGear } from "@/lib/pairs/use-gear";
import { shortId } from "@/lib/url-params";
import { GearLine, GearNote, GearValuesFull } from "./gear-line";

export type GearFieldProps =
  | { mine: MyGear; /** 裝備頁在哪 (只有本機預覽會給別的) */ page?: string }
  | { view: PairGearView | undefined };

const NONE = "none";
const NEW = "new";

export function GearField({ pairId, owned, ...p }: GearFieldProps & { pairId: string; /** 未持有不給套 (套過的留著, 不顯示) */ owned: boolean }) {
  const router = useRouter();
  if ("view" in p) {
    if (!p.view || !owned) return null;
    return (
      <div className="space-y-1" data-gear-field="view">
        <Label className="text-xs">裝備套裝</Label>
        <div className="space-y-1.5 rounded-lg border px-2.5 py-2 text-sm">
          {p.view.name && <div className="truncate font-medium">{p.view.name}</div>}
          <GearValuesFull gear={p.view} />
        </div>
      </div>
    );
  }
  const { status, sets, byPair, change } = p.mine;
  const page = `${p.page ?? "/resources"}?tab=gear`;
  const fresh = `${page}&new=${encodeURIComponent(pairId)}`;
  if (status !== "ready") return null;
  const cur = owned ? sets.find((s) => s.id === byPair.get(pairId)) : undefined;
  return (
    <div className="space-y-1" data-gear-field="mine">
      <Label className="text-xs">裝備套裝</Label>
      {sets.length === 0 && owned ? (
        <Link href={fresh} className="flex min-h-9 w-full items-center gap-1.5 rounded-lg border border-dashed px-2.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground pointer-coarse:min-h-11">
          <Plus className="size-4" />新增裝備套裝
        </Link>
      ) : (
        <div className="flex items-center gap-1.5">
        <Select value={cur?.id ?? NONE} disabled={!owned} onValueChange={(v) => (v === NEW ? router.push(fresh) : change({ sets: {}, pairs: { [pairId]: v === NONE ? null : v } }))}>
          <SelectTrigger className="min-w-0 flex-1" aria-label="裝備套裝"><SelectValue>{cur ? gearLabel(sets, cur.id) : "未裝備"}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>未裝備</SelectItem>
            <SelectItem value={NEW}><span className="flex items-center gap-1.5"><Plus className="size-4" />新增</span></SelectItem>
            <SelectSeparator />
            {sets.map((s) => <SelectItem key={s.id} value={s.id}><span className="flex items-center gap-2">{gearLabel(sets, s.id)}<GearLine gear={s} inline /><GearNote note={s.note} /></span></SelectItem>)}
          </SelectContent>
        </Select>
        {cur && (
          <Button asChild variant="ghost" size="icon" className="size-8 shrink-0 pointer-coarse:size-11">
            <Link href={`${page}&set=${shortId(cur.id)}`} aria-label="編輯裝備套裝" title="編輯裝備套裝"><Pencil className="size-4" /></Link>
          </Button>
        )}
        </div>
      )}
      {cur && <GearValuesFull gear={cur} className="px-0.5 pt-1.5" />}
    </div>
  );
}
