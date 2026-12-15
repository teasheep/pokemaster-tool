"use client";

// 這份軸的資訊卡 (2026-12-13 使用者:「QA 排軸 / 看影片 傷害照影片 還有底下那一大堆字 感覺都可以藏進某個需要展開的資訊卡內 放最下面」)
//   原本散在三個地方: 最上面那一條底下的作者 + 看影片 / 分數旁邊的提醒 (石盤不合練度 · 敵方照影片) / 整塊底下的備註 + 「登入後存到我的軸」
//   收著 = 一行只有圖 (作者頭像 / 影片 / ⚠ / 敵方照影片 / 備註 / 登入), 名字放 title;
//   展開 = 作者、看影片、提醒的名稱、備註全文 —— 不設高度、不在裡面捲
//   桌機 = 左邊出招列表的最下面 (展開時列表讓出位置); 手機 = 出招鍵上面那一條的一顆圖 → 底部抽屜 (手機的列表只有 100-150px, 不再擠一行)
import { useState } from "react";
import Link from "next/link";
import { Clapperboard, Info, LogIn, StickyNote, TriangleAlert, Video } from "lucide-react";

import { AxisDialog } from "@/components/axis/dialog";
import { MemberAvatar, memberLabel } from "@/components/gym/member-card";
import type { AxisRow } from "@/lib/axis/rows";
import { cn } from "@/lib/utils";

export type AxisInfoData = {
  /** 別人的軸才有 (自己的不畫) */
  author: AxisRow["author"];
  authorKey: string;
  videoUrl: string | null;
  /** 石盤不合練度: 哪幾對 + 引擎給的原因 (title) */
  gridIssue: string | null;
  videoEnemy: boolean;
  note: string | null;
  /** 訪客: 登入後存到我的軸 */
  loginHref: string | null;
};

export const hasAxisInfo = (d: AxisInfoData) => !!(d.author || d.videoUrl || d.gridIssue || d.videoEnemy || d.note || d.loginHref);

const NOTE_ICON = "size-4 shrink-0";

/** 展開的內容: 一項一列 (圖 + 名稱), 備註全文在最後 */
export function AxisInfoBody({ d, className }: { d: AxisInfoData; className?: string }) {
  const row = "flex min-h-8 items-center gap-2.5 text-sm";
  return (
    <div className={cn("space-y-1", className)}>
      {d.author && (
        <div className={row}>
          <MemberAvatar member={{ id: d.authorKey, displayName: d.author.displayName, lineName: d.author.lineName, avatarUrl: d.author.avatarUrl }} size="sm" className="size-6 text-[10px]" />
          <span className="min-w-0 truncate">{memberLabel({ displayName: d.author.displayName, lineName: d.author.lineName })}</span>
        </div>
      )}
      {d.videoUrl && (
        <div className={row}>
          <Video className={cn(NOTE_ICON, "mx-1 text-(--ax-sub)")} />
          <a href={d.videoUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">
            看影片
          </a>
        </div>
      )}
      {d.gridIssue && (
        <div className={cn(row, "text-amber-800 dark:text-amber-300")} title={d.gridIssue}>
          <TriangleAlert className={cn(NOTE_ICON, "mx-1")} />
          石盤不合練度
        </div>
      )}
      {d.videoEnemy && (
        <div className={row}>
          <Clapperboard className={cn(NOTE_ICON, "mx-1 text-(--ax-sub)")} />
          敵方依影片
        </div>
      )}
      {d.note && (
        <div className="flex gap-2.5 pt-1 text-sm">
          <StickyNote className={cn(NOTE_ICON, "mx-1 mt-0.5 text-(--ax-sub)")} />
          <p className="min-w-0 whitespace-pre-wrap break-words leading-relaxed">{d.note}</p>
        </div>
      )}
      {d.loginHref && (
        <div className={row}>
          <LogIn className={cn(NOTE_ICON, "mx-1 text-(--ax-sub)")} />
          <span>
            <Link href={d.loginHref} className="text-primary hover:underline">登入</Link>後存到我的軸
          </span>
        </div>
      )}
    </div>
  );
}

/** 標題旁邊的一顆 ⓘ → modal (手機 = 底部抽屜); 12/14 使用者「最下面那一塊看影片 跟文字那些 全部移到標題旁邊給一個 info icon 然後點開 modal 寫在裡面 不要在佔用下半部的空間」
 *  石盤不合練度 = 右上角一個琥珀點 */
export function AxisInfoButton({ d, className }: { d: AxisInfoData; className?: string }) {
  const [open, setOpen] = useState(false);
  if (!hasAxisInfo(d)) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="這份軸的資訊"
        aria-label="這份軸的資訊"
        className={cn("relative grid size-8 place-items-center rounded-lg transition-colors duration-150 hover:bg-(--ax-fill-2) hover:text-foreground pointer-coarse:size-10", className)}
      >
        <Info className="size-4" />
        {d.gridIssue && <span aria-hidden className="absolute right-1 top-1 size-1.5 rounded-full bg-amber-500 pointer-coarse:right-2 pointer-coarse:top-2" />}
      </button>
      <AxisDialog open={open} onOpenChange={setOpen} title="這份軸">
        <AxisInfoBody d={d} className="px-4 pb-5" />
      </AxisDialog>
    </>
  );
}
