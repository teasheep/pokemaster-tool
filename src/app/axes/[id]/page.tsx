import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { errText } from "@/lib/error-text";
import { AxisEditor } from "@/components/axis/editor/axis-editor";
import { defaultTitle, parseGvgId, stageText, withExtraDcs } from "@/components/axis/home/stage-text";
import { PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { engine, runDoc } from "@/lib/axis/engine";
import type { EnginePair, EngineResult, EngineStages, VideoAxis } from "@/lib/axis/engine-types";
import { DRAFT_ID, draftPath, draftRow, getAxis, videoRow } from "@/lib/axis/rows";
import { getMyMemberships } from "@/lib/gym/active-gym";
import { getMyFace } from "@/lib/gym/me";
import { modeOf, withVideoTimes } from "@/lib/axis/doc";
import { NOINDEX } from "@/lib/site";
import { createClient, getSessionUser } from "@/lib/supabase/server";

import { heroOf } from "./hero";

export const metadata: Metadata = { title: "排軸", ...NOINDEX };
export const dynamic = "force-dynamic";

/**
 * 一份軸的排軸頁 (2026-12-10, 規格 C:\code\team\axis-tool\SPEC.md) —— gym
 *   新增 = /axes/new?dc=&s= 的草稿;
 *   自己的 = 編輯 (自動存檔); 別人分享的 / 有連結的 / 影片軸 (/axes/v-<id>, 要登入) = 打開就能改但不會存 (試排) + 「存到我的軸」; 訪客只能看
 *   ⚠ /axes 在 middleware 的 PUBLIC_ROUTES (有連結就能看要免登入) —— 這一頁自己擋: 讀不到就導去登入 / 顯示找不到
 *   第一次的計算在 server 端算好 (沒登入的人也看得到結果; 引擎的 /api/axis 要登入, 改了出招才由 client 重算)
 */
export default async function AxisPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string | string[]; dc?: string; s?: string }> }) {
  const [{ id }, { edit, dc, s }] = await Promise.all([params, searchParams]);
  const user = await getSessionUser();
  const sb = await createClient();
  // 新增軸 = 草稿 (排了第一招才建檔, axis-editor.tsx 存檔那一段)
  if (id === DRAFT_ID && !user) redirect(`/login?redirect=${encodeURIComponent(dc && s ? draftPath(dc, Number(s) || 0) : "/axes")}`);
  const draft = id === DRAFT_ID ? draftRow(dc, s) : null;
  if (id === DRAFT_ID && !draft) redirect("/axes?new=1");
  const libraryId = /^v-(.+)$/.exec(decodeURIComponent(id))?.[1] ?? null;
  const library = libraryId && user ? await engine().then((e) => e.videos()).catch(() => null) : null;
  const libraryAxis = library?.axes.find((a) => a.id === libraryId);
  const found = draft ? draft : libraryId ? (libraryAxis ? videoRow(libraryAxis) : null) : await getAxis(sb, id, user?.id ?? null);
  if (!found) {
    if (!user) redirect(`/login?redirect=/axes/${encodeURIComponent(id)}`);
    return (
      <main className="flex-1">
        <PageShell width="prose">
          <div className="rounded-xl border border-dashed bg-card/50 p-10 text-center">
            <p className="text-sm text-muted-foreground">找不到此排軸，或您沒有檢視權限。</p>
            <Button asChild className="mt-4">
              <Link href="/axes">回排軸工具</Link>
            </Button>
          </div>
        </PageShell>
      </main>
    );
  }

  // 12/12 以前從影片軸複製的: 影片上每一招的秒數 / 影片分數沒有跟著存 —— 從引擎的影片軸補回來 (只給畫面, 存檔時才會一起寫進去)
  const videoId = found.forkedFrom?.startsWith("v:") && !found.doc.script.some((c) => c.vt != null) ? found.forkedFrom.slice(2) : null;
  //   第一次的計算也要用補過秒數的那一份 —— 每一招都有秒數時敵方照順序插 (enemyForRun 的 after), 不然 server 算的跟之後 client 重算的不一樣
  const vids = videoId ? await engine().then((e) => e.videos()).catch(() => null) : library;
  const video: VideoAxis | null = vids?.axes.find((a) => a.id === videoId) ?? null;
  const row = video ? { ...found, doc: withVideoTimes(found.doc, video) } : found;
  const [initial, stages, gyms, me] = await Promise.all([
    runDoc(row.doc).catch((e: unknown) => ({ error: errText(e) ?? "讀取失敗" })),
    engine().then((e) => e.stages()).catch(() => null as EngineStages | null),
    user ? getMyMemberships(user.id).then((m) => m.all.map((g) => ({ id: g.gymId, name: g.gymName }))) : Promise.resolve([]),
    user ? getMyFace(user.id) : Promise.resolve(null),
  ]);
  // 關卡清單已經拿掉的舊一期 (每週傷害挑戰): 影片軸那份檔自己帶著那一期的對手 (首頁同一份), 沒有它最上面那張卡就沒有對手
  const known = !!stages?.dcs.some((d) => d.id === row.dcId) || !!parseGvgId(row.dcId) || modeOf(row.dcId) === "custom";
  const extra = known ? [] : ((vids ?? (await engine().then((e) => e.videos()).catch(() => null)))?.dcs ?? []).filter((d) => d?.id === row.dcId);
  const sf = withExtraDcs(stages, extra);
  const hero = await heroOf(row.dcId, row.stage, sf);
  const st = stageText(row.dcId, row.stage, sf, hero.names);

  return (
    <main className="flex-1">
      {/* 下面不留白: 排軸那一塊剛好收到視窗底 (axis-editor.tsx) */}
      <PageShell width="wide" className="pb-0 sm:pb-0">
        <AxisEditor
          row={row}
          stageLabel={defaultTitle(st)}
          hero={hero.data}
          initial={"error" in initial ? { pairs: [] as EnginePair[], result: null as EngineResult | null, error: initial.error } : initial}
          gyms={gyms}
          loggedIn={!!user}
          email={user ? (user.email ?? "") : null}
          me={me}
          startEditing={edit === "1"}
        />
      </PageShell>
    </main>
  );
}
