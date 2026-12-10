import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AxisEditor } from "@/components/axis/editor/axis-editor";
import { defaultTitle, stageText } from "@/components/axis/home/stage-text";
import { PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { engine, runDoc } from "@/lib/axis/engine";
import type { EnginePair, EngineResult, EngineStages } from "@/lib/axis/engine-types";
import { getAxis } from "@/lib/axis/rows";
import { getMyMemberships } from "@/lib/gym/active-gym";
import { NOINDEX } from "@/lib/site";
import { createClient, getSessionUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "排軸", ...NOINDEX };
export const dynamic = "force-dynamic";

/**
 * 一份軸的排軸頁 (2026-12-10, 規格 C:\code\team\axis-tool\SPEC.md) —— gym
 *   自己的 = 編輯 (自動存檔); 別人分享的 / 有連結的 = 唯讀 + 「複製一份」
 *   ⚠ /axes 在 middleware 的 PUBLIC_ROUTES (有連結就能看要免登入) —— 這一頁自己擋: 讀不到就導去登入 / 顯示找不到
 *   第一次的計算在 server 端算好 (沒登入的人也看得到結果; 引擎的 /api/axis 要登入, 改了出招才由 client 重算)
 */
export default async function AxisPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  const sb = await createClient();
  const row = await getAxis(sb, id, user?.id ?? null);
  if (!row) {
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

  const [initial, stages, gyms] = await Promise.all([
    runDoc(row.doc).catch((e: unknown) => ({ error: String((e as Error)?.message ?? e) })),
    engine().then((e) => e.stages()).catch(() => null as EngineStages | null),
    user ? getMyMemberships(user.id).then((m) => m.all.map((g) => ({ id: g.gymId, name: g.gymName }))) : Promise.resolve([]),
  ]);
  const st = stageText(row.dcId, row.stage, stages);

  return (
    <main className="flex-1">
      <PageShell width="wide">
        <AxisEditor
          row={row}
          stageLabel={defaultTitle(st)}
          weakId={st.weakId}
          initial={"error" in initial ? { pairs: [] as EnginePair[], result: null as EngineResult | null, error: initial.error } : initial}
          gyms={gyms}
          loggedIn={!!user}
        />
      </PageShell>
    </main>
  );
}
