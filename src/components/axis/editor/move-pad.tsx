"use client";

// 排軸頁: 出招鍵 —— 點一下 = 加一招 (選了某一招 = 加在它後面, 沒選 = 加在最後)
//   桌機: 三對各一排, 鍵換行 (右欄夠高)
//   手機: 黏在底部, 一次只放一對 (上面三顆頭像切換), 鍵換行; 可以收起來看整張出招表 (lamb 12/10: 原本橫捲被切掉、佔掉 1/3 螢幕)
//   拍招排第一顆 (原本在最後面, 手機上一進來看不到)
import { useState } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";

import { cardImageUrl } from "@/components/sync-pair-card";
import type { AxisDoc } from "@/lib/axis/doc";
import type { Cmd, EnginePair } from "@/lib/axis/engine-types";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";
import { ACTOR_BAR, ACTOR_SOFT } from "./format";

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
  const [active, setActive] = useState(0);
  const [folded, setFolded] = useState(false);
  if (!doc.team.length) return null;
  const cur = Math.min(active, doc.team.length - 1);

  const face = (k: number, cls: string) => {
    const rec = catalogById.get(doc.team[k].id);
    return rec ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={cardImageUrl(rec)} alt="" className={cn("rounded-md object-cover object-top", cls)} />
    ) : (
      <span className={cn("block rounded-md bg-muted", cls)} />
    );
  };

  return (
    <div data-axis="move-pad" className="rounded-xl border bg-card/95 p-2 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-card/85">
      {/* 上面一排: 手機的三顆頭像 (切換) + 加在哪裡 + 收起 */}
      <div className={cn("flex items-center gap-1.5", !folded && "max-lg:mb-1.5", after == null && "lg:hidden", after != null && "lg:mb-1.5")}>
        {doc.team.map((p, k) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              setActive(k);
              setFolded(false);
            }}
            title={pairs[k]?.name}
            aria-label={`出招鍵: ${pairs[k]?.name ?? `第 ${k + 1} 對`}`}
            aria-pressed={k === cur && !folded}
            className={cn("relative grid size-11 shrink-0 place-items-center rounded-lg lg:hidden", k === cur && !folded ? "bg-accent" : "opacity-60")}
          >
            {face(k, "size-9")}
            {k === cur && !folded && <span className={cn("absolute inset-x-2 -bottom-0.5 h-1 rounded-full", ACTOR_BAR[k])} />}
          </button>
        ))}
        {after != null ? (
          <button type="button" onClick={onClearAfter} className="flex min-w-0 flex-1 items-center gap-1 rounded-md px-1 text-xs text-muted-foreground hover:bg-accent max-lg:min-h-11" title="改成加在最後">
            <span className="truncate">加在第 {after + 1} 招後面</span>
            <X className="ml-auto size-3.5 shrink-0" />
          </button>
        ) : (
          <span className="flex-1 truncate px-1 text-xs text-muted-foreground lg:hidden">加在最後</span>
        )}
        <button
          type="button"
          onClick={() => setFolded((f) => !f)}
          aria-label={folded ? "展開出招鍵" : "收起出招鍵"}
          className="grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-accent lg:hidden"
        >
          {folded ? <ChevronUp className="size-5" /> : <ChevronDown className="size-5" />}
        </button>
      </div>

      <div className={cn("space-y-1.5", folded && "max-lg:hidden")}>
        {doc.team.map((p, k) => {
          const e = pairs[k]?.id === p.id ? pairs[k] : null;
          return (
            <div key={k} className={cn("flex items-start gap-1.5", k !== cur && "max-lg:hidden")}>
              <span className="shrink-0 max-lg:hidden" title={e?.name}>
                {face(k, "size-9")}
              </span>
              <div className="flex min-w-0 flex-1 flex-wrap gap-1">
                {e ? (
                  <>
                    <Key k={k} title={`${e.sync.name}${e.sync.desc ? `\n${e.sync.desc}` : ""}`} onClick={() => onAdd({ actor: k, sync: true, wait: true })} strong>
                      拍招
                    </Key>
                    {e.moves.map((m) => (
                      <Key key={m.moveId} k={k} title={`${m.name}${m.desc ? `\n${m.desc}` : ""}`} onClick={() => onAdd({ actor: k, moveId: m.moveId })}>
                        <span className="max-w-[7.5rem] truncate">{m.name}</span>
                        {m.gauge > 0 && <span className="rounded bg-foreground/10 px-1 text-[10px] tabular-nums">{m.gauge}</span>}
                        {m.uses != null && <span className="text-[10px] text-muted-foreground">×{m.uses}</span>}
                      </Key>
                    ))}
                  </>
                ) : (
                  <span className="skeleton h-9 w-48 rounded-lg" />
                )}
              </div>
            </div>
          );
        })}
      </div>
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
