import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { calcErrorText } from "@/lib/axis/calc-error";
import { AxisEditor } from "@/components/axis/editor/axis-editor";
import { defaultTitle, parseGvgId, shownTitle, stageText, withExtraDcs } from "@/components/axis/home/stage-text";
import { PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { engine, runDoc } from "@/lib/axis/engine";
import type { EnginePair, EngineResult, EngineStages, VideoAxis } from "@/lib/axis/engine-types";
import { DRAFT_ID, draftPath, draftRow, getAxis, videoRow } from "@/lib/axis/rows";
import { getMyMemberships } from "@/lib/gym/active-gym";
import { getMyFace } from "@/lib/gym/me";
import { docFromVideo, modeOf, withVideoTimes } from "@/lib/axis/doc";
import { homesFromVideo, needsHomes } from "@/lib/axis/foe-order";
import { gymPassives } from "@/lib/game/stages";
import { decodeImport, importPath } from "@/lib/axis/import-link";
import videoOdds from "@/data/video-axis-odds.json";
import { readOdds } from "@/lib/axis/odds";
import { NOINDEX } from "@/lib/site";
import { createClient, getSessionUser } from "@/lib/supabase/server";

import { heroOf } from "./hero";

export const metadata: Metadata = { title: "排軸", ...NOINDEX };
export const dynamic = "force-dynamic";

/**
 * 一份軸的排軸頁 (2026-12-10, 規格 C:\code\team\axis-tool\SPEC.md) —— gym
 *   新增 = /axes/new?dc=&s= (AI 排好的 = ?import=), 按儲存才建檔;
 *   不分是誰的 (自己 / 別人分享的 / 影片軸 /axes/v-<id>): 打開就能改, 按儲存 / 存到我的軸才寫; 訪客 (有連結的) 只能看
 *   ⚠ /axes 在 middleware 的 PUBLIC_ROUTES (有連結就能看要免登入) —— 這一頁自己擋: 讀不到就導去登入 / 顯示找不到
 *   第一次的計算在 server 端算好 (沒登入的人也看得到結果; 引擎的 /api/axis 要登入, 改了出招才由 client 重算)
 */
export default async function AxisPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ dc?: string; s?: string; import?: string }> }) {
  const [{ id }, { dc, s, import: imp }] = await Promise.all([params, searchParams]);
  const user = await getSessionUser();
  const sb = await createClient();
  // 新增軸: 按儲存才建檔 (axis-editor.tsx); ?import= = AI 排好的一份, 打開就是還沒存的
  const start = id === DRAFT_ID ? await decodeImport(imp) : null;
  if (id === DRAFT_ID && !user) redirect(`/login?redirect=${encodeURIComponent(start ? importPath(imp!) : dc && s ? draftPath(dc, Number(s) || 0) : "/axes")}`);
  const draft = id === DRAFT_ID ? (start ? draftRow(start.dcId, String(start.stage)) : draftRow(dc, s)) : null;
  if (id === DRAFT_ID && !draft) redirect("/axes?new=1");
  const libraryId = /^v-(.+)$/.exec(decodeURIComponent(id))?.[1] ?? null;
  // 引擎沒回應 = 丟給 error.tsx (可以重試); 不可以當成「找不到此排軸」 (12/23 L70)
  const libraryAxis = libraryId && user ? await engine().then((e) => e.video(libraryId)) : null;
  const found = draft ? draft : libraryId ? (libraryAxis ? videoRow(libraryAxis) : null) : await getAxis(sb, id, user?.id ?? null);
  if (!found) {
    if (!user) redirect(`/login?view=1&redirect=/axes/${encodeURIComponent(id)}`);
    return (
      <main className="flex-1">
        <PageShell width="prose">
          <div className="rounded-xl border border-dashed bg-card/50 p-10 text-center">
            <p className="text-sm text-muted-foreground">找不到此排軸，或沒有檢視權限。</p>
            <Button asChild className="mt-4">
              <Link href="/axes">回排軸工具</Link>
            </Button>
          </div>
        </PageShell>
      </main>
    );
  }

  // 12/12 以前從影片軸複製的: 影片上每一招的秒數 / 影片分數沒有跟著存 —— 從引擎的影片軸補回來 (只給畫面, 存檔時才會一起寫進去)
  const forkOf = found.forkedFrom?.startsWith("v:") ? found.forkedFrom.slice(2) : null;
  const videoId = found.doc.script.some((c) => c.vt != null) ? null : forkOf;
  //   第一次的計算也要用補過秒數的那一份 —— 每一招都有秒數時敵方照順序插 (enemyForRun 的 after), 不然 server 算的跟之後 client 重算的不一樣
  //   引擎沒回應也是丟給 error.tsx: 沒補秒數就算的話分數會不一樣, 而自己的軸會直接存成那個錯的分數
  const video: VideoAxis | null = videoId ? await engine().then((e) => e.video(videoId)) : null;
  const timed = video ? { ...found, doc: withVideoTimes(found.doc, video) } : found;
  // 12/30 以前存的: 對手原本的位置沒有跟著存 —— 從影片軸補回來 (「照影片」要回到哪裡; 不影響分數, 引擎沒回應就照舊)
  const origin = forkOf && needsHomes(timed.doc) ? (video ?? (await engine().then((e) => e.video(forkOf)).catch(() => null))) : null;
  const originDoc = origin && docFromVideo(origin);
  const row = originDoc ? { ...timed, doc: homesFromVideo(timed.doc, originDoc) } : timed;
  const [initial, stages, gyms, me] = await Promise.all([
    runDoc(start ?? row.doc).catch((e: unknown) => ({ error: calcErrorText(502, String((e as Error)?.message ?? e)) })),
    engine().then((e) => e.stages()).catch(() => null as EngineStages | null),
    user ? getMyMemberships(user.id).then((m) => m.all.map((g) => ({ id: g.gymId, name: g.gymName }))) : Promise.resolve([]),
    user ? getMyFace(user.id) : Promise.resolve(null),
  ]);
  // 關卡清單已經拿掉的舊一期 (每週傷害挑戰): 影片軸那份檔自己帶著那一期的對手 (首頁同一份), 沒有它最上面那張卡就沒有對手
  const known = !!stages?.dcs.some((d) => d.id === row.dcId) || !!parseGvgId(row.dcId) || modeOf(row.dcId) === "custom";
  const extra = known ? [] : ((await engine().then((e) => e.videoIndex()).catch(() => null))?.dcs ?? []).filter((d) => d?.id === row.dcId);
  const sf = withExtraDcs(stages, extra);
  const hero = await heroOf(row.dcId, row.stage, sf);
  const st = stageText(row.dcId, row.stage, sf, hero.names);

  return (
    <main className="flex-1">
      {/* 下面不留白: 排軸那一塊剛好收到視窗底 (axis-editor.tsx) */}
      <PageShell width="wide" className="pb-0 sm:pb-0">
        <AxisEditor
          row={{ ...row, title: shownTitle(row.title, st) }}
          stageLabel={defaultTitle(st)}
          hero={hero.data}
          odds={libraryId ? readOdds((videoOdds as Record<string, unknown>)[libraryId]) : row.odds.odds}
          passives={gymPassives(row.dcId)}
          initial={"error" in initial ? { pairs: [] as EnginePair[], result: null as EngineResult | null, error: initial.error } : initial}
          gyms={gyms}
          loggedIn={!!user}
          email={user ? (user.email ?? "") : null}
          me={me}
          start={start}
          userId={user?.id ?? null}
          // 新的軸一關一格; AI 給的那一份自己一格 (不蓋掉同一關排到一半的)
          unsavedKey={draft ? (start ? `new:import:${imp!.slice(-32)}` : `new:${draft.dcId}:${draft.stage}`) : null}
        />
      </PageShell>
    </main>
  );
}
