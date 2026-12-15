import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AxisEditor } from "@/components/axis/editor/axis-editor";
import { defaultTitle, parseGvgId, periodsOf, shortDate, stageText, type PickMode, type TrainerNames } from "@/components/axis/home/stage-text";
import type { StageHeroData } from "@/components/axis/editor/stage-hero";
import { PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { engine, runDoc } from "@/lib/axis/engine";
import type { EnginePair, EngineResult, EngineStages, VideoAxis } from "@/lib/axis/engine-types";
import { getAxis } from "@/lib/axis/rows";
import { getMyMemberships } from "@/lib/gym/active-gym";
import { modeOf, withVideoTimes } from "@/lib/axis/doc";
import { loadPairsForClient } from "@/lib/pairs/loader";
import { NOINDEX } from "@/lib/site";
import { createClient, getSessionUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "排軸", ...NOINDEX };
export const dynamic = "force-dynamic";

/**
 * 一份軸的排軸頁 (2026-12-10, 規格 C:\code\team\axis-tool\SPEC.md) —— gym
 *   自己的 = 編輯 (自動存檔); 別人分享的 / 有連結的 = 唯讀 + 「存到我的軸」
 *   ⚠ /axes 在 middleware 的 PUBLIC_ROUTES (有連結就能看要免登入) —— 這一頁自己擋: 讀不到就導去登入 / 顯示找不到
 *   第一次的計算在 server 端算好 (沒登入的人也看得到結果; 引擎的 /api/axis 要登入, 改了出招才由 client 重算)
 */
export default async function AxisPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  const sb = await createClient();
  const found = await getAxis(sb, id, user?.id ?? null);
  if (!found) {
    if (!user) redirect(`/login?redirect=/axes/${encodeURIComponent(id)}`);
    return (
      <main className="flex-1">
        <PageShell width="prose">
          <div className="rounded-xl border border-dashed bg-card/50 p-10 text-center">
            <p className="text-sm text-muted-foreground">找不到這份軸, 或是它沒有分享給你。</p>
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
  const video = videoId ? await engine().then((e) => e.videos()).then((v) => v.axes.find((a) => a.id === videoId) ?? null).catch(() => null as VideoAxis | null) : null;
  const row = video ? { ...found, doc: withVideoTimes(found.doc, video) } : found;
  const [initial, stages, gyms] = await Promise.all([
    runDoc(row.doc).catch((e: unknown) => ({ error: String((e as Error)?.message ?? e) })),
    engine().then((e) => e.stages()).catch(() => null as EngineStages | null),
    user ? getMyMemberships(user.id).then((m) => m.all.map((g) => ({ id: g.gymId, name: g.gymName }))) : Promise.resolve([]),
  ]);
  const hero = await heroOf(row.dcId, row.stage, stages);
  const st = stageText(row.dcId, row.stage, stages, hero.names);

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
        />
      </PageShell>
    </main>
  );
}

/** 最上面那張關卡卡片: 這一關 VS 誰 / 立繪 / 弱點 (跟首頁選關卡同一份資料; 訓練家名字從圖鑑查, 查不到的 NPC 不畫立繪) */
async function heroOf(dcId: string, stage: number, sf: EngineStages | null): Promise<{ data: StageHeroData; names: TrainerNames }> {
  const mode = modeOf(dcId);
  const st = stageText(dcId, stage, sf);
  const fallback = { data: { sub: st.modeLabel, boss: defaultTitle(st), weakId: st.weakId, art: null }, names: {} };
  if (!sf || mode === "custom") return fallback;
  const find = (names: TrainerNames) => {
    const periods = periodsOf(sf, mode as PickMode, names);
    if (mode === "gvg") {
      const g = parseGvgId(dcId);
      const p = g ? periods.find((x) => x.id === g.edition) : undefined;
      return { p, s: g ? p?.stages.find((x) => x.key === g.stage) : undefined };
    }
    const p = periods.find((x) => x.id === dcId);
    return { p, s: p?.stages.find((x) => x.key === stage) ?? p?.stages[0] };
  };
  const first = find({});
  if (!first.s) return fallback;
  const names: TrainerNames = {};
  // 頭目 + 每一隻對手的訓練家 (對手那一排寫「訓練家 & 寶可夢」, 12/14 使用者:「文字部分一律是拍組的完整名稱」)
  const actors = new Set([first.s.trainer, ...first.s.foeActors.map((a) => a.trainer)].filter((x): x is string => !!x));
  if (actors.size) {
    const votes = new Map<string, Map<string, number>>();
    for (const r of await loadPairsForClient().catch(() => [])) {
      if (!r.trainerId || !actors.has(r.trainerId) || !r.trainerNameZh) continue;
      const m = votes.get(r.trainerId) ?? new Map<string, number>();
      m.set(r.trainerNameZh, (m.get(r.trainerNameZh) ?? 0) + 1);
      votes.set(r.trainerId, m);
    }
    for (const [id, m] of votes) {
      const best = [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0];
      if (best) names[id] = best[0];
    }
  }
  const { p, s } = find(names);
  if (!p || !s) return fallback;
  const year = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Taipei" }).slice(0, 4);
  const sub =
    mode === "gvg" ? [`${st.period}道館戰`, `第 ${s.no} 關`, st.round].filter(Boolean).join(" · ")
    : mode === "dc" ? `傷害挑戰 · ${shortDate(p.start, year)}–${shortDate(p.end, year)}`
    : ["激鬥訓練", p.title !== "激鬥訓練" ? p.title : shortDate(p.start, year), p.stages.length > 1 ? `第 ${s.no} 關` : null].filter(Boolean).join(" · ");
  const boss = s.boss || s.foes[0] || "";
  return { data: { sub, boss: boss ? `VS ${boss}` : st.modeLabel, weakId: s.weakId, art: s.trainer && names[s.trainer] ? s.trainer : null, foes: s.foes,
    // 立繪只給圖鑑裡有的訓練家 (NPC 沒有圖, 不畫就不會多一個 404); 寶可夢的圖畫面上載不到就藏
    foeFaces: s.foeActors.map((a) => ({ trainer: a.trainer && names[a.trainer] ? a.trainer : null, monster: a.monster, trainerName: a.trainer ? names[a.trainer] ?? null : null })) }, names };
}
