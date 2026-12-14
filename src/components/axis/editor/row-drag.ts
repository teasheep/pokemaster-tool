"use client";
// 出招列表拖曳換位置 (12/14 使用者:「右邊全部的技能是可以拖曳的」「有拖曳以後 也不需要原本的上下箭頭」)
//   滑鼠: 按住移動 > 5px 才算拖 (點一下照舊是點開那一招); 觸控: 長按 300ms (之前手指一動 = 捲動, 不搶)
//   拖的期間不 re-render: 被拖的那一列直接寫 transform、落點那條線直接寫 top —— 放開才改軸 (一次 edit = 一步復原)
//   落點: 我方的招 = 跟其他我方的招比中線 (第幾招); 對手的一動 = 跟我方的招比中線 (落在我方第幾招後面; 對手之間的先後照輪序, 不給換)
//   靠近捲動框上下緣會自己捲
import { useEffect, useRef } from "react";

export type DragSrc = { kind: "me"; i: number } | { kind: "foe"; key: string; gap: number };

/** 落點 = 中線在指標上面的有幾個 */
export const dropSlot = (mids: number[], y: number): number => mids.filter((m) => m < y).length;

const MOUSE_PX = 5;
const TOUCH_MS = 300;
const TOUCH_SLOP = 8;
const EDGE = 40;

function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if ((o === "auto" || o === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

export function useRowDrag(opts: {
  listRef: React.RefObject<HTMLOListElement | null>;
  lineRef: React.RefObject<HTMLElement | null>;
  onDrop: (src: DragSrc, to: number) => void;
  /** 觸控長按之後沒有移動就放開 = 長按 (看招式說明), 不是拖 */
  onHold?: (src: DragSrc) => void;
}) {
  const latest = useRef(opts);
  useEffect(() => {
    latest.current = opts;
  });
  const suppress = useRef(false);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  const start = (e: React.PointerEvent<HTMLElement>, src: DragSrc) => {
    if (e.button !== 0) return;
    const ctl = (e.target as HTMLElement).closest("button,a,input,select,textarea");
    if (ctl && !ctl.hasAttribute("data-drag-ok")) return;
    const el = e.currentTarget.closest("li");
    const list = latest.current.listRef.current;
    if (!el || !list) return;
    stop.current?.();
    const touch = e.pointerType !== "mouse";
    const id = e.pointerId;
    const x0 = e.clientX;
    const y0 = e.clientY;
    const scroller = scrollParent(list);
    const s0 = scroller?.scrollTop ?? 0;
    let on = false;
    let moved = false;
    let y = y0;
    let to: number | null = null;
    let raf = 0;
    let timer = 0;

    const place = () => {
      el.style.transform = `translateY(${y - y0 + ((scroller?.scrollTop ?? 0) - s0)}px)`;
      const rows = [...list.querySelectorAll<HTMLElement>("li[data-row]")].filter((li) => li !== el);
      const rects = rows.map((r) => r.getBoundingClientRect());
      const slot = dropSlot(rects.map((r) => (r.top + r.bottom) / 2), y);
      to = src.kind === "me" ? slot : slot - 1;
      const line = latest.current.lineRef.current;
      if (line) {
        const top = list.getBoundingClientRect().top;
        const at = slot < rects.length ? rects[slot]!.top - 2 : (rects.at(-1)?.bottom ?? top) + 2;
        line.style.top = `${at - top - 1}px`;
        line.style.opacity = "1";
      }
    };
    const tick = () => {
      if (scroller) {
        const r = scroller.getBoundingClientRect();
        const v = y < r.top + EDGE ? -Math.ceil((r.top + EDGE - y) / 4) : y > r.bottom - EDGE ? Math.ceil((y - r.bottom + EDGE) / 4) : 0;
        if (v) {
          scroller.scrollTop += v;
          place();
        }
      }
      raf = requestAnimationFrame(tick);
    };
    const begin = () => {
      on = true;
      el.dataset.dragging = "";
      place();
      raf = requestAnimationFrame(tick);
    };
    const end = (drop: boolean) => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("touchmove", hold);
      window.removeEventListener("contextmenu", noMenu, true);
      el.style.transform = "";
      delete el.dataset.dragging;
      const line = latest.current.lineRef.current;
      if (line) line.style.opacity = "0";
      stop.current = null;
      if (!on) return;
      on = false;
      // 放開之後瀏覽器還會補一個 click (那一列會被點開): 這一個 tick 內吃掉
      suppress.current = true;
      setTimeout(() => (suppress.current = false), 0);
      if (touch && !moved) return void latest.current.onHold?.(src);
      if (drop && to != null) latest.current.onDrop(src, to);
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      y = ev.clientY;
      if (!on) {
        const d = Math.hypot(ev.clientX - x0, ev.clientY - y0);
        if (touch) {
          if (d > TOUCH_SLOP) end(false);
          return;
        }
        if (d <= MOUSE_PX) return;
        moved = true;
        begin();
        return;
      }
      if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > TOUCH_SLOP) moved = true;
      place();
    };
    const up = (ev: PointerEvent) => ev.pointerId === id && end(true);
    const cancel = (ev: PointerEvent) => ev.pointerId === id && end(false);
    // 拖起來之後手指再動 = 拖, 不是捲動 (passive: false 才擋得住)
    const hold = (ev: TouchEvent) => on && ev.cancelable && ev.preventDefault();
    const noMenu = (ev: Event) => ev.preventDefault();
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("touchmove", hold, { passive: false });
    if (touch) {
      window.addEventListener("contextmenu", noMenu, true);
      timer = window.setTimeout(begin, TOUCH_MS);
    }
    stop.current = () => end(false);
  };

  const onClickCapture = (e: React.MouseEvent) => {
    if (!suppress.current) return;
    suppress.current = false;
    e.stopPropagation();
    e.preventDefault();
  };
  /** 手指 / 滑鼠還按著 (觸控長按時瀏覽器也會丟 contextmenu, 那一下不算右鍵) */
  const pressing = () => stop.current != null;
  return { start, onClickCapture, pressing };
}
