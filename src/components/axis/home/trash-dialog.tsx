"use client";

// 「最近刪除」(0096, 2026-12-23): 刪掉的軸 30 天內可以還原; 新刪的在前, 每一份寫剩幾天
import { RotateCcw } from "lucide-react";

import { TypeIcon } from "@/components/sync-pair-badges";
import { Button } from "@/components/ui/button";
import type { ClientPairRecord } from "@/lib/pairs/types";

import { AxisDialog } from "../dialog";
import { typeOfId } from "../team/team-state";
import { AxisFaces } from "./axis-card";
import type { TrashCard } from "./card-data";
import { defaultTitle } from "./stage-text";

export function TrashDialog({ open, onOpenChange, cards, byId, busy, onRestore }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cards: TrashCard[];
  byId: Map<string, ClientPairRecord>;
  busy: boolean;
  onRestore: (id: string) => void;
}) {
  return (
    <AxisDialog open={open} onOpenChange={onOpenChange} title="最近刪除">
      {cards.length ? (
        <ul className="divide-y divide-(--ax-line)">
          {cards.map((c) => {
            const ty = typeOfId(c.label.weakId);
            const stage = defaultTitle(c.label);
            const title = c.title.trim() || stage;
            return (
              <li key={c.id} data-axis="trash-row" className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 py-2.5">
                <span className="col-span-2 flex min-w-0 items-center gap-2">
                  {ty && <TypeIcon type={ty} className="size-5 shrink-0" />}
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold leading-5">{title}</span>
                    {title !== stage && <span className="block truncate text-xs leading-4 text-(--ax-sub)">{stage}</span>}
                  </span>
                  <span className="ml-auto shrink-0 text-xs tabular-nums text-(--ax-sub)">剩 {c.daysLeft} 天</span>
                </span>
                <AxisFaces faces={c.faces} byId={byId} />
                <Button size="sm" variant="outline" className="pointer-coarse:min-h-10" disabled={busy} onClick={() => onRestore(c.id)}>
                  <RotateCcw className="mr-1 size-3.5" />
                  還原
                </Button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="py-8 text-center text-sm text-(--ax-sub)">尚無刪除的排軸</p>
      )}
    </AxisDialog>
  );
}
