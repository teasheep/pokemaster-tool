"use client";

// 排軸頁標題列: 儲存 / 重算, 還有「已有一份」那個視窗 (2026-12-23 編輯鎖與編輯前的確認視窗拿掉: 使用者「一起改 該推翻的東西就要推翻」)
import { CopyPlus, Loader2, RefreshCw, Save } from "lucide-react";

import { AxisDialog } from "@/components/axis/dialog";
import { Button } from "@/components/ui/button";
import { wan } from "./format";

/** 存的分數 → 用現在的引擎重算的 (沒有不一樣 = null) */
export type ScoreDrift = { from: number; to: number };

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

/** 自己的軸: 沒有要存的東西 = 灰的 */
export function SaveButton({ dirty, saving, onSave }: { dirty: boolean; saving: boolean; onSave: () => void }) {
  return (
    <Button
      size="sm"
      variant={dirty ? "default" : "outline"}
      data-axis="save"
      className="ml-1 h-8 px-2.5 pointer-coarse:min-h-10"
      disabled={!dirty || saving}
      onClick={onSave}
    >
      {saving ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : <Save className="mr-1 size-3.5" />}
      儲存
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
