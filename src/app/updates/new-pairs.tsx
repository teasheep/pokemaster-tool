"use client";

// 新拍組: 上線日 + 站上那一張卡 (名稱自己排: 卡片的名稱一行放不下「阿爾套裝古魯夏」)
import { PairStatusTag, SyncPairCard } from "@/components/sync-pair-card";
import { pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";

export function NewPairs({ pairs }: { pairs: ClientPairRecord[] }) {
  return (
    <ul className="grid grid-cols-3 gap-x-2 gap-y-5 sm:flex sm:flex-wrap sm:gap-x-5">
      {pairs.map((p) => (
        <li key={p.pairId} className="flex flex-col items-center gap-1.5 sm:w-28">
          <time dateTime={p.releaseDate ?? undefined} className="text-xs text-muted-foreground tabular-nums">{p.releaseDate?.replaceAll("-", "/")}</time>
          <SyncPairCard pair={p} eager showName={false} />
          <p className="text-center text-xs leading-snug"><PairStatusTag pair={p} />{pairName(p)}</p>
        </li>
      ))}
    </ul>
  );
}
