"use client";

// 一件裝備的填寫 (由上到下 = 遊戲那一列的順序): 部位 / 主題 / 能力值 + 詞條。改了就存, 沒有「儲存」鈕
//   主題直接點 (跟裝備套裝的標籤同一個長相), 不另外跳視窗; 裝備頁右邊與手機的底部抽屜是同一個
import { Glide } from "@/components/motion";
import { SkillPieceEditor } from "@/components/axis/team/skill-gear";
import { segGlide, segItem, segTrack } from "@/components/axis/ui";
import { GEAR_ICON, GEAR_MAX, GEAR_SLOT_ZH, GEAR_SLOTS, type SkillGearData } from "@/lib/axis/skill-gear";
import { itemPiece, withPiece, withSlot, type GearItem } from "@/lib/pairs/gear-items";
import { cn } from "@/lib/utils";
import { RemoveButton } from "./gear-form";
import { GearTagRows } from "./gear-tag-rows";

export function ItemForm({ item, data, onEdit, onRemove }: { item: GearItem; data: SkillGearData; onEdit: (x: GearItem) => void; /** 沒有 = 還是空的一件 */ onRemove?: () => void }) {
  const flip = (id: number) => onEdit({ ...item, tags: item.tags.includes(id) ? item.tags.filter((x) => x !== id) : [...item.tags, id].slice(0, GEAR_MAX.tags) });
  return (
    <div className="space-y-4" data-item-form={item.id}>
      <div className="flex items-center gap-2">
        <div role="group" aria-label="部位" className={cn(segTrack, "min-w-0 flex-1 sm:max-w-md")}>
          {GEAR_SLOTS.map((k) => (
            <button key={k} type="button" aria-pressed={item.slot === k} onClick={() => item.slot !== k && onEdit(withSlot(item, k, data.stats))} data-form-slot={k} className={cn(segItem(item.slot === k), "min-h-11")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={GEAR_ICON[k]} alt="" draggable={false} className="size-7" />{GEAR_SLOT_ZH[k]}
            </button>
          ))}
          <Glide className={segGlide} />
        </div>
        {onRemove && <RemoveButton onRemove={onRemove} className="ml-auto" />}
      </div>
      <div className="space-y-2" data-form-tags>
        <GearTagRows tags={data.tags} pick={new Set(item.tags)} full={item.tags.length >= GEAR_MAX.tags} onFlip={flip} />
      </div>
      <div className="border-t pt-4">
        <SkillPieceEditor slot={item.slot} piece={itemPiece(item)} data={data} pairs={[]} editable real onChange={(p) => onEdit(withPiece(item, p))} />
      </div>
    </div>
  );
}
