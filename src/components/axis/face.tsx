"use client";

// 排軸工具裡的拍組 = 整組拍組的官方卡面 (訓練家 + 寶可夢, cardImageUrl; 星數照這一對的練度)
//   2026-12-12 第三輪 使用者:「所有拍組都預設用整組拍組的圖示 不要只放訓練家頭像」—— 同一天上午一度改成訓練家胸像 (faceUrl), 被否決了, 不要再換回胸像
//   卡面是方的 (四角透明), 不要裁成圓形 (右下角的寶可夢圈會被切掉); faceUrl 只剩關卡卡片的館主立繪在用
import { useSyncExternalStore } from "react";

import { cardImageUrl, SyncGridTag, SyncPairCard } from "@/components/sync-pair-card";
import type { PairState } from "@/lib/axis/engine-types";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { cn } from "@/lib/utils";
import { gridOf } from "./team/team-state";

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

/** 疊在卡面上的練度; 沒有的欄位 = 不畫 (首頁的影片軸只有寶數 / 星數) */
export type PairBuild = { rarity?: number | null; grade?: number | null; level?: number | null; exRole?: boolean };
export const buildOf = (st: PairState | null | undefined): PairBuild | null =>
  st ? { rarity: st.currentRarity, grade: st.bonusLevel, level: st.level, exRole: st.exRoleEnabled } : null;

/** 一對拍組 + 練度**疊在卡面上** = 站上的 SyncPairCard, 不另畫一份 (2026-12-12 使用者:「寶數 超覺數 這種數字一定要用官方的圖」
 *  「星6 LV200 蛋糕也都是 放在拍組的圖片上 然後整個版面的利用率提高 不要那麼冗」):
 *  星數 = 那一張官方卡面 / 左下 = 寶數六角 (sync_icon) 或超覺醒旋風 / 右上 = Lv 描邊字 / 左緣 = EX 體系 —— 位置全部照卡牆。
 *  旁邊不要再排一串練度圖 (舊的 StateIcons), 也不要右下角的圓形數字 (舊的首頁)。拍檔石盤力量圖照卡牆放在卡外 (SyncGridTag)。
 *  只認人的地方 (出招鍵 / 出招列表) 用小的 PairFace, 不疊練度 —— 「底下出招的拍組就可以是小小的」
 *  dashed = 練度還是引擎預設 (最高練度; 沒設過也沒帶入): 卡的外圈一圈虛線 */
export function PairCard({ rec, build, dashed = false, eager = false, className }: {
  rec: ClientPairRecord | undefined;
  build: PairBuild | null;
  dashed?: boolean;
  /** 一定在畫面上的 (隊伍那一條 / 一對的設定): 不等 IntersectionObserver */
  eager?: boolean;
  className?: string;
}) {
  if (!rec) return <span className={cn("block aspect-square shrink-0 rounded-[18%] bg-(--ax-fill-2)", className)} />;
  const g = build?.grade ?? 0;
  return (
    <span
      className={cn("relative block aspect-square shrink-0", dashed && "rounded-[20%] outline-1 outline-offset-1 outline-dashed outline-foreground/35", className)}
      title={dashed ? "預設: 最高練度" : undefined}
    >
      <SyncPairCard
        pair={rec}
        promotion={build?.rarity ?? undefined}
        level={build?.level ?? null}
        potential={g > 0 ? Math.min(g, 5) : null}
        superAwakening={g > 5 ? g - 5 : 0}
        awakenable={rec.hasAwakening}
        exRoleUnlocked={!!build?.exRole}
        showName={false}
        size="lg"
        eager={eager}
        className="block size-full"
      />
    </span>
  );
}

/** 拍檔石盤的力量 = 卡牆同一顆 SyncGridTag (官方的圖; 60 = 起點不畫), 放在卡**外** —— 卡面的下緣已經有寶數六角 / 徽章 / 寶可夢圈, 疊上去一定撞 */
export function GridPower({ st, className }: { st: PairState | null; className?: string }) {
  const g = st ? gridOf(st) : 0;
  return g > 0 ? <SyncGridTag cap={60 + g * 2} className={cn("mr-0 h-4 shrink-0", className)} /> : null;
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
