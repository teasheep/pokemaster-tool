"use client";

// 全站共用的動效元件 (樣式、數值與規則都在 app/motion.css)
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { EASE_OUT_SOFT, prefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

type GlideKind = "fill" | "line" | "top";
const ON: Record<GlideKind, string> = {
  fill: '[aria-selected="true"],[aria-checked="true"],[aria-pressed="true"],[data-on="true"]',
  line: '[aria-selected="true"],[aria-current="page"],[data-on="true"]',
  top: '[data-on="true"]',
};

/**
 * 會滑過去的「選中」: 放在那一排按鈕的最後面, 自己去找現在選中的是哪一顆 (aria-* 或 data-on)。
 *   fill = 分段的滑塊 (外觀由 className 給), line = 分頁的底線, top = 手機底部分頁列上緣那條
 * 位置用 offset* 量 —— 視窗打開時整塊在縮放, getBoundingClientRect 會量到縮小的那一份。
 */
export function Glide({ as: Tag = "span", kind = "fill", className }: { as?: "span" | "li"; kind?: GlideKind; className?: string }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const bar = ref.current;
    const track = bar?.parentElement;
    if (!bar || !track) return;
    track.dataset.glide = kind;
    const place = (move: boolean) => {
      const el = [...track.children].find((c): c is HTMLElement => c !== bar && c.matches(ON[kind]));
      if (!el) {
        delete bar.dataset.on;
        return;
      }
      // 從「沒有選中」變成有 = 直接出現在那裡, 不從左上角飛過來
      if (move && "on" in bar.dataset) bar.dataset.move = "";
      else delete bar.dataset.move;
      const h = kind === "fill" ? el.offsetHeight : 2;
      bar.style.width = `${el.offsetWidth}px`;
      bar.style.height = `${h}px`;
      bar.style.transform = `translate(${el.offsetLeft}px, ${el.offsetTop + (kind === "line" ? el.offsetHeight - h : 0)}px)`;
      bar.dataset.on = "";
    };
    place(false);
    // 自己也會改 data-on, 不擋掉就是無限迴圈
    const mo = new MutationObserver((rs) => { if (rs.some((r) => r.target !== bar)) place(true); });
    mo.observe(track, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-selected", "aria-checked", "aria-pressed", "aria-current", "data-on"] });
    // 尺寸變了 (換視窗大小 / 字型到了 / 旁邊的數字變長) = 跟著貼好, 不演
    const ro = new ResizeObserver(() => place(bar.getAnimations().length > 0));
    for (const el of [track, ...track.children]) if (el !== bar) ro.observe(el);
    return () => {
      mo.disconnect();
      ro.disconnect();
      delete track.dataset.glide;
    };
  }, [kind]);
  return <Tag ref={ref as React.RefObject<HTMLSpanElement & HTMLLIElement>} aria-hidden className={cn("t-glide", className)} />;
}

type Phase = "closed" | "opening" | "open" | "closing";

/**
 * 展開 / 收合 (高度 + 淡入淡出)。收著時內容整個不掛 (keep = 掛著但不顯示, 裡面有打到一半的字)。
 * 內容很重時 children 給函式, 收著就不會先算。mobileOnly = 桌機一律展開。
 */
export function Collapse({ as: Tag = "div", open, keep = false, mobileOnly = false, className, children }: {
  as?: "div" | "li";
  open: boolean;
  keep?: boolean;
  mobileOnly?: boolean;
  className?: string;
  children: React.ReactNode | (() => React.ReactNode);
}) {
  const [phase, setPhase] = useState<Phase>(open ? "open" : "closed");
  if (open && (phase === "closed" || phase === "closing")) setPhase("opening");
  if (!open && (phase === "open" || phase === "opening")) setPhase("closing");
  useEffect(() => {
    if (phase !== "opening" && phase !== "closing") return;
    const t = setTimeout(() => setPhase(phase === "opening" ? "open" : "closed"), phase === "opening" ? 260 : 200);
    return () => clearTimeout(t);
  }, [phase]);
  if (phase === "closed" && !keep && !mobileOnly) return null;
  return (
    <Tag className={cn("t-collapse", mobileOnly && "t-collapse-mobile", className)} data-phase={phase} inert={phase === "closing" && !mobileOnly}>
      <div>{typeof children === "function" ? children() : children}</div>
    </Tag>
  );
}

/** 兩個圖示互換: on = 顯示 b */
export function IconSwap({ on, a, b, className }: { on: boolean; a: React.ReactNode; b: React.ReactNode; className?: string }) {
  return (
    <span className={cn("t-icons", className)} data-on={on ? "" : undefined}>
      <span className="grid">{a}</span>
      <span className="grid">{b}</span>
    </span>
  );
}

/** 字 / 數字換了就換場一次; 第一次畫出來不演 */
export function Swap({ value, kind = "text", className }: { value: string | number; kind?: "text" | "num"; className?: string }) {
  const [s, setS] = useState({ value, n: 0 });
  if (s.value !== value) setS({ value, n: s.n + 1 });
  return <span key={s.n} className={cn(s.n > 0 && (kind === "num" ? "t-num" : "t-text"), className)}>{value}</span>;
}

/** 分頁底下換一整塊內容: 往右的分頁從右邊進來, 往左的從左邊。at = 第幾個分頁; 第一次畫出來不演 */
export function TabPage({ at, className, children }: { at: number; className?: string; children: React.ReactNode }) {
  const [s, setS] = useState({ at, n: 0, dir: 1 });
  if (s.at !== at) setS({ at, n: s.n + 1, dir: at > s.at ? 1 : -1 });
  return (
    <div key={s.n} className={cn(s.n > 0 && "t-page", className)} style={{ "--t-dir": s.dir } as React.CSSProperties}>
      {children}
    </div>
  );
}

/**
 * 裡面的內容換了 (切分頁 / 晚一點才載入的到了), 外框平滑變高變矮, 不要跳一下。回傳的 ref 掛在外框上。
 * ResizeObserver 在畫出來之前就叫, 所以看不到跳的那一格; 裡面的 Collapse 自己在演時不插手, 視窗大小變了也不演。
 */
export function useSmoothHeight() {
  // 記在外面: Radix 每次更新都會把 ref 拆掉重掛, 記在裡面的話上一次的高度每次都不見
  const memo = useRef<{ el: HTMLElement; height: number; view: number; anim: Animation | null } | null>(null);
  return useCallback((el: HTMLElement | null) => {
    if (!el) return;
    if (memo.current?.el !== el) memo.current = { el, height: 0, view: window.innerHeight, anim: null };
    const m = memo.current;
    const ro = new ResizeObserver(() => {
      if (m.anim?.playState === "running") return;
      const from = m.height;
      m.height = el.offsetHeight;
      const sameView = m.view === window.innerHeight;
      m.view = window.innerHeight;
      if (!from || !sameView || Math.abs(m.height - from) <= 4) return;
      if (el.querySelector('.t-collapse:is([data-phase="opening"], [data-phase="closing"])')) return;
      m.anim = el.animate([{ height: `${from}px` }, { height: `${m.height}px` }], { duration: 250, easing: EASE_OUT_SOFT });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
}

/** 超過這個格數就直接換, 不演 (整面一起動反而看不出誰去了哪) */
const FLIP_MAX = 320;

/**
 * 重新排序時每一格滑到新的位置。容器裡要動的東西標 data-flip="<不會變的 id>"。
 * order 變了才演; 位置用 offset* (不受捲動與正在演的那一次影響)。減少動態 = 換了位置的那幾格淡入。
 */
export function useFlip<T extends HTMLElement>(order: string) {
  const ref = useRef<T>(null);
  const last = useRef<Map<string, [number, number]> | null>(null);
  useLayoutEffect(() => {
    const els = [...(ref.current?.querySelectorAll<HTMLElement>("[data-flip]") ?? [])];
    const before = last.current;
    const now = new Map<string, [number, number]>(els.map((el) => [el.dataset.flip!, [el.offsetLeft, el.offsetTop]]));
    last.current = now;
    if (!before || els.length > FLIP_MAX) return;
    const reduce = prefersReducedMotion();
    for (const el of els) {
      const from = before.get(el.dataset.flip!);
      const to = now.get(el.dataset.flip!)!;
      if (!from || (from[0] === to[0] && from[1] === to[1])) continue;
      if (reduce) {
        el.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 250, easing: EASE_OUT_SOFT });
        continue;
      }
      el.animate([{ transform: `translate(${from[0] - to[0]}px, ${from[1] - to[1]}px)` }, { transform: "none" }], { duration: 300, easing: EASE_OUT_SOFT });
    }
  }, [order]);
  return ref;
}
