// 動效的 DOM 小工具 (樣式與規則在 app/motion.css)
export const EASE_OUT_SOFT = "cubic-bezier(0.22, 1, 0.36, 1)";

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 輸入錯誤: 左右抖一下 (減少動態時不抖, 錯誤訊息照樣有) */
export function shake(el: HTMLElement | null) {
  if (!el || prefersReducedMotion()) return;
  const x = (n: number) => ({ transform: `translateX(${n}px)` });
  el.animate([x(0), x(6), x(-6), x(4), x(-4), x(0)], { duration: 360, easing: "ease-in-out" });
}

/**
 * 關掉的東西從畫面上拿掉的那一刻, 放一份一模一樣的複製品把離場演完。
 * React 這時已經卸載本人 (內容多半也換成空的了), 所以不必為了離場把舊內容留在 state 裡。
 */
export function playExit(node: HTMLElement, parent: Element | null, scrollTop: number) {
  const reduce = prefersReducedMotion();
  const ghost = node.cloneNode(true) as HTMLElement;
  for (const el of [ghost, ...ghost.querySelectorAll<HTMLElement>("[id],[data-tour]")]) {
    el.removeAttribute("id");
    el.removeAttribute("data-tour");
  }
  ghost.inert = true;
  ghost.setAttribute("aria-hidden", "true");
  ghost.dataset.exit = "";
  ghost.style.animation = "none";
  ghost.style.transition = "none";
  ghost.style.pointerEvents = "none";
  (parent?.isConnected ? parent : document.body).appendChild(ghost);
  ghost.scrollTop = scrollTop;
  const axis = window.matchMedia("(width < 40rem)").matches ? "Y" : "X";
  const from = ghost.style.transform || "none"; // 手指拖到一半放開 = 從那裡繼續往下
  const to = reduce ? { transform: `translate${axis}(16px)`, opacity: 0 } : { transform: `translate${axis}(100%)` };
  const anim = ghost.animate([{ transform: from }, to], { duration: 250, easing: EASE_OUT_SOFT, fill: "forwards" });
  const done = () => ghost.remove();
  anim.onfinish = done;
  anim.oncancel = done;
}
