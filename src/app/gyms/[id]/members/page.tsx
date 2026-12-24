import Link from "next/link";
import { redirect } from "next/navigation";

import { Button } from "@/components/ui/button";
import { createClient, getSessionUser } from "@/lib/supabase/server";
import { fetchMyOwnedPairIds, syncMyMirror } from "@/lib/gym/backfill-pairs";
import { fetchGymGrades, getGymContext, getMyPendingGyms } from "@/lib/gym/queries";
import { CATALOG_VERSION, loadPairsById, loadPairsForClient } from "@/lib/pairs/loader";
import { pickParam } from "@/lib/url-params";
import { parseCardInfo } from "@/lib/pairs/potentials";
import { parseCompareMembers, parseComparePairs, parseCompareRes, parseCompareTypes } from "@/lib/gym/compare-params";
import { requestNowMs } from "@/lib/gym/pairs-updated";
import { MembersClient } from "./members-client";

export const dynamic = "force-dynamic";

export default async function GymMembersPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  // 重新整理要留在原本的畫面 → 這幾個決定畫面長相的狀態走網址 (見 lib/use-url-state.ts)
  // cmp / types / pairs / sort / cards = 名冊「比較」那一項選了誰、哪些屬性、哪幾組指定拍組、照哪幾組排、要不要畫成卡片 (compare-view.tsx 寫)
  searchParams: Promise<{
    member?: string;
    view?: string;
    scope?: string;
    owned?: string;
    show?: string;
    cmp?: string;
    types?: string;
    pairs?: string;
    sort?: string;
    cards?: string;
    gear?: string;
    res?: string;
  }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const user = await getSessionUser();
  if (!user) {
    redirect(`/login?redirect=/gyms/${id}/members`);
  }

  const { gym, viewer, members, advisors, pending } = await getGymContext(id);
  if (!gym || !viewer) {
    // 「不是成員」有兩種: 真的不相干, 以及**貼了碼在等管理員確認** (0071)。
    // 對後者講「找不到道館」是錯的訊息 —— 他什麼都沒做錯, 只是還沒被放行。
    // 這一趟只在失敗路徑上多花 (正常成員永遠走不到這裡)。
    const waiting = (await getMyPendingGyms()).find((p) => p.gymId === id);
    return (
      <div className="py-12 text-center">
        <h1 className="text-2xl font-bold">
          {waiting ? "等管理員確認中" : "找不到道館或你不是成員"}
        </h1>
        {waiting ? (
          <p className="mt-2 text-sm text-muted-foreground">
            你已經送出加入「{waiting.gymName}」的申請，管理員按確認後才看得到館內的資料。
          </p>
        ) : null}
        <Button asChild className="mt-4">
          <Link href="/gyms?list=1">回道館列表</Link>
        </Button>
      </div>
    );
  }

  // 我自己算不算這一館的一員 (顧問的練度不屬於這一館, 0072)
  const mirrorMe = viewer.memberId && !viewer.isAdvisor ? viewer.memberId : null;
  const [{ data: gymPairs }, gradesNow, { data: invite }, myOwned, lastUpdated] = await Promise.all([
    supabase.from("gym_pairs").select("id, pair_label, pair_id, type").eq("gym_id", id),
    // 全館持有 (分頁全量 — 這張表早就破 2000 列, 忘了分頁持有率會默默少算)
    fetchGymGrades(id),
    viewer.isAdmin
      ? supabase.from("gym_invites").select("code, advisor_code").eq("gym_id", id).maybeSingle()
      : Promise.resolve({ data: null }),
    // 跟上面平行打, 不多花時間: 只是要知道「我帳號有、這一館卻沒有」的卡有沒有
    mirrorMe ? fetchMyOwnedPairIds(supabase, user.id) : Promise.resolve([] as string[]),
    // 每位成員「拍組最後更新」(0086, 帳號那一份的時間)。讀不到 (migration 還沒套) 就是沒有那一行,
    // 不擋整頁 —— 名冊照樣畫得出來
    supabase.rpc("gym_pairs_last_updated", { p_gym: id }).then(
      (r) => (r.error ? [] : (r.data ?? [])),
      () => []
    ),
  ]);
  const pairsUpdatedAt: Record<string, string> = {};
  for (const r of lastUpdated) if (r.updated_at) pairsUpdatedAt[r.member_id] = r.updated_at;

  /**
   * 拍組跟著帳號走 (0080): **我自己的卡在這一館有缺, 就先同步完再畫**。
   * 剛轉館 / 剛被放行的人第一個落地的就是這一頁, 而這一頁預設選的是自己 ——
   * 交給 after() 的話這一次畫出來的還是灰卡, 而在灰卡上點左下角會走 set_member_pair 從寶1 開始寫,
   * **連帳號一起改掉** (軒 10/1 就在這一頁手動重點了 87 張)。
   * 沒有缺 (平常的每一次) 就一趟都不多; 只有缺的那一次多兩趟 (同步 + 重抓全館持有)。
   * 值對不上 (等級 / 星數…) 不在這裡等, 由導覽列 (gym-nav.tsx) 排程的那一次同步處理。
   */
  let grades = gradesNow;
  if (mirrorMe && myOwned.length > 0) {
    const mine = new Set(grades.filter((g) => g.member_id === mirrorMe).map((g) => g.pair_id));
    // 圖鑑查不到的 pair_id 生不出 label、永遠補不進去 —— 不算「缺」, 不然每次開頁都白跑一次
    const byId = await loadPairsById();
    if (myOwned.some((pid) => !mine.has(pid) && byId.has(pid))) {
      const changed = await syncMyMirror(supabase, [mirrorMe], myOwned);
      if (changed > 0) grades = await fetchGymGrades(id);
    }
  }

  const memberList = [...members, ...advisors];

  /**
   * 圖鑑只送這頁畫得出來的那些 —— 「全館拍組」視角要的是道館名單 (★, 144 筆),
   * 「選成員」視角要的是**那個人持有的** (可能不在名單裡) → 兩者的聯集缺一不可:
   * 少送一邊, 卡片就會掉成灰字 (前科)。實測聯集 146 筆 = 71.5KB, 整本 645 筆是 309KB。
   * (成員側板讀的 member_pairs 沒有 grade 條件, 但 grade=0 一律刪列不留幽靈列
   *  (syncMemberPair / set_member_pair), 所以「有人持有 grade>=1」就是完整的那一組。)
   * 「所有遊戲拍組」範圍的其餘 500 筆等使用者真的切過去才由 fullCatalogUrl 抓
   * (與隊伍庫/看板的「全圖鑑」同一份, 瀏覽器 immutable 快取)。
   * (loadPairsForClient 是純記憶體投影, 不是一趟往返, 排在 Promise.all 後面不多花時間)
   */
  const needed = new Set<string>();
  for (const g of gymPairs ?? []) if (g.pair_id) needed.add(g.pair_id);
  for (const g of grades) if (g.pair_id) needed.add(g.pair_id);
  const catalog = (await loadPairsForClient().catch(() => [])).filter((p) =>
    needed.has(p.pairId)
  );

  /**
   * 全館持有壓成索引式 (見 pairs-client.tsx 的 PackedGrades — **兩邊一起改**):
   * 2047 列 × {36 字元 member uuid, pair_id, grade} 原樣送是 174KB, 壓完 12.1KB,
   * 解回來的 gradeMap 逐項相同 (持有人數 / 持有者名單 / 全館最高寶數都不變)。
   * 索引 = 下面 members 那份陣列的位置, 所以兩者一定要用同一個 memberList。
   */
  // ⚠ 索引只收**正式成員** (getGymContext 的 members 已經排除顧問與待確認的),
  // 不是 memberList —— 顧問不佔 20 人名額, 他的練度不該進持有率 (0072)。
  // 前科: 索引用 memberList 而分母用 gymViewMembers (不含顧問), 於是一位顧問持有的卡
  // 會算進**分子**卻不算分母 → 有機會出現「持有 20 / 19 人」, 而且側板的持有者清單
  // 會冒出一顆沒有頭像、名字是「?」的晶片 (memberById 查不到他)。
  // 這條今天就按得到: 管理員把一位成員降級成顧問, 他的 member_pairs 還留著 (刻意不刪,
  // 改回成員時要回得來)。
  const memberIndex = new Map(members.map((m, i) => [m.id, i]));
  const byPair: Record<string, number[]> = {};
  for (const g of grades) {
    if (!g.pair_id) continue;
    const i = memberIndex.get(g.member_id);
    if (i === undefined) continue; // 顧問 / 待確認 / 已不在名冊上的人
    (byPair[g.pair_id] ??= []).push(i, g.grade);
  }

  return (
    <MembersClient
      initialView={{
        member: sp.member ?? null,
        view: pickParam(sp.view, ["pairs", "resources"] as const, "pairs"),
        scope: pickParam(sp.scope, ["gym", "all"] as const, "gym"),
        ownedOnly: sp.owned === "1",
        show: parseCardInfo(sp.show),
        compareMembers: parseCompareMembers(sp.cmp),
        compareTypes: parseCompareTypes(sp.types),
        comparePairs: parseComparePairs(sp.pairs),
        compareSort: parseComparePairs(sp.sort),
        compareCards: sp.cards === "1",
        compareGear: sp.gear === "1",
        compareRes: parseCompareRes(sp.res),
      }}
      gymId={id}
      viewer={viewer}
      gymPairs={gymPairs ?? []}
      // memberIds 與上面的 memberIndex 是同一份 (正式成員), 不是 memberList
      grades={{ memberIds: members.map((m) => m.id), byPair }}
      invite={invite ? { code: invite.code, advisorCode: invite.advisor_code } : undefined}
      // 待確認的申請 (0071) **只送給管理員** —— 只有他按得動那個勾勾/叉叉,
      // 而且沒必要讓全館看到誰在門外等。
      pending={
        viewer.isAdmin
          ? pending.map((m) => ({
              id: m.id,
              displayName: m.display_name,
              lineName: m.line_name,
              avatarUrl: m.avatar_url,
              badgeText: m.badge_text,
              role: m.role,
              requestedAt: m.created_at,
            }))
          : []
      }
      members={memberList.map((m) => ({
        id: m.id,
        displayName: m.display_name,
        role: m.role,
        bound: m.user_id !== null,
        lineName: m.line_name,
        availability: m.availability,
        avatarUrl: m.avatar_url,
        badgeText: m.badge_text,
      }))}
      catalog={catalog}
      fullCatalogUrl={`/api/catalog?v=${CATALOG_VERSION}`}
      pairsUpdatedAt={pairsUpdatedAt}
      // 「幾天前」的基準由 server 給 (見 lib/gym/pairs-updated.ts: client 自己取會跨午夜對不起來)
      nowMs={requestNowMs()}
    />
  );
}
