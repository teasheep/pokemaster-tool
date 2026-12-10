"use client";

// 排軸頁: 出招鍵 —— 一對一排, 點一下 = 加一招 (選了某一招 = 加在它後面, 沒選 = 加在最後)
import { X } from "lucide-react";

import { cardImageUrl } from "@/components/sync-pair-card";
import type { AxisDoc } from "@/lib/axis/doc";
import type { Cmd, EnginePair } from "@/lib/axis/engine-types";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";
import { ACTOR_SOFT } from "./format";

export function MovePad({
  doc, pairs, catalogById, after, onAdd, onClearAfter,
}: {
  doc: AxisDoc;
  pairs: EnginePair[];
  catalogById: Map<string, ClientPairRecord>;
  /** 加在第幾招後面 (null = 最後) */
  after: number | null;
  onAdd: (cmd: Cmd) => void;
  onClearAfter: () => void;
}) {
  if (!doc.team.length) return null;
  return (
    <div data-axis="move-pad" className="space-y-1.5 rounded-xl border bg-card/95 p-2 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-card/85">
      {after != null && (
        <button type="button" onClick={onClearAfter} className="flex w-full items-center gap-1 rounded-md px-1 text-xs text-muted-foreground hover:bg-accent" title="改成加在最後">
          加在第 {after + 1} 招後面
          <X className="ml-auto size-3.5" />
        </button>
      )}
      {doc.team.map((p, k) => {
        const e = pairs[k]?.id === p.id ? pairs[k] : null;
        const rec = catalogById.get(p.id);
        return (
          <div key={k} className="flex items-center gap-1.5">
            {rec ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={cardImageUrl(rec)} alt="" title={e?.name} className="size-9 shrink-0 rounded-md object-cover object-top" />
            ) : (
              <span className="size-9 shrink-0 rounded-md bg-muted" />
            )}
            <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto pb-0.5 [scrollbar-width:thin] lg:flex-wrap lg:overflow-visible">
              {e ? (
                <>
                  {e.moves.map((m) => (
                    <Key key={m.moveId} k={k} title={`${m.name}${m.desc ? `\n${m.desc}` : ""}`} onClick={() => onAdd({ actor: k, moveId: m.moveId })}>
                      <span className="max-w-[7.5rem] truncate">{m.name}</span>
                      {m.gauge > 0 && <span className="rounded bg-foreground/10 px-1 text-[10px] tabular-nums">{m.gauge}</span>}
                      {m.uses != null && <span className="text-[10px] text-muted-foreground">×{m.uses}</span>}
                    </Key>
                  ))}
                  <Key k={k} title={`${e.sync.name}${e.sync.desc ? `\n${e.sync.desc}` : ""}`} onClick={() => onAdd({ actor: k, sync: true, wait: true })} strong>
                    拍招
                  </Key>
                </>
              ) : (
                <span className="skeleton h-9 w-48 rounded-lg" />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Key({ k, onClick, title, strong, children }: { k: number; onClick: () => void; title?: string; strong?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border px-2.5 text-xs transition-transform active:scale-95 pointer-coarse:h-11",
        ACTOR_SOFT[k] ?? "bg-muted",
        strong && "font-semibold",
      )}
    >
      {children}
    </button>
  );
}
