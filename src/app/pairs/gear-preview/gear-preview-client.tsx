"use client";

import { useState } from "react";
import Link from "next/link";

import { CompareView, type CompareState } from "@/app/gyms/[id]/members/compare-view";
import { BattlePlan } from "@/app/gyms/[id]/battles/[battleId]/battle-plan";
import { parseResourceParams } from "@/app/resources/resource-tabs";
import { ResourcesClient } from "@/app/resources/resources-client";
import { PageHeading, PageShell } from "@/components/page-shell";
import { PairEditPanel } from "@/components/pair-edit-panel";
import { defaultEntry } from "@/lib/collection-entry";
import { useGymGear, useMyGear } from "@/lib/pairs/use-gear";
import type { ClientPairRecord } from "@/lib/pairs/types";
import type { SyncPairType } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

/** 真的詞條編號, 每 13 個挑一個 (資料檔不可以頂層 import) */
const SKILL_IDS = [30010203, 30010703, 30011104, 30011504, 30012002, 30012403, 30012804, 30013302, 30013702, 30014103, 30014601, 30015002, 30015405, 30020301, 30020704, 30021105, 30021602, 30022003, 30022404, 30022902, 30023303, 30023703, 30024201, 30024602, 30025003, 30025503, 30030303, 30030705, 30031203, 30031604, 30032005, 30032503, 30032904, 30033305, 30033803, 30034204, 30034605];

export type PreviewView = "res" | "empty" | "compare" | "plan" | "panel";
const TABS: { key: PreviewView; label: string }[] = [
  { key: "res", label: "我的資源" },
  { key: "empty", label: "我的資源（還沒有裝備）" },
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
type SetRow = { id: string; name: string; note?: string; move_pct: number; sync_pct: number; atk: number; spa: number; created_at: string };
const KINDS: Omit<SetRow, "id" | "created_at">[] = [
  { name: "物攻主力", note: "麻痺時", move_pct: 9, sync_pct: 36, atk: 100, spa: 0 },
  { name: "特攻主力", note: "無傷", move_pct: 21, sync_pct: 24, atk: 0, spa: 100 },
  { name: "", move_pct: 0, sync_pct: 45, atk: 60, spa: 60 },
  { name: "輔助", move_pct: 0, sync_pct: 0, atk: 40, spa: 0 },
  { name: "拍招", note: "對手麻痺或灼傷時才有", move_pct: 5, sync_pct: 40, atk: 100, spa: 100 },
];
/** 左欄看得到捲動: 15 套以上 */
const MORE = ["火", "水", "草", "電", "冰", "格鬥", "地面", "飛行", "超能力", "龍", "惡", "鋼"].map((n, i) => ({ name: `${n}屬性`, move_pct: (i * 7) % 24, sync_pct: (i * 5) % 22, atk: ((i * 25) % 105) - ((i * 25) % 5), spa: 100 - ((i * 20) % 105) + (((i * 20) % 105) > 100 ? 5 : 0) }));

type ItemRow = { id: string; slot: string; tags: number[]; skills: number[]; hp: number; atk: number; def: number; spa: number; spd: number; spe: number; created_at: string };
/** 120 件: 白值都在遊戲的範圍裡, 詞條是真的編號 */
const fakeItems = (): ItemRow[] => Array.from({ length: 120 }, (_, i) => {
  const slot = ["Bracelet", "Bandana", "Pin"][i % 3]!, five = (lo: number, hi: number, k: number) => lo + 5 * roll(i + 1, k, (hi - lo) / 5 + 1), z = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
  const main = slot === "Bracelet" ? { atk: five(40, 80, 1), ...(i % 2 ? { hp: five(10, 30, 2) } : {}), ...(i % 5 ? { def: five(10, 30, 3) } : {}) } : slot === "Bandana" ? { spa: five(40, 80, 1), ...(i % 2 ? { spd: five(10, 30, 2) } : {}) } : { hp: five(40, 100, 1), ...(i % 2 ? { atk: five(10, 20, 2), spa: five(10, 20, 3) } : { spe: five(10, 30, 4) }) };
  const type = 20010001 + roll(i + 1, 7, 18), tags = [type, ...(i % 3 ? [20020001 + roll(i + 1, 8, 9)] : []), ...(i % 4 === 0 ? [[20030001, 20030004, 20030010][roll(i + 1, 9, 3)]!] : [])];
  const skills = Array.from({ length: 1 + roll(i + 1, 10, 3) }, (_, k) => SKILL_IDS[roll(i + 1, 11 + k, SKILL_IDS.length)]!);
  return { id: `${(0xc1000000 + i).toString(16)}-0000-4000-8000-000000000000`, slot, tags, skills, ...z, ...main, created_at: `2026-12-${String(1 + Math.floor(i / 24)).padStart(2, "0")}T${String(i % 24).padStart(2, "0")}:00:00+00:00` };
});

let pairs: ClientPairRecord[] = [];
const db = { sets: [] as SetRow[], on: new Map<string, string>(), items: [] as ItemRow[], candies: {} as Record<string, number>, focus: [] as { kind: string; type: string }[] };
/** 重新整理還在 (真的那一份在資料庫, 這裡放這個瀏覽器分頁) */
const KEEP = "gear-preview:6";
const keepKey = () => (new URLSearchParams(window.location.search).get("view") === "empty" ? `${KEEP}:empty` : KEEP);
const persist = () => sessionStorage.setItem(keepKey(), JSON.stringify({ ...db, on: [...db.on] }));
let loadedKey = "";
function seed(catalog: ClientPairRecord[], view: PreviewView) {
  pairs = catalog;
  if (typeof window === "undefined") return;
  const key = view === "empty" ? `${KEEP}:empty` : KEEP;
  if (key === loadedKey) return;
  loadedKey = key;
  const kept = sessionStorage.getItem(key);
  if (kept) {
    const d = JSON.parse(kept) as Omit<typeof db, "on"> & { on: [string, string][] };
    Object.assign(db, d, { on: new Map(d.on) });
    return;
  }
  db.on = new Map();
  db.candies = { universal: 128, strike: 14, tech: 9, support: 21, sprint: 3, superawakening: 2, cake_strike: 5, cake_tech: 1, cake_field: 12, power_up: 40, daily_ticket: 6 };
  db.focus = [{ kind: "want", type: "fire" }, { kind: "want", type: "dragon" }, { kind: "invested", type: "water" }];
  db.sets = view === "empty" ? [] : [...KINDS.slice(0, 4), ...MORE].map((k, i) => ({ id: `${(0xa1b20000 + i).toString(16)}-0000-4000-8000-000000000000`, created_at: `2026-12-0${1 + Math.floor(i / 9)}T0${i % 9}:00:00+00:00`, ...k }));
  db.items = view === "empty" ? [] : fakeItems();
  if (view === "empty") return;
  const mine = pairs.filter((_, pi) => gradeAt(0, pi) > 0);
  mine.slice(0, 14).forEach((p, i) => db.on.set(p.pairId, db.sets[i < 9 ? 0 : i < 12 ? 1 : 2]!.id));
}

/** 這一頁的 /rest/v1/ 一律在這裡回答, 一個請求都不會送到資料庫; 離開這一頁就完全不插手 */
function answer(url: URL, method: string, body: unknown): unknown {
  const table = url.pathname.split("/rest/v1/")[1];
  const q = url.searchParams;
  if (Number(q.get("offset") ?? 0) > 0) return [];
  const eq = (k: string) => q.get(k)?.replace(/^eq\./, "");
  const list = (k: string) => q.get(k)?.replace(/^in\.\(|\)$/g, "").split(",").map((s) => s.replace(/"/g, "")) ?? [];
  if (table === "user_gear_sets") {
    if (method === "GET") return [...db.sets].sort((a, b) => a.created_at.localeCompare(b.created_at));
    if (method === "DELETE") {
      const gone = list("id");
      db.sets = db.sets.filter((s) => !gone.includes(s.id));
      for (const [p, s] of db.on) if (gone.includes(s)) db.on.delete(p);
    } else for (const row of [body].flat() as SetRow[]) {
      if (row.move_pct + row.sync_pct > 45 || row.atk % 5 || row.spa % 5 || [...row.name].length > 12 || [...(row.note ?? "")].length > 10) throw new Error("check");
      db.sets = db.sets.some((s) => s.id === row.id) ? db.sets.map((s) => (s.id === row.id ? row : s)) : [...db.sets, row];
    }
    persist();
    return [];
  }
  if (table === "user_gear_pairs") {
    if (method === "GET") return [...db.on].map(([pair_id, set_id]) => ({ pair_id, set_id }));
    if (method === "DELETE") for (const p of q.get("pair_id")?.startsWith("in.") ? list("pair_id") : [eq("pair_id")!]) db.on.delete(p);
    else for (const r of [body].flat() as { pair_id: string; set_id: string }[]) {
      if (!db.sets.some((s) => s.id === r.set_id)) throw new Error("foreign key");
      db.on.set(r.pair_id, r.set_id);
    }
    persist();
    return [];
  }
  if (table === "user_gear_items") {
    if (method === "GET") return db.items;
    if (method === "DELETE") db.items = db.items.filter((x) => !list("id").includes(x.id));
    else for (const row of [body].flat() as ItemRow[]) {
      const st = [row.hp, row.atk, row.def, row.spa, row.spd, row.spe];
      if (st.some((v) => v % 5) || st.filter(Boolean).length > 3 || row.tags.length > 3 || row.skills.length > 3) throw new Error("check");
      db.items = db.items.some((x) => x.id === row.id) ? db.items.map((x) => (x.id === row.id ? row : x)) : [...db.items, row];
    }
    persist();
    return [];
  }
  if (table === "member_candies") {
    if (method === "GET") return Object.entries(db.candies).map(([candy_type, count]) => ({ candy_type, count }));
    const r = body as { candy_type: string; count: number };
    db.candies[r.candy_type] = r.count;
    persist();
    return [];
  }
  if (table === "member_type_focus") {
    if (method === "GET") return db.focus;
    const r = method === "DELETE" ? { kind: eq("kind")!, type: eq("type")! } : (body as { kind: string; type: string });
    db.focus = db.focus.filter((f) => f.kind !== r.kind || f.type !== r.type);
    if (method !== "DELETE") db.focus.push({ kind: r.kind, type: r.type });
    persist();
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
  if (table === "battle_plan_drafts" && method === "POST") return { ...(body as object), id: "d1000000-0000-4000-8000-000000000000", user_id: "preview", created_at: "2026-12-24T04:00:00+00:00", updated_at: "2026-12-24T04:00:00+00:00" };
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

export function GearPreview({ view, catalog, params }: { view: PreviewView; catalog: ClientPairRecord[]; params: ReturnType<typeof parseResourceParams> }) {
  seed(catalog, view);
  return (
    <main className="flex-1">
      <PageShell width={view === "panel" ? "prose" : "wide"}>
        <nav className="mb-4 flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <Link key={t.key} href={`${HERE}?view=${t.key}`} className={cn("rounded-full border px-3 py-1.5 text-sm", view === t.key && "bg-foreground text-background")}>{t.label}</Link>
          ))}
        </nav>
        {(view === "res" || view === "empty") && <><PageHeading title="我的資源" /><ResourcesClient gymId="preview" memberId={MEMBERS[0]!.id} {...params} /></>}
        {view === "compare" && <Compare catalog={catalog} />}
        {view === "plan" && <Plan catalog={catalog} />}
        {view === "panel" && <Panel catalog={catalog} />}
      </PageShell>
    </main>
  );
}

const noop = () => {};
function Compare({ catalog }: { catalog: ClientPairRecord[] }) {
  const [state, setState] = useState<CompareState>(() => ({
    members: MEMBERS.map((m) => m.id), types: [catalog[0]!.type as SyncPairType], scope: "all", show: [], pairs: catalog.slice(1, 6).map((p) => p.pairId), sort: [], cards: false, gear: true, res: [],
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
      initialSlots={[]} initialNote="" initialDrafts={[]} initialDraftId={null} memberIdByUser={{ preview: MEMBERS[0]!.id }} myUserId="preview" isAdmin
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
      <section className="rounded-xl border bg-card p-3"><h2 className="mb-2 text-sm font-semibold">自己的</h2><PairEditPanel pair={pair} entry={entry} onChange={setEntry} gear={{ mine, page: HERE }} /></section>
      <section className="rounded-xl border bg-card p-3"><h2 className="mb-2 text-sm font-semibold">別人的</h2><PairEditPanel pair={pair} entry={entry} onChange={noop} editable={false} gear={{ view: gym.of(MEMBERS[4]!.id, pair.pairId) }} /></section>
    </div>
  );
}
