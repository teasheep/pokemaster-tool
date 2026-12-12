"use client";

// 排軸工具裡的拍組 = 整組拍組的官方卡面 (訓練家 + 寶可夢, cardImageUrl; 星數照這一對的練度)
//   2026-12-12 第三輪 使用者:「所有拍組都預設用整組拍組的圖示 不要只放訓練家頭像」—— 同一天上午一度改成訓練家胸像 (faceUrl), 被否決了, 不要再換回胸像
//   卡面是方的 (四角透明), 不要裁成圓形 (右下角的寶可夢圈會被切掉); faceUrl 只剩關卡卡片的館主立繪在用
import { useSyncExternalStore } from "react";

import { cardImageUrl } from "@/components/sync-pair-card";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";

export const faceUrl = (rec: Pick<ClientPairRecord, "trainerId">) => `/reference/trainer/${rec.trainerId}_128.webp`;

/** 一對拍組的圖 = 官方卡面 (rarity = 這一對的星數, 6 = 6★EX 那一張) */
export function PairFace({ rec, rarity, className }: {
  rec: Pick<ClientPairRecord, "pairId" | "basePotential" | "hasSixEx"> | undefined;
  rarity?: number;
  className?: string;
}) {
  return rec ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={cardImageUrl(rec, rarity)} alt="" draggable={false} loading="lazy" className={cn("shrink-0 rounded-[18%] object-contain", className)} />
  ) : (
    <span className={cn("block shrink-0 rounded-[18%] bg-(--ax-fill-2)", className)} />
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
