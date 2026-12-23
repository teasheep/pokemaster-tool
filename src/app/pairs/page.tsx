import type { Metadata } from "next";

import { ReloadScrollRestore } from "@/components/reload-scroll-restore";
import { PageShell } from "@/components/page-shell";
import { createClient, getSessionUser } from "@/lib/supabase/server";
import { getUserCollection, type CollectionMap } from "@/lib/collection";
import { loadPairsForClient } from "@/lib/pairs/loader";
import { parsePairFilters, parsePairSort } from "@/lib/pairs/filter-params";
import { parseCardInfo } from "@/lib/pairs/potentials";
import { getMyMemberships } from "@/lib/gym/active-gym";
import { scheduleMyPairsBackfill } from "@/lib/gym/backfill-pairs";
import { PairsHub } from "./pairs-hub";

export const dynamic = "force-dynamic";

/**
 * 這是全站**唯一「不登入也有實質內容」**的頁 —— 訪客看得到整本圖鑑 (灰卡),
 * 所以 SEO 上它是除了首頁以外唯一值得被收錄的網址 (見 `app/sitemap.ts`)。
 * 描述寫的是「訪客會看到什麼」, 不是登入後的功能。
 */
export const metadata: Metadata = {
  title: "拍組圖鑑",
  description:
    "Pokémon Masters EX 全拍組圖鑑：依屬性、角色定位、系列、地區、原始星級篩選，不用登入就能查。登入後可以記錄自己的寶數與超覺醒。",
  alternates: { canonical: "/pairs" },
  openGraph: {
    title: "拍組圖鑑",
    description: "Pokémon Masters EX 全拍組圖鑑：依屬性、角色定位、系列、地區、原始星級篩選。",
    url: "/pairs",
  },
};

/**
 * 拍組頁 — 這裡**只有個人的東西**。子分頁 (client 端):
 *   我的道館拍組 / 我的所有拍組 / 所有拍組圖鑑
 * 別人的持有屬於道館, 在 /gyms/[id]/members 看 (不要再把成員切換塞回這頁)。
 */
export default async function PairsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; owned?: string; show?: string; sort?: string } & Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const { tab, owned, show } = sp;
  const catalog = await loadPairsForClient().catch(() => []);

  let collection: CollectionMap = {};
  let signedIn = false;
  let gymSync: { gymId: string; memberId: string | null } | null = null;
  let gymPairIds: string[] = [];
  let isGymAdmin = false;

  if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
    try {
      // 一律走 getSessionUser (request 級快取) — 自己 auth.getUser() 等於跟 SiteHeader
      // 各打一趟 Supabase, 而且是序列的, 白白擋住後面三個查詢
      const user = await getSessionUser();
      if (user) {
        signedIn = true;
        // 一人可多館 → 以「目前道館」(cookie) 為準, 不能隨便抓第一筆成員列
        const [col, { all, active }] = await Promise.all([
          getUserCollection(user.id),
          getMyMemberships(user.id),
        ]);
        collection = col;
        if (active) {
          gymSync = {
            gymId: active.gymId,
            // 顧問不佔名額, 他的練度不屬於這一館 → **不要鏡射進 member_pairs** (0072)。
            // memberId = null 就是 GymSyncInfo 本來就有的「不同步」開關, 不必長新旗標;
            // gymId 照舊給, 側板的「☆ 已是道館拍組」他還是看得到 (那是全館的名單不是他的資料)。
            memberId: active.role === "advisor" ? null : active.memberId,
          };
          const supabase = await createClient();
          const { data: gp } = await supabase
            .from("gym_pairs")
            .select("pair_id")
            .eq("gym_id", active.gymId)
            .not("pair_id", "is", null);
          gymPairIds = [...new Set((gp ?? []).map((g) => g.pair_id!).filter(Boolean))];
          isGymAdmin = active.isAdmin;
        }
        // 拍組跟著帳號走 (0080): 回應送出後把帳號的拍組同步進自己所在的每一館 (不只目前這一館)。
        // 放在 gymSync 算完之後 —— 它不會丟例外, 但萬一丟了也不能讓 gymSync 落空 (改的練度就不再同步進道館)。
        await scheduleMyPairsBackfill(
          user.id,
          all.filter((m) => m.role !== "advisor").map((m) => m.memberId)
        );
      }
    } catch {
      // 未登入或讀取失敗 → 訪客圖鑑模式
    }
  }

  return (
    <main className="flex-1">
      <PageShell>
        <ReloadScrollRestore />
        <PairsHub
          catalog={catalog}
          signedIn={signedIn}
          initialCollection={collection}
          gymSync={gymSync}
          gymPairIds={gymPairIds}
          isGymAdmin={isGymAdmin}
          initialTab={tab === "all" || tab === "mine" ? "all" : tab === "gym" ? "gym" : null}
          // 訪客沒有「只看我持有的」那顆開關, 吃了這個參數就會看到空白圖鑑而且救不回來
          // (這頁在 PUBLIC_ROUTES 裡, 登出/過期後回到同一個網址就會發生)
          initialOwnedOnly={signedIn && owned === "1"}
          initialShow={parseCardInfo(show)}
          initialFilters={parsePairFilters(sp)}
          initialSort={parsePairSort(sp.sort)}
        />
      </PageShell>
    </main>
  );
}
