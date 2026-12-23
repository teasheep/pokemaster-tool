"use client";

// 編輯鎖 (2026-12-22 使用者:「讓使用者知道一編輯順序或什麼 就會影響到什麼 然後讓他們確定之後才能編輯 不然很容易不小心動到」
//   「確認視窗跳了 點了以後 就可以無限編輯」): 自己的軸打開時先鎖著 → 編輯 → 這個視窗 (只跳這一次) → 之後隨便改, 完成 = 鎖回去
//   視窗只有一句 (12/23 使用者:「其他文字全部拿掉」「現在跳視窗正確」); 不提影片 —— 這裡是自己的軸, 別人的 / 影片軸打開就能改但不會存 (leave-guard.tsx)
import { Check, CopyPlus, Pencil, RefreshCw } from "lucide-react";

import { AxisDialog } from "@/components/axis/dialog";
import { Button } from "@/components/ui/button";
import { wan } from "./format";

/** 存的分數 → 用現在的引擎重算的 (沒有不一樣 = null) */
export type ScoreDrift = { from: number; to: number };

export function EditGateDialog({ open, onOpenChange, onConfirm, onCopy }: { open: boolean; onOpenChange: (o: boolean) => void; onConfirm: () => void; onCopy: () => void }) {
  return (
    <AxisDialog open={open} onOpenChange={onOpenChange} title="編輯排軸">
      <p className="text-sm leading-relaxed" data-axis="edit-impact">變更出招後，對手的招式將由系統重新安排。</p>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" className="pointer-coarse:min-h-11" onClick={onCopy}>
          <CopyPlus className="mr-1 size-4" />
          另存並編輯
        </Button>
        <Button className="pointer-coarse:min-h-11" onClick={onConfirm} data-axis="edit-confirm">
          <Pencil className="mr-1 size-4" />
          開始編輯
        </Button>
      </div>
    </AxisDialog>
  );
}

/** 同一支影片已經存過一份 (2026-12-23): 開啟那一份, 或還是再存一份 */
export function SavedCopyDialog({ open, onOpenChange, onOpen, onAgain }: { open: boolean; onOpenChange: (o: boolean) => void; onOpen: () => void; onAgain: () => void }) {
  return (
    <AxisDialog open={open} onOpenChange={onOpenChange} title="存到我的軸">
      <p className="text-sm leading-relaxed">已有一份，要開啟嗎？</p>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" className="pointer-coarse:min-h-11" onClick={onAgain}>
          <CopyPlus className="mr-1 size-4" />
          另存一份
        </Button>
        <Button className="pointer-coarse:min-h-11" onClick={onOpen}>開啟</Button>
      </div>
    </AxisDialog>
  );
}

/** 標題列: 編輯 / 完成 */
export function EditToggle({ editing, onEdit, onDone }: { editing: boolean; onEdit: () => void; onDone: () => void }) {
  return (
    <Button
      size="sm"
      variant="outline"
      data-axis="edit-toggle"
      className="mr-1 h-8 px-2.5 pointer-coarse:min-h-10"
      onClick={editing ? onDone : onEdit}
    >
      {editing ? <Check className="mr-1 size-3.5" /> : <Pencil className="mr-1 size-3.5" />}
      {editing ? "完成" : "編輯"}
    </Button>
  );
}

/** 引擎更新過, 重算出來跟存的分數不一樣: 不自動蓋掉, 按了才換 (「刷新計算機」) */
export function RecalcButton({ drift, onApply }: { drift: ScoreDrift; onApply: () => void }) {
  const pct = drift.from ? (drift.to / drift.from - 1) * 100 : 0;
  return (
    <button
      type="button"
      data-axis="recalc"
      onClick={onApply}
      title={`重算: ${wan(drift.from)} → ${wan(drift.to)}`}
      aria-label={`重算 ${wan(drift.from)} → ${wan(drift.to)}`}
      className="mr-1 inline-flex h-8 items-center gap-1 rounded-lg px-1.5 text-xs font-medium tabular-nums text-amber-700 transition-colors hover:bg-(--ax-fill-2) pointer-coarse:min-h-10 dark:text-amber-400"
    >
      <RefreshCw className="size-3.5" />
      {pct > 0 ? "+" : "−"}
      {Math.abs(pct).toFixed(1)}%
    </button>
  );
}
