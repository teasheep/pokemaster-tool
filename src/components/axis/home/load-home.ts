import "server-only";

// 排軸工具首頁的資料 (mango, 2026-12-10): 我的軸 / 道館成員分享的軸 (axes 表) + 影片軸 (引擎的軸庫)
//   axes 表一律走 lib/axis/rows.ts 的 listAxes (gym 的; 首頁與排軸頁共用一份查詢, 不另寫)
//   一律不丟例外 —— 引擎沒開 / 表讀不到時, 那一塊空著, 頁面照樣畫得出來
import { modeOf } from "@/lib/axis/doc";
import type { EngineStages, VideoAxisLight } from "@/lib/axis/engine-types";
import { engine } from "@/lib/axis/engine";
import { listAxes, listTrash, videoTitle, type AxisRow } from "@/lib/axis/rows";
import { requestNowMs } from "@/lib/gym/pairs-updated";
import { getMyGyms } from "@/lib/gym/queries";
import { loadPairsForClient } from "@/lib/pairs/loader";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { createClient } from "@/lib/supabase/server";

import { docFaces, videoFaces, type AxisCardData, type TrashCard } from "./card-data";
import { shownTitle, stageText, type TrainerNames } from "./stage-text";
import { gymPassives } from "@/lib/game/stages";
import { listGap } from "@/lib/axis/video-gap";
import { readStats } from "@/lib/axis/damage-split";
import { readOdds } from "@/lib/axis/odds";
// 軸庫影片軸的傷害明細 (scripts/dev/video-axis-stats.node.mjs 產生; 影片軸沒有 axes 那一列可以存)
import videoStats from "@/data/video-axis-stats.json";
// 影片軸的機率 / 難易度 / 標籤 (引擎那邊的 tools/video/odds.mjs 產生)
import videoOdds from "@/data/video-axis-odds.json";

export type AxesHomeData = {
  mine: AxisCardData[];
  shared: AxisCardData[];
  videos: AxisCardData[];
  /** 卡片上用到的拍組 (圖鑑子集) */
  catalog: ClientPairRecord[];
  /** 頭目訓練家 actorId → 名字 (選關卡用; 圖鑑查得到的才有) */
  trainerNames: TrainerNames;
  /** 有沒有加入道館 (沒有就不畫「道館成員分享的軸」) */
  hasGym: boolean;
  /** 我加入的道館 (分享視窗) */
  gyms: { id: string; name: string }[];
  /** 卡片上的拍組裡, 我有的 (寶1 以上; 篩選「只看我有的」用) */
  owned: string[];
  /** 現在的引擎版本碼 (存的分數是舊版算的 = 首頁重算一次比對); 舊引擎沒給 = null */
  engine: string | null;
  /** 最近刪除 (0096); null = 資料庫還沒有這張表 */
  trash: TrashCard[] | null;
  /** axes 表沒讀到 (逾時…): 畫面寫「讀取失敗」, 不是 0 份 */
  failed: boolean;
};

/** @param demo 本機看版面: 我的軸 / 道館的軸換成 demo.ts 的假資料 (影片軸照樣是引擎的) */
export async function loadAxesHome(userId: string, { demo = false }: { demo?: boolean } = {}): Promise<AxesHomeData> {
  const supabase = await createClient();
  let failed = false;
  const [eng, real, gyms, fullCatalog, mineIds, trashRows] = await Promise.all([
    engine()
      .then(async (e) => {
        const [sf, vids] = await Promise.all([e.stages().catch(() => null), e.videoIndex().catch(() => null)]);
        return { sf, vids };
      })
      .catch(() => ({ sf: null, vids: null })),
    demo
      ? ([] as AxisRow[])
      : listAxes(supabase, userId).catch((err) => {
          failed = true;
          console.error("[axes] listAxes:", (err as Error)?.message ?? err);
          return [] as AxisRow[];
        }),
    getMyGyms().catch(() => []),
    loadPairsForClient().catch(() => [] as ClientPairRecord[]),
    // 我的收藏 (自己的列, RLS own rows only): 寶數 > 0 或超覺醒 = 有 (與挑拍組的 useMyGrades 同一個判斷)
    fetchAllRows<{ pair_id: string; potential: number | null; super_awakening: number | null }>((from, to) =>
      supabase.from("user_collection").select("pair_id, potential, super_awakening").eq("user_id", userId).order("pair_id").range(from, to),
    )
      .then((rs) => new Set(rs.filter((r) => (r.potential ?? 0) > 0 || (r.super_awakening ?? 0) > 0).map((r) => r.pair_id)))
      .catch(() => new Set<string>()),
    demo ? null : listTrash(supabase, requestNowMs()).catch(() => null),
  ]);
  const rows = demo ? (await import("./demo")).demoRows(gyms[0]?.id ?? "demo-gym") : real;
  const sf: EngineStages | null = eng.sf;
  const videoList: VideoAxisLight[] = (eng.vids?.axes ?? []).filter((v) => v.site && /^https?:\/\//.test(v.source?.url ?? ""));
  // 軸庫自己帶的期別 (關卡清單已經拿掉的舊一期每週傷害挑戰; 沒帶就退回只寫種類)
  const videoDcs = (eng.vids?.dcs ?? []).filter((d) => d && Array.isArray(d.stages));

  const trainerNames = namesOf(fullCatalog, sf);
  const gymName = new Map(gyms.map((g) => [g.id, g.name]));
  const multiGym = gyms.length > 1;
  const channelOf = new Map((eng.vids?.axes ?? []).map((v) => [`v:${v.id}`, v.source?.author?.trim() ?? ""]));
  const titleOf = new Map((eng.vids?.axes ?? []).map((v) => [`v:${v.id}`, v.source?.title?.trim() ?? ""]));
  const fromRow = (r: AxisRow): AxisCardData => ({
    key: r.id,
    kind: r.mine ? "mine" : "shared",
    id: r.id,
    videoId: null,
    dcId: r.dcId,
    stage: r.stage,
    label: stageText(r.dcId, r.stage, sf, trainerNames, videoDcs),
    title: shownTitle(r.title, stageText(r.dcId, r.stage, sf, trainerNames, videoDcs)),
    score: r.score,
    engine: r.engine,
    empty: !r.doc.script.length,
    stats: r.stats,
    odds: r.odds.odds,
    oddsDone: r.odds.done,
    date: r.updatedAt,
    // 道館戰不比: 影片上的是打倒分數 (100,000), 存的是傷害 —— 單位不同 (12/23 使用者看到 +15866.7%)
    gap: modeOf(r.dcId) === "gvg" ? null : listGap(r.doc.videoScore, r.score),
    videoScore: modeOf(r.dcId) === "gvg" ? null : (r.doc.videoScore ?? null),
    passive: gymPassives(r.dcId)?.tag,
    faces: docFaces(r.doc),
    author: r.mine ? null : r.author,
    channel: null,
    fromVideo: r.forkedFrom?.startsWith("v:") ? (channelOf.get(r.forkedFrom) ?? "") : null,
    forkedFrom: r.forkedFrom,
    visibility: r.visibility,
    ...(r.mine ? { shares: r.shares } : {}),
    // 分享到哪幾館 (我看得到的那幾館; 只有一館的人不寫, 寫了也都是同一館)
    gymName: multiGym && r.visibility !== "private" ? r.shares.map((s) => gymName.get(s.gymId)).filter(Boolean).join("、") || null : null,
    videoUrl: r.videoUrl,
    videoTitle: titleOf.get(r.forkedFrom ?? "") || null,
    note: r.note || null,
  });
  // RLS 只回「自己的 + 分享到我道館的」, 所以不是我的 = 道館成員分享的
  const mine = rows.filter((r) => r.mine).map(fromRow);
  const shared = rows.filter((r) => !r.mine).map(fromRow);
  const videos: AxisCardData[] = videoList.map((v) => ({
    key: `video:${v.id}`,
    kind: "video",
    id: null,
    videoId: v.id,
    dcId: v.site!.dcId,
    stage: v.site!.stage,
    label: stageText(v.site!.dcId, v.site!.stage, sf, trainerNames, videoDcs),
    title: videoTitle(v),
    score: v.score,
    stats: readStats((videoStats as Record<string, { stats?: unknown }>)[v.id]?.stats),
    odds: readOdds((videoOdds as Record<string, unknown>)[v.id]),
    date: v.source.date ?? null,
    passive: gymPassives(v.site!.dcId)?.tag,
    faces: videoFaces(v),
    author: null,
    // 作者已經在標題, 清單上不另外畫; 搜尋要用
    channel: v.source.author?.trim() || null,
    visibility: null,
    gymName: null,
    videoUrl: v.source.url,
    videoTitle: v.source.title?.trim() || null,
  }));

  const trash = trashRows?.map((r): TrashCard => {
    const label = stageText(r.dcId, r.stage, sf, trainerNames, videoDcs);
    return { id: r.id, title: shownTitle(r.title, label), label, faces: docFaces(r.doc), daysLeft: r.daysLeft };
  }) ?? null;

  const used = new Set([...mine, ...shared, ...videos, ...(trash ?? [])].flatMap((c) => c.faces.map((f) => f.pairId)));
  return {
    mine,
    shared,
    videos,
    catalog: fullCatalog.filter((p) => used.has(p.pairId)),
    owned: [...used].filter((id) => mineIds.has(id)),
    trainerNames,
    hasGym: gyms.length > 0 || demo,
    gyms: gyms.map((g) => ({ id: g.id, name: g.name })),
    engine: eng.vids?.engine ?? null,
    trash,
    failed,
  };
}

/** 關卡清單上出現的頭目訓練家 → 圖鑑裡最常見的那個名字 (同一個 actorId 的拍組多半同名; 變體名不會贏) */
function namesOf(catalog: ClientPairRecord[], sf: EngineStages | null): TrainerNames {
  if (!sf) return {};
  const want = new Set<string>();
  for (const d of [...sf.dcs, ...(sf.gvg ?? [])]) for (const st of d.stages) for (const f of st.foes as { trainer?: string | null }[]) if (f.trainer) want.add(f.trainer);
  const votes = new Map<string, Map<string, number>>();
  for (const p of catalog) {
    if (!want.has(p.trainerId) || !p.trainerNameZh) continue;
    const m = votes.get(p.trainerId) ?? new Map<string, number>();
    m.set(p.trainerNameZh, (m.get(p.trainerNameZh) ?? 0) + 1);
    votes.set(p.trainerId, m);
  }
  const out: TrainerNames = {};
  for (const [actor, m] of votes) out[actor] = [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0];
  return out;
}
