"use client";

// 清單一列的標籤 + 展開那一塊的細節 (2026-12-27 使用者:「困難與否應該是搶拍次數 最後幾動能不能打得出來 … 跟運氣有一點容易搞混」
//   「標籤也做清楚一點 然後加上可以點擊查看細節」)
//   三種, 長相分開: 操作 = 填色 (難易度 / 搶拍 / 剩幾秒) · 運氣 = 外框 + 骰子 (機率 / 開場重開 / 異常) · 條件 = 只有圖和字 (接力 / 指定裝備 / 寶3 以下)
//   每一顆都是鈕: 點了 = 展開那一列, 停在那一段 (操作 / 運氣 / 裝備 / 開場)
import { useEffect, useState } from "react";
import { ArrowRight, Dices, Hexagon, Repeat2, RotateCcw, Shirt, Timer, Zap } from "lucide-react";

import { battleIconSrc } from "@/lib/axis/status-icons";
import { readDetail, type AxisDetail } from "@/lib/axis/detail";
import { EASE_LABELS, EASES, isTight, oddsLines, oddsShown, oddsText, TAG_LABELS, type AxisEase, type AxisTag } from "@/lib/axis/odds";
import { cn } from "@/lib/utils";

import { hpPctShown } from "@/lib/axis/hp";
import type { ClientPairRecord } from "@/lib/pairs/types";

import { carryItems, StatusBadge, statusItem } from "../editor/live-state";
import { PairFace } from "../face";
import { GearNotes } from "../team/gear-set";
import type { AxisCardData } from "./card-data";

/** 展開那一塊的哪一段 */
export type RowPart = "op" | "luck" | "gear" | "opening" | "damage";
export const partId = (key: string, part: RowPart) => `axis-${key.replace(/[^\w-]/g, "_")}-${part}`;

const LUCK_TAGS: readonly AxisTag[] = ["restart", "status"];
const COND_PART: Partial<Record<AxisTag, RowPart>> = { gear: "gear", relay: "opening" };
const ICON = "size-3.5 shrink-0";

/** 難易度的圖 = 三格量條 */
function EaseBars({ ease }: { ease: AxisEase }) {
  const n = EASES.indexOf(ease) + 1;
  return (
    <span aria-hidden className="flex h-3 items-end gap-[2px]">
      {[1, 2, 3].map((k) => (
        <span key={k} className={cn("w-[3px] rounded-[1px] bg-current", k > n && "opacity-25")} style={{ height: `${4 + k * 2.6}px` }} />
      ))}
    </span>
  );
}

const LOOK = {
  op: "bg-(--ax-fill-2) font-medium hover:bg-(--ax-fill-3)",
  hard: "bg-(--ax-foe-wash) font-medium text-(--ax-foe) hover:bg-(--ax-foe)/20",
  luck: "ring-1 ring-inset ring-foreground/20 hover:bg-(--ax-fill-2)",
  cond: "px-1! text-(--ax-sub) hover:bg-(--ax-fill-2) hover:text-foreground",
};
function Tag({ look, icon, onClick, children }: { look: keyof typeof LOOK; icon: React.ReactNode; onClick?: () => void; children: React.ReactNode }) {
  const cls = cn("relative z-10 inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs tabular-nums transition-colors duration-150", LOOK[look]);
  // 觸控: 看得到的大小不變, 按得到的地方上下各多一點
  return onClick ? (
    <button type="button" onClick={onClick} className={cn(cls, "after:absolute after:inset-x-0 after:-inset-y-1 pointer-coarse:h-7 pointer-coarse:after:-inset-y-1.5")}>
      {icon}
      {children}
    </button>
  ) : (
    <span className={cls}>
      {icon}
      {children}
    </span>
  );
}

export function RowTags({ card, onOpen, className }: { card: AxisCardData; onOpen?: (part: RowPart) => void; className?: string }) {
  const o = card.odds;
  if (!o) return null;
  const go = (part: RowPart) => (onOpen ? () => onOpen(part) : undefined);
  const cond = o.tags.filter((t) => !LUCK_TAGS.includes(t));
  return (
    <span className={cn("flex min-w-0 flex-wrap items-center gap-1.5", className)}>
      <Tag look={o.ease === "hard" ? "hard" : "op"} icon={<EaseBars ease={o.ease} />} onClick={go("op")}>{EASE_LABELS[o.ease]}</Tag>
      {o.op.races.length > 0 && <Tag look="op" icon={<Zap className={ICON} />} onClick={go("op")}>搶拍 {o.op.races.length}</Tag>}
      {isTight(o.op) && <Tag look="op" icon={<Timer className={ICON} />} onClick={go("op")}>剩 {o.op.tail!.left.toFixed(1)} 秒</Tag>}
      <Tag look="luck" icon={<Dices className={ICON} />} onClick={go("luck")}>{oddsText(o.p)}</Tag>
      {o.tags.includes("restart") && <Tag look="luck" icon={<RotateCcw className={ICON} />} onClick={go("luck")}>{TAG_LABELS.restart}</Tag>}
      {o.tags.includes("status") && (
        // eslint-disable-next-line @next/next/no-img-element
        <Tag look="luck" icon={<img src={battleIconSrc("abnormal_paralysis")} alt="" className="size-4" />} onClick={go("luck")}>{TAG_LABELS.status}</Tag>
      )}
      {cond.map((t) => (
        <Tag key={t} look="cond" icon={t === "gear" ? <Shirt className={ICON} /> : t === "relay" ? <Repeat2 className={ICON} /> : <Hexagon className={ICON} />} onClick={go(COND_PART[t] ?? "damage")}>
          {TAG_LABELS[t]}
        </Tag>
      ))}
    </span>
  );
}

// ---- 展開那一塊

/** 看過的 (這個分頁裡收起來再展開不重抓) */
const seen = new Map<string, AxisDetail | null>();
/** 裝備 / 開場: 展開時才拿 */
export function useAxisDetail(card: AxisCardData, open: boolean): { detail: AxisDetail | null; loading: boolean } {
  const [, bump] = useState(0);
  const need = open && !seen.has(card.key);
  useEffect(() => {
    if (!need) return;
    const qs = card.id ? `id=${encodeURIComponent(card.id)}` : card.videoId ? `video=${encodeURIComponent(card.videoId)}` : null;
    if (!qs) return;
    let alive = true;
    fetch(`/api/axis/detail?${qs}`)
      .then(async (r) => (r.ok ? readDetail(await r.json()) : null))
      .catch(() => null)
      .then((d) => {
        seen.set(card.key, d);
        if (alive) bump((n) => n + 1);
      });
    return () => {
      alive = false;
    };
  }, [need, card.key, card.id, card.videoId]);
  return { detail: seen.get(card.key) ?? null, loading: need };
}

/** 一段: 左邊名稱, 右邊內容; 從標籤點進來的那一段亮一下 */
export function Part({ id, label, on, children }: { id: string; label: string; on: boolean; children: React.ReactNode }) {
  return (
    <section id={id} className={cn("grid scroll-mt-32 grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 rounded-md px-2 py-2 text-xs transition-colors duration-300", on && "bg-(--ax-fill-3)")}>
      <h3 className="leading-5 text-(--ax-sub)">{label}</h3>
      <div className="min-w-0 leading-5">{children}</div>
    </section>
  );
}

/** 第幾招 = 那一對的小卡面 + 招式名 (拍招 = 遊戲的圖); 還沒讀到 = 位置留著 */
function MoveAt({ card, byId, move }: { card: AxisCardData; byId: Map<string, ClientPairRecord>; move: AxisDetail["moves"][number] | undefined }) {
  const face = move && card.faces[move[0]];
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <PairFace rec={face ? byId.get(face.pairId) : undefined} rarity={face?.star ?? undefined} className="size-5 shrink-0" />
      {move?.[1] === null ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/reference/ui/sync_icon.webp" alt="拍招" title="拍招" className="size-4 shrink-0" />
      ) : (
        <span className="truncate" title={move?.[1]}>{move?.[1]}</span>
      )}
    </span>
  );
}

/** 第 N 招 + 是哪一招 */
const StepAt = ({ card, byId, i, detail }: { card: AxisCardData; byId: Map<string, ClientPairRecord>; i: number; detail: AxisDetail | null }) => (
  <span className={cn("inline-flex items-center gap-1.5", detail?.moves[i]?.[1] === null ? "shrink-0" : "min-w-10")}>
    <span className="shrink-0 tabular-nums text-(--ax-sub)">{i + 1}</span>
    <MoveAt card={card} byId={byId} move={detail?.moves[i]} />
  </span>
);

export function RowDetails({ card, byId, detail, loading, part }: { card: AxisCardData; byId: Map<string, ClientPairRecord>; detail: AxisDetail | null; loading: boolean; part: RowPart | null }) {
  const o = card.odds;
  const lines = o && oddsShown(o.p) < 100 ? oddsLines(o) : [];
  return (
    <div>
      {o && (
        <Part id={partId(card.key, "op")} label="操作" on={part === "op"}>
          <span className={cn("inline-flex items-center gap-1.5 font-medium", o.ease === "hard" && "text-(--ax-foe)")}>
            <EaseBars ease={o.ease} />
            {EASE_LABELS[o.ease]}
          </span>
          {(o.op.races.length > 0 || o.op.tail) && (
            <ul className="mt-0.5 space-y-0.5" data-axis="op-lines">
              {o.op.races.map((r) => (
                <li key={r.i} className="flex min-h-6 items-center gap-x-2 max-sm:flex-wrap">
                  <span className="inline-flex w-14 shrink-0 items-center gap-1 whitespace-nowrap text-(--ax-sub)">
                    <Zap className="size-3" />
                    搶拍
                  </span>
                  <StepAt card={card} byId={byId} i={r.i} detail={detail} />
                  <ArrowRight className="size-3 shrink-0 text-(--ax-faint)" />
                  <StepAt card={card} byId={byId} i={r.n} detail={detail} />
                  {(r.left != null || r.ko === false) && (
                    <span className="ml-auto shrink-0 whitespace-nowrap text-(--ax-sub)">
                      未搶到 <b className="font-medium tabular-nums text-foreground">{r.ko === false ? "未打倒" : `${Math.round(r.left! * 100)}%`}</b>
                    </span>
                  )}
                </li>
              ))}
              {o.op.tail && (
                <li className="flex min-h-6 items-center gap-2">
                  <span className="inline-flex w-14 shrink-0 items-center gap-1 whitespace-nowrap text-(--ax-sub)">
                    <Timer className="size-3" />
                    收尾
                  </span>
                  <StepAt card={card} byId={byId} i={o.op.tail.i} detail={detail} />
                  <span className="ml-auto shrink-0 whitespace-nowrap tabular-nums">
                    <b className={cn("font-medium", isTight(o.op) && "text-(--ax-foe)")}>剩 {o.op.tail.left.toFixed(1)} 秒</b>
                    <span className="ml-2 text-(--ax-sub)">{Math.round(o.op.tail.share * 100)}% 傷害</span>
                  </span>
                </li>
              )}
            </ul>
          )}
        </Part>
      )}
      {o && (
        <Part id={partId(card.key, "luck")} label="運氣" on={part === "luck"}>
          <span className="font-medium tabular-nums">{oddsText(o.p)}</span>
          {lines.length > 0 && (
            <ul className="mt-0.5 space-y-0.5" data-axis="odds-keys">
              {lines.map((l) => (
                <li key={l.key} className="flex min-h-6 items-center gap-2">
                  {l.at && <span className="w-14 shrink-0 whitespace-nowrap tabular-nums text-(--ax-sub)">{l.at}</span>}
                  {l.i != null && <MoveAt card={card} byId={byId} move={detail?.moves[l.i]} />}
                  <span className="shrink-0">{l.name}</span>
                  <span className="ml-auto shrink-0 font-medium tabular-nums">{l.p}</span>
                  {l.note && <span className="shrink-0 tabular-nums text-(--ax-sub)">{l.note}</span>}
                </li>
              ))}
            </ul>
          )}
        </Part>
      )}
      {loading && (
        <Part id={partId(card.key, "gear")} label="裝備" on={false}>
          <span className="skeleton my-1 block h-3 w-40 rounded" />
        </Part>
      )}
      {detail?.gear && (
        <Part id={partId(card.key, "gear")} label="裝備" on={part === "gear"}>
          <span className="flex flex-wrap gap-x-3">
            {detail.gear.values.map((v) => (
              <span key={v.name} className="inline-flex items-center gap-1 whitespace-nowrap">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={v.icon} alt="" className="size-4 object-contain" />
                {v.name} <b className="font-medium tabular-nums">{v.value}</b>
              </span>
            ))}
          </span>
          {detail.gear.notes.length > 0 && <GearNotes notes={detail.gear.notes} className="mt-0.5 text-xs leading-5" />}
        </Part>
      )}
      {detail && (detail.opening.length > 0 || detail.cheer) && (
        <Part id={partId(card.key, "opening")} label="開場" on={part === "opening"}>
          {detail.opening.map(({ foe, carry }) => {
            const down = carry.hpPct != null && carry.hpPct <= 0;
            return (
              <span key={foe} className="flex min-h-6 items-center gap-2">
                <span className="shrink-0 text-(--ax-sub)">{foe}</span>
                {!down && <span className="w-9 shrink-0 font-medium tabular-nums">{hpPctShown(carry.hpPct ?? 100)}%</span>}
                <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                  {(down ? [statusItem("倒下")] : carryItems(carry, foe)).map((it) => (
                    <StatusBadge key={it.key} it={it} size={20} />
                  ))}
                </span>
              </span>
            );
          })}
          {detail.cheer && <span className="block">聲援</span>}
        </Part>
      )}
    </div>
  );
}
