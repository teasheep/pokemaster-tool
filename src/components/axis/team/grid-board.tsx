"use client";

// 排軸工具 · 一對的石盤格子 (隊伍側板裡): 照遊戲的盤畫 (平頂六角、中心是起點), 點格子點亮 / 取消
//   規則全部在 grid-state.ts (相鄰 / 能量 / 寶數 / 拿掉會斷開的不能拿); 這裡只畫圖、接手勢
//   格子的顏色 = 遊戲裡格子的種類色; 格子上只寫能量 (手機上六角很小, 名稱放在下面那一行, 點一格就看得到)
//   唯讀: 點一格只看內容
//   能量 / 點到的那一格 / 按鈕黏在上面 (sticky): 盤在手機上比 bottom sheet 還高, 點下面的格子時才看得到說明與「點不了」的原因
//   modal 裡 (sticky="dialog", 2026-12-11): 點到的那一格改成黏在 modal 最下面、點了才出現 —— 上面保留空位的話沒點的時候是一大塊空白 (截圖抓到);
//     放在盤的後面所以出現的時候盤不會往下跳; 能量那一行的右邊可以塞別的按鈕 (aside = 「預設」)
//   12/14 使用者:「石盤的UI可以好看一點嗎?」→ 照遊戲的盤: 格子之間留縫、點亮的格子之間 (含中心) 一段金色的路 (點的順序 / 連到哪一眼看得到),
//     亮的格子 = 種類色 + 上亮下深一層光 + 外面一圈淡光; 沒亮 = 深底 + 種類色的框; 寶數不夠 = 虛線框; 能量下面一條細的量條
//   學院拍組: 整盤 0 能量 (花寶珠, 上限是推測 → 不擋), 上面改寫「點了 N 格」; 盤大很多, 觸控裝置上格子至少 ~0.6 倍大 (橫捲, 一開始置中)
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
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
const HEX = hexPoints(R * 0.86);
const HEX_GLOW = hexPoints(R * 0.98);
const HEX_IN = hexPoints(R * 0.74);
const HEX_RING = hexPoints(R * 0.99);
/** 相鄰 = 兩格中心距 √3·R (hexPos 的平頂六角); 中心 (起點) 也算一格 */
const NEAR = Math.sqrt(3) * R * 1.15;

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
  const gid = useId().replace(/[^a-zA-Z0-9]/g, "");
  // 相鄰的每一對 (含中心 "")
  const links = useMemo(() => {
    const at = [{ id: "", px: 0, py: 0 }, ...cells.map((c) => ({ id: c.cellId, ...hexPos(c, R) }))];
    const out: { a: string; b: string; x1: number; y1: number; x2: number; y2: number }[] = [];
    for (let i = 0; i < at.length; i++)
      for (let j = i + 1; j < at.length; j++) {
        const A = at[i], B = at[j];
        if (Math.hypot(A.px - B.px, A.py - B.py) < NEAR) out.push({ a: A.id, b: B.id, x1: A.px, y1: A.py, x2: B.px, y2: B.py });
      }
    return out;
  }, [cells]);
  const isOn = (id: string) => id === "" || lit.has(id);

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
            <span className="flex-1 tabular-nums">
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
            <button type="button" onClick={() => { onChange([]); setWhy(null); }}
              className="rounded-md px-2 py-1 hover:bg-(--ax-fill-3) hover:text-foreground pointer-coarse:min-h-11">
              清空
            </button>
          ) : null}
        </div>
        {!academy && cap > 0 ? (
          <div className="h-1 overflow-hidden rounded-full bg-(--ax-fill-3)" aria-hidden>
            <div className={cn("h-full rounded-full transition-[width] duration-300", used > cap ? "bg-destructive" : "bg-(--ax-sync)")} style={{ width: `${Math.min(100, (used / cap) * 100)}%` }} />
          </div>
        ) : null}
        {/* 點到的那一格 (手機沒有 hover, 名稱與說明寫在這裡) */}
        {!atBottom && <div className={cn("min-h-[3.25rem] rounded-md px-2.5 py-1.5 text-xs", (why || cur) && "border")}>{info}</div>}
        {editable && bad.size ? (
          <Button variant="outline" size="sm" className="w-full text-destructive pointer-coarse:min-h-11" onClick={() => onChange(fixGrid(cells, picked, { bonusLevel, cap }))}>
            拿掉點不到的 {bad.size} 格
          </Button>
        ) : null}
      </div>

      <div ref={scrollRef} className="scroll-fade-x overflow-x-auto overscroll-x-contain rounded-2xl bg-(--ax-fill) px-2 py-3">
      <svg viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`} role="img" aria-label="拍檔石盤"
        className="mx-auto block h-auto w-full touch-manipulation select-none pointer-coarse:min-w-(--grid-min)"
        style={{ maxWidth: Math.round(maxX - minX), "--grid-min": `${Math.round((maxX - minX) * MIN_TOUCH_SCALE)}px` } as CSSProperties}>
        <defs>
          <linearGradient id={`${gid}-shine`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.38" />
            <stop offset="0.55" stopColor="#fff" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity="0.12" />
          </linearGradient>
        </defs>
        {/* 格子之間的路: 兩邊都亮 = 金色 (從中心連出去), 其他 = 淡淡的一條 */}
        {links.map((l) => {
          const on = isOn(l.a) && isOn(l.b);
          return (
            <line key={`${l.a}~${l.b}`} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} strokeLinecap="round"
              strokeWidth={on ? R * 0.3 : R * 0.12} className={on ? "stroke-(--ax-sync)" : "stroke-(--ax-line)"} style={{ pointerEvents: "none" }} />
          );
        })}
        {/* 中心 = 起點 (不是格子) */}
        <circle cx={0} cy={0} r={R * 0.5} className="fill-background stroke-(--ax-sync)" strokeWidth={3} />
        <circle cx={0} cy={0} r={R * 0.2} className="fill-(--ax-sync)" />
        {cells.map((c) => {
          const { px, py } = hexPos(c, R);
          const on = lit.has(c.cellId);
          const locked = c.level > lv;
          const k = kindOf(c);
          return (
            <g key={c.cellId} transform={`translate(${px.toFixed(2)},${py.toFixed(2)})`} onClick={() => tap(c)}
              className={cn(editable && !c.free && "cursor-pointer")} aria-label={c.name}>
              {on ? (
                <>
                  <polygon points={HEX_GLOW} fill={k.fill} fillOpacity={0.28} />
                  <polygon points={HEX} fill={k.fill} />
                  <polygon points={HEX} fill={`url(#${gid}-shine)`} />
                  <polygon points={HEX_IN} fill="none" stroke="#fff" strokeOpacity={0.35} strokeWidth={1.2} />
                </>
              ) : locked ? (
                <polygon points={HEX} className="fill-background" stroke={k.fill} strokeOpacity={0.45} strokeWidth={1.5} strokeDasharray="4 3" />
              ) : (
                <>
                  <polygon points={HEX} className="fill-background" />
                  <polygon points={HEX} fill={k.fill} fillOpacity={0.16} stroke={k.fill} strokeWidth={2.5} />
                </>
              )}
              {bad.has(c.cellId) ? <polygon points={HEX_RING} fill="none" className="stroke-destructive" strokeWidth={3} strokeDasharray="5 3" /> : null}
              {pick === c.cellId ? <polygon points={HEX_RING} fill="none" className="stroke-foreground" strokeWidth={2.5} /> : null}
              {locked ? (
                <text y={4.5} textAnchor="middle" fontSize={12} className="fill-muted-foreground" style={{ pointerEvents: "none" }}>寶{c.level}</text>
              ) : c.energy > 0 ? (
                <text y={5} textAnchor="middle" fontSize={14} fontWeight={700} fill={on ? "#fff" : k.fill}
                  stroke={on ? "rgba(0,0,0,.4)" : "none"} strokeWidth={2} paintOrder="stroke" style={{ pointerEvents: "none" }}>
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
