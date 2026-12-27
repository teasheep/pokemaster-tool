// 排軸工具: axes 表 (0091) 的讀寫 —— 首頁清單 (mango) 與排軸頁 (gym) 共用這一份, 不要各寫各的查詢
//   權限在 RLS (0092): 自己的全部 + 分享到我道館的 (visibility gym / link, axis_shares 有我那一館; advisors = false 那一館顧問看不到);
//   有連結就能看的走 get_link_axis。分享到哪幾館是 axis_shares (一館一列), 不是 axes 的欄位
//   這個檔不可以標 "use client" (server 的 page.tsx 也會用; supabase client 由呼叫端傳進來, server / browser 都可以)
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database, Json } from "@/lib/supabase/types";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { readStats, type AxisStats } from "./damage-split";
import { NO_STORED_ODDS, readStoredOdds, type OddsState, type StoredOdds } from "./odds";
import { docFromVideo, emptyDoc, normalizeDoc, type AxisDoc } from "./doc";
import type { VideoAxis } from "./engine-types";

type Db = SupabaseClient<Database>;
export type AxisVisibility = "private" | "gym" | "link";
export const VISIBILITY_LABELS: Record<AxisVisibility, string> = { private: "僅自己", gym: "道館成員", link: "知道連結的人" };
/** 分享到一館: advisors = 那一館的顧問看不看得到 */
export type AxisShare = { gymId: string; advisors: boolean };

/** 清單 / 排軸頁用的一份軸 (doc 已經過 normalizeDoc) */
export type AxisRow = {
  id: string;
  title: string;
  dcId: string;
  stage: number;
  doc: AxisDoc;
  visibility: AxisVisibility;
  /** 分享到哪幾館 (自己的軸: 全部; 別人的軸: 只有「我透過哪一館看到它」那幾列 —— RLS 只回這些) */
  shares: AxisShare[];
  note: string;
  videoUrl: string | null;
  /** 影片原標題 (只有影片軸 /axes/v-<id> 有) */
  videoTitle?: string | null;
  forkedFrom: string | null;
  /** 存檔時算的分數 (engine 指紋不同 = 引擎改版過, 畫面要重算) */
  score: number | null;
  engine: string | null;
  /** 存檔時算的傷害明細 (0094; 物理 / 特殊 × 每一隻 / 每一對) —— 清單展開與物理 / 特殊篩選用; 還沒算過 = null */
  stats: AxisStats | null;
  /** 機率 / 難易度 / 標籤 (存在 stats 裡): todo = 算到一半; done = 算完了 (odds 可以是 null = 不寫) */
  odds: OddsState;
  createdAt: string;
  updatedAt: string;
  /** 是不是我建的 (= 我改得動) */
  mine: boolean;
  /** 建立者 (畫面用 memberLabel({ displayName, lineName }) 組名字) */
  author: { displayName: string; lineName: string | null; avatarUrl: string | null } | null;
};

// "*" = id, user_id, title, dc_id, stage, doc, visibility, note, video_url, forked_from, score, engine, created_at, updated_at, stats (0094)
//   ⚠ 不明列欄位名: 前端與 migration 不會同時落地, 明列 stats 的話 0094 還沒套之前整份清單 400 (gym_members 那條同一個道理)
const COLS = "*";
type Raw = Database["public"]["Tables"]["axes"]["Row"];
const SHARE_COLS = "axis_id, gym_id, advisors";
type ShareRaw = Pick<Database["public"]["Tables"]["axis_shares"]["Row"], "axis_id" | "gym_id" | "advisors">;
const groupShares = (xs: ShareRaw[]) => {
  const m = new Map<string, AxisShare[]>();
  for (const s of xs) m.set(s.axis_id, [...(m.get(s.axis_id) ?? []), { gymId: s.gym_id, advisors: s.advisors }]);
  return m;
};
const toRow = (r: Raw, me: string | null, author: AxisRow["author"] = null, shares: AxisShare[] = []): AxisRow => ({
  id: r.id, title: r.title, dcId: r.dc_id, stage: r.stage, doc: normalizeDoc(r.doc) ?? emptyDoc(r.dc_id, r.stage),
  visibility: r.visibility, shares, note: r.note, videoUrl: r.video_url, forkedFrom: r.forked_from,
  score: r.score, engine: r.engine, stats: readStats((r as Partial<Raw>).stats), odds: readStoredOdds((r as Partial<Raw>).stats), createdAt: r.created_at, updatedAt: r.updated_at, mine: !!me && r.user_id === me, author,
});

/** 我看得到的全部軸 (自己的 + 分享到我道館的), 新的在前; mine 分兩塊由畫面決定 */
export async function listAxes(sb: Db, me: string): Promise<AxisRow[]> {
  const raws = await fetchAllRows<Raw>((from, to) => sb.from("axes").select(COLS).order("updated_at", { ascending: false }).order("id").range(from, to));
  const others = raws.filter((r) => r.user_id !== me).map((r) => r.id);
  const authors = new Map<string, AxisRow["author"]>();
  const [, shares] = await Promise.all([
    others.length
      ? sb.rpc("axis_authors", { p_ids: others }).then(({ data }) => {
          for (const a of data ?? []) authors.set(a.axis_id, { displayName: a.author_name, lineName: a.author_line, avatarUrl: a.author_avatar });
        })
      : null,
    // RLS 只回我看得到的列 (= 清單上這幾份的), 不用 .in() 帶 id (幾百份會把網址撐爆)
    fetchAllRows<ShareRaw>((from, to) => sb.from("axis_shares").select(SHARE_COLS).order("axis_id").order("gym_id").range(from, to)),
  ]);
  const byAxis = groupShares(shares);
  return raws.map((r) => toRow(r, me, authors.get(r.id) ?? null, byAxis.get(r.id) ?? []));
}

/** 一份軸: 先照 RLS 讀 (自己的 / 分享到我道館的), 讀不到再試「有連結就能看」 */
export async function getAxis(sb: Db, id: string, me: string | null): Promise<AxisRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  if (me) {
    const { data } = await sb.from("axes").select(COLS).eq("id", id).maybeSingle();
    if (data) {
      let author: AxisRow["author"] = null;
      const [, { data: sh }] = await Promise.all([
        data.user_id !== me
          ? sb.rpc("axis_authors", { p_ids: [id] }).then(({ data: a }) => {
              if (a?.[0]) author = { displayName: a[0].author_name, lineName: a[0].author_line, avatarUrl: a[0].author_avatar };
            })
          : null,
        sb.from("axis_shares").select(SHARE_COLS).eq("axis_id", id).order("gym_id"),
      ]);
      return toRow(data, me, author, groupShares(sh ?? []).get(id) ?? []);
    }
  }
  const { data: j } = await sb.rpc("get_link_axis", { p_id: id });
  if (!j || typeof j !== "object") return null;
  const o = j as Record<string, unknown>;
  return { ...toRow({ ...(o as unknown as Raw), user_id: "" }, null, { displayName: String(o.author_name ?? ""), lineName: (o.author_line as string | null) ?? null, avatarUrl: (o.author_avatar as string | null) ?? null }), mine: !!o.mine };
}

/** 影片軸的標題 = 作者 + 影片日期 (2026-12-23 抓問題 W13 W14: 關卡 / 分數下一行就有, 不重複寫; 影片原標題放資訊視窗)。
 *  一支影片拆成好幾場的, 引擎的標題結尾是「（第N場）」→ 接在日期後面; 其他的標題不變 */
export function videoTitle(v: Pick<VideoAxis, "source" | "title">): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v.source.date ?? "");
  return [v.source.author?.trim(), m ? `${m[1]}/${Number(m[2])}/${Number(m[3])}` : ""].filter(Boolean).join(" ") + (/（第[一二三四五六七八九十\d]+場）$/.exec(v.title ?? "")?.[0] ?? "");
}
/** 影片軸的網址 /axes/v-<id> */
export const videoAxisPath = (videoId: string) => `/axes/v-${encodeURIComponent(videoId)}`;
/** 影片軸 → 排軸頁的一列: 不是任何人的 (mine: false = 改了不會存), 「存到我的軸」才有自己的一份 (id = forked_from 的寫法 `v:<id>`) */
export function videoRow(v: VideoAxis): AxisRow | null {
  const doc = docFromVideo(v);
  if (!doc) return null;
  const channel = v.source.author?.trim();
  return {
    id: `v:${v.id}`, title: videoTitle(v), dcId: doc.dcId, stage: doc.stage, doc, visibility: "private", shares: [], note: "", videoUrl: v.source.url, videoTitle: v.source.title?.trim() || v.title, forkedFrom: null,
    score: v.score, engine: null, stats: null, odds: NO_STORED_ODDS, createdAt: v.source.date ?? "", updatedAt: v.source.date ?? "", mine: false,
    author: channel ? { displayName: channel, lineName: null, avatarUrl: null } : null,
  };
}

/** 新增軸的草稿 /axes/new?dc=&s= : 還沒有資料庫那一列, 按儲存才建檔 (2026-12-23 使用者:「其他使用者帳號底下也會出現或塞一大堆的廢棄軸」) */
export const DRAFT_ID = "new";
export const draftPath = (dcId: string, stage: number) => `/axes/${DRAFT_ID}?dc=${encodeURIComponent(dcId)}&s=${stage}`;
/** 網址上的關卡 → 草稿的一列 (看不懂的網址 = null) */
export function draftRow(dcId: string | undefined, stage: string | undefined): AxisRow | null {
  if (!dcId || !/^[\w-]{1,60}$/.test(dcId) || !/^\d{1,2}$/.test(stage ?? "")) return null;
  const doc = emptyDoc(dcId, Number(stage));
  return {
    id: DRAFT_ID, title: "", dcId, stage: doc.stage, doc, visibility: "private", shares: [], note: "", videoUrl: null, forkedFrom: null,
    score: null, engine: null, stats: null, odds: NO_STORED_ODDS, createdAt: "", updatedAt: "", mine: true, author: null,
  };
}

/** 新增一份 (只有自己看得到) → 回 id; forkedFrom = 從哪一份複製的 (別人的軸 id / 影片軸 `v:<id>`) */
export async function createAxis(sb: Db, doc: AxisDoc, opts: { title?: string; forkedFrom?: string | null; videoUrl?: string | null; note?: string } = {}): Promise<string> {
  const { data, error } = await sb.from("axes").insert({
    title: (opts.title ?? "").slice(0, 60), dc_id: doc.dcId, stage: doc.stage, doc: doc as unknown as Json,
    forked_from: opts.forkedFrom ?? null, video_url: opts.videoUrl ?? null, note: (opts.note ?? "").slice(0, 2000),
  }).select("id").single();
  if (error || !data) throw new Error(error?.message ?? "建立失敗");
  return data.id;
}

/** 存到我的軸 (排軸頁 / 首頁清單同一支): 別人的軸 / 影片軸 → 自己的一份, 只有自己看得到 */
export const copyAxis = (sb: Db, from: Pick<AxisRow, "id" | "title" | "doc" | "videoUrl">, stageLabel: string): Promise<string> =>
  createAxis(sb, from.doc, { title: from.id.startsWith("v:") ? from.title : `${from.title || stageLabel}（複製）`, forkedFrom: from.id, videoUrl: from.videoUrl });

/** 這支影片我已經存過的那一份 (最後改的; 沒有 = null) —— 再存一次之前先問 (2026-12-23: 5 支影片各存了兩份)
 *  user_id 要帶: RLS 也會回道館成員分享的, 那不是我的 */
export async function myCopyOf(sb: Db, forkedFrom: string): Promise<string | null> {
  const me = (await sb.auth.getSession()).data.session?.user.id;
  if (!me) return null;
  const { data } = await sb.from("axes").select("id").eq("user_id", me).eq("forked_from", forkedFrom).order("updated_at", { ascending: false }).limit(1);
  return data?.[0]?.id ?? null;
}

/** 這份軸最後一次存檔的時間 */
export async function axisUpdatedAt(sb: Db, id: string): Promise<string> {
  const { data } = await sb.from("axes").select("updated_at").eq("id", id).maybeSingle();
  return data?.updated_at ?? "";
}

/** 存的時候那一份已經不在了 (別的分頁 / 別台刪掉的) */
export const AXIS_GONE = "此排軸已刪除，可從「最近刪除」還原";
export const isAxisGone = (e: unknown): boolean => (e as Error | null)?.message === AXIS_GONE;

/** 改自己的軸 (只送改到的欄位; 那一份不在了 = 丟 AXIS_GONE —— 更新到 0 列資料庫不報錯, 不看的話會當成存好了, 12/23 L75) → 回存完的存檔時間 (補分數時帶著, saveAxisStats) */
export async function updateAxis(sb: Db, id: string, patch: Partial<{ title: string; doc: AxisDoc; visibility: AxisVisibility; note: string; videoUrl: string | null; score: number | null; engine: string | null; stats: AxisStats | null }>): Promise<string> {
  const row: Database["public"]["Tables"]["axes"]["Update"] = {};
  if (patch.title !== undefined) row.title = patch.title.slice(0, 60);
  if (patch.doc !== undefined) { row.doc = patch.doc as unknown as Json; row.dc_id = patch.doc.dcId; row.stage = patch.doc.stage; }
  if (patch.visibility !== undefined) row.visibility = patch.visibility;
  if (patch.note !== undefined) row.note = patch.note.slice(0, 2000);
  if (patch.videoUrl !== undefined) row.video_url = patch.videoUrl;
  if (patch.score !== undefined) row.score = patch.score == null ? null : Math.round(patch.score);
  if (patch.engine !== undefined) row.engine = patch.engine;
  if (patch.stats !== undefined) row.stats = patch.stats as unknown as Json;
  const send = () => sb.from("axes").update(row).eq("id", id).select("updated_at");
  let { data, error } = await send();
  // 0094 還沒套 (stats 這一欄不存在): 不帶 stats 再送一次 —— 傷害明細只是清單用的, 存檔本身不能因為它失敗
  if (error && row.stats !== undefined && /stats/.test(error.message) && /column|schema cache/i.test(error.message)) {
    delete row.stats;
    ({ data, error } = Object.keys(row).length ? await send() : { data: null, error: null });
  }
  if (error) throw new Error(error.message);
  if (data && !data.length) throw new Error(AXIS_GONE);
  return data?.[0]?.updated_at ?? "";
}

/** 補傷害明細 (打開自己的軸 / 清單展開時現算): 只寫 stats / score / engine —— 0094 的 trigger 讓 updated_at 不動 (清單的「最新」不被洗掉)
 *  ifUpdatedAt = 算的是哪一次存的內容: 那之後內容又存過就不寫 (舊分數不可以配到新內容)
 *  0094 還沒套 = 什麼都不寫 (不退回只寫分數: 舊的 trigger 會把 updated_at 改成現在); 失敗不丟例外, 這只是快取 */
export async function saveAxisStats(sb: Db, id: string, v: { stats: AxisStats | null; score: number | null; engine: string | null }, ifUpdatedAt?: string): Promise<boolean> {
  let q = sb
    .from("axes")
    .update({ stats: v.stats as unknown as Json, score: v.score == null ? null : Math.round(v.score), engine: v.engine })
    .eq("id", id);
  if (ifUpdatedAt) q = q.eq("updated_at", ifUpdatedAt);
  const { data, error } = await q.select("id");
  return !error && !!data?.length;
}

/** 機率算完一段就存 (stats.odds; 只動 stats = updated_at 不動, 0094)
 *  傷害明細是同一欄, 整欄重寫的時候不可以拿舊的蓋掉別人剛存的: 內容 (updated_at) / 引擎 / 明細 (全部的合計與「分」) 都還是讀到的那一份才寫 */
export async function saveAxisOdds(sb: Db, row: Pick<AxisRow, "id" | "stats" | "engine" | "updatedAt">, odds: StoredOdds): Promise<boolean> {
  if (!row.stats || !row.engine) return false;
  const { data, error } = await sb
    .from("axes")
    .update({ stats: { ...row.stats, odds } as unknown as Json })
    .eq("id", row.id)
    .eq("updated_at", row.updatedAt)
    .eq("engine", row.engine)
    .eq("stats->all", JSON.stringify(row.stats.all))
    .filter("stats->>pts", row.stats.pts == null ? "is" : "eq", row.stats.pts ?? null)
    .select("id");
  return !error && !!data?.length;
}

/** 分享到哪幾館 = 整份換掉: 先 upsert 這幾館, **成功了才**刪掉不在清單裡的
 *  (反過來或平行送的話, upsert 失敗時 delete 照樣成功 = 原本的分享被刪光 —— 0090 必要拍組那條教訓) */
export async function setAxisShares(sb: Db, id: string, shares: AxisShare[]) {
  const rows = shares.map((s) => ({ axis_id: id, gym_id: s.gymId, advisors: s.advisors }));
  if (rows.length) {
    const { error } = await sb.from("axis_shares").upsert(rows, { onConflict: "axis_id,gym_id" });
    if (error) throw new Error(error.message);
  }
  let del = sb.from("axis_shares").delete().eq("axis_id", id);
  if (rows.length) del = del.not("gym_id", "in", `(${rows.map((r) => r.gym_id).join(",")})`);
  const { error } = await del;
  if (error) throw new Error(error.message);
}

export async function deleteAxis(sb: Db, id: string) {
  await deleteAxes(sb, [id]);
}
/** 刪掉自己的好幾份 (一次刪; 資料庫的 trigger 搬進「最近刪除」30 天, 0096) */
export async function deleteAxes(sb: Db, ids: string[]) {
  if (!ids.length) return;
  const { error } = await sb.from("axes").delete().in("id", ids);
  if (error) throw new Error(error.message);
}

export type TrashRow = { id: string; title: string; dcId: string; stage: number; doc: AxisDoc; daysLeft: number };
export const TRASH_DAYS = 30;
/** 剩幾天 (剛刪 = 30, 最後一天 = 1) */
export const trashDaysLeft = (deletedAt: string, now: number) => Math.min(TRASH_DAYS, Math.max(1, Math.ceil(TRASH_DAYS - (now - Date.parse(deletedAt)) / 86_400_000)));
/** 我的最近刪除 (新的在前); 0096 還沒套 = null (不畫入口) */
export async function listTrash(sb: Db, now: number): Promise<TrashRow[] | null> {
  const { data, error } = await sb.rpc("my_axis_trash");
  if (error || !data) return null;
  return data.flatMap((r) => {
    const doc = normalizeDoc(r.doc);
    return doc ? [{ id: r.id, title: r.title ?? "", dcId: r.dc_id, stage: r.stage, doc, daysLeft: trashDaysLeft(r.deleted_at, now) }] : [];
  });
}
/** 還原; 回真的還原了哪幾份 (過期 / 別台裝置已經還原的不算) */
export async function restoreAxes(sb: Db, ids: string[]): Promise<string[]> {
  const done = await Promise.all(ids.map((id) => sb.rpc("restore_axis", { p_id: id }).then(({ data }) => (data ? id : null))));
  return done.filter((x): x is string => !!x);
}
