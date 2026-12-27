"use client";

// 排軸工具首頁: 一份軸一列 (mango 2026-12-10 是一張卡; 2026-12-12 使用者:「最外面可以選軸 排軸 我的軸的那個畫面 不喜歡現在這樣的卡片式
//   去參考 poma 的一列一列的方式」→ 照 pomatools 的清單 (活動日程那種): 左邊圖示, 中間兩行字, 右邊數字, 列與列之間一條細線)
//   一列 = 弱點屬性 | 三對 (官方卡面 + 練度疊在卡上 = PairCard) | 標題 / 關卡 (種類 · 期別 · 第幾關 · 輪與券) | 誰的 (道館成員 / 頻道) | 分數 (完整數字) | 權限 · 影片 · 選單
//   手機: 屬性 | 標題 / 關卡 / 三對 + 誰的 | 分數 —— 三對換到字的底下
//   整列可點 (標題那一個連結撐滿整列); 列上其他按鈕疊在它上面 (z-10), 不要把按鈕塞進 <a> 裡
//   2026-12-19 使用者:「把軸展開 然後跟點進去 有一點分別」→ 分數那一格是展開鈕 (分數 + ⌄): 展開 = 這一列底下一張傷害明細 (axis-breakdown.tsx),
//     點標題 / 整列照舊是進排軸頁; 展開的那一塊疊在整列連結上面 (z-10), 點表格不會跳頁
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Link2, Lock, MoreHorizontal, Play, Users } from "lucide-react";

import { Collapse } from "@/components/motion";
import { MemberAvatar, memberLabel } from "@/components/gym/member-card";
import { TypeIcon } from "@/components/sync-pair-badges";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { GRADE_LABELS } from "@/lib/gym/types";
import { damageClass } from "@/lib/axis/damage-split";
import { EASE_LABELS, oddsLines, oddsShown, oddsText, TAG_LABELS, type AxisOdds } from "@/lib/axis/odds";
import { VISIBILITY_LABELS, videoAxisPath, type AxisVisibility } from "@/lib/axis/rows";
import { pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";

import { PairCard } from "../face";
import { AxisBreakdown, useAxisStats } from "./axis-breakdown";
import { DamageClassIcon } from "./damage-class-icon";
import { typeOfId } from "../team/team-state";
import type { AxisCardData } from "./card-data";
import { defaultTitle } from "./stage-text";
import { versionTime } from "./filter";
import { gapText } from "@/lib/axis/video-gap";

const VIS_ICON: Record<AxisVisibility, typeof Lock> = { private: Lock, gym: Users, link: Link2 };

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

export function AxisRow({
  card,
  byId,
  onRename,
  onDelete,
  open = false,
  onToggle,
  versions,
  dated = false,
  select,
}: {
  card: AxisCardData;
  byId: Map<string, ClientPairRecord>;
  /** 我的軸才有 */
  onRename?: (card: AxisCardData, title: string) => void;
  onDelete?: (card: AxisCardData) => void;
  /** 展開了 (傷害明細); 沒給 onToggle = 不能展開 (建立這份軸的對話框裡那一列) */
  open?: boolean;
  onToggle?: (card: AxisCardData) => void;
  /** 同一關同一隊的其他版本 (收在這一列底下) */
  versions?: { n: number; open: boolean; onToggle: () => void };
  /** 寫最後改的時間 (攤開的其他版本: 光看標題分不出差在哪; 影片軸不寫) */
  dated?: boolean;
  /** 選取中: 整列 = 勾 / 不勾 (不進排軸頁), 選單與看影片收起來 */
  select?: { on: boolean; onToggle: () => void };
}) {
  const { label } = card;
  const href = card.id ? `/axes/${card.id}` : card.videoId ? videoAxisPath(card.videoId) : null;
  const load = useAxisStats(card, open);
  // 物攻 / 特攻 / 混合 (展開鈕前面的圖); 還沒有明細 (自己的軸沒存過、沒展開過) = 不畫
  const cls = damageClass(load.stats);
  const ty = typeOfId(label.weakId);
  const Vis = card.visibility ? VIS_ICON[card.visibility] : null;
  const [editing, setEditing] = useState(false);
  const stageParts = [label.modeLabel, label.period, label.stage, label.round].filter(Boolean) as string[];
  const stageLine = stageParts.join(" · ");
  // 標題就是關卡那幾個字 (新增軸的預設) = 不重複寫第二行 (12/23 W14)
  const named = !!card.title.trim() && card.title.trim() !== defaultTitle(label);
  const title = named ? card.title.trim() : stageLine;
  const when = dated ? versionTime(card) : null;
  // 從影片存下來的 (標題已經有頻道名就不重複寫)
  const from = card.fromVideo == null ? null : card.fromVideo && !card.title.includes(card.fromVideo) ? `來自影片：${card.fromVideo}` : "來自影片";
  const who = card.author ? (
    <span className="flex min-w-0 items-center gap-1.5">
      <MemberAvatar member={{ id: card.key, ...card.author }} size="sm" className="size-5 text-[9px]" />
      <span className="truncate">{memberLabel(card.author)}</span>
    </span>
  ) : null;

  return (
    <li
      className={cn(
        "group relative isolate grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-3 py-2.5 transition-opacity duration-150 max-lg:gap-y-2",
        // 手機 / 平板 (< 1024) 兩行: 標題 / 關卡 · 誰的 (整行寬) → 三對 | 分數 + 鈕 (原本同一行擠, 券數與作者被切掉)
        "before:absolute before:-inset-x-2 before:inset-y-0.5 before:-z-10 before:rounded-lg before:transition-colors before:duration-150 before:content-[''] hover:before:bg-(--ax-fill) has-[a.stretch:active,button.stretch:active]:before:bg-(--ax-fill-2)",
        "lg:gap-x-5",
        card.kind !== "shared" ? "lg:grid-cols-[2rem_auto_minmax(0,1fr)_7.5rem_9.5rem_auto]" : "lg:grid-cols-[2rem_auto_minmax(0,1fr)_minmax(0,11rem)_7.5rem_9.5rem_auto]",
      )}
    >
      {/* 弱點屬性 (認不出來的關卡不畫圓, 位置留著) */}
      <span className={cn("grid size-8 place-items-center rounded-full max-lg:row-span-2 max-lg:row-start-1", ty && "bg-(--ax-fill-2)")} title={stageLine}>
        {select ? (
          <span aria-hidden className={cn("grid size-5 place-items-center rounded-full border transition-colors duration-150", select.on ? "border-foreground bg-foreground text-background" : "border-foreground/30")}>
            {select.on && <Check className="size-3.5" />}
          </span>
        ) : ty ? (
          <TypeIcon type={ty} className="size-5" />
        ) : null}
      </span>

      {/* 桌機: 三對在標題前面; 手機: 在標題下面那一行 */}
      <AxisFaces faces={card.faces} byId={byId} className="max-lg:col-start-2 max-lg:row-start-2" />

      <span className="min-w-0 max-lg:col-span-2 max-lg:col-start-2 max-lg:row-start-1">
        {editing && onRename ? (
          <TitleInput
            initial={card.title}
            onDone={(t) => {
              setEditing(false);
              if (t !== null && t !== card.title) onRename(card, t);
            }}
          />
        ) : select ? (
          <button
            type="button"
            role="checkbox"
            aria-checked={select.on}
            onClick={select.onToggle}
            className="stretch block max-w-full truncate text-left text-sm font-semibold leading-5 after:absolute after:-inset-x-2 after:inset-y-0.5 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            {title}
          </button>
        ) : href ? (
          <Link
            href={href}
            className="stretch block truncate text-sm font-semibold leading-5 after:absolute after:-inset-x-2 after:inset-y-0.5 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            {title}
          </Link>
        ) : (
          <span className="block truncate text-sm font-semibold leading-5">{title}</span>
        )}
        {when && <span className="mt-0.5 block text-xs leading-4 tabular-nums text-(--ax-sub)">{when}</span>}
        {(named || card.gymName || who || from) && (
          <span className={cn("mt-0.5 flex min-w-0 items-center gap-x-1.5 whitespace-nowrap text-xs leading-4 text-(--ax-sub)", !named && !card.gymName && !from && "lg:hidden")} title={stageLine}>
            {named
              ? stageParts.map((s, i) => (
                  <span key={i} className={cn("shrink-0", i === 0 && "text-foreground/80", /^(R\d|Ex\d|\d+ 張)/.test(s) && "font-medium text-foreground/80")}>{s}</span>
                ))
              : null}
            {card.gymName ? <span className="truncate">{named ? "· " : ""}{card.gymName}</span> : null}
            {from && <span className="min-w-0 truncate">{named || card.gymName ? "· " : ""}{from}</span>}
            {/* 標籤: 放不下的整個不畫 (換到第二行被高度切掉), 不切一半 */}
            {card.odds?.tags.length ? (
              <span className="flex h-4 min-w-0 flex-1 flex-wrap gap-1 overflow-hidden">
                {card.odds.tags.slice(0, 3).map((t) => (
                  <span key={t} className="rounded bg-(--ax-fill-2) px-1.5 text-[11px] leading-4">{TAG_LABELS[t]}</span>
                ))}
              </span>
            ) : null}
            {who && <span className="ml-auto flex min-w-0 pl-1.5 lg:hidden">{who}</span>}
          </span>
        )}
        {versions && !select && (
          <button
            type="button"
            aria-expanded={versions.open}
            onClick={versions.onToggle}
            className="relative z-10 -ml-1.5 mt-0.5 inline-flex h-6 items-center gap-0.5 rounded-md px-1.5 text-xs text-(--ax-sub) transition-colors after:absolute after:-inset-y-2 after:inset-x-0 hover:bg-(--ax-fill-2) hover:text-foreground"
          >
            另有 {versions.n} 個版本
            <ChevronDown className={cn("size-3.5 transition-transform duration-200 ease-(--ax-ease)", versions.open && "rotate-180")} />
          </button>
        )}
      </span>

      {card.kind === "shared" && <span className="min-w-0 text-xs text-(--ax-sub) max-lg:hidden">{who}</span>}

      <span className="text-xs max-lg:hidden">{card.odds && <OddsCell odds={card.odds} />}</span>

      {/* 分數 (完整數字); 可以展開的 = 分數 + ⌄ 是一顆鈕 (展開傷害明細) */}
      {onToggle ? (
        <button
          type="button"
          aria-expanded={open}
          aria-label={open ? "收起傷害明細" : "展開傷害明細"}
          onClick={() => onToggle(card)}
          className="relative z-10 col-start-3 row-start-2 -mr-1 flex items-start justify-end gap-0.5 self-start rounded-md py-0.5 pl-1.5 pr-0.5 text-right transition-colors hover:bg-(--ax-fill-2) lg:col-start-auto lg:row-start-auto lg:w-full lg:self-center"
        >
          {cls ? <DamageClassIcon cls={cls} className="mr-1.5 mt-px lg:mr-auto" /> : null}
          <span>
            <Score card={card} />
            {card.odds && <span className="mt-0.5 block text-[11px] leading-tight lg:hidden"><OddsCell odds={card.odds} /></span>}
          </span>
          <ChevronDown className={cn("mt-0.5 size-4 shrink-0 text-(--ax-sub) transition-transform duration-200 ease-(--ax-ease)", open && "rotate-180")} />
        </button>
      ) : (
        <span className="col-start-3 row-start-2 flex items-start justify-end self-start text-right lg:col-start-auto lg:row-start-auto lg:self-center">
          {cls ? <DamageClassIcon cls={cls} className="mr-1.5 mt-px" /> : null}
          <span>
            <Score card={card} />
            {card.odds && <span className="mt-0.5 block text-[11px] leading-tight lg:hidden"><OddsCell odds={card.odds} /></span>}
          </span>
        </span>
      )}

      <span className={cn("col-start-3 row-start-2 flex items-center justify-end gap-0.5 self-end text-(--ax-sub) empty:hidden lg:col-start-auto lg:row-start-auto lg:w-[4.5rem] lg:self-center", card.odds ? "max-lg:pt-10" : "max-lg:pt-6")}>
        {Vis && card.visibility ? (
          <span className="relative z-10 grid size-7 place-items-center" title={VISIBILITY_LABELS[card.visibility]}>
            <Vis className="size-3.5" aria-label={VISIBILITY_LABELS[card.visibility]} />
          </span>
        ) : null}
        {card.videoUrl && !select ? (
          <a
            href={card.videoUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="觀看影片"
            aria-label="觀看影片"
            className="relative z-10 grid size-7 place-items-center rounded-full transition-colors hover:bg-(--ax-fill-3) hover:text-foreground pointer-coarse:size-10"
          >
            <Play className="size-3.5 fill-current" />
          </a>
        ) : null}
        {onRename || onDelete ? <CardMenu card={card} onRename={() => setEditing(true)} onDelete={onDelete} /> : null}
      </span>

      <Collapse open={!!open} className="relative z-10 col-span-full">
        <div className="mt-2 rounded-lg bg-(--ax-fill) px-2 py-1.5 lg:ml-[calc(2rem+1.25rem)]">
          <AxisBreakdown card={card} byId={byId} load={load} />
          {card.odds && <OddsKeys odds={card.odds} />}
        </div>
      </Collapse>
    </li>
  );
}

/** 機率 + 難易度: 照著打一次打到九成以上的機會 / 操作多緊 (lib/axis/odds.ts) */
const OddsCell = ({ odds }: { odds: AxisOdds }) => (
  <span className="flex items-baseline justify-end gap-2 whitespace-nowrap tabular-nums lg:grid lg:grid-cols-[1fr_2.25rem] lg:gap-3">
    <span className={cn("text-right", oddsShown(odds.p) < 100 && "font-medium")}>{oddsText(odds.p)}</span>
    <span className={odds.ease === "hard" ? "font-medium text-(--ax-foe)" : "text-(--ax-sub)"}>{EASE_LABELS[odds.ease]}</span>
  </span>
);

/** 是哪幾件: 「第 3 招 招式次數回復 30%」 */
function OddsKeys({ odds }: { odds: AxisOdds }) {
  const lines = oddsShown(odds.p) < 100 ? oddsLines(odds) : [];
  if (!lines.length) return null;
  return (
    <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-(--ax-line) px-0.5 py-2 text-xs" data-axis="odds-keys">
      <span className="text-(--ax-sub)">機率</span>
      {lines.map((l) => (
        <span key={l.key} className="whitespace-nowrap">
          {l.at && <span className="text-(--ax-sub)">{l.at} </span>}{l.name} <span className="font-medium tabular-nums">{l.p}</span>
          {l.note && <span className="text-(--ax-sub)"> {l.note}</span>}
        </span>
      ))}
    </div>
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
      <span className="block text-[15px] font-semibold leading-5 tabular-nums">
        {n != null ? <>{n.toLocaleString("en-US")}{pts != null && <span className="ml-0.5 text-xs font-medium text-(--ax-sub)">分</span>}</> : <span className="text-xs font-normal text-(--ax-sub)">{card.empty ? "尚未設定出招" : "—"}</span>}
      </span>
      {dmgOnly && <span className="block text-[11px] leading-tight text-(--ax-sub)">傷害</span>}
      {card.gap != null && <span className="block text-[11px] font-medium leading-tight text-amber-800 dark:text-amber-300">{gapText(card.gap)}</span>}
    </>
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
        <DropdownMenuItem onSelect={() => (renameNext.current = true)}>變更名稱</DropdownMenuItem>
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
