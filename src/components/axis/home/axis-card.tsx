"use client";

// 排軸工具首頁: 一份軸一列 (mango 2026-12-10 是一張卡; 2026-12-12 使用者:「最外面可以選軸 排軸 我的軸的那個畫面 不喜歡現在這樣的卡片式
//   去參考 poma 的一列一列的方式」→ 照 pomatools 的清單 (活動日程那種): 左邊圖示, 中間兩行字, 右邊數字, 列與列之間一條細線)
//   一列 = 弱點屬性 | 三對 (訓練家胸像, 右下角寶數) | 標題 / 關卡 (種類 · 期別 · 第幾關 · 輪與券) | 誰的 (道館成員 / 頻道) | 分數 (完整數字) | 權限 · 影片 · 選單
//   手機: 屬性 | 標題 / 關卡 / 三對 + 誰的 | 分數 —— 三對換到字的底下
//   整列可點 (標題那一個連結撐滿整列); 列上其他按鈕疊在它上面 (z-10), 不要把按鈕塞進 <a> 裡
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Copy, Link2, Loader2, Lock, MoreHorizontal, Play, Users } from "lucide-react";

import { MemberAvatar, memberLabel } from "@/components/gym/member-card";
import { TypeIcon } from "@/components/sync-pair-badges";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { GRADE_LABELS } from "@/lib/gym/types";
import { VISIBILITY_LABELS, type AxisVisibility } from "@/lib/axis/rows";
import { pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";

import { PairFace } from "../face";
import { typeOfId } from "../team/team-state";
import type { AxisCardData } from "./card-data";

const VIS_ICON: Record<AxisVisibility, typeof Lock> = { private: Lock, gym: Users, link: Link2 };
const FORK_HINT = "複製一份變成自己的";

/** 三對: 整組拍組的卡面 (跟排軸頁同一個 PairFace) + 右下角寶數 (超覺醒 = 琥珀); 練度沒改過 (= 引擎預設) 不標 */
export function AxisFaces({ faces, byId, className }: { faces: AxisCardData["faces"]; byId: Map<string, ClientPairRecord>; className?: string }) {
  return (
    <span className={cn("flex shrink-0 items-center gap-1", className)}>
      {[0, 1, 2].map((k) => {
        const f = faces[k];
        if (!f) return <span key={k} className="size-9 rounded-[18%] border border-dashed border-foreground/15 sm:size-10" />;
        const rec = byId.get(f.pairId);
        const g = f.grade;
        return (
          <span key={k} className="relative" title={[rec ? pairName(rec) : f.pairId, g != null ? GRADE_LABELS[g] : ""].filter(Boolean).join(" · ")}>
            <PairFace rec={rec} rarity={f.star ?? undefined} className="size-9 sm:size-10" />
            {g != null && g > 0 && (
              <span
                className={cn(
                  "absolute -bottom-0.5 -right-0.5 grid h-3.5 min-w-3.5 place-items-center rounded-full px-[3px] text-[9px] font-bold leading-none tabular-nums ring-2 ring-background",
                  g > 5 ? "bg-amber-500 text-white" : "bg-foreground text-background",
                )}
              >
                {g > 5 ? g - 5 : g}
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}

export function AxisRow({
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
  /** 這一列正在複製 (轉圈到新頁面出來) */
  forking?: boolean;
  /** 別列正在複製: 先不給按 */
  locked?: boolean;
  /** 我的軸才有 */
  onRename?: (card: AxisCardData, title: string) => void;
  onDelete?: (card: AxisCardData) => void;
}) {
  const { label } = card;
  const ty = typeOfId(label.weakId);
  const Vis = card.visibility ? VIS_ICON[card.visibility] : null;
  const [editing, setEditing] = useState(false);
  const stageParts = [label.modeLabel, label.period, label.stage, label.round].filter(Boolean) as string[];
  const stageLine = stageParts.join(" · ");
  const title = card.title.trim() || stageLine;
  const who = card.author ? (
    <span className="flex min-w-0 items-center gap-1.5">
      <MemberAvatar member={{ id: card.key, ...card.author }} size="sm" className="size-5 text-[9px]" />
      <span className="truncate">{memberLabel(card.author)}</span>
    </span>
  ) : card.channel ? (
    <span className="truncate" title={card.channel}>{card.channel}</span>
  ) : null;

  return (
    <li
      aria-busy={forking || undefined}
      className={cn(
        "group relative isolate grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-3 py-2.5 transition-opacity duration-150",
        "before:absolute before:-inset-x-2 before:inset-y-0.5 before:-z-10 before:rounded-lg before:transition-colors before:duration-150 before:content-[''] hover:before:bg-(--ax-fill) has-[a.stretch:active,button.stretch:active]:before:bg-(--ax-fill-2)",
        "sm:grid-cols-[2rem_auto_minmax(0,1fr)_minmax(0,11rem)_8rem_auto] sm:gap-x-5",
        locked && !forking && "opacity-60",
      )}
    >
      {/* 弱點屬性 */}
      <span className="grid size-8 place-items-center rounded-full bg-(--ax-fill-2)" title={stageLine}>
        {ty ? <TypeIcon type={ty} className="size-5" /> : null}
      </span>

      {/* 桌機: 三對在標題前面 */}
      <AxisFaces faces={card.faces} byId={byId} className="max-sm:hidden" />

      <span className="min-w-0">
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
            className="stretch block truncate text-sm font-semibold leading-5 after:absolute after:-inset-x-2 after:inset-y-0.5 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            {title}
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => onFork?.(card)}
            disabled={locked || forking}
            title={FORK_HINT}
            className="stretch block w-full truncate text-left text-sm font-semibold leading-5 after:absolute after:-inset-x-2 after:inset-y-0.5 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring disabled:cursor-default"
          >
            {title}
          </button>
        )}
        {(card.title.trim() || card.gymName) && (
          <span className="mt-0.5 flex min-w-0 gap-x-1.5 truncate text-xs leading-4 text-(--ax-sub)" title={stageLine}>
            {card.title.trim()
              ? stageParts.map((s, i) => (
                  <span key={i} className={cn(i === 0 && "text-foreground/80", /^(R\d|Ex\d|\d+ 張)/.test(s) && "font-medium text-foreground/80")}>{s}</span>
                ))
              : null}
            {card.gymName ? <span className="truncate">{card.title.trim() ? "· " : ""}{card.gymName}</span> : null}
          </span>
        )}
        {/* 手機: 三對 + 誰的 在字的底下 */}
        <span className="mt-2 flex min-w-0 items-center gap-3 text-xs text-(--ax-sub) sm:hidden">
          <AxisFaces faces={card.faces} byId={byId} />
          {who}
        </span>
      </span>

      <span className="min-w-0 text-xs text-(--ax-sub) max-sm:hidden">{who}</span>

      {/* 分數 (完整數字) */}
      <span className="col-start-3 row-start-1 self-start text-right text-[15px] font-semibold leading-5 tabular-nums sm:col-start-auto sm:row-start-auto sm:self-center">
        {card.score != null ? card.score.toLocaleString("en-US") : <span className="text-sm font-normal text-(--ax-faint)">—</span>}
      </span>

      <span className="col-start-3 row-start-1 flex items-center justify-end gap-0.5 self-end text-(--ax-sub) empty:hidden sm:col-start-auto sm:row-start-auto sm:w-[4.5rem] sm:self-center">
        {Vis && card.visibility ? (
          <span className="relative z-10 grid size-7 place-items-center" title={VISIBILITY_LABELS[card.visibility]}>
            <Vis className="size-3.5" aria-label={VISIBILITY_LABELS[card.visibility]} />
          </span>
        ) : null}
        {card.videoUrl ? (
          <a
            href={card.videoUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="看影片"
            aria-label="看影片"
            className="relative z-10 grid size-7 place-items-center rounded-full transition-colors hover:bg-(--ax-fill-3) hover:text-foreground pointer-coarse:size-10"
          >
            <Play className="size-3.5 fill-current" />
          </a>
        ) : null}
        {card.kind === "video" ? (
          forking ? (
            <Loader2 className="size-3.5 shrink-0 animate-spin" aria-label="複製中" />
          ) : (
            <span className="relative z-10 grid size-7 place-items-center" title={FORK_HINT}>
              <Copy className="size-3.5" aria-hidden />
            </span>
          )
        ) : null}
        {onRename || onDelete ? <CardMenu card={card} onRename={() => setEditing(true)} onDelete={onDelete} /> : null}
      </span>
    </li>
  );
}

/** 我的軸: 改名 / 刪除 (刪除要按兩下, 不跳對話框) */
function CardMenu({ card, onRename, onDelete }: { card: AxisCardData; onRename: () => void; onDelete?: (card: AxisCardData) => void }) {
  const [armed, setArmed] = useState(false);
  // 改名要等選單整個關掉才開輸入框: 選單開著時焦點被關在選單裡, 輸入框拿不到焦點 (打字沒反應、Enter 存不了)
  const renameNext = useRef(false);
  return (
    <DropdownMenu onOpenChange={(o) => !o && setArmed(false)}>
      <DropdownMenuTrigger
        aria-label="更多"
        className="relative z-10 inline-flex size-7 shrink-0 items-center justify-center rounded-full text-(--ax-sub) transition-colors hover:bg-(--ax-fill-3) hover:text-foreground pointer-coarse:size-10"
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
