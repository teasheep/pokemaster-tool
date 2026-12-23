"use client";

// 編輯鎖 (2026-12-22 使用者:「讓使用者知道一編輯順序或什麼 就會影響到什麼 然後讓他們確定之後才能編輯 不然很容易不小心動到」
//   「確認視窗跳了 點了以後 就可以無限編輯」): 自己的軸打開時先鎖著 → 編輯 → 這個視窗 (只跳這一次) → 之後隨便改, 完成 = 鎖回去
//   只列這一份軸真的會動到的 (history.ts 的 editImpact); 不是每一招都問
import { Check, CopyPlus, History, Pencil, RefreshCw } from "lucide-react";

import { AxisDialog } from "@/components/axis/dialog";
import { Button } from "@/components/ui/button";
import type { AxisDoc } from "@/lib/axis/doc";
import { editImpact } from "@/lib/axis/history";
import { cn } from "@/lib/utils";
import { wan } from "./format";

/** 存的分數 → 用現在的引擎重算的 (沒有不一樣 = null) */
export type ScoreDrift = { from: number; to: number };

export function EditGateDialog({
  open, onOpenChange, doc, drift, onConfirm, onCopy,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  doc: AxisDoc;
  drift: ScoreDrift | null;
  onConfirm: () => void;
  onCopy: () => void;
}) {
  const items = editImpact(doc);
  return (
    <AxisDialog open={open} onOpenChange={onOpenChange} title="編輯這份軸">
      <ul className="space-y-3 text-sm leading-relaxed" data-axis="edit-impact">
        {items.map((x) => (
          <li key={x.text} className={cn(x.strong && "font-semibold text-(--ax-foe)")}>{x.text}</li>
        ))}
        {drift && (
          <li className="tabular-nums">
            分數會重算：{wan(drift.from)} → <span className="font-semibold">{wan(drift.to)}</span>
          </li>
        )}
        <li className="flex items-start gap-2 border-t border-(--ax-line) pt-3 text-(--ax-sub)">
          <History aria-hidden className="mt-1 size-3.5 shrink-0" />
          現在這一版會先存進歷史紀錄，改壞了可以還原。
        </li>
      </ul>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" className="pointer-coarse:min-h-11" onClick={onCopy}>
          <CopyPlus className="mr-1 size-4" />
          另存一份來改
        </Button>
        <Button className="pointer-coarse:min-h-11" onClick={onConfirm} data-axis="edit-confirm">
          <Pencil className="mr-1 size-4" />
          開始編輯
        </Button>
      </div>
    </AxisDialog>
  );
}

/** 標題列: 編輯 / 完成 */
export function EditToggle({ editing, onEdit, onDone }: { editing: boolean; onEdit: () => void; onDone: () => void }) {
  return (
    <Button
      size="sm"
      variant={editing ? "default" : "outline"}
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
