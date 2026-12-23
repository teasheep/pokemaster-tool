"use client";

import { useState } from "react";
import Link from "next/link";

import { CompareView, type CompareState } from "@/app/gyms/[id]/members/compare-view";
import { BattlePlan } from "@/app/gyms/[id]/battles/[battleId]/battle-plan";
import { ResourcesClient } from "@/app/resources/resources-client";
import { PageHeading, PageShell } from "@/components/page-shell";
import { PairEditPanel } from "@/components/pair-edit-panel";
import { defaultEntry } from "@/lib/collection-entry";
import { useGymGear, useMyGear } from "@/lib/pairs/use-gear";
import type { ClientPairRecord } from "@/lib/pairs/types";
import type { SyncPairType } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

export type PreviewTab = "bag" | "compare" | "plan" | "panel";
const TABS: { key: PreviewTab; label: string }[] = [
  { key: "bag", label: "我的背包" },
  { key: "compare", label: "比較" },
  { key: "plan", label: "排刀選人" },
  { key: "panel", label: "拍組側板" },
];
const HERE = "/pairs/gear-preview";
const NAMES = ["小智", "小霞", "小剛", "小光", "小建", "小遙", "小勝", "艾莉絲", "天桐", "丹帝", "赤紅", "青綠", "阿金", "小銀", "阿響", "克麗絲", "露莎米奈", "莉佳", "奇樹", "妮莫"];
const MEMBERS = NAMES.map((n, i) => ({ id: `${String(i + 1).padStart(8, "0")}-0000-4000-8000-000000000000`, displayName: n, lineName: null, avatarUrl: null, badgeText: null, role: "member", bound: true }));

/** 固定的假亂數 (同一格每次都一樣) */
const roll = (a: number, b: number, n: number) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return Math.floor((x - Math.floor(x)) * n);
};
const gradeAt = (mi: number, pi: number) => (roll(mi + 1, pi + 1, 10) < 6 ? 1 + roll(mi + 3, pi + 5, 10) : 0);
type SetRow = { id: string; name: string; move_pct: number; sync_pct: number; atk: number; spa: number };
const KINDS: Omit<SetRow, "id">[] = [
  { name: "物攻主力", move_pct: 9, sync_pct: 36, atk: 100, spa: 0 },
  { name: "特攻主力", move_pct: 21, sync_pct: 24, atk: 0, spa: 100 },
  { name: "", move_pct: 0, sync_pct: 45, atk: 60, spa: 60 },
  { name: "輔助", move_pct: 0, sync_pct: 0, atk: 40, spa: 0 },
  { name: "拍招", move_pct: 5, sync_pct: 40, atk: 100, spa: 100 },
];

let pairs: ClientPairRecord[] = [];
const db = { sets: [] as SetRow[], on: new Map<string, string>() };
function seed(catalog: ClientPairRecord[]) {
  if (pairs.length) return;
  pairs = catalog;
  db.sets = KINDS.slice(0, 4).map((k, i) => ({ id: `set-${i}`, ...k }));
  const mine = pairs.filter((_, pi) => gradeAt(0, pi) > 0);
  mine.slice(0, 14).forEach((p, i) => db.on.set(p.pairId, `set-${i < 9 ? 0 : i < 12 ? 1 : 2}`));
}

/** 這一頁的 /rest/v1/ 一律在這裡回答, 一個請求都不會送到資料庫; 離開這一頁就完全不插手 */
function answer(url: URL, method: string, body: unknown): unknown {
  const table = url.pathname.split("/rest/v1/")[1];
  const q = url.searchParams;
  if (Number(q.get("offset") ?? 0) > 0) return [];
  const eq = (k: string) => q.get(k)?.replace(/^eq\./, "");
  const list = (k: string) => q.get(k)?.replace(/^in\.\(|\)$/g, "").split(",").map((s) => s.replace(/"/g, "")) ?? [];
  if (table === "user_gear_sets") {
    if (method === "GET") return db.sets;
    if (method === "DELETE") {
      db.sets = db.sets.filter((s) => s.id !== eq("id"));
      for (const [p, s] of db.on) if (s === eq("id")) db.on.delete(p);
    } else {
      const row = body as SetRow;
      db.sets = db.sets.some((s) => s.id === row.id) ? db.sets.map((s) => (s.id === row.id ? row : s)) : [...db.sets, row];
    }
    return [];
  }
  if (table === "user_gear_pairs") {
    if (method === "GET") return [...db.on].map(([pair_id, set_id]) => ({ pair_id, set_id }));
    if (method === "DELETE") for (const p of q.get("pair_id")?.startsWith("in.") ? list("pair_id") : [eq("pair_id")!]) db.on.delete(p);
    else for (const r of [body].flat() as { pair_id: string; set_id: string }[]) db.on.set(r.pair_id, r.set_id);
    return [];
  }
  if (table === "user_collection") return pairs.filter((_, pi) => gradeAt(0, pi) > 0).map((p) => ({ pair_id: p.pairId }));
  if (table === "member_pairs") {
    const ids = list("member_id");
    return MEMBERS.flatMap((m, mi) => (ids.includes(m.id) ? pairs.flatMap((p, pi) => {
      const grade = gradeAt(mi, pi);
      return grade ? [{ member_id: m.id, pair_id: p.pairId, grade, super_awakening: Math.max(0, grade - 5), level: 200, promotion: p.hasSixEx ? 6 : 5, sync_grid: Math.min(5, grade), ex_role_unlocked: false }] : [];
    }) : []));
  }
  if (table === "rpc/gym_pair_gear") {
    // 每個人都有填 (同一個人的攻擊手用同一套)
    return MEMBERS.flatMap((m, mi) => pairs.flatMap((p, pi) => (gradeAt(mi, pi) ? [{ member_id: m.id, pair_id: p.pairId, ...KINDS[roll(mi + 2, pi % 3, KINDS.length)]! }] : []))).slice(0, 999);
  }
  return [];
}
if (typeof window !== "undefined") {
  const real = window.fetch;
  if (!(real as { gearPreview?: boolean }).gearPreview) {
    const fake: typeof fetch & { gearPreview?: boolean } = async (input, init) => {
      const href = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (!window.location.pathname.startsWith(HERE) || !href.includes("/rest/v1/")) return real(input, init);
      const method = init?.method ?? "GET";
      return new Response(JSON.stringify(answer(new URL(href), method, init?.body ? JSON.parse(String(init.body)) : null)), { status: 200, headers: { "content-type": "application/json" } });
    };
    fake.gearPreview = true;
    window.fetch = fake;
  }
}

export function GearPreview({ tab, catalog }: { tab: PreviewTab; catalog: ClientPairRecord[] }) {
  seed(catalog);
  return (
    <main className="flex-1">
      <PageShell width={tab === "bag" || tab === "panel" ? "prose" : "wide"}>
        <nav className="mb-4 flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <Link key={t.key} href={`${HERE}?tab=${t.key}`} className={cn("rounded-full border px-3 py-1.5 text-sm", tab === t.key && "bg-foreground text-background")}>{t.label}</Link>
          ))}
        </nav>
        {tab === "bag" && <><PageHeading title="我的背包" /><ResourcesClient gymId="preview" memberId={MEMBERS[0]!.id} /></>}
        {tab === "compare" && <Compare catalog={catalog} />}
        {tab === "plan" && <Plan catalog={catalog} />}
        {tab === "panel" && <Panel catalog={catalog} />}
      </PageShell>
    </main>
  );
}

const noop = () => {};
function Compare({ catalog }: { catalog: ClientPairRecord[] }) {
  const [state, setState] = useState<CompareState>(() => ({
    members: MEMBERS.map((m) => m.id), types: [catalog[0]!.type as SyncPairType], scope: "all", show: [], pairs: catalog.slice(1, 6).map((p) => p.pairId), sort: [], cards: false, res: [],
  }));
  return <CompareView members={MEMBERS} defaultMemberIds={[]} state={state} setState={setState} catalog={catalog} gymPairIds={catalog.slice(0, 40).map((p) => p.pairId)} gymId="preview" catalogIsFull onNeedFullCatalog={noop} ownedByAny={new Set(catalog.map((p) => p.pairId))} />;
}

function Plan({ catalog }: { catalog: ClientPairRecord[] }) {
  const types = [...new Set(catalog.map((p) => p.type as SyncPairType))].slice(0, 8);
  const stages = types.map((weak_type, i) => ({ id: `stage-${i}`, weak_type }));
  const first = catalog.filter((p) => p.type === types[0]).slice(0, 2);
  return (
    <BattlePlan
      open onOpenChange={noop} gymId="preview" battleId="preview" battleName="預覽" canEdit stages={stages} members={MEMBERS}
      memberGrades={Object.fromEntries(MEMBERS.map((m, mi) => [m.id, Object.fromEntries(catalog.flatMap((p, pi) => (gradeAt(mi, pi) ? [[p.pairId, gradeAt(mi, pi)]] : [])))]))}
      catalog={catalog} fullCatalogUrl="/api/catalog" gymPairsList={catalog.map((p) => ({ pairId: p.pairId, type: p.type as SyncPairType }))}
      requiredPairs={first.map((p, i) => ({ id: `r${i}`, gym_id: "preview", battle_id: "preview", stage_id: "stage-0", pair_id: p.pairId, min_grade: 5, sort_order: i, created_at: "" }))}
      initialFields={[{ id: "f1", label: "物攻", wide: false, sort_order: 0 }, { id: "f2", label: "特攻", wide: false, sort_order: 1 }]}
      initialSlots={[]} initialNote="" initialDrafts={[]} initialDraftId={null} memberIdByUser={{}} myUserId="preview" isAdmin
    />
  );
}

function Panel({ catalog }: { catalog: ClientPairRecord[] }) {
  const mine = useMyGear(true);
  const gym = useGymGear("preview", true);
  const pi = catalog.findIndex((_, i) => gradeAt(0, i) > 0 && gradeAt(4, i) > 0);
  const pair = catalog[pi]!;
  const [entry, setEntry] = useState(() => ({ ...defaultEntry(pair), owned: true, potential: 5, level: 200, promotion: pair.hasSixEx ? 6 : 5 }));
  return (
    <div className="grid gap-6 sm:grid-cols-2">
      <section className="rounded-xl border bg-card p-3"><h2 className="mb-2 text-sm font-semibold">自己的</h2><PairEditPanel pair={pair} entry={entry} onChange={setEntry} gear={{ mine }} /></section>
      <section className="rounded-xl border bg-card p-3"><h2 className="mb-2 text-sm font-semibold">別人的</h2><PairEditPanel pair={pair} entry={entry} onChange={noop} editable={false} gear={{ view: gym.of(MEMBERS[4]!.id, pair.pairId) }} /></section>
    </div>
  );
}
