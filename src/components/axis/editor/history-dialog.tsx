"use client";

// 歷史紀錄 (0095; 2026-12-22 使用者:「最好加個歷史紀錄功能」): 一列一版 = 時間 | 改了什麼 | 分數; 點「還原」= 換回那一版 (現在這一份先留一版, 還可以再換回來)
//   「改了什麼」= 那一版跟更早一版比 (axisDiff), 不另外存
import { useEffect, useState } from "react";
import { Loader2, RotateCcw } from "lucide-react";

import { errText } from "@/lib/error-text";
import { AxisDialog } from "@/components/axis/dialog";
import { Button } from "@/components/ui/button";
import type { AxisDoc } from "@/lib/axis/doc";
import { axisDiff, type AxisVersion } from "@/lib/axis/history";
import { formatTaipeiDateTime } from "@/lib/gym/pairs-updated";
import { cn } from "@/lib/utils";
import { wan } from "./format";

export function HistoryDialog({
  open, onOpenChange, doc, score, load, onRestore,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** 現在這一份 */
  doc: AxisDoc;
  score: number | null;
  load: () => Promise<AxisVersion[]>;
  onRestore: (v: AxisVersion) => void;
}) {
  const [list, setList] = useState<AxisVersion[] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!open) return;
    let alive = true;
    load().then(
      (v) => alive && (setList(v), setErr("")),
      (e: unknown) => alive && (setList([]), setErr(errText(e) ?? "讀取失敗")),
    );
    return () => {
      alive = false;
    };
  }, [open, load]);

  // 最近一版跟現在一樣 (剛按編輯還沒改) = 不重複列
  const old = (list ?? []).filter((v, i) => i > 0 || axisDiff(v.doc, doc).length > 0);
  const rows: { key: string; at: string | null; doc: AxisDoc; score: number | null; v: AxisVersion | null }[] = [
    { key: "now", at: null, doc, score, v: null },
    ...old.map((v) => ({ key: v.id, at: v.at, doc: v.doc, score: v.score, v })),
  ];
  return (
    <AxisDialog open={open} onOpenChange={onOpenChange} title="歷史紀錄">
      {!list ? (
        <div className="grid h-24 place-items-center text-(--ax-sub)">
          <Loader2 aria-label="載入中" className="size-5 animate-spin" />
        </div>
      ) : err ? (
        <p className="py-6 text-center text-sm text-destructive">讀取失敗：{err}</p>
      ) : (
        <ol className="divide-y divide-(--ax-line)" data-axis="history">
          {rows.map((r, i) => {
            const prev = rows[i + 1];
            const diff = prev ? axisDiff(prev.doc, r.doc) : [];
            const d = prev?.score && r.score != null ? r.score - prev.score : 0;
            return (
              <li key={r.key} className="flex items-center gap-3 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <p className={cn("tabular-nums", r.v ? "text-(--ax-sub)" : "font-semibold")}>{r.v ? formatTaipeiDateTime(r.at) : "目前版本"}</p>
                  <p className="break-words">{prev ? diff.join("、") || "重新計算分數" : "最早版本"}</p>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <p className="font-medium">{r.score == null ? "—" : wan(r.score)}</p>
                  {Math.abs(d) >= 1 && (
                    <p className={cn("text-xs", d > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-(--ax-foe)")}>
                      {d > 0 ? "+" : "−"}
                      {wan(Math.abs(d))}
                    </p>
                  )}
                </div>
                {r.v ? (
                  <Button size="sm" variant="outline" className="h-8 shrink-0 pointer-coarse:min-h-11" onClick={() => onRestore(r.v!)}>
                    <RotateCcw className="mr-1 size-3.5" />
                    還原
                  </Button>
                ) : (
                  <span className="w-[4.75rem] shrink-0" />
                )}
              </li>
            );
          })}
        </ol>
      )}
    </AxisDialog>
  );
}
