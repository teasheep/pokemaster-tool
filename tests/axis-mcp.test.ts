// 排軸工具的 MCP (/api/mcp, 2026-12-14 從 sim 搬進來): 五支唯讀工具 + 「在排軸工具打開」的連結
//   釘住: 不給推薦 (使用者:「我們算好的隊伍、排行、推薦出招都不准出現」) / 金鑰自己擋 / 連結整份軸來回一樣 / 跟排軸頁同一條 runDoc
import fs from "node:fs";
import { describe, expect, it } from "vitest";

import { normalizeDoc, type AxisDoc } from "@/lib/axis/doc";
import type { EnginePair, EngineResult, EngineStages } from "@/lib/axis/engine-types";
import { decodeImport, encodeImport, IMPORT_MAX } from "@/lib/axis/import-link";
import { callTool, handleRpc, MCP_TOOLS, type McpDeps } from "@/lib/axis/mcp";
import type { ClientPairRecord } from "@/lib/pairs/types";

const read = (p: string) => fs.readFileSync(p, "utf8");

const STAGES: EngineStages = {
  dcs: [
    { id: "cyc-1", title: "每週傷害挑戰「與黑連一起特訓！」", start: "2026/12/10", end: "2026/12/20", stages: [{ i: 0, weak: "水", weakId: 3, npcs: 3, theme: "", enemy: "", foes: [{ monster: "a", name: "龐岩怪", weakId: 3 }, { monster: "b", name: "龍頭地鼠" }, { monster: "c", name: "爆香猿" }] }] },
    { id: "cyc-0", title: "舊的", start: "2026/11/01", end: "2026/11/10", stages: [{ i: 0, weak: "火", weakId: 2, npcs: 1, theme: "", enemy: "", foes: [{ monster: "x", name: "X" }] }] },
    { id: "8110", title: "激鬥訓練", start: "2026/12/01", end: "2026/12/31", stages: [0, 1, 2].map((i) => ({ i, weak: "草", weakId: 5, npcs: 1, theme: "", enemy: "", foes: [{ monster: "m", name: "M" }] })) },
  ],
  gvg: [{ id: "5", nth: 5, title: "第五次道館戰", start: "2026/12/20", end: "2026/12/28", provisional: false, stages: Array.from({ length: 8 }, (_, i) => ({ i, weak: "岩石", weakId: 13, npcs: 3, theme: "", enemy: "大岩蛇", foes: [{ monster: "r", name: "大岩蛇" }], leader: "小剛", rounds: 18 })) }],
};
const PAIR = (id: string, name: string): EnginePair => ({
  id, name, role: 0, attacker: true, state: { level: 200, bonusLevel: 5, currentRarity: 6, exRoleEnabled: true }, potential: null, grid: ["1000001"], gridFrom: "預設",
  sync: { name: "拍招", typeId: 3, desc: "" },
  moves: [{ moveId: 55, name: "水槍", typeId: 3, power: 40, gauge: 1, uses: null, trainer: false, category: "special", target: 2, ally: false, role: "主力", scoring: true, charge: false, unlock: null, chips: [], desc: "" }],
});
const CATALOG = [
  { pairId: "p1", trainerNameZh: "小光", pokemonNameZh: "草苗龜", trainerName: "Dawn", pokemonName: "Turtwig", type: "grass", roleAsset: "ROLE_002", basePotential: 5 },
  { pairId: "p2", trainerNameZh: "琴音", pokemonNameZh: "水伊布", trainerName: "Lyra", pokemonName: "Vaporeon", type: "water", roleAsset: "ROLE_001S", basePotential: 5, hasSixEx: true },
] as unknown as ClientPairRecord[];

function fakeDeps(seen: { docs: AxisDoc[]; teams: unknown[] } = { docs: [], teams: [] }): McpDeps {
  const e = {
    stages: async () => STAGES,
    stage: async (dcId: string, stage: number) => ({ dcId, stage, weak: 3, nFoes: 3, nonWeak: false, potentials: [{ id: 7, name: "擊中要害2", desc: "" }] }),
    team: async (_dc: string, _s: number, team: { id: string }[]) => {
      seen.teams.push(team);
      return team.map((t) => PAIR(t.id, t.id === "p1" ? "小光 & 草苗龜" : "琴音 & 水伊布"));
    },
    potentials: async () => [],
  };
  return {
    engine: async () => e as unknown as Awaited<ReturnType<McpDeps["engine"]>>,
    runDoc: async (doc) => {
      seen.docs.push(doc);
      const pairs = doc.team.map((p) => PAIR(p.id, p.id));
      const result = { score: 1000, lo: 900, hi: 1100, perActor: [1000], rows: doc.script.map((c, i) => ({ i, actor: c.actor, sync: !!c.sync, moveId: c.moveId ?? null, t: 5000 * (i + 1), dmg: 500, lo: 450, hi: 550, skip: null })), foes: [], limit: 90000, end: { t: 60000 } } as unknown as EngineResult;
      return { pairs, result };
    },
    pairs: async () => CATALOG,
    origin: "https://example.test",
    today: () => "2026-12-14",
    limit: () => {},
  };
}

describe("只有五支唯讀工具, 沒有推薦", () => {
  it("工具清單", () => {
    expect(MCP_TOOLS.map((t) => t.name)).toEqual(["list_events", "get_stage", "search_pairs", "get_pair_moves", "simulate"]);
    for (const t of MCP_TOOLS) expect(t.annotations.readOnlyHint).toBe(true);
  });
  it("sim 的 get_plan / recommended / strong_solo 不搬過來", () => {
    const code = read("src/lib/axis/mcp.ts").replace(/^\s*\/\/.*$/gm, ""); // 註解裡提到 get_plan 是在講「不搬」
    expect(code).not.toMatch(/get_plan|recommended|strong_solo|labFromBuild/);
  });
  it("協定: initialize / tools/list / 通知不回 / 不認得的工具", async () => {
    const d = fakeDeps();
    const init = (await handleRpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }, d)) as { result: { protocolVersion: string } };
    expect(init.result.protocolVersion).toBe("2025-06-18");
    expect(await handleRpc({ jsonrpc: "2.0", method: "notifications/initialized" }, d)).toBeNull();
    const bad = (await handleRpc({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "get_plan" } }, d)) as { error: { code: number } };
    expect(bad.error.code).toBe(-32602);
  });
  it("工具丟錯 = isError (不是整個請求失敗)", async () => {
    const out = (await handleRpc({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "get_stage", arguments: { event_id: "nope" } } }, fakeDeps())) as { result: { isError: boolean } };
    expect(out.result.isError).toBe(true);
  });
});

describe("關卡代號跟排軸工具同一套", () => {
  it("list_events: 已結束的預設不列, 道館戰 event_id = gvg:<期>", async () => {
    const out = (await callTool("list_events", {}, fakeDeps())) as { events: { event_id: string; status: string }[] };
    // 進行中照開始日 (8110 12/01 比 cyc-1 12/10 早) → 即將開始
    expect(out.events.map((e) => e.event_id)).toEqual(["8110", "cyc-1", "gvg:5"]);
    const all = (await callTool("list_events", { include_past: true }, fakeDeps())) as { events: { event_id: string }[] };
    expect(all.events.map((e) => e.event_id)).toContain("cyc-0");
  });
  it("道館戰 R1–R3 券固定 3 張; Ex 照給的券", async () => {
    const seen = { docs: [] as AxisDoc[], teams: [] };
    const d = fakeDeps(seen);
    await callTool("simulate", { event_id: "gvg:5", stage: 2, round: 4, tickets: 2, team: [{ id: "p2" }], script: [{ actor: 0, moveId: 55 }] }, d);
    await callTool("simulate", { event_id: "gvg:5", stage: 2, round: 2, tickets: 1, team: [{ id: "p2" }], script: [{ actor: 0, moveId: 55 }] }, d);
    expect(seen.docs.map((x) => [x.dcId, x.stage])).toEqual([["gvg-5-2-4-2", 0], ["gvg-5-2-2-3", 0]]);
  });
  it("激鬥 stage 1 起算 → 引擎 0 起算", async () => {
    const seen = { docs: [] as AxisDoc[], teams: [] };
    await callTool("simulate", { event_id: "8110", stage: 3, team: [{ id: "p2" }], script: [{ actor: 0, moveId: 55 }] }, fakeDeps(seen));
    expect(seen.docs[0].stage).toBe(2);
  });
});

describe("simulate", () => {
  it("只給部分練度 = 蓋在引擎的預設上; 沒給 = null (照預設)", async () => {
    const seen = { docs: [] as AxisDoc[], teams: [] as unknown[] };
    await callTool("simulate", { event_id: "cyc-1", team: [{ id: "p2", state: { bonusLevel: 1 } }, { id: "p1" }], script: [{ actor: 0, moveId: 55 }, { actor: 1, sync: true, wait: true }] }, fakeDeps(seen));
    const doc = seen.docs[0];
    expect(doc.team[0].state).toEqual({ level: 200, bonusLevel: 1, currentRarity: 6, exRoleEnabled: true });
    expect(doc.team[1].state).toBeNull();
    expect(doc.script).toEqual([{ actor: 0, moveId: 55 }, { actor: 1, sync: true, wait: true }]);
    // 寶數改了 → 問預設時也帶寶數 (預設石盤照這個練度配)
    expect(seen.teams[0]).toEqual([{ id: "p2", state: { bonusLevel: 1 } }, { id: "p1" }]);
  });
  it("不認得的拍組 / 不對的出招 → 錯誤講清楚", async () => {
    await expect(callTool("simulate", { event_id: "cyc-1", team: [{ id: "zz" }], script: [{ actor: 0, moveId: 1 }] }, fakeDeps())).rejects.toThrow(/不認得的拍組/);
    await expect(callTool("simulate", { event_id: "cyc-1", team: [{ id: "p2" }], script: [{ actor: 1, moveId: 1 }] }, fakeDeps())).rejects.toThrow(/第 1 招不對/);
    await expect(callTool("simulate", { event_id: "cyc-1", team: [{ id: "p2" }], script: [{ actor: 0 }] }, fakeDeps())).rejects.toThrow(/moveId 或 sync/);
  });
  it("跑 = 額度先算; open_url 解回來就是送引擎的那一份軸", async () => {
    const seen = { docs: [] as AxisDoc[], teams: [] };
    const kinds: string[] = [];
    const d = { ...fakeDeps(seen), limit: (k: "call" | "run") => void kinds.push(k) };
    const out = (await callTool("simulate", { event_id: "cyc-1", team: [{ id: "p2" }], script: [{ actor: 0, moveId: 55, target: 2 }] }, d)) as { open_url: string; score_range: number[]; steps: { t: number }[] };
    expect(kinds).toEqual(["run"]);
    expect(out.score_range).toEqual([900, 1100]);
    expect(out.steps[0].t).toBe(5);
    const u = new URL(out.open_url);
    expect(u.origin + u.pathname).toBe("https://example.test/axes");
    expect(await decodeImport(u.searchParams.get("import"))).toEqual(seen.docs[0]);
  });
});

describe("在排軸工具打開的連結 (import-link)", () => {
  const doc = normalizeDoc({ v: 1, dcId: "cyc-1", stage: 0, team: [{ id: "p2", state: null, grid: null }], orders: [], script: Array.from({ length: 60 }, (_, i) => ({ actor: 0, moveId: 55 + (i % 3) })), spans: [] })!;
  it("來回一樣、網址安全", async () => {
    const s = (await encodeImport(doc))!;
    expect(s).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(await decodeImport(s)).toEqual(doc);
  });
  it("讀不懂的一律 null (不丟例外)", async () => {
    for (const bad of [null, "", "zzzz", "!!", "a".repeat(IMPORT_MAX + 1)]) expect(await decodeImport(bad)).toBeNull();
  });
  it("首頁問一次「建立」才寫 (createAxis 只在按下去之後), 取消只拿掉網址那一段", () => {
    const src = read("src/components/axis/home/axes-home.tsx");
    expect(src).toMatch(/const onImport = \(\) => \{[\s\S]*?createAxis\(supabase, imported\.doc/);
    expect(src).toMatch(/const dropImport = \(\) => \{[\s\S]*?sp\.delete\("import"\)/);
    expect(read("src/app/axes/page.tsx")).toMatch(/decodeImport\(sp\.import\)/);
  });
});

describe("授權與入口", () => {
  it("/api/mcp 在 PUBLIC_ROUTES (自己用金鑰擋), 跟 /api/export 同一套讀金鑰", () => {
    expect(read("src/lib/supabase/proxy.ts")).toMatch(/"\/api\/mcp"/);
    const route = read("src/app/api/mcp/route.ts");
    expect(route).toMatch(/keyOwner\(db, keys\)/);
    expect(route).toMatch(/status:? 40[13]|, 40[13]\)/);
    expect(read("src/app/api/export/route.ts")).toMatch(/from "@\/lib\/export-key"/);
  });
  it("跟排軸頁同一條 runDoc", () => {
    expect(read("src/app/api/mcp/route.ts")).toMatch(/runDoc: \(doc\) => runDoc\(doc\)/);
  });
  it("「資料連線」頁有接法", () => {
    expect(read("src/app/connect/connect-client.tsx")).toMatch(/\/api\/mcp/);
  });
  it("mcp.ts / import-link.ts 不可以標 use client (route 與 page.tsx 都 import)", () => {
    for (const f of ["src/lib/axis/mcp.ts", "src/lib/axis/import-link.ts"]) expect(read(f)).not.toMatch(/^["']use client["']/m);
  });
});
