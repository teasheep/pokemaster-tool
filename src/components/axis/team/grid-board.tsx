"use client";

// 排軸工具 · 一對的石盤格子 (隊伍側板裡): 照遊戲的盤畫 (平頂六角、中心是起點), 點格子點亮 / 取消
//   規則全部在 grid-state.ts (相鄰 / 能量 / 寶數 / 拿掉會斷開的不能拿); 這裡只畫圖、接手勢
//   格子的顏色 = 遊戲裡格子的種類色; 格子上只寫能量 (手機上六角很小, 名稱放在下面那一行, 點一格就看得到)
//   唯讀: 點一格只看內容
//   能量 / 點到的那一格 / 按鈕黏在上面 (sticky): 盤在手機上比 bottom sheet 還高, 點下面的格子時才看得到說明與「點不了」的原因
//   modal 裡 (sticky="dialog", 2026-12-11): 點到的那一格改成黏在 modal 最下面、點了才出現 —— 上面保留空位的話沒點的時候是一大塊空白 (截圖抓到);
//     放在盤的後面所以出現的時候盤不會往下跳; 能量那一行的右邊可以塞別的按鈕 (aside = 「預設」)
//   學院拍組: 整盤 0 能量 (花寶珠, 上限是推測 → 不擋), 上面改寫「點了 N 格」; 盤大很多, 觸控裝置上格子至少 ~0.6 倍大 (橫捲, 一開始置中)
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { fixGrid, gridProblems, hexPos, litOf, toggleCell, usedEnergy, type GridCell, type GridKind } from "./grid-state";

/** 遊戲裡格子的顏色 (能力藍 / 招式綠 / 拍招紫 / 極巨粉 / 被動橘 / 招式效果紅 / 學招淺藍) */
const KIND: Record<GridKind, { fill: string; label: string }> = {
  stat: { fill: "#779EFF", label: "能力" },
  move: { fill: "#47D147", label: "招式" },
  sync: { fill: "#BF80FF", label: "拍組招式" },
  max: { fill: "#FF80BF", label: "極巨招式" },
  passive: { fill: "#FFC266", label: "被動" },
  moveEffect: { fill: "#FF0066", label: "招式效果" },
  learn: { fill: "#7ADAF4", label: "學招" },
  other: { fill: "#B8C0CC", label: "其他" },
};
const kindOf = (c: GridCell) => KIND[c.kind] ?? KIND.other;

const R = 30;
const hexPoints = (r: number) =>
  [0, 1, 2, 3, 4, 5].map((k) => `${(r * Math.cos((k * Math.PI) / 3)).toFixed(2)},${(r * Math.sin((k * Math.PI) / 3)).toFixed(2)}`).join(" ");
const HEX = hexPoints(R * 0.93);
const HEX_RING = hexPoints(R * 0.99);

/** 能量那一條黏住的位置 + 底色: 側板裡 (預設; 抵掉側板的 padding) / 頁面上 (排軸頁直接攤開: 黏在站上 header 下面) */
export const GRID_STICKY = { sheet: "-top-4 bg-popover sm:-top-5", page: "top-14 bg-background", dialog: "top-0 bg-popover" } as const;

/** 觸控裝置上格子最小的縮放 (R=30 → 六角寬約 33px 以上; 一般拍組的盤本來就到不了這麼小, 只有學院那種大盤會橫捲) */
const MIN_TOUCH_SCALE = 0.6;

export function GridBoardView({ cells, picked, bonusLevel, cap, editable, onChange, sticky = "sheet", academy, aside }: {
  cells: GridCell[];
  /** 手動點的格子 (不含自動格) */
  picked: string[];
  bonusLevel: number;
  /** 能量上限 (石盤段數的那一格) */
  cap: number;
  editable: boolean;
  onChange: (picked: string[]) => void;
  sticky?: keyof typeof GRID_STICKY;
  /** 學院拍組 (花寶珠不花能量) */
  academy?: boolean;
  /** 能量那一行右邊多放的東西 (modal 裡的「預設」) */
  aside?: ReactNode;
}) {
  const [pick, setPick] = useState<string | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const lv = Math.min(5, Math.max(1, bonusLevel));
  const lit = litOf(cells, picked);
  const used = usedEnergy(cells, lit);
  const probs = gridProblems(cells, picked, { bonusLevel, cap });
  const bad = new Set([...probs.locked, ...probs.cut]);
  const cur = pick ? cells.find((c) => c.cellId === pick) : null;
  const atBottom = sticky === "dialog";

  const pts = [{ px: 0, py: 0 }, ...cells.map((c) => hexPos(c, R))];
  const minX = Math.min(...pts.map((p) => p.px)) - R, maxX = Math.max(...pts.map((p) => p.px)) + R;
  const minY = Math.min(...pts.map((p) => p.py)) - R, maxY = Math.max(...pts.map((p) => p.py)) + R;
  // 盤比框寬 (觸控裝置上的大盤) → 一開始捲到中心
  const scrollRef = useRef<HTMLDivElement>(null);
  const centerAt = -minX / (maxX - minX);
  useEffect(() => {
    const el = scrollRef.current;
    if (el && el.scrollWidth > el.clientWidth) el.scrollLeft = el.scrollWidth * centerAt - el.clientWidth / 2;
  }, [centerAt]);

  function tap(c: GridCell) {
    setPick(c.cellId);
    setWhy(null);
    if (!editable) return;
    const r = toggleCell(cells, picked, c.cellId, { bonusLevel, cap });
    if (r.ok) onChange(r.picked);
    else if (!c.free) setWhy(r.why);
  }

  const info = (
    <>
      {why ? (
        <p className="pt-0.5 font-medium text-destructive">{why}</p>
      ) : cur ? (
        <>
          <p className="text-sm">
            {cur.name}
            <span className="ml-1.5 text-xs text-(--ax-sub)">
              {kindOf(cur).label}
              {cur.free ? " · 自動點亮" : cur.energy ? ` · 能量 ${cur.energy}` : ""}
              {cur.level > lv ? ` · 寶${cur.level} 才能點` : cur.level > 1 ? ` · 寶${cur.level}` : ""}
            </span>
          </p>
          {cur.desc ? <p className="mt-0.5 leading-relaxed text-(--ax-sub)">{cur.desc}</p> : null}
        </>
      ) : null}
    </>
  );

  return (
    <div className="space-y-1.5">
      <div className={cn("sticky z-10 space-y-1.5 pt-1 pb-1.5", GRID_STICKY[sticky])}>
        <div className="flex items-center gap-2 text-xs text-(--ax-sub)">
          {academy ? (
            <span className="flex-1 tabular-nums" title="學院拍組的石盤花寶珠, 不花能量">
              點了 <b className="font-semibold text-foreground">{picked.length}</b> 格
            </span>
          ) : (
            <span className="flex-1 tabular-nums">
              能量 <b className={cn("font-semibold text-foreground", used > cap && "text-destructive")}>{used}</b> / {cap}
              {probs.over > 0 ? <span className="ml-1.5 text-destructive">超過 {probs.over}</span> : null}
            </span>
          )}
          {aside}
          {editable && picked.length ? (
            <button type="button" onClick={() => { onChange([]); setWhy(null); }} title="只留自動點亮的格子, 從頭點"
              className="rounded-md px-2 py-1 hover:bg-(--ax-fill-3) hover:text-foreground pointer-coarse:min-h-11">
              清空
            </button>
          ) : null}
        </div>
        {/* 點到的那一格 (手機沒有 hover, 名稱與說明寫在這裡) */}
        {!atBottom && <div className={cn("min-h-[3.25rem] rounded-md px-2.5 py-1.5 text-xs", (why || cur) && "border")}>{info}</div>}
        {editable && bad.size ? (
          <Button variant="outline" size="sm" className="w-full text-destructive pointer-coarse:min-h-11" onClick={() => onChange(fixGrid(cells, picked, { bonusLevel, cap }))}
            title="寶數不夠或跟中心斷開的格子 (虛線框的那幾格)">
            拿掉點不到的 {bad.size} 格
          </Button>
        ) : null}
      </div>

      <div ref={scrollRef} className="scroll-fade-x overflow-x-auto overscroll-x-contain">
      <svg viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`} role="img" aria-label="拍檔石盤"
        className="mx-auto block h-auto w-full touch-manipulation select-none pointer-coarse:min-w-(--grid-min)"
        style={{ maxWidth: Math.round(maxX - minX), "--grid-min": `${Math.round((maxX - minX) * MIN_TOUCH_SCALE)}px` } as CSSProperties}>
        {/* 中心 = 起點 (不是格子) */}
        <circle cx={0} cy={0} r={R * 0.42} className="fill-muted-foreground/40" />
        {cells.map((c) => {
          const { px, py } = hexPos(c, R);
          const on = lit.has(c.cellId);
          const locked = c.level > lv;
          const k = kindOf(c);
          return (
            <g key={c.cellId} transform={`translate(${px.toFixed(2)},${py.toFixed(2)})`} onClick={() => tap(c)}
              className={cn(editable && !c.free && "cursor-pointer")} aria-label={c.name}>
              <polygon points={HEX} fill={k.fill} fillOpacity={on ? 1 : locked ? 0.12 : 0.3}
                stroke={k.fill} strokeOpacity={on ? 1 : 0.7} strokeWidth={on ? 0 : 1.5} />
              {bad.has(c.cellId) ? <polygon points={HEX_RING} fill="none" className="stroke-destructive" strokeWidth={3} strokeDasharray="5 3" /> : null}
              {pick === c.cellId ? <polygon points={HEX_RING} fill="none" className="stroke-foreground" strokeWidth={2.5} /> : null}
              {locked ? (
                <text y={4.5} textAnchor="middle" fontSize={12} className="fill-muted-foreground" style={{ pointerEvents: "none" }}>寶{c.level}</text>
              ) : c.energy > 0 ? (
                <text y={5} textAnchor="middle" fontSize={14} fontWeight={700} fill={on ? "#fff" : "currentColor"}
                  stroke={on ? "rgba(0,0,0,.35)" : "none"} strokeWidth={2} paintOrder="stroke" style={{ pointerEvents: "none" }}>
                  {c.energy}
                </text>
              ) : null}
              <title>{`${c.name}${c.energy ? ` · 能量 ${c.energy}` : ""}${locked ? ` · 寶${c.level} 才能點` : ""}`}</title>
            </g>
          );
        })}
      </svg>
      </div>
      {atBottom && (why || cur) ? (
        <div className="sticky -bottom-5 z-10 -mx-4 flex items-start gap-2 border-t bg-popover px-4 pt-2.5 pb-5 text-xs shadow-[0_-6px_12px_-10px_rgb(0_0_0/0.35)]">
          <div className="min-w-0 flex-1">{info}</div>
          <button type="button" onClick={() => { setPick(null); setWhy(null); }} aria-label="收起"
            className="-mr-1.5 -mt-1 grid size-7 shrink-0 place-items-center rounded-md text-(--ax-sub) hover:bg-(--ax-fill-3) hover:text-foreground pointer-coarse:size-10">
            <X className="size-3.5" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
