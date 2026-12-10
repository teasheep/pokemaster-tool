"use client";

// 排軸工具首頁: 一份軸一張卡 (mango, 2026-12-10)
//   上: 弱點屬性 + 關卡 (種類 / 期別 / 第幾關 / 輪與券) + 權限 (影片軸: 複製)
//   中: 標題 + 三對拍組 (這份軸的寶數與星數; 長相跟隊伍庫的隊伍卡一樣)
//   下: 分數 / 作者 (影片軸: 頻道) / 影片連結
//   整張卡可點 (標題那一個連結撐滿整張卡); 卡上其他按鈕疊在它上面 (z-10), 不要把按鈕塞進 <a> 裡
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Copy, Link2, Loader2, Lock, MoreHorizontal, Play, Users } from "lucide-react";

import { MemberAvatar, memberLabel } from "@/components/gym/member-card";
import { SyncPairCard } from "@/components/sync-pair-card";
import { TypeIcon } from "@/components/sync-pair-badges";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { VISIBILITY_LABELS, type AxisVisibility } from "@/lib/axis/rows";
import { pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";

import { typeOfId } from "../team/team-state";
import type { AxisCardData } from "./card-data";

const VIS_ICON: Record<AxisVisibility, typeof Lock> = { private: Lock, gym: Users, link: Link2 };
const FORK_HINT = "複製一份變成自己的";

/** 三對拍組 —— 跟隊伍庫的 TeamPairs 同一個長相 (96px 卡 + 兩行名字, 沒滿三對畫虛線空格);
 *  不直接用 TeamPairs 是因為軸的練度可能「沒改過」(= 引擎預設, 不標寶數), 而且要畫這份軸的星數 */
export function AxisFaces({ faces, byId }: { faces: AxisCardData["faces"]; byId: Map<string, ClientPairRecord> }) {
  return (
    <div className="flex gap-2 overflow-x-auto">
      {faces.map((f, k) => {
        const rec = byId.get(f.pairId);
        if (!rec) {
          return (
            <div key={k} className="flex w-24 shrink-0 flex-col items-center gap-0.5">
              <div className="aspect-square w-full rounded-xl border bg-muted/40" />
              <span className="h-[2.5em] text-[10px] text-muted-foreground max-sm:text-xs">?</span>
            </div>
          );
        }
        const awaken = (f.grade ?? 0) > 5;
        return (
          <div key={k} className="flex w-24 shrink-0 flex-col items-center gap-0.5">
            <SyncPairCard
              pair={rec}
              size="sm"
              showName={false}
              minimal
              promotion={f.star ?? undefined}
              potential={f.grade == null ? null : Math.min(5, Math.max(1, f.grade))}
              superAwakening={awaken ? Math.min(5, (f.grade ?? 0) - 5) : 0}
              awakenable={rec.hasAwakening}
            />
            <span className="line-clamp-2 h-[2.5em] w-24 text-center text-[10px] leading-tight text-muted-foreground max-sm:text-xs" title={pairName(rec)}>
              {pairName(rec)}
            </span>
          </div>
        );
      })}
      {Array.from({ length: Math.max(0, 3 - faces.length) }, (_, k) => (
        <div key={`empty-${k}`} className="flex w-24 shrink-0 flex-col items-center gap-0.5">
          <div className="aspect-square w-full rounded-xl border-2 border-dashed" />
          {/* 字級要跟有名字的那格一樣 —— 2.5em 吃的是這裡的字級, 沒寫就是 16px 的 2.5 倍, 整張卡高一截 */}
          <span className="h-[2.5em] text-[10px] max-sm:text-xs" />
        </div>
      ))}
    </div>
  );
}

export function AxisCard({
  card,
  byId,
  onFork,
  forking = false,
  locked = false,
  onRename,
  onDelete,
}: {
  card: AxisCardData;
  byId: Map<string, ClientPairRecord>;
  /** 影片軸: 複製一份變成自己的 → 進排軸頁 */
  onFork?: (card: AxisCardData) => void;
  /** 這一張正在複製 (轉圈到新頁面出來) */
  forking?: boolean;
  /** 別張正在複製: 先不給按 */
  locked?: boolean;
  /** 我的軸才有 */
  onRename?: (card: AxisCardData, title: string) => void;
  onDelete?: (card: AxisCardData) => void;
}) {
  const { label } = card;
  const ty = typeOfId(label.weakId);
  const Vis = card.visibility ? VIS_ICON[card.visibility] : null;
  const [editing, setEditing] = useState(false);
  const stageLine = [label.modeLabel, label.period, label.stage, label.round].filter(Boolean).join(" · ");
  const title = card.title.trim() || stageLine;

  return (
    <article
      aria-busy={forking || undefined}
      className={cn(
        "group relative flex min-w-0 flex-col gap-2 rounded-xl border-2 border-border bg-card p-2.5 transition-[border-color,box-shadow,transform,opacity] hover:border-primary/50 hover:shadow-sm has-[a.stretch:active,button.stretch:active]:scale-[0.99]",
        locked && !forking && "opacity-60",
      )}
    >
      <header className="flex min-h-6 items-center gap-1.5 text-xs text-muted-foreground">
        {ty ? <TypeIcon type={ty} className="size-4" /> : null}
        <span className="min-w-0 flex-1 truncate" title={stageLine}>
          <span className="font-medium text-foreground">{label.modeLabel}</span>
          {[label.period, label.stage, label.round].filter(Boolean).map((s) => (
            <span key={s}> · {s}</span>
          ))}
        </span>
        {card.gymName ? <span className="max-w-24 shrink-0 truncate">{card.gymName}</span> : null}
        {Vis && card.visibility ? (
          <span className="relative z-10 shrink-0" title={VISIBILITY_LABELS[card.visibility]}>
            <Vis className="size-3.5" aria-label={VISIBILITY_LABELS[card.visibility]} />
          </span>
        ) : null}
        {card.kind === "video" ? (
          forking ? (
            <Loader2 className="size-3.5 shrink-0 animate-spin" aria-label="複製中" />
          ) : (
            <span className="relative z-10 shrink-0" title={FORK_HINT}>
              <Copy className="size-3.5" aria-hidden />
            </span>
          )
        ) : null}
        {onRename || onDelete ? <CardMenu card={card} onRename={() => setEditing(true)} onDelete={onDelete} /> : null}
      </header>

      {editing && onRename ? (
        <TitleInput
          initial={card.title}
          onDone={(t) => {
            setEditing(false);
            if (t !== null && t !== card.title) onRename(card, t);
          }}
        />
      ) : card.id ? (
        <Link
          href={`/axes/${card.id}`}
          prefetch={false}
          className="stretch truncate text-sm font-semibold after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
        >
          {title}
        </Link>
      ) : (
        <button
          type="button"
          onClick={() => onFork?.(card)}
          disabled={locked || forking}
          title={FORK_HINT}
          className="stretch truncate text-left text-sm font-semibold after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring disabled:cursor-default"
        >
          {title}
        </button>
      )}

      <AxisFaces faces={card.faces} byId={byId} />

      <footer className="flex min-h-7 items-center gap-2 text-xs">
        <span className="min-w-0 flex-1 truncate text-base font-bold tabular-nums">
          {card.score != null ? card.score.toLocaleString() : <span className="text-sm font-normal text-muted-foreground">—</span>}
        </span>
        {card.author ? (
          <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
            <MemberAvatar member={{ id: card.key, ...card.author }} size="sm" className="size-6 text-[10px]" />
            <span className="max-w-28 truncate">{memberLabel(card.author)}</span>
          </span>
        ) : card.channel ? (
          <span className="max-w-36 truncate text-muted-foreground" title={card.channel}>
            {card.channel}
          </span>
        ) : null}
        {card.videoUrl ? (
          <a
            href={card.videoUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="看影片"
            aria-label="看影片"
            className="relative z-10 -my-1 inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground pointer-coarse:-my-2 pointer-coarse:size-11"
          >
            <Play className="size-4 fill-current" />
          </a>
        ) : null}
      </footer>
    </article>
  );
}

/** 我的軸: 改名 / 刪除 (刪除要按兩下, 不跳對話框) */
function CardMenu({ card, onRename, onDelete }: { card: AxisCardData; onRename: () => void; onDelete?: (card: AxisCardData) => void }) {
  const [armed, setArmed] = useState(false);
  // 改名要等選單整個關掉才開輸入框: 選單開著時焦點被關在選單裡, 輸入框拿不到焦點 (打字沒反應、Enter 存不了)
  const renameNext = useRef(false);
  return (
    <DropdownMenu onOpenChange={(o) => !o && setArmed(false)}>
      {/* 手機放大成 44px, 用負邊距吃掉多出來的那截: 關卡列一律 24px 高, 跟骨架與沒有選單的卡一樣 */}
      <DropdownMenuTrigger
        aria-label="更多"
        className="relative z-10 -my-1 -mr-1 inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground pointer-coarse:-my-2.5 pointer-coarse:-mr-2.5 pointer-coarse:size-11"
      >
        <MoreHorizontal className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="min-w-32"
        onCloseAutoFocus={(e) => {
          if (!renameNext.current) return;
          renameNext.current = false;
          e.preventDefault(); // 焦點給輸入框, 不還給「更多」鈕
          onRename();
        }}
      >
        <DropdownMenuItem onSelect={() => (renameNext.current = true)}>改名</DropdownMenuItem>
        {onDelete ? (
          <DropdownMenuItem
            variant="destructive"
            onSelect={(e) => {
              if (!armed) {
                e.preventDefault();
                setArmed(true);
                return;
              }
              onDelete(card);
            }}
          >
            {armed ? "再按一次刪除" : "刪除"}
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** 改名: 離開輸入框或按 Enter 才存, Esc 放棄 (排刀表的欄位名同一個規則) */
function TitleInput({ initial, onDone }: { initial: string; onDone: (title: string | null) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const finish = (v: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(v === null ? null : v.trim().slice(0, 60));
  };
  return (
    <input
      ref={ref}
      defaultValue={initial}
      maxLength={60}
      aria-label="標題"
      onBlur={(e) => finish(e.currentTarget.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") finish(e.currentTarget.value);
        if (e.key === "Escape") finish(null);
      }}
      className="relative z-10 h-8 w-full rounded-md border bg-background px-2 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-11"
    />
  );
}
