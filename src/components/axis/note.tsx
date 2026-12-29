"use client";

// 一份軸的備註: 字 + 連結卡片 (開新視窗) —— 清單展開那一塊 / 資訊視窗 / 分享視窗共用 (2026-12-29)
//   影片連結不另外放一項, 也不寫「觀看影片」: 就是備註裡的一張卡
import { ArrowUpRight, X } from "lucide-react";

import { noteLink, noteParts, type NoteLink } from "@/lib/axis/note-links";
import { cn } from "@/lib/utils";

export function LinkCard({ link, title, onRemove }: { link: NoteLink; /** 影片原標題; 沒有 = 寫哪一站 */ title?: string | null; onRemove?: () => void }) {
  return (
    <span className="flex w-full max-w-sm items-stretch overflow-hidden rounded-lg bg-background ring-1 ring-inset ring-foreground/10 transition-shadow duration-150 hover:ring-foreground/30">
      <a href={link.url} target="_blank" rel="noopener noreferrer" title={link.short} className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        <span className="min-w-0 flex-1 text-left">
          <span className="block truncate text-[13px] font-medium leading-5">{title || link.site}</span>
          <span className="block truncate text-[11px] leading-4 text-(--ax-sub)">{title ? link.site : link.short}</span>
        </span>
        <ArrowUpRight className="size-4 shrink-0 text-(--ax-sub)" />
      </a>
      {onRemove && (
        <button type="button" onClick={onRemove} title="移除連結" aria-label="移除連結" className="grid w-10 shrink-0 place-items-center border-l border-(--ax-line) text-(--ax-sub) transition-colors hover:bg-(--ax-fill-2) hover:text-foreground pointer-coarse:w-11">
          <X className="size-4" />
        </button>
      )}
    </span>
  );
}

export const hasNote = (note: string | null | undefined, videoUrl: string | null | undefined) => noteParts(note, videoUrl).length > 0;

export function NoteBody({ note, videoUrl, videoTitle, className }: { note: string | null | undefined; videoUrl: string | null | undefined; videoTitle?: string | null; className?: string }) {
  const own = noteLink(videoUrl)?.url;
  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      {noteParts(note, videoUrl).map((p, k) =>
        "link" in p ? (
          <LinkCard key={k} link={p.link} title={p.link.url === own ? videoTitle : null} />
        ) : (
          <p key={k} className="whitespace-pre-wrap break-words leading-relaxed">{p.text}</p>
        ),
      )}
    </div>
  );
}
