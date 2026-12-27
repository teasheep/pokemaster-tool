"use client";

// 排軸工具首頁: 一份軸一列 (2026-12-12 使用者:「不喜歡現在這樣的卡片式 去參考 poma 的一列一列的方式」—— 列與列之間一條細線, 不是卡片格)
//   2026-12-27 第二輪重排 (使用者:「UI有改善 但好像沒有質變 還是層級有點問題」): 主標從「頻道名 日期」換成關卡 —— 照 pomatools 清單 (圖 → 小字種類 → 粗體主標 → 日期)
//     第一層 = 對手 (立繪 + 弱點屬性) · VS 誰 · 輪與張數 | 三對 | 分數 (展開鈕)
//     第二層 = 標籤 (row-tags.tsx: 操作 / 運氣 / 條件, 點了展開到那一段)
//     第三層 = 誰的 · 日期 · 其他版本; 使用者自己取的名字照舊當主標 (關卡改寫在小字)
//     最右邊 = 操作 (row-actions.tsx); 觀看影片在展開那一塊
//   xl 起一行; 平板兩行 (標籤 | 操作 在第二行); 手機三行: 對手 + 關卡 → 三對 | 分數 → 標籤 | 操作
//   整列可點 (主標那一個連結撐滿整列); 列上其他按鈕疊在它上面 (z-10), 不要把按鈕塞進 <a> 裡
//   2026-12-19 使用者:「把軸展開 然後跟點進去 有一點分別」→ 分數那一格是展開鈕: 展開 = 操作 / 運氣 / 裝備 / 開場 + 傷害明細 (axis-breakdown.tsx), 點主標 / 整列照舊是進排軸頁
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Clapperboard } from "lucide-react";

import { Collapse } from "@/components/motion";
import { MemberAvatar, memberLabel } from "@/components/gym/member-card";
import { TypeIcon } from "@/components/sync-pair-badges";
import { GRADE_LABELS } from "@/lib/gym/types";
import { damageClass } from "@/lib/axis/damage-split";
import { videoAxisPath } from "@/lib/axis/rows";
import { pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";
import type { SyncPairType } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

import { PairCard } from "../face";
import { AxisBreakdown, useAxisStats } from "./axis-breakdown";
import { DamageClassIcon } from "./damage-class-icon";
import { typeOfId } from "../team/team-state";
import type { AxisCardData } from "./card-data";
import { RowActions, type RowOps } from "./row-actions";
import { rowHead } from "./row-head";
import { Part, partId, RowDetails, RowTags, useAxisDetail, type RowPart } from "./row-tags";
import type { StageText } from "./stage-text";
import { gapText } from "@/lib/axis/video-gap";

/** 三對 = PairCard (官方卡面; 寶數六角 / 超覺醒旋風在卡面左下, 跟卡牆同一套) —— 2026-12-12 使用者:「為什麼又變成奇怪的數字 … 一定要用官方的圖」
 *  「拍組可以長得大一點沒關係 不管是列表上的」; 練度沒改過 (= 引擎預設) 不畫六角。⚠ 不要再畫右下角的圓形數字 (tests/axis-round3.test.ts 擋) */
export function AxisFaces({ faces, byId, className }: { faces: AxisCardData["faces"]; byId: Map<string, ClientPairRecord>; className?: string }) {
  return (
    <span className={cn("flex shrink-0 items-center gap-1", className)}>
      {[0, 1, 2].map((k) => {
        const f = faces[k];
        if (!f) return <span key={k} className="size-14 rounded-[18%] border border-dashed border-foreground/15 sm:size-16" />;
        const rec = byId.get(f.pairId);
        const g = f.grade;
        return (
          <span key={k} title={[rec ? pairName(rec) : f.pairId, g != null ? GRADE_LABELS[g] : ""].filter(Boolean).join(" · ")}>
            <PairCard rec={rec} build={{ rarity: f.star, grade: g }} className="size-14 sm:size-16" />
          </span>
        );
      })}
    </span>
  );
}

/** 對手: 訓練家立繪 (NPC 沒有 = 牠的寶可夢) + 右下角弱點屬性 */
function FoeTile({ label, type, title }: { label: StageText; type: SyncPairType | null; title: string }) {
  const [bad, setBad] = useState(0);
  const srcs = [label.art && `/reference/trainer/${label.art}_128.webp`, label.monster && `/reference/pokemon/${label.monster}_128.webp`].filter(Boolean) as string[];
  const src = srcs[bad];
  return (
    <span className="relative block size-12 shrink-0 xl:size-14" title={title}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" draggable={false} onError={() => setBad((n) => n + 1)} className={cn("size-full rounded-xl bg-(--ax-fill-2)", src.includes("/trainer/") ? "object-cover object-top" : "object-contain")} />
      ) : (
        <span className="grid size-full place-items-center rounded-xl bg-(--ax-fill-2)">{type && <TypeIcon type={type} className="size-6" />}</span>
      )}
      {src && type && <TypeIcon type={type} className="absolute -bottom-1 -right-1 size-5 rounded-full ring-2 ring-background" />}
    </span>
  );
}

const STRETCH = "stretch after:absolute after:-inset-x-2 after:inset-y-0.5 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring";

export function AxisRow({
  card,
  byId,
  ops = {},
  open = false,
  onToggle,
  versions,
  dated = false,
  select,
}: {
  card: AxisCardData;
  byId: Map<string, ClientPairRecord>;
  /** 最右邊的操作 (分享 / 存到我的軸 …) */
  ops?: RowOps;
  /** 展開了; 沒給 onToggle = 不能展開 */
  open?: boolean;
  onToggle?: (card: AxisCardData, open?: boolean) => void;
  /** 同一關同一隊的其他版本 (收在這一列底下) */
  versions?: { n: number; open: boolean; onToggle: () => void };
  /** 寫最後改的時間 (攤開的其他版本: 光看標題分不出差在哪; 影片軸不寫) */
  dated?: boolean;
  /** 選取中: 整列 = 勾 / 不勾 (不進排軸頁), 操作收起來 */
  select?: { on: boolean; onToggle: () => void };
}) {
  const { label } = card;
  const href = card.id ? `/axes/${card.id}` : card.videoId ? videoAxisPath(card.videoId) : null;
  const load = useAxisStats(card, open);
  const { detail, loading } = useAxisDetail(card, open);
  // 物攻 / 特攻 / 混合 (展開鈕前面的圖); 還沒有明細 (自己的軸沒存過、沒展開過) = 不畫
  const cls = damageClass(load.stats);
  const [editing, setEditing] = useState(false);
  // 從哪一顆標籤點進來的 (那一段亮一下)
  const [part, setPart] = useState<RowPart | null>(null);
  const head = rowHead(card, dated);
  const full = [head.over, head.main, head.round].filter(Boolean).join(" ");
  const openAt = (p: RowPart) => {
    setPart(p);
    if (!open) onToggle?.(card, true);
    // 展開 (200ms) 之後再捲: 內容還沒長出來時捲不到
    setTimeout(() => document.getElementById(partId(card.key, p))?.scrollIntoView({ block: "nearest", behavior: "smooth" }), open ? 0 : 260);
  };

  const main = (
    <>
      <span className="min-w-0 truncate">{head.main}</span>
      {head.round && <span className="shrink-0 text-[13px] font-medium tabular-nums">{head.round}</span>}
    </>
  );
  const mainCls = "flex max-w-full items-baseline gap-x-2 text-left text-base font-semibold leading-6";

  return (
    <li
      className={cn(
        "group relative isolate grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-3",
        "before:absolute before:-inset-x-2 before:inset-y-0.5 before:-z-10 before:rounded-lg before:transition-colors before:duration-150 before:content-[''] hover:before:bg-(--ax-fill) has-[a.stretch:active,button.stretch:active]:before:bg-(--ax-fill-2)",
        "md:grid-cols-[auto_minmax(0,1fr)_auto_10rem] xl:grid-cols-[auto_16.5rem_auto_minmax(0,1fr)_10rem_9.5rem] xl:gap-x-4",
      )}
    >
      {select ? (
        <span className="grid size-12 place-items-center xl:size-14">
          <span aria-hidden className={cn("grid size-5 place-items-center rounded-full border transition-colors duration-150", select.on ? "border-foreground bg-foreground text-background" : "border-foreground/30")}>
            {select.on && <Check className="size-3.5" />}
          </span>
        </span>
      ) : (
        <FoeTile label={label} type={typeOfId(label.weakId)} title={full} />
      )}

      <div className="min-w-0 max-md:col-span-2">
        <span className="block truncate text-xs leading-4 text-(--ax-sub)" title={full}>{head.over}</span>
        {editing && ops.onRename ? (
          <TitleInput
            initial={card.title}
            onDone={(t) => {
              setEditing(false);
              if (t !== null && t !== card.title) ops.onRename!(card, t);
            }}
          />
        ) : select ? (
          <button type="button" role="checkbox" aria-checked={select.on} onClick={select.onToggle} className={cn(mainCls, STRETCH)}>{main}</button>
        ) : href ? (
          <Link href={href} className={cn(mainCls, STRETCH)}>{main}</Link>
        ) : (
          <span className={mainCls}>{main}</span>
        )}
        <span className="flex min-w-0 items-center gap-x-1.5 text-xs leading-5 text-(--ax-sub)">
          {card.author && (
            <span className="flex min-w-0 items-center gap-1.5">
              <MemberAvatar member={{ id: card.key, ...card.author }} size="sm" className="size-4 text-[8px]" />
              <span className="truncate">{memberLabel(card.author)}</span>
            </span>
          )}
          {head.by && (
            <span className="flex min-w-0 items-center gap-1" title={head.fromVideo ? "來自影片" : undefined}>
              {head.fromVideo && <Clapperboard aria-label="來自影片" className="size-3 shrink-0" />}
              <span className="truncate tabular-nums">{head.by}</span>
            </span>
          )}
          {card.gymName && <span className="min-w-0 truncate">{card.gymName}</span>}
          {versions && !select && (
            <button
              type="button"
              aria-expanded={versions.open}
              onClick={versions.onToggle}
              className="relative z-10 inline-flex h-5 shrink-0 items-center gap-0.5 rounded-md px-1 transition-colors after:absolute after:-inset-y-2.5 after:inset-x-0 hover:bg-(--ax-fill-2) hover:text-foreground"
            >
              另有 {versions.n} 個版本
              <ChevronDown className={cn("size-3.5 transition-transform duration-200 ease-(--ax-ease)", versions.open && "rotate-180")} />
            </button>
          )}
        </span>
      </div>

      <AxisFaces faces={card.faces} byId={byId} className="max-md:col-span-2" />

      {/* 還沒算過 = 位置留著 (後面兩欄不會往前擠) */}
      <span className="min-w-0 max-xl:order-1 max-md:col-span-2 max-xl:self-start md:max-xl:col-span-2 md:max-xl:col-start-2 xl:pl-2">
        <RowTags card={card} onOpen={onToggle && !select ? openAt : undefined} />
      </span>

      {onToggle ? (
        <button
          type="button"
          aria-expanded={open}
          aria-label={open ? "收起細節" : "展開細節"}
          onClick={() => {
            setPart(null);
            onToggle(card);
          }}
          className="relative z-10 -mr-1 flex items-center justify-end gap-1 rounded-lg py-1.5 pl-2 pr-1 text-right transition-colors duration-150 hover:bg-(--ax-fill-2) pointer-coarse:min-h-11"
        >
          {cls ? <DamageClassIcon cls={cls} className="mr-1 xl:mr-auto" /> : null}
          <span><Score card={card} /></span>
          <ChevronDown className={cn("size-4 shrink-0 text-(--ax-sub) transition-transform duration-200 ease-(--ax-ease)", open && "rotate-180")} />
        </button>
      ) : (
        <span className="flex items-center justify-end gap-1 py-1.5 pl-2 text-right">
          {cls ? <DamageClassIcon cls={cls} className="mr-1 xl:mr-auto" /> : null}
          <span><Score card={card} /></span>
        </span>
      )}

      <span className="max-xl:order-1 max-xl:self-start">{!select && <RowActions card={card} href={href} ops={ops} onRename={() => setEditing(true)} />}</span>

      <Collapse open={!!open} className="relative z-10 order-2 col-span-full">
        <div className="mt-1 grid gap-x-6 rounded-xl bg-(--ax-fill) p-2 xl:ml-[4.5rem] xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
          <RowDetails card={card} byId={byId} detail={detail} loading={loading} part={part} />
          <div className="min-w-0 max-xl:border-t max-xl:border-(--ax-line)">
            <Part id={partId(card.key, "damage")} label="傷害" on={part === "damage"}>
              <AxisBreakdown card={card} byId={byId} load={load} />
            </Part>
            {card.videoUrl && (
              <Part id={partId(card.key, "video" as RowPart)} label="影片" on={false}>
                <a href={card.videoUrl} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1.5 font-medium underline-offset-4 hover:underline pointer-coarse:min-h-11">
                  <Clapperboard className="size-3.5 shrink-0" />
                  <span className="truncate">{card.videoTitle || "觀看影片"}</span>
                </a>
              </Part>
            )}
          </div>
        </div>
      </Collapse>
    </li>
  );
}

function Score({ card }: { card: AxisCardData }) {
  // 道館戰一律寫「分」(跟排軸頁最大的字、圖卡同一個); 還沒算出分的先寫傷害
  const pts = card.label.mode !== "gvg" ? null : card.kind === "video" ? card.score : (card.stats?.pts ?? null);
  const n = pts ?? card.score;
  // 還沒補到「分」的時候: 只寫傷害, 標「傷害」免得看成分
  const dmgOnly = pts == null && n != null && card.label.mode === "gvg";
  return (
    <>
      <span className="block text-[17px] font-semibold leading-6 tabular-nums">
        {n != null ? <>{n.toLocaleString("en-US")}{pts != null && <span className="ml-0.5 text-xs font-medium text-(--ax-sub)">分</span>}</> : <span className="text-xs font-normal text-(--ax-sub)">{card.empty ? "尚未設定出招" : "—"}</span>}
      </span>
      {dmgOnly && <span className="block text-[11px] leading-tight text-(--ax-sub)">傷害</span>}
      {card.gap != null && <span className="block text-[11px] font-medium leading-tight text-amber-800 dark:text-amber-300">{gapText(card.gap)}</span>}
    </>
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
