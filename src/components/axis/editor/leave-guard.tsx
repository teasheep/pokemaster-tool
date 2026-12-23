"use client";

// 有沒存的要離開時問一次 (2026-12-23 使用者:「反正不幫他存 或要存 要離開的時候提示他 那他就應該要可以隨便改」); 沒改過 = 什麼都不掛
//   站內的連結 / 上一頁 = 站上的視窗; 關分頁 / 重新整理 = 瀏覽器內建的 (文字改不了)
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CopyPlus, Save } from "lucide-react";

import { AxisDialog } from "@/components/axis/dialog";
import { Button } from "@/components/ui/button";
import { readAxesUrl } from "@/lib/axis/nav";

type Leaving = { href: string } | "back";

/** 這一下會不會離開這一頁 (新分頁 / 下載 / 外站 / 同一頁的錨點 = 不會) → 要去的網址 */
export function leavingHref(a: HTMLAnchorElement, here: Location): string | null {
  if ((a.target && a.target !== "_self") || a.hasAttribute("download")) return null;
  const u = new URL(a.href, here.href);
  if (!/^https?:$/.test(u.protocol) || u.origin !== here.origin) return null;
  if (u.pathname === here.pathname && u.search === here.search) return null;
  return u.pathname + u.search + u.hash;
}

export function useLeaveGuard(dirty: boolean) {
  const router = useRouter();
  const [leaving, setLeaving] = useState<Leaving | null>(null);
  /** 放行 (已經決定要走 / 剛存好) */
  const open = useRef(false);
  const dirtyRef = useRef(dirty);
  /** 上一頁要攔得到, 得先多墊一格一樣的網址 */
  const padded = useRef(false);

  useEffect(() => {
    dirtyRef.current = dirty;
    if (!dirty) return;
    open.current = false;
    if (!padded.current) {
      padded.current = true;
      window.history.pushState(null, "", window.location.href);
    }
    const onUnload = (e: BeforeUnloadEvent) => {
      if (!open.current) e.preventDefault();
    };
    // window 的 capture: 要比 React / next/link 先接到
    const onClick = (e: MouseEvent) => {
      if (open.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      const href = a && leavingHref(a, window.location);
      if (!href) return;
      e.preventDefault();
      e.stopPropagation();
      setLeaving({ href: a.dataset.back !== undefined ? readAxesUrl() : href });
    };
    window.addEventListener("beforeunload", onUnload);
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      window.removeEventListener("click", onClick, true);
    };
  }, [dirty]);

  useEffect(() => {
    const onPop = () => {
      if (!padded.current || open.current) return;
      padded.current = false;
      if (!dirtyRef.current) return window.history.back(); // 改過又還原了: 墊的那一格跳過去
      padded.current = true;
      window.history.pushState(null, "", window.location.href);
      setLeaving("back");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  /** 真的走 (replace: 蓋掉墊的那一格, 之後的上一頁才不用多按一次) */
  const go = useCallback(
    (to: Leaving) => {
      open.current = true;
      setLeaving(null);
      if (to !== "back") return router.replace(to.href);
      const here = window.location.href;
      window.history.go(-2);
      // 直接開連結進來的, 前面沒有東西可以退
      setTimeout(() => window.location.href === here && router.replace(readAxesUrl()), 400);
    },
    [router],
  );
  return { leaving, cancel: () => setLeaving(null), go };
}

export function LeaveDialog({ open, mine, saving, onOpenChange, onSave, onDiscard }: { open: boolean; mine: boolean; saving: boolean; onOpenChange: (o: boolean) => void; onSave: () => void; onDiscard: () => void }) {
  return (
    <AxisDialog open={open} onOpenChange={onOpenChange} title="離開排軸">
      <p className="text-sm leading-relaxed">{mine ? "變更尚未儲存。" : "試排尚未儲存。"}</p>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" className="pointer-coarse:min-h-11" disabled={saving} onClick={onDiscard}>不儲存</Button>
        <Button className="pointer-coarse:min-h-11" disabled={saving} onClick={onSave}>
          {mine ? <Save className="mr-1 size-4" /> : <CopyPlus className="mr-1 size-4" />}
          {mine ? "儲存" : "存到我的軸"}
        </Button>
      </div>
    </AxisDialog>
  );
}
