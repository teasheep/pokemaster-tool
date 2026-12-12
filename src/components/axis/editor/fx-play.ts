// 出招回饋的畫法 (lib/axis/fx.ts 算出「哪些變了」, 這裡照實際 DOM 位置畫): 一層蓋在整頁上、點不到的 fixed 圖層
//   傷害數字 = 被打的那一隻頭上 / 倒數 −N = 拍招六角旁邊 / 能力 ± = 那一格狀態圖右上
//   新的狀態 = 先在被加的那一隻 / 那一對 (場地類 = 對手那一塊的中間) 跳出來, 再飛進它在狀態列的格子 (飛的是那一格本人的複製, 落地才把本人顯示出來)
// 錨點都是 data-fx-*: 同一個東西手機 / 桌機各畫一份 (另一份 display:none) —— 一律挑看得見的那一個
// 只用 transform / opacity (合成層), 播完就把節點拿掉; reduced-motion = 不位移只淡入淡出, 新狀態不飛 (直接出現在格子裡淡入)
import { fxDamage, fxSigned, type FxEvents, type FxFrom } from "@/lib/axis/fx";

const visible = (sel: string): HTMLElement | null => {
  for (const el of document.querySelectorAll<HTMLElement>(sel)) if (el.getClientRects().length > 0) return el;
  return null;
};
const allVisible = (sel: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(sel)].filter((el) => el.getClientRects().length > 0);
const esc = (s: string) => (typeof CSS !== "undefined" && CSS.escape ? CSS.escape(s) : s.replace(/["\\]/g, "\\$&"));

function layer(): HTMLElement {
  let el = document.getElementById("ax-fx");
  if (!el) {
    el = document.createElement("div");
    el.id = "ax-fx";
    el.setAttribute("aria-hidden", "true");
    el.className = "ax-fx-layer";
    document.body.appendChild(el);
  }
  return el;
}

/** 一段會自己消失的字 (x, y = 視窗座標; 位置的基準點由 class 決定) */
function floatText(text: string, x: number, y: number, cls: string, delay = 0) {
  const s = document.createElement("span");
  s.className = cls;
  s.textContent = text;
  s.style.left = `${Math.round(x)}px`;
  s.style.top = `${Math.round(y)}px`;
  if (delay) s.style.animationDelay = `${delay}ms`;
  layer().appendChild(s);
  const done = () => s.remove();
  s.addEventListener("animationend", done, { once: true });
  window.setTimeout(done, 2400 + delay);
}

/** 那一格跳一下 (數字變了 / 新狀態落地) */
function bump(el: HTMLElement, delay = 0) {
  el.animate?.([{ transform: "scale(1)" }, { transform: "scale(1.32)", offset: 0.4 }, { transform: "scale(1)" }], { duration: 320, delay, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
}

const slotOf = (key: string) => visible(`[data-fx-key="${esc(key)}"]`);
const center = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

function originOf(from: FxFrom): { x: number; y: number } {
  const el =
    from.kind === "foe" ? visible(`[data-fx-foe="${from.f}"]`)
    : from.kind === "ally" ? visible(`[data-fx-ally="${from.k}"]`)
    : visible("[data-fx-arena]");
  return el ? center(el.getBoundingClientRect()) : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
}

/** 新狀態: 本人先藏起來 (要在 paint 之前叫 —— useLayoutEffect), 複製一份從起點跳出來再飛進格子, 落地才把本人顯示出來 */
function fly(target: HTMLElement, from: { x: number; y: number }, delay: number, onLand?: () => void) {
  const r = target.getBoundingClientRect();
  const clone = target.cloneNode(true) as HTMLElement;
  clone.removeAttribute("data-fx-key");
  clone.classList.remove("ax-pop");
  // 狀態圖的大小吃外層的 --s (StatusSlots 設的): 搬到 body 底下就讀不到了, 照本人算好的值帶過去
  const s = getComputedStyle(target).getPropertyValue("--s").trim();
  if (s) clone.style.setProperty("--s", s);
  Object.assign(clone.style, {
    position: "fixed", left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, margin: "0",
    display: "flex", alignItems: "flex-end", justifyContent: "flex-start", willChange: "transform, opacity", visibility: "visible",
  });
  layer().appendChild(clone);
  target.style.visibility = "hidden";
  const c = center(r);
  const dx = from.x - c.x, dy = from.y - c.y;
  const at = (k: number) => `translate(${dx}px, ${dy}px) scale(${k})`;
  let landed = false;
  const land = () => {
    if (landed) return;
    landed = true;
    clone.remove();
    target.style.visibility = "";
    bump(target);
    onLand?.();
  };
  const a = clone.animate(
    [
      { transform: at(0.3), opacity: 0, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)" },
      { transform: at(1.9), opacity: 1, offset: 0.24 },
      { transform: at(1.7), opacity: 1, offset: 0.46, easing: "cubic-bezier(0.55, 0, 0.25, 1)" },
      { transform: "translate(0px, 0px) scale(1)", opacity: 1 },
    ],
    { duration: 780, delay, fill: "both" },
  );
  a.onfinish = land;
  a.oncancel = land;
  // 保險: 分頁被藏起來時動畫不跑, 本人不能一直藏著
  window.setTimeout(land, 780 + delay + 600);
}

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function playFx(ev: FxEvents) {
  if (typeof document === "undefined") return;
  const still = reducedMotion();
  const rise = still ? " ax-fx-still" : "";
  // 傷害: 被打的那一隻頭上 (全體招式三隻各跳各的, 錯開一點點); 手機一隻一列 → 跳在那一列右邊的 HP 上面 (列的正中間是狀態圖)
  ev.dmg.forEach((h, n) => {
    const el = visible(`[data-fx-hit="${h.foe}"]`) ?? visible(`[data-fx-foe="${h.foe}"]`);
    if (!el) return;
    const r = el.getBoundingClientRect();
    floatText(fxDamage(h.n), r.left + r.width / 2, r.top + Math.min(r.height / 2, 10), `ax-fx-dmg${rise}`, n * 70);
  });
  // 拍招倒數: 出招那一對的六角旁邊 (那一顆沒在倒數 = 隨便一顆還在倒數的; 倒數是全隊共用的)
  if (ev.cd) {
    const el = visible(`[data-fx-cd="${ev.cd.actor}"]`) ?? allVisible("[data-fx-cd]")[0];
    if (el) {
      const r = el.getBoundingClientRect();
      floatText(fxSigned(ev.cd.d), r.right - 3, r.top + 6, `ax-fx-num ax-fx-down${rise}`);
    }
  }
  // 數字變了的那幾格: 格子右上跳 +1 / −2, 那一格跟著跳一下
  for (const d of ev.deltas) {
    const el = slotOf(d.key);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    floatText(fxSigned(d.d), r.right, r.top, `ax-fx-num ${d.d > 0 ? "ax-fx-up" : "ax-fx-down"}${rise}`);
    if (!still) bump(el);
  }
  // 新的狀態: 從被加的地方跳出來 → 飛進格子 (好幾個 = 依序, 錯開一點點); 有階數的落地時再跳 +1 / −1
  let k = 0;
  for (const a of ev.added) {
    const el = slotOf(a.key);
    if (!el) continue;
    const num = (at: DOMRect) => a.d != null && floatText(fxSigned(a.d), at.right, at.top, `ax-fx-num ${a.d > 0 ? "ax-fx-up" : "ax-fx-down"}${rise}`);
    if (still) {
      num(el.getBoundingClientRect());
      continue;
    }
    fly(el, originOf(a.from), 60 + k * 120, () => num(el.getBoundingClientRect()));
    k++;
  }
}
