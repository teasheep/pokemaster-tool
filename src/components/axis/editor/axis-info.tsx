"use client";

// 這份軸的資訊卡 (2026-12-13 使用者:「QA 排軸 / 看影片 傷害照影片 還有底下那一大堆字 感覺都可以藏進某個需要展開的資訊卡內 放最下面」)
//   原本散在三個地方: 最上面那一條底下的作者 + 看影片 / 分數旁邊的提醒 (石盤不合練度 · 敵方照影片) / 整塊底下的備註 + 「登入後存到我的軸」
//   收著 = 一行只有圖 (作者頭像 / 影片 / ⚠ / 敵方照影片 / 備註 / 登入), 名字放 title;
//   展開 = 作者、看影片、提醒的名稱、備註全文 —— 不設高度、不在裡面捲
//   桌機 = 左邊出招列表的最下面 (展開時列表讓出位置); 手機 = 出招鍵上面那一條的一顆圖 → 底部抽屜 (手機的列表只有 100-150px, 不再擠一行)
import { useState } from "react";
import Link from "next/link";
import { Clapperboard, Crosshair, Info, LogIn, Shirt, StickyNote, TriangleAlert, Video } from "lucide-react";

import { AxisDialog } from "@/components/axis/dialog";
import { GearNotes } from "@/components/axis/team/gear-set";
import { MemberAvatar, memberLabel } from "@/components/gym/member-card";
import { BUILD_SRC_LABELS, type BuildSrc, type DerivedItem } from "@/lib/axis/derived";
import type { FlatNote } from "@/lib/axis/gear-set";
import type { AxisRow } from "@/lib/axis/rows";
import { cn } from "@/lib/utils";

export type AxisInfoData = {
  /** 別人的軸才有 (自己的不畫) */
  author: AxisRow["author"];
  authorKey: string;
  videoUrl: string | null;
  /** 影片原標題 (影片軸; 軸的標題是作者 + 日期) */
  videoTitle?: string | null;
  /** 石盤不合練度: 哪幾對 + 引擎給的原因 (title) */
  gridIssue: string | null;
  videoEnemy: boolean;
  note: string | null;
  /** 訪客: 登入後存到我的軸 */
  loginHref: string | null;
  /** 按了登入: 記著回來要接著存 */
  onLogin?: () => void;
  /** 影片軸: 練度每一項怎麼來的 + 影片每一下對上幾下 (lib/axis/derived.ts); 沒有 = 不畫 */
  build: AxisBuildInfo | null;
};

/** 2026-12-16 使用者選「影片軸資訊視窗加一塊」: 影片沒寫出來的石盤 / 潛能 / 裝備從傷害反推 —— 每一項 = 影片 / 反推 (N 種傷害一樣) / 推定 */
export type AxisBuildInfo = {
  /** 影片上有數字的那幾下, 落在引擎區間內幾下 (title = 對不上的那幾下) */
  hits: { n: number; total: number; title: string } | null;
  /** 裝備合計 (固定四格) + 備註 (哪些有條件); 沒有 = 不是影片軸反推的 (使用者自己改過) */
  gear: { src: BuildSrc; values: string[]; notes: FlatNote[] } | null;
  pairs: { key: string; face: string | null; name: string; grid: DerivedItem | null; potential: DerivedItem | null }[];
};

export const hasAxisInfo = (d: AxisInfoData) => !!(d.author || d.videoUrl || d.gridIssue || d.videoEnemy || d.note || d.loginHref || d.build);

/** 影片 / 反推 / 推定 (反推有好幾種傷害一樣 = 後面寫幾種) */
function Src({ item }: { item: Pick<DerivedItem, "src" | "alts"> | null }) {
  if (!item) return <span className="text-(--ax-faint)">—</span>;
  return (
    <span className={cn("whitespace-nowrap", item.src === "guess" ? "text-(--ax-sub)" : item.src === "damage" && "font-medium")}>
      {BUILD_SRC_LABELS[item.src]}
      {item.alts && item.alts > 1 ? <span className="ml-1 font-normal tabular-nums text-(--ax-sub)">{item.alts} 種</span> : null}
    </span>
  );
}

/** 練度那一塊: 裝備一列 + 每一對一列 (石盤 / 潛能) + 影片傷害 */
function BuildBlock({ b }: { b: AxisBuildInfo }) {
  const head = "text-[11px] text-(--ax-sub)";
  return (
    <div className="space-y-1.5 border-y border-(--ax-line) py-2.5 text-sm">
      {b.gear && (
        <div>
          <div className="flex min-h-7 items-center gap-2.5">
            <Shirt className={cn(NOTE_ICON, "mx-1 text-(--ax-sub)")} />
            <span className="w-9 shrink-0">裝備</span>
            <Src item={b.gear} />
            <span className="flex min-w-0 flex-wrap gap-x-3 tabular-nums text-(--ax-sub)">
              {b.gear.values.map((t) => <span key={t} className="whitespace-nowrap">{t}</span>)}
            </span>
          </div>
          {b.gear.notes.length > 0 && (
            <div className="flex gap-2.5 pb-1.5 pl-[2.125rem] pt-0.5">
              <span className="w-9 shrink-0 leading-relaxed">備註</span>
              <GearNotes notes={b.gear.notes} className="min-w-0" />
            </div>
          )}
        </div>
      )}
      {b.pairs.some((p) => p.grid || p.potential) && (
        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1.5 sm:gap-x-4">
          <span />
          <span className={head}>石盤</span>
          <span className={head}>潛能</span>
          {b.pairs.map((p) => (
            <div key={p.key} className="contents">
              <span className="flex min-w-0 items-center gap-2.5">
                {p.face ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.face} alt="" draggable={false} className="size-6 shrink-0 rounded-[18%] object-contain" />
                ) : (
                  <span className="size-6 shrink-0 rounded-[18%] bg-(--ax-fill-2)" />
                )}
                <span className="min-w-0 leading-snug">{p.name}</span>
              </span>
              <Src item={p.grid} />
              <Src item={p.potential} />
            </div>
          ))}
        </div>
      )}
      {b.hits && (
        <div className={cn("flex min-h-7 items-center gap-2.5", b.hits.n < b.hits.total && "text-amber-800 dark:text-amber-300")} title={b.hits.title || undefined}>
          <Crosshair className={cn(NOTE_ICON, "mx-1", b.hits.n === b.hits.total && "text-(--ax-sub)")} />
          <span>影片傷害</span>
          <span className="tabular-nums">
            {b.hits.n} / {b.hits.total}
          </span>
        </div>
      )}
    </div>
  );
}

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
            {d.videoTitle || "觀看影片"}
          </a>
        </div>
      )}
      {d.build && <BuildBlock b={d.build} />}
      {d.gridIssue && (
        <div className={cn(row, "text-amber-800 dark:text-amber-300")} title={d.gridIssue}>
          <TriangleAlert className={cn(NOTE_ICON, "mx-1")} />
          石盤超出練度
        </div>
      )}
      {d.videoEnemy && (
        <div className={row}>
          <Clapperboard className={cn(NOTE_ICON, "mx-1 text-(--ax-sub)")} />
          對手依影片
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
            <Link href={d.loginHref} onClick={d.onLogin} className="text-primary hover:underline">登入</Link>後存到我的軸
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
        title="資訊"
        aria-label="資訊"
        className={cn("relative grid size-8 place-items-center rounded-lg transition-colors duration-150 hover:bg-(--ax-fill-2) hover:text-foreground pointer-coarse:size-10", className)}
      >
        <Info className="size-4" />
        {d.gridIssue && <span aria-hidden className="absolute right-1 top-1 size-1.5 rounded-full bg-amber-500 pointer-coarse:right-2 pointer-coarse:top-2" />}
      </button>
      <AxisDialog open={open} onOpenChange={setOpen} title="資訊">
        <AxisInfoBody d={d} className="px-4 pb-5" />
      </AxisDialog>
    </>
  );
}
