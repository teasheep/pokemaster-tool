"use client";

// 招式說明 (2026-12-13 使用者:「招式詳細文字都用統一的icon 點了會跳 modal 之類的 排版可以更像遊戲 這樣可以不用那麼多重複地展開工作」
//   ; 更正:「列表不再展開 還是可以展開 只是不用展開那麼多層」)
//   一個 modal (AxisDialog: 桌機置中 / 手機底部抽屜), 兩個入口:
//     出招列表 = 那一列長按 / 右鍵 (12/14 使用者「右邊點開招式不需要再有info icon 就統一長按或右鍵跳 modal」; 原本是點開那一招最下面的 ⓘ)
//     出招鍵 = 長按 / 右鍵 (遊戲裡看招式說明也是長按那一顆; 原本的 InfoCard 浮在出招鍵上面, 換成這個)
//   長相照遊戲的招式資訊: 最上面一條 = 招式鍵同一個顏色 (--mv, 屬性色 / 訓練家招式藍綠) + 屬性徽章 + 名字;
//   底下 威力 / 分類 / 對象 / 計量槽 / 次數 一格一格; 說明全文 (不截斷、不在裡面另外捲);
//   從出招列表開的多「這一次」: 威力 · 攻 · 防 × 各項倍率 (滑過去看來源) + 發動的被動 —— 原本收在「詳細」裡的那一段
import { Lock } from "lucide-react";
import type { CSSProperties } from "react";
import { DialogTitle } from "@/components/ui/dialog";
import type { EngineMove, EnginePair, Row } from "@/lib/axis/engine-types";
import { TYPE_LABELS, typeIconUrl } from "@/data/sync-pairs";
import { cn } from "@/lib/utils";
import { AxisDialog } from "../dialog";
import { typeOfId } from "../team/team-state";

export type MoveInfoOf = {
  pair: EnginePair;
  m: EngineMove | "sync";
  /** 招式鍵的顏色 (battle-pad moveHex; 拍招 = 拍招屬性的顏色) */
  color: string;
  /** 從出招列表開的: 這一次的倍率 / 被動 */
  row?: Row | null;
};

const CATEGORY: Record<EngineMove["category"], string> = { physical: "物理", special: "特殊", status: "變化" };
// 引擎的目標代號 (engine-types: 2 = 對手單體 / 3 = 對手全體 / 0 = 自己)
const TARGET: Record<number, string> = { 0: "自己", 2: "單體", 3: "全體" };

export function MoveInfoDialog({ of, onClose }: { of: MoveInfoOf | null; onClose: () => void }) {
  if (!of) return null;
  const { pair, m, color, row } = of;
  const sync = m === "sync";
  const name = sync ? pair.sync.name : m.name;
  const desc = sync ? pair.sync.desc : m.desc;
  const typeId = sync ? pair.sync.typeId : m.trainer ? null : m.typeId;
  const type = typeOfId(typeId);
  const target = sync
    ? (pair.sync.target != null && pair.sync.target !== "" ? TARGET[Number(pair.sync.target)] : null) ?? null
    : m.ally ? "隊友" : TARGET[Number(m.target)] ?? null;
  const stats: [string, React.ReactNode][] = sync
    ? [["分類", "拍招"], ...(target ? [["對象", target] as [string, React.ReactNode]] : [])]
    : [
        ["威力", m.power > 0 ? m.power : "—"],
        ["分類", m.trainer ? "訓練家招式" : CATEGORY[m.category]],
        ...(target ? [["對象", target] as [string, React.ReactNode]] : []),
        ...(m.gauge > 0 ? [["計量槽", <Pips key="g" n={m.gauge} />] as [string, React.ReactNode]] : []),
        ...(m.uses != null ? [["次數", m.uses] as [string, React.ReactNode]] : []),
      ];
  const unlock = sync ? null : m.unlock;
  const mult = row?.mult;
  const passives = row?.passives?.length ? row.passives : null;
  return (
    <AxisDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={name}
      head={
        <div
          style={{ "--mv": color } as CSSProperties}
          className={cn("ax-key-fill flex min-h-12 items-center gap-2.5 rounded-xl px-3 py-2", sync && "ring-2 ring-(--ax-sync) ring-offset-2 ring-offset-background")}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {type && <img src={typeIconUrl(type)} alt={TYPE_LABELS[type]} title={TYPE_LABELS[type]} className="size-7 shrink-0 drop-shadow-sm" />}
          <DialogTitle className="min-w-0 text-[17px] font-bold leading-tight">{name}</DialogTitle>
          {!sync && m.charge && <span className="ml-auto shrink-0 rounded-full bg-black/25 px-2 py-0.5 text-[11px] font-semibold">蓄力</span>}
        </div>
      }
    >
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-sm sm:grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)]">
        {stats.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-xs leading-5 text-(--ax-sub)">{k}</dt>
            <dd className="flex min-h-5 items-center font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      {unlock && (
        <p className="mt-2.5 flex items-center gap-1.5 text-xs text-(--ax-sub)">
          <Lock className="size-3.5 shrink-0" aria-label="解鎖" />
          {unlock}
        </p>
      )}
      {desc && <p className="mt-3.5 whitespace-pre-wrap border-t border-(--ax-line) pt-3.5 text-[13px] leading-relaxed">{desc}</p>}
      {(mult || passives) && (
        <div className="mt-3.5 space-y-1.5 border-t border-(--ax-line) pt-3.5 text-xs leading-relaxed text-(--ax-sub) tabular-nums">
          {mult && (
            <p className="flex flex-wrap gap-x-3 gap-y-0.5">
              <span>威力 {mult.base.power}　攻 {mult.base.atk}　防 {mult.base.def}</span>
              {mult.z.map((z) => (
                <span key={z.k} title={[z.note, ...(z.src ?? []).map((s) => `${s.n} ${s.v}`)].filter(Boolean).join("\n") || undefined}>
                  {z.k} ×{z.x}
                </span>
              ))}
            </p>
          )}
          {passives && <p>發動：{passives.join("、")}</p>}
        </div>
      )}
    </AxisDialog>
  );
}

/** 計量槽幾格: 跟招式鍵上的小格同一個青色 (.ax-pip) */
function Pips({ n }: { n: number }) {
  return (
    <span className="flex items-center gap-[3px]" aria-label={`計量槽 ${n}`}>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="ax-pip h-3 w-2 rounded-[2px]" />
      ))}
    </span>
  );
}
