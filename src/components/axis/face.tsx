"use client";

// 排軸工具裡的拍組頭像 = 訓練家胸像 (/reference/trainer/<trainerId>_128.webp)
//   2026-12-12 重做: 原本用官方卡面縮成 32px, 左上角的星星 / EX、右下角的寶可夢圈全擠在一起, 一列一列看下來很吵 (使用者:「AI 味很重」「icon 大小的調度」)
//   同一隊不會有兩個同一位訓練家 (遊戲規則), 所以隊伍裡只看訓練家就認得出是哪一對; 挑拍組那種「整本圖鑑」的地方照舊用卡面
import { useSyncExternalStore } from "react";

import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";

export const faceUrl = (rec: Pick<ClientPairRecord, "trainerId">) => `/reference/trainer/${rec.trainerId}_128.webp`;

export function PairFace({ rec, className }: { rec: Pick<ClientPairRecord, "trainerId"> | undefined; className?: string }) {
  return rec ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={faceUrl(rec)} alt="" draggable={false} loading="lazy" className={cn("shrink-0 bg-(--ax-fill-2) object-cover object-top", className)} />
  ) : (
    <span className={cn("block shrink-0 bg-(--ax-fill-2)", className)} />
  );
}

const subscribe = (query: string) => (cb: () => void) => {
  if (typeof window.matchMedia !== "function") return () => {};
  const m = window.matchMedia(query);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
/** SSR 一律 false; hydration 後照實際視窗 */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(subscribe(query), () => (typeof window.matchMedia === "function" ? window.matchMedia(query).matches : false), () => false);
}
