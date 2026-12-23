"use client";

// 使用教學的整片 overlay —— 2026-09-07 起是**互動式**的:
// 「讓使用者點一下試試看, 不用幫他切頁面, 自己點開側板、自己加寶數,
//   教學完以後再還給使用者自行控制」
//
// 改之前先看這幾條:
//  1. **教學不替使用者換頁, 也不提供「幫我開」——它會指路**。這一步要框的東西不在
//     這一頁時, 改成框住「進去那一頁的入口」(導覽列 / 道館分頁 / 道館切換器),
//     等他自己點。教學的價值就是讓人記得路怎麼走, 幫他開等於把那段學習拿掉
//     (使用者:「應該指引使用者點哪裡可以連到那頁, 不是幫我開跟加一行廢話」)。
//     路怎麼走寫在 tour-steps.ts 的 wayTo() —— 由內而外的候選, 挑第一個看得見的。
//  2. **整層不吃點擊**。overlay 一律 pointer-events:none, 壓暗只是視覺 ——
//     使用者要點什麼都點得到, 教學只是在旁邊看著。這也是「還給使用者自行控制」
//     最省事的實作: 沒有東西需要「還」。
//  3. **教學開著 = 所有寫入都不進資料庫**, 沒有例外 (lib/supabase/tour-writes.ts) ——
//     畫面照變但沒送出去, 連「建立賽事」也一樣。解除與「重新載入清掉樂觀更新」
//     都在 tour-store 的 closeTour (全站唯一的離開出口)。
//  4. **幾何每一幀直接寫進 DOM**, 不走 React state (框要跟著捲動走 = 每幀更新一次,
//     用 setState 等於每幀重繪整張卡)。與首頁氛圍層同一條教訓。位移一律 translate3d。
//  5. **位移補間只在「同一畫面內換目標」時開**; 要捲動的改成框黏著元素走
//     (補間與捲動同時進行就是互相追, 那是卡頓感的來源)。
//  6. 同一個 data-tour 在桌機 (header) 與手機 (底部導覽列) 各有一份 —— findTarget
//     只挑**看得見的**那一個。

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Check, GraduationCap, Hand, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { setTourWritesBlocked } from "@/lib/supabase/tour-writes";
import { cn } from "@/lib/utils";
import { centerPlacement, cornerRect, placeCallout, type Rect } from "./tour-place";
import {
  CHOOSABLE,
  onPage,
  resolveAt,
  stepsFor,
  trackDef,
  TRACKS,
  wayTo,
  type TourHop,
  type TourTrack,
} from "./tour-steps";
import {
  backToChooser,
  clearTourResume,
  closeTour,
  finishTrack,
  goToStep,
  hasSeenTour,
  markTourResume,
  markTourSeen,
  openTour,
  peekTourResume,
  setTourGymId,
  startTrack,
  useTourState,
} from "./tour-store";

/** 幾何要在繪製前就位, 不然開啟的第一幀會看到卡片停在左上角 */
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** 同一個畫面內換目標時的位移補間長度 */
const MOVE_MS = 220;
/** 做對之後框閃綠的時間, 然後才進下一步 */
const CHEER_MS = 620;
/** 找目標找超過這麼久才顯示「還在找」的掃光 */
const SLOW_MS = 300;
/**
 * 找超過這麼久還沒找到, 而且**也沒有路可指**時 (例如已經在那一頁, 但那一館還沒有賽事),
 * 把卡片切成可操作的狀態。**輪詢不停** —— 他走過去的那一刻還是要接得上。
 * 前科 (2026-09-07): 改成「找不到就一直找」時忘了關 locating, 於是卡片永遠停在
 * 載入中 —— 使用者回報「道館戰在這個分頁的教學就卡住了」。
 */
const LOCATE_GRACE_MS = 700;

function findTarget(name: string): HTMLElement | null {
  const els = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`));
  return (
    els.find((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }) ?? null
  );
}

function toRect(el: HTMLElement): Rect {
  const r = el.getBoundingClientRect();
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

/** 底部被固定元素吃掉的高度 — 認位置不認名字: 貼著視窗底緣的那個 nav */
function bottomInset(): number {
  for (const nav of document.querySelectorAll("nav")) {
    const r = nav.getBoundingClientRect();
    if (r.height > 0 && r.bottom >= window.innerHeight - 1) return r.height;
  }
  return 0;
}

function fullyVisible(r: Rect, inset: number): boolean {
  return (
    r.top >= 0 &&
    r.left >= 0 &&
    r.top + r.height <= window.innerHeight - inset &&
    r.left + r.width <= window.innerWidth
  );
}

function isLandingPath(p: string): boolean {
  if (p === "/gyms") return true;
  const parts = p.split("/");
  return parts.length === 4 && parts[1] === "gyms" && parts[3] === "members";
}

export function TourRunner({ userId }: { userId: string }) {
  const s = useTourState();
  const router = useRouter();
  const pathname = usePathname();

  const [targetEl, setTargetEl] = useState<HTMLElement | null>(null);
  const [locating, setLocating] = useState(true);
  const [slow, setSlow] = useState(false);
  /** 剛做對 —— 框閃綠 + 打勾 */
  const [cheer, setCheer] = useState(false);
  /** 這一步的補充說明要不要顯示 (那個控制項只有部分身分看得到) */
  const [extraOn, setExtraOn] = useState(false);

  const spotRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const primaryRef = useRef<HTMLButtonElement | null>(null);
  const autoOpened = useRef(false);
  const cardHRef = useRef(180);
  const barRef = useRef<HTMLDivElement | null>(null);
  const animateUntil = useRef(0);
  /** 目標的目前矩形 (含 corner 換算) — 判斷點擊有沒有點在框裡要用 */
  const spotRectRef = useRef<Rect | null>(null);
  const checkRef = useRef<HTMLSpanElement | null>(null);

  /** 目標不在畫面上時要先指的入口 (由內而外挑第一個看得見的) */
  const [hop, setHop] = useState<TourHop | null>(null);
  /** 分叉步驟選了「我沒有」→ 顯示終點卡 (換步驟/換路就歸零) */
  const [denied, setDenied] = useState(false);

  const steps = s.track ? stepsFor(s.track) : [];
  const step = s.phase === "run" ? steps[s.step] : undefined;
  const running = s.open && s.phase === "run" && Boolean(step);
  const last = running && s.step === steps.length - 1;
  const interactive = step ? step.advance.on !== "next" : false;

  // 換步驟 / 換路 → 分叉的選擇歸零 (不然回上一步會停在終點卡)。
  // 在 render 期間調整而不是寫 effect: React 官方對「外部值變了要重設 state」的作法,
  // 而且 react-hooks/set-state-in-effect 會擋 effect 版本。
  const stepKey = `${s.track ?? ""}:${s.step}`;
  const [seenStepKey, setSeenStepKey] = useState(stepKey);
  if (seenStepKey !== stepKey) {
    setSeenStepKey(stepKey);
    setDenied(false);
  }

  const advance = useCallback(() => {
    setCheer(true);
    window.setTimeout(() => {
      setCheer(false);
      if (last) finishTrack();
      else goToStep(s.step + 1);
    }, CHEER_MS);
  }, [last, s.step]);

  // ── 第一次自己跳出來 ──
  useEffect(() => {
    if (autoOpened.current || !isLandingPath(pathname) || hasSeenTour(userId)) return;
    autoOpened.current = true;
    // 開的當下就記「看過了」= 就跳這麼一次, 不管他走完、略過還是按 Esc
    markTourSeen(userId);
    openTour(true);
  }, [pathname, userId]);

  /**
   * ── 續章: 道館真的建好了才接上下一段 ──
   *
   * 「我是道館負責人」那條在「去建道館」就結束 (教學開著時建不了館, 見 tour-steps 的 handoff),
   * 離開時記了一個標記。他真的建好、落地在**自己是管理員**的那個道館時, 這裡把下一段接上。
   *
   * **這不是第二個入口** (AGENTS 教學第 1 條) —— 它是同一次教學的續集, 與「第一次登入
   * 自動跳的那一次」同一個性質。
   *
   * 管理員這個條件不能省: 他可能最後沒建館, 改用邀請碼加入了別人的館 ——
   * 那時候彈出「你的道館設定」整段是錯的。條件不符時**不清標記**, 等他真的建了再接。
   */
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current || s.open) return;
    const parts = pathname.split("/");
    const gymId = parts.length === 4 && parts[1] === "gyms" && parts[3] === "members" ? parts[2] : null;
    if (!gymId) return;
    // 先看 localStorage, 沒欠他就不必去問資料庫
    const track = peekTourResume(userId);
    if (!track) return;
    resumed.current = true;
    let cancelled = false;
    void (async () => {
      const supabase = createClient();
      const { data } = await supabase
        .from("gym_members")
        .select("role")
        .eq("user_id", userId)
        .eq("gym_id", gymId)
        .maybeSingle();
      if (cancelled) return;
      if (data?.role !== "admin") {
        resumed.current = false; // 標記留著 —— 他之後真的建了館還是要接
        return;
      }
      clearTourResume(userId);
      setTourGymId(gymId);
      openTour(true);
      startTrack(track);
    })();
    return () => {
      cancelled = true;
    };
  }, [pathname, userId, s.open]);

  // ── 找出使用者的道館 (指路要用它判斷「那一頁」是哪一個網址) ──
  useEffect(() => {
    if (!s.open || s.gymId) return;
    const parts = pathname.split("/");
    if (parts[1] === "gyms" && parts[2]) {
      setTourGymId(parts[2]);
      return;
    }
    let cancelled = false;
    void (async () => {
      const supabase = createClient();
      const { data } = await supabase
        .from("gym_members")
        .select("gym_id")
        .eq("user_id", userId)
        .limit(1)
        .maybeSingle();
      if (!cancelled && data?.gym_id) setTourGymId(data.gym_id);
    })();
    return () => {
      cancelled = true;
    };
  }, [s.open, s.gymId, pathname, userId]);

  /**
   * **教學開著 = 所有寫入都不進資料庫**, 沒有例外
   * (使用者:「連建立賽事也不要, 教學完不要留著這些資料, 這樣才一致合理」)。
   * 只擋某幾步的話, 同一段教學裡有些動作會留下資料、有些不會 —— 畫面上看不出差別,
   * 而且事後要自己去清。解除在 closeTour (全站唯一的離開出口, 順便重新載入清掉樂觀更新)。
   */
  useEffect(() => {
    setTourWritesBlocked(s.open);
  }, [s.open]);

  // ── 下一步大概會去哪, 先抓起來 (使用者自己點過去時就不用等) ──
  useEffect(() => {
    if (!s.open) return;
    const paths = new Set<string>();
    if (s.phase === "choose") {
      for (const id of CHOOSABLE) {
        const p = resolveAt(stepsFor(id)[0]?.at, s.gymId);
        if (p) paths.add(p);
      }
    } else if (s.track) {
      for (const n of [s.step, s.step + 1]) {
        const p = resolveAt(stepsFor(s.track)[n]?.at, s.gymId);
        if (p) paths.add(p);
      }
    }
    for (const p of paths) router.prefetch(p);
  }, [s.open, s.phase, s.track, s.step, s.gymId, router]);

  // ── 找目標 (rAF 輪詢: 元素一掛上去下一幀就框得到) ──
  useEffect(() => {
    const name = running ? step?.target : undefined;
    const need = running ? resolveAt(step?.at, s.gymId) : null;
    const chain = need ? wayTo(need) : [];
    let raf = 0;
    let slowTimer = 0;
    let cancelled = false;
    let start = 0;
    /** 上一幀框到的元素 — 捲動/補間只在「換了元素」的那一刻做一次 */
    let lastEl: HTMLElement | null = null;

    const tick = () => {
      if (cancelled) return;
      if (!start) start = performance.now();
      if (!name) {
        setTargetEl(null);
        setHop(null);
        setLocating(false);
        return;
      }
      const el = findTarget(name);
      if (el) {
        if (el !== lastEl) {
          lastEl = el;
          const r = toRect(el);
          const inView = fullyVisible(r, bottomInset());
          animateUntil.current = inView ? performance.now() + MOVE_MS : 0;
          if (!inView) {
            const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
          }
          setTargetEl(el);
          setHop(null);
          setLocating(false);
        }
        // 找到了**也不停** —— 目標可能中途消失 (例如這一步框的是側板, 使用者把它關了):
        // 消失就走下面的指路/置中降級, 再出現就接回來。之後每幀只是確認它還在,
        // 不重複 scrollIntoView (使用者自己捲走時不要跟他搶)。
        raf = requestAnimationFrame(tick);
        return;
      }
      lastEl = null;
      // 目標不在畫面上 → **改成指路**: 框住「進去那一頁的入口」, 等他自己點
      // (使用者:「應該指引使用者點哪裡可以連到那頁, 不是幫我開跟加一行廢話」)。
      // 已經在那一頁了就沒有路可指 (例如那一館還沒有賽事), 那才降級成置中說明卡。
      // 跳過「指回使用者已經在的那一頁」的候選 (hop.to) —— 框一個他現在就站在上面的入口,
      // 再點也不會變, 那一步永遠完成不了 (前科見 tour-steps 的 TourHop)。
      const wayHop =
        need && !onPage(pathname, need)
          ? chain.find((h) => (h.to ? pathname !== h.to : true) && findTarget(h.target))
          : undefined;
      const wayEl = wayHop ? findTarget(wayHop.target) : null;
      setHop(wayHop ?? null);
      // 同一顆 DOM 節點 / 同一個 HOP 常數 → React 自己 bail out, 每幀呼叫不會重繪
      setTargetEl(wayEl);
      if (wayEl) {
        const r = toRect(wayEl);
        if (!fullyVisible(r, bottomInset())) {
          const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          wayEl.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
        }
        setLocating(false);
      } else if (performance.now() - start > LOCATE_GRACE_MS) {
        setLocating(false);
      }
      // **繼續輪詢**: 他點進去之後要接上真正的目標, 而且選單一開
      // 「加入 / 建立道館」才會出現 (指路的下一跳)。
      raf = requestAnimationFrame(tick);
    };

    slowTimer = window.setTimeout(() => setSlow(true), SLOW_MS);
    raf = requestAnimationFrame(() => {
      if (cancelled) return;
      setTargetEl(null);
      setLocating(true);
      setSlow(false);
      tick();
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(slowTimer);
    };
  }, [running, step, pathname, s.gymId]);

  // ── 補充說明: 那個控制項現在在畫面上嗎 (例如「設為道館拍組」只有管理員看得到) ──
  useEffect(() => {
    const want = running ? step?.extra?.ifTarget : undefined;
    let raf = 0;
    let cancelled = false;
    const tick = () => {
      if (cancelled) return;
      // 同值時 React 會 bail out, 所以每幀呼叫不會造成重繪
      setExtraOn(want ? Boolean(findTarget(want)) : false);
      if (want) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [running, step]);

  // ── 完成條件 1: 走到某一頁 ──
  useEffect(() => {
    if (!running || step?.advance.on !== "path") return;
    // 前綴比對就夠 (「/gyms」也涵蓋走進某一館) — 不要用 includes, 那會把
    // 任何剛好含這段字的網址都當成走到了
    if (!pathname.startsWith(step.advance.path)) return;
    // 一律排到下一幀才動 state (effect 內同步 setState 會被 react-hooks 判成 cascading render)
    const raf = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(raf);
  }, [running, step, pathname, advance]);

  // ── 完成條件 2: 某個東西出現了 (側板) ──
  useEffect(() => {
    if (!running || hop || step?.advance.on !== "appear") return;
    const want = step.advance.target;
    let raf = 0;
    let cancelled = false;
    const tick = () => {
      if (cancelled) return;
      if (findTarget(want)) {
        advance();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [running, hop, step, advance]);

  // ── 完成條件 3: 點在框裡 ──
  // 用 capture 的 pointerdown: 就算目標自己 stopPropagation 也聽得到, 而且不干涉那個點擊
  // (overlay 本來就 pointer-events:none, 事件照樣送到真正的按鈕上)。
  useEffect(() => {
    // 指路中框的是「入口」不是這一步的目標 —— 點入口不算把這一步做完
    if (!running || hop || step?.advance.on !== "click") return;
    const onDown = (e: PointerEvent) => {
      const r = spotRectRef.current;
      if (!r) return;
      const inside =
        e.clientX >= r.left &&
        e.clientX <= r.left + r.width &&
        e.clientY >= r.top &&
        e.clientY <= r.top + r.height;
      if (inside) advance();
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [running, hop, step, advance]);

  // ── 幾何: 每一幀直接寫進 DOM ──
  // 指路時框的是入口, 不是這一步的目標 → 不套用 region (例如「只框卡片左下角」)
  const region = hop ? undefined : step?.region;
  useIsoLayoutEffect(() => {
    if (!s.open) return;
    let raf = 0;

    const apply = () => {
      raf = 0;
      const spot = spotRef.current;
      const card = cardRef.current;
      if (!card) return;

      cardHRef.current = card.offsetHeight || cardHRef.current;
      const inset = bottomInset();
      const topInset = barRef.current?.getBoundingClientRect().height ?? 0;
      const vp = { width: window.innerWidth, height: window.innerHeight };
      const raw0 = targetEl ? toRect(targetEl) : null;
      // 目標剛被藏起來的那一幀 (輪詢下一幀才接手) — 0 尺寸當成沒有, 不要把框塌到左上角
      const raw = raw0 && raw0.width > 0 && raw0.height > 0 ? raw0 : null;
      const box = raw ? (region === "corner" ? cornerRect(raw) : raw) : null;
      spotRectRef.current = box;
      const place = box
        ? placeCallout({
            target: box,
            viewport: vp,
            cardHeight: cardHRef.current,
            bottomInset: inset,
            topInset,
          })
        : centerPlacement(vp, cardHRef.current, topInset);
      const ms = performance.now() < animateUntil.current ? `${MOVE_MS}ms` : "0ms";

      if (spot) {
        spot.style.transitionDuration = ms;
        spot.style.transform = box
          ? `translate3d(${Math.round(box.left)}px, ${Math.round(box.top)}px, 0)`
          : `translate3d(${Math.round(vp.width / 2)}px, ${Math.round(vp.height / 2)}px, 0)`;
        spot.style.width = `${box ? Math.round(box.width) : 0}px`;
        spot.style.height = `${box ? Math.round(box.height) : 0}px`;
      }
      // 打勾跟著框的右上角走 (位置也在這裡寫, render 期間不可以讀 ref)
      const check = checkRef.current;
      if (check && box) {
        check.style.transform = `translate3d(${Math.round(box.left + box.width - 12)}px, ${Math.round(box.top - 12)}px, 0)`;
      }
      card.style.transitionDuration = ms;
      card.style.transform = `translate3d(${place.left}px, ${place.top}px, 0)`;
      card.style.width = `${place.width}px`;
    };

    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(apply);
    };

    apply();
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    const ro = new ResizeObserver(schedule);
    if (targetEl) ro.observe(targetEl);
    if (cardRef.current) ro.observe(cardRef.current);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      ro.disconnect();
    };
  }, [s.open, targetEl, region, s.phase, s.step]);

  const setCardRef = useCallback((el: HTMLDivElement | null) => {
    cardRef.current = el;
    if (el) cardHRef.current = el.offsetHeight || cardHRef.current;
  }, []);

  // Esc 關閉。**不做焦點鎖** —— 這一版的教學不搶控制權, 使用者要操作畫面就讓他操作。
  useEffect(() => {
    if (!s.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeTour();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [s.open]);

  // 元件卸載時一定要解除 (寫入被吞掉是很難察覺的失敗, 旗標卡住 = 之後全部靜默不存檔)
  useEffect(() => () => setTourWritesBlocked(false), []);

  if (!s.open) return null;

  const onTarget = Boolean(targetEl);
  const def = s.track ? trackDef(s.track) : null;
  const nextTrack = def?.next;

  return (
    // pointer-events-none: 整層只負責「看」, 使用者要點什麼都點得到 (見檔頭 2)
    <div className="pointer-events-none fixed inset-0 z-[60]" role="presentation">
      {/* 狀態膠囊 —— 使用者問「要不要加一條 bar 說這是教學頁面」。
          做成頂端置中的膠囊而不是整條橫貫的 bar: 整條會蓋住 header, 而教學正需要那排
          導覽列看得見也點得到 (指路就是框它)。
          文案只有一種, 因為規則也只有一條: 教學開著 = 什麼都不會存進資料庫。 */}
      {/* ⚠ 條件是 `s.open` 不是 `running` —— 寫入從教學**一打開**就被吞
          (setTourWritesBlocked(s.open)), 所以提示也必須從那一刻就在。
          前科 (2026-09-08): 這裡本來是 running, 於是選擇卡與收尾卡那段畫面上沒有任何說明,
          新成員第一次登入看到選擇卡、不理它、直接去按「用邀請碼加入」→ 紅字「加入失敗」,
          完全不知道是教學擋的。整層是 pointer-events:none, 他本來就點得到那些按鈕。 */}
      {s.open ? (
        <div
          ref={barRef}
          className="pointer-events-none absolute inset-x-0 top-0 flex justify-center px-2 max-sm:justify-end max-sm:pr-16 pt-[max(0.5rem,env(safe-area-inset-top))]"
        >
          <span
            role="status"
            className="flex max-w-full items-center gap-1.5 rounded-full border border-amber-500/50 bg-amber-500/20 px-3 py-1 text-xs font-medium text-amber-800 shadow-sm backdrop-blur dark:text-amber-200"
          >
            <GraduationCap className="h-3.5 w-3.5 shrink-0" />
            {/* 手機短一點、靠右: 置中的長句會蓋住左上角的站名 */}
            <span className="truncate sm:hidden">教學中 · 不會儲存</span>
            <span className="truncate max-sm:hidden">使用教學進行中 · 操作不會存進資料庫</span>
          </span>
        </div>
      ) : null}

      <div
        ref={spotRef}
        aria-hidden
        style={{
          // 洞以外整片壓暗。0.45 比原本的 0.55 淡 —— 畫面還能操作, 不要壓得像不能碰
          boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.45)",
        }}
        className={cn(
          "absolute left-0 top-0 rounded-lg outline outline-2 outline-offset-2",
          "transition-[transform,width,height] ease-out motion-reduce:transition-none",
          cheer ? "outline-emerald-500" : onTarget ? "outline-primary" : "outline-transparent"
        )}
      >
        {/* 脈動**一定要放在子層**: 這個動畫動的是 box-shadow, 掛在上面那層會把
            那圈 9999px 的壓暗陰影一起蓋掉 (整片變透明再變回來 = 閃爍)。 */}
        {interactive && onTarget && !cheer ? (
          <span
            aria-hidden
            style={{ "--tour-pulse-color": "var(--color-primary)" } as React.CSSProperties}
            className="animate-tour-pulse absolute inset-0 rounded-lg motion-reduce:animate-none"
          />
        ) : null}
      </div>

      {/* 做對了的打勾 —— 位置在 apply() 裡跟著框寫, 這裡只切換看得見/看不見 */}
      <span
        ref={checkRef}
        aria-hidden
        className={cn(
          "absolute left-0 top-0 flex h-6 w-6 origin-center items-center justify-center rounded-full",
          "bg-emerald-500 text-white shadow-lg transition-[opacity,scale] duration-200 motion-reduce:transition-none",
          cheer && onTarget ? "scale-100 opacity-100" : "scale-50 opacity-0"
        )}
      >
        <Check className="h-4 w-4" strokeWidth={3} />
      </span>

      <div
        ref={setCardRef}
        role="dialog"
        aria-modal="false"
        aria-labelledby="tour-title"
        className={cn(
          // 卡片自己要可以點 (整層是 pointer-events-none)
          "pointer-events-auto absolute left-0 top-0 overflow-hidden rounded-2xl border bg-card p-4 shadow-2xl",
          "transition-[transform,width] ease-out motion-reduce:transition-none",
          "animate-fade-in"
        )}
      >
        {running && locating && slow ? (
          <span aria-hidden className="skeleton absolute inset-x-0 top-0 h-0.5" />
        ) : null}

        {running && step ? (
          <>
            <div className="flex items-center gap-2">
              {interactive ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                  <Hand className="h-3 w-3" />
                  換你試試
                </span>
              ) : null}
              <span className="ml-auto flex items-center gap-1" aria-label={`第 ${s.step + 1} 步, 共 ${steps.length} 步`}>
                {steps.map((_, i) => (
                  <span
                    key={i}
                    className={cn(
                      "h-1.5 rounded-full transition-all duration-200 motion-reduce:transition-none",
                      i === s.step ? "w-4 bg-primary" : i < s.step ? "w-1.5 bg-primary/40" : "w-1.5 bg-muted"
                    )}
                  />
                ))}
              </span>
            </div>

            {/* 目標不在這一頁 → 先講「怎麼走過去」, 走到了才換回這一步本身。
                分叉選了「沒有」→ 換成終點卡的內容 */}
            <h2 id="tour-title" className="mt-2 text-base font-semibold leading-snug">
              {denied && step.gate ? step.gate.denied.title : hop ? hop.title : step.title}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              {denied && step.gate ? step.gate.denied.body : hop ? hop.body : step.body}
            </p>
            {!hop && step.extra && extraOn ? (
              <p className="mt-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 text-xs leading-relaxed text-amber-700 dark:text-amber-300">
                {step.extra.body}
              </p>
            ) : null}

            {denied && step.gate ? (
              /* 分叉的終點: 兩顆一樣大 (與收尾卡的「不用了 / 繼續看」同一套)。
                 「先去記我的拍組」是**動作**不是又一行說明 —— 他現在真的只能做這件事。
                 兩顆都會結束教學: 這條路到這裡就完了。 */
              <div className="mt-4 flex items-center justify-end gap-2">
                <Button variant="outline" size="sm" onClick={closeTour}>
                  知道了
                </Button>
                {step.gate.denied.action ? (
                  <Button
                    ref={primaryRef}
                    size="sm"
                    onClick={() => {
                      const to = step.gate!.denied.action!.to;
                      closeTour();
                      router.push(to);
                    }}
                  >
                    {step.gate.denied.action.label}
                  </Button>
                ) : null}
              </div>
            ) : step.gate ? (
              /* 分叉本身: 是非題, 兩顆一樣大 */
              <div className="mt-4 flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={closeTour}>
                  結束教學
                </Button>
                <div className="ml-auto flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => setDenied(true)}>
                    {step.gate.no}
                  </Button>
                  <Button ref={primaryRef} size="sm" onClick={() => goToStep(s.step + 1)}>
                    {step.gate.yes}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mt-4 flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={closeTour}>
                  結束教學
                </Button>
                <div className="ml-auto flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => (s.step === 0 ? backToChooser() : goToStep(s.step - 1))}
                  >
                    {s.step === 0 ? "回上頁" : "上一步"}
                  </Button>
                  {/* 互動步驟也留一顆「跳過這步」—— 做不到的人不能被卡住。
                      最後一步若是 handoff (先去做一件真的事), 按下去是結束教學 + 記下續章,
                      不是收尾卡 —— 收尾卡會說「教學裡做的都沒存」, 但他接下來要做的是真的。 */}
                  <Button
                    ref={primaryRef}
                    size="sm"
                    variant={interactive ? "outline" : "default"}
                    onClick={() => {
                      if (last && def?.handoff && !interactive) {
                        markTourResume(userId, def.handoff.resume);
                        closeTour();
                        return;
                      }
                      // 正在指路 (人不在那一頁) 時按「跳過這步」= 同一頁的其他步驟一起跳過,
                      // 不然連按好幾次都是同一張「先進拍組」
                      let nextStep = s.step + 1;
                      if (hop && def) while (def.steps[nextStep] && def.steps[nextStep]!.at === step.at) nextStep++;
                      if (last || !def?.steps[nextStep]) finishTrack();
                      else goToStep(nextStep);
                    }}
                  >
                    {interactive
                      ? "跳過這步"
                      : last
                        ? (def?.handoff?.label ?? "看完了")
                        : "下一步"}
                  </Button>
                </div>
              </div>
            )}
          </>
        ) : s.phase === "done" ? (
          <DoneCard trackTitle={def?.title ?? ""} nextTrack={nextTrack ?? null} />
        ) : (
          <>
            <div className="flex items-start justify-between gap-3">
              <h2 id="tour-title" className="text-base font-semibold leading-tight">
                使用教學
              </h2>
              <button
                type="button"
                onClick={closeTour}
                aria-label="關閉教學"
                className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground pointer-coarse:h-11 pointer-coarse:w-11"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* 副標只給「第一次自己跳出來」那一次 —— 自己從選單叫出來的人已經知道
                這是什麼了, 再寫一句「挑一段」是廢話 (使用者指名拿掉)。 */}
            {s.auto ? (
              <p className="mt-1 text-sm text-muted-foreground">
                第一次來 — 挑一段跟著點一次，比讀說明快。之後在右上角頭像選單裡隨時能再叫出來。
              </p>
            ) : null}
            <div className="mt-3 grid gap-2">
              {TRACKS.filter((t) => CHOOSABLE.includes(t.id)).map((t, i) => (
                <button
                  key={t.id}
                  ref={i === 0 ? primaryRef : undefined}
                  type="button"
                  onClick={() => startTrack(t.id)}
                  className="group/track flex min-h-14 w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-all hover:border-primary hover:bg-accent active:scale-[0.99] motion-reduce:transition-none motion-reduce:active:scale-100"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{t.title}</span>
                    <span className="block text-xs text-muted-foreground">{t.hint}</span>
                  </span>
                  <span className="shrink-0 text-muted-foreground transition-transform group-hover/track:translate-x-0.5 motion-reduce:transition-none">
                    →
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-3 flex justify-end">
              <Button variant="ghost" size="sm" onClick={closeTour}>
                略過
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * 收尾卡。有下一段就順口問一句 (使用者:「道館戰教學接在成員教學的後面, 但不強迫看」),
 * 所以「不用了」與「好啊」是同樣大小的兩顆, 不是一顆主鈕加一行小字。
 */
function DoneCard({ trackTitle, nextTrack }: { trackTitle: string; nextTrack: TourTrack | null }) {
  const next = nextTrack ? trackDef(nextTrack) : null;
  return (
    <>
      <div className="flex items-center gap-2">
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-white">
          <Check className="h-4 w-4" strokeWidth={3} />
        </span>
        <h2 id="tour-title" className="text-base font-semibold">
          {trackTitle} — 看完了
        </h2>
      </div>
      {/* 教學期間的操作一律不入庫 —— 收尾時老實講一次。真的動過東西的話,
          closeTour 會順便重新載入把畫面拉回真實資料 (那個判斷在 store 裡)。 */}
      <p className="mt-2 rounded-lg bg-muted/60 px-2.5 py-2 text-xs text-muted-foreground">
        教學裡做的任何調整都<strong className="font-semibold">沒有</strong>存進資料庫。
        離開時會重新載入，畫面就回到你真正的資料。
      </p>
      {next ? (
        <p className="mt-2 text-sm text-muted-foreground">
          還有「{next.title}」這一段（{next.hint}）—— 現在看，還是之後從頭像選單再叫？
        </p>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">
          之後想再看一次，右上角頭像選單裡的「使用教學」隨時叫得出來。
        </p>
      )}
      <div className="mt-4 flex items-center justify-end gap-2">
        <Button
          variant={next ? "outline" : "default"}
          size="sm"
          onClick={closeTour}
        >
          {next ? "不用了" : "完成"}
        </Button>
        {next ? (
          <Button size="sm" onClick={() => startTrack(next.id)}>
            繼續看
          </Button>
        ) : null}
      </div>
    </>
  );
}
