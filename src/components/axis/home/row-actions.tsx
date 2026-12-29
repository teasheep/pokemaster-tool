"use client";

// 清單一列最右邊的操作 (2026-12-27 使用者:「觀看影片好像不太需要 那一列應該可以放其他操作」「僅自己 那個應該可以直接變成分享的按鈕」)
//   我的軸 = 分享 (圖 = 現在的公開範圍, 開的是排軸頁那個分享視窗) + ⋯ (變更名稱 / 複製連結 / 刪除)
//   影片軸 / 道館分享 = 儲存至個人 (已經存過 = 開啟那一份) + 複製連結。影片連結在展開那一塊的備註
//   2026-12-29: 最前面一顆「開啟」; 分享 / 儲存至個人沒有框, 一列有框的只有「明細」「開啟」; 手機這裡只剩「開啟」, 其他收進那一列右上角的 ⋯ (RowMenu full)
import Link from "next/link";
import { useRef, useState } from "react";
import { Check, ChevronRight, CopyPlus, Link2, Loader2, MoreHorizontal } from "lucide-react";
import { toast } from "sonner";

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { IconSwap } from "@/components/motion";
import { VISIBILITY_LABELS } from "@/lib/axis/rows";
import { cn } from "@/lib/utils";

import { VISIBILITY_ICON } from "../editor/share-dialog";
import { textBtn } from "../ui";
import type { AxisCardData } from "./card-data";

const icon = "relative z-10 grid size-8 shrink-0 place-items-center rounded-lg text-(--ax-sub) transition-colors duration-150 hover:bg-(--ax-fill-3) hover:text-foreground after:absolute after:content-[''] pointer-coarse:size-9 pointer-coarse:after:-inset-1";
const main = "relative z-10 inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-xs text-(--ax-sub) transition-colors duration-150 hover:bg-(--ax-fill-3) hover:text-foreground disabled:opacity-60 max-sm:w-9 max-sm:px-0 after:absolute after:inset-x-0 after:content-[''] pointer-coarse:h-9 pointer-coarse:after:-inset-y-1";

const copyLink = (href: string) =>
  navigator.clipboard.writeText(`${location.origin}${href}`).then(
    () => (toast.success("已複製連結"), true),
    () => (toast.error("複製失敗"), false),
  );

function CopyLink({ href }: { href: string }) {
  const [on, setOn] = useState(false);
  return (
    <button
      type="button"
      title="複製連結"
      aria-label="複製連結"
      className={icon}
      onClick={() => void copyLink(href).then((ok) => ok && (setOn(true), setTimeout(() => setOn(false), 1500)))}
    >
      <IconSwap on={on} a={<Link2 className="size-4" />} b={<Check className="size-4" />} />
    </button>
  );
}

export type RowOps = {
  /** 我的軸 */
  onShare?: (card: AxisCardData) => void;
  onRename?: (card: AxisCardData, title: string) => void;
  onDelete?: (card: AxisCardData) => void;
  /** 影片軸 / 道館分享 */
  onSave?: (card: AxisCardData) => Promise<void>;
  /** 已經存過的那一份 (我的軸的 id) */
  savedAs?: (card: AxisCardData) => string | null;
};

export function RowActions({ card, href, ops, onRename, className }: { card: AxisCardData; href: string | null; ops: RowOps; onRename: () => void; className?: string }) {
  const [saving, setSaving] = useState(false);
  const mine = card.kind === "mine";
  if (mine && !ops.onShare) return null;
  const Vis = VISIBILITY_ICON[card.visibility ?? "private"];
  const saved = ops.savedAs?.(card) ?? null;
  return (
    <span className={cn("flex items-center justify-end gap-0.5 pointer-coarse:gap-1", className)}>
      {href && (
        <Link href={href} className={cn(textBtn, "z-10 mr-1 hover:bg-(--ax-fill-3)")}>
          開啟
          <ChevronRight className="size-3.5" />
        </Link>
      )}
      <span className="contents max-sm:hidden">
      {mine ? (
        <button type="button" onClick={() => ops.onShare?.(card)} title={`分享：${VISIBILITY_LABELS[card.visibility ?? "private"]}`} aria-label={`分享 (${VISIBILITY_LABELS[card.visibility ?? "private"]})`} className={main}>
          <Vis className="size-3.5" />
          <span className="max-sm:sr-only">分享</span>
        </button>
      ) : saved ? (
        <Link href={`/axes/${saved}`} title="開啟" className={main}>
          <Check className="size-3.5" />
          <span className="max-sm:sr-only">已存</span>
        </Link>
      ) : ops.onSave ? (
        <button
          type="button"
          disabled={saving}
          onClick={() => {
            setSaving(true);
            void ops.onSave!(card).finally(() => setSaving(false));
          }}
          title="儲存至個人"
          className={main}
        >
          {saving ? <Loader2 className="size-3.5 animate-spin" /> : <CopyPlus className="size-3.5" />}
          <span className="max-sm:sr-only">儲存至個人</span>
        </button>
      ) : null}
      {mine ? <RowMenu card={card} href={href} ops={ops} onRename={onRename} /> : href ? <CopyLink href={href} /> : null}
      </span>
    </span>
  );
}

/** ⋯: 改名 / 複製連結 (別人打得開才有) / 刪除 (按兩下, 不跳對話框); full = 手機, 分享 / 儲存至個人也在這裡 */
export function RowMenu({ card, href, ops, onRename, full }: { card: AxisCardData; href: string | null; ops: RowOps; onRename: () => void; full?: boolean }) {
  const { onDelete } = ops;
  const mine = card.kind === "mine";
  const saved = ops.savedAs?.(card) ?? null;
  const [armed, setArmed] = useState(false);
  // 改名要等選單整個關掉才開輸入框: 選單開著時焦點被關在選單裡, 輸入框拿不到焦點 (打字沒反應、Enter 存不了)
  const renameNext = useRef(false);
  return (
    <DropdownMenu onOpenChange={(o) => !o && setArmed(false)}>
      <DropdownMenuTrigger aria-label="更多" className={icon}>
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
        {full && mine && <DropdownMenuItem onSelect={() => ops.onShare?.(card)}>分享</DropdownMenuItem>}
        {full && !mine && saved && <DropdownMenuItem asChild><Link href={`/axes/${saved}`}>開啟已儲存的排軸</Link></DropdownMenuItem>}
        {full && !mine && !saved && ops.onSave && <DropdownMenuItem onSelect={() => void ops.onSave!(card)}>儲存至個人</DropdownMenuItem>}
        {mine && <DropdownMenuItem onSelect={() => (renameNext.current = true)}>變更名稱</DropdownMenuItem>}
        {href && card.visibility !== "private" && <DropdownMenuItem onSelect={() => void copyLink(href)}>複製連結</DropdownMenuItem>}
        {mine && onDelete ? (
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
