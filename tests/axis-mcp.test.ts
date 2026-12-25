// 排軸工具的 MCP (/api/mcp, 2026-12-14 從 sim 搬進來): 七支唯讀工具 + 「在排軸工具打開」的連結
//   釘住: 不給推薦 (使用者:「我們算好的隊伍、排行、推薦出招都不准出現」) / 金鑰自己擋 / 連結整份軸來回一樣 / 跟排軸頁同一條 runDoc
import fs from "node:fs";
import { describe, expect, it } from "vitest";

import { normalizeDoc, type AxisDoc } from "@/lib/axis/doc";
import type { EnginePair, EngineResult, EngineStages } from "@/lib/axis/engine-types";
import { decodeImport, encodeImport, IMPORT_MAX } from "@/lib/axis/import-link";
import { callTool, handleRpc, MCP_TOOLS, type McpDeps } from "@/lib/axis/mcp";
import { gameStageInfo, gameStages } from "@/lib/game/stages";
import catalogJson from "@/data/pomatools-pairs.json";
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
  id, name, role: 0, state: { level: 200, bonusLevel: 5, currentRarity: 6, exRoleEnabled: true }, potential: null, grid: ["1000001"], gridFrom: "預設",
  sync: { name: "拍招", typeId: 3, desc: "" },
  moves: [{ moveId: 55, name: "水槍", typeId: 3, power: 40, gauge: 1, uses: null, trainer: false, category: "special", target: "2", ally: false, charge: false, unlock: null, desc: "" }],
});
const CATALOG = [
  { pairId: "10000000000", trainerNameZh: "小光", pokemonNameZh: "草苗龜", trainerName: "Dawn", pokemonName: "Turtwig", type: "grass", roleAsset: "ROLE_002", basePotential: 5 },
  { pairId: "10110100000", trainerNameZh: "琴音", pokemonNameZh: "水伊布", trainerName: "Lyra", pokemonName: "Vaporeon", type: "water", roleAsset: "ROLE_001S", basePotential: 5, hasSixEx: true },
] as unknown as ClientPairRecord[];

const own = (pairId: string, name: string, type: string, grade: number) => ({ pairId, name, type, role: null, baseStar: 5, canSixEx: true, canSuperAwaken: true, grade, superAwakening: Math.max(0, grade - 5) });
const member = (id: string, name: string, pairs: ReturnType<typeof own>[]) => ({ id, name, role: "member", availability: null, tickets: { remaining: 12, cap: 30 }, candies: { strike: 3 }, typeFocus: { want: ["fire"], invested: [] }, pairs });
const DATA = {
  owner: { name: "甲" }, generatedAt: "",
  me: { pairs: [{ pairId: "10110100000", name: "琴音 & 水伊布", type: "water", role: null, baseStar: 5, canSixEx: true, canSuperAwaken: true, star: 6, level: 200, potential: 5, superAwakening: 2, sixEx: true }] },
  gyms: [{
    name: "測試館", myRole: "member",
    members: [member("m1", "甲", [own("10110100000", "琴音 & 水伊布", "water", 7)]), member("m2", "乙", [own("10110100000", "琴音 & 水伊布", "water", 3), own("10000000000", "小光 & 草苗龜", "grass", 5)])],
    gymPairs: [], teams: [{ name: "水隊", type: "water", tag: null, note: null, pairs: [{ pairId: "10110100000", name: "琴音 & 水伊布", minGrade: 5 }] }],
    battle: { name: "第五次", status: "active", currentRound: 2, startsOn: null, endsOn: null, stages: [{ seq: 1, weakType: "water", logs: [{ memberId: "m2", round: 2, role: "main", ticketsUsed: 3 }] }] },
  }],
} as unknown as Awaited<ReturnType<McpDeps["data"]>>;

function fakeDeps(seen: { docs: AxisDoc[]; teams: unknown[] } = { docs: [], teams: [] }): McpDeps {
  const e = {
    stages: async () => STAGES,
    stage: async (dcId: string, stage: number) => ({ dcId, stage, weak: 3, nFoes: 3, nonWeak: false, potentials: [{ id: 7, name: "擊中要害2", desc: "" }] }),
    team: async (_dc: string, _s: number, team: { id: string }[]) => {
      seen.teams.push(team);
      return team.map((t) => PAIR(t.id, t.id === "10000000000" ? "小光 & 草苗龜" : "琴音 & 水伊布"));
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
    data: async (withGyms) => (withGyms ? DATA : { ...DATA, gyms: [] }),
    origin: "https://example.test",
    today: () => "2026-12-14",
    limit: () => {},
  };
}

describe("九支唯讀工具 (道館資料 2 + 排軸 7), 沒有推薦", () => {
  it("工具清單", () => {
    expect(MCP_TOOLS.map((t) => t.name)).toEqual(["get_gym", "get_owned_pairs", "list_events", "get_stage", "search_pairs", "get_pair", "get_pair_moves", "get_gear", "simulate"]);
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

describe("道館資料也在同一個 MCP (2026-12-25)", () => {
  it("get_gym: 不帶每個人的拍組、不輸出成員 id, 對戰紀錄寫名字", async () => {
    const out = await callTool("get_gym", {}, fakeDeps());
    expect(JSON.stringify(out)).not.toMatch(/"m1"|"m2"|memberId/);
    const g = (out as { gyms: { members: { name: string; owned_pairs: number }[]; battle: { stages: { weak: string; logs: unknown[] }[] } }[] }).gyms[0]!;
    expect(g.members.map((m) => [m.name, m.owned_pairs])).toEqual([["甲", 1], ["乙", 2]]);
    expect(g.battle.stages[0]).toEqual({ stage: 1, weak: "水", logs: [{ member: "乙", round: 2, role: "main", tickets: 3 }] });
  });
  it("get_owned_pairs: 自己的不撈整館; 某一對 = 誰有 (寶數高的先); 整館不給一次全倒出來", async () => {
    const d = fakeDeps(), asked: boolean[] = [], load = d.data;
    d.data = (w) => (asked.push(w), load(w));
    expect(await callTool("get_owned_pairs", {}, d)).toMatchObject({ total: 1, pairs: [{ name: "琴音 & 水伊布", type: "水", grade: 7 }] });
    expect(asked).toEqual([false]);
    expect(await callTool("get_owned_pairs", { pair: "琴音" }, d)).toMatchObject({ total: 1, pairs: [{ owners: [{ member: "甲", grade_name: "超覺醒2" }, { member: "乙", grade_name: "寶3" }] }] });
    expect(await callTool("get_owned_pairs", { member: "乙", type: "草" }, d)).toMatchObject({ members: [{ member: "乙", pairs: [{ name: "小光 & 草苗龜" }] }] });
    await expect(callTool("get_owned_pairs", { gym: "測試館" }, d)).rejects.toThrow("請指定");
    await expect(callTool("get_gym", { gym: "別館" }, d)).rejects.toThrow("無符合的道館");
  });
  it("「資料連線」頁只有三個分頁, 沒有另外一個「排軸 MCP」", () => {
    const src = read("src/app/connect/connect-client.tsx");
    expect(src).not.toMatch(/label: "排軸 MCP"|pm-gym-axes/);
    expect([...src.matchAll(/\{ id: "(\w+)", label:/g)].map((m) => m[1])).toEqual(["chat", "code", "desktop"]);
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
    await callTool("simulate", { event_id: "gvg:5", stage: 2, round: 4, tickets: 2, team: [{ id: "10110100000" }], script: [{ actor: 0, moveId: 55 }] }, d);
    await callTool("simulate", { event_id: "gvg:5", stage: 2, round: 2, tickets: 1, team: [{ id: "10110100000" }], script: [{ actor: 0, moveId: 55 }] }, d);
    expect(seen.docs.map((x) => [x.dcId, x.stage])).toEqual([["gvg-5-2-4-2", 0], ["gvg-5-2-2-3", 0]]);
  });
  it("激鬥 stage 1 起算 → 引擎 0 起算", async () => {
    const seen = { docs: [] as AxisDoc[], teams: [] };
    await callTool("simulate", { event_id: "8110", stage: 3, team: [{ id: "10110100000" }], script: [{ actor: 0, moveId: 55 }] }, fakeDeps(seen));
    expect(seen.docs[0].stage).toBe(2);
  });
});

describe("simulate", () => {
  // 2026-12-23 N34: AI 跑的分數只有「過半當發生」那一種, 對不上網站上改過機率的軸
  it("機率: 列出每個事件、照 id 指定、認不得的講出來", async () => {
    const seen = { docs: [] as AxisDoc[], teams: [] as unknown[] };
    const d = fakeDeps(seen);
    const run = d.runDoc;
    d.runDoc = async (doc) => {
      const out = await run(doc);
      const on = doc.script[0]!.chances?.["proc|a"] === true;
      out.result!.rows[0]!.chances = [
        { id: "proc|a", what: "effect", label: "對手畏縮", target: 2, p: 0.3, def: false, on, set: on },
        { id: "acc|a", what: "hit", label: "", target: 0, p: 1, def: true, on: true, set: false },
      ];
      out.result!.enemyRows = [{ foe: 0, n: 1, t: 9000, moveId: 9, name: "熱風", avail: { moves: [], para: true, flinch: false }, chances: [{ id: "foe|par", what: "para", label: "", p: 0.6, def: true, on: true, set: false }] }];
      return out;
    };
    type Out = { steps: { chances?: unknown[] }[]; foe_actions: unknown[]; assumed: unknown; unknown_chances?: unknown };
    const base = { event_id: "cyc-1", team: [{ id: "10110100000" }] };
    const plain = (await callTool("simulate", { ...base, script: [{ actor: 0, moveId: 55 }] }, d)) as Out;
    expect(plain.steps[0]!.chances).toEqual([{ id: "proc|a", name: "畏縮", on: "左", percent: 30, happened: false }]); // 100% 的不列
    expect(plain.foe_actions[0]).toMatchObject({ key: "0:1", foe: "中", move: "熱風", chances: [{ name: "麻痺", percent: 60, happened: true }] });
    expect(plain.assumed).toEqual({ happened: 1, not_happened: 1 });
    expect(plain.unknown_chances).toBeUndefined();
    const set = (await callTool("simulate", { ...base, script: [{ actor: 0, moveId: 55, chances: { "proc|a": true, nope: true } }], foeChances: { "0:1": { "foe|par": false } } }, d)) as Out;
    expect(seen.docs.at(-1)!.script[0]!.chances).toEqual({ "proc|a": true, nope: true });
    expect(seen.docs.at(-1)!.foeChances).toEqual({ "0:1": { "foe|par": false } });
    expect(set.steps[0]!.chances).toMatchObject([{ happened: true, set: true }]);
    expect(set.unknown_chances).toEqual([{ n: 1, id: "nope" }, { foe: "0:1", id: "foe|par" }]); // 這個假引擎沒有照著改敵方的 = 也要講
  });
  it("只給部分練度 = 蓋在引擎的預設上; 沒給 = null (照預設)", async () => {
    const seen = { docs: [] as AxisDoc[], teams: [] as unknown[] };
    await callTool("simulate", { event_id: "cyc-1", team: [{ id: "10110100000", state: { bonusLevel: 1 } }, { id: "10000000000" }], script: [{ actor: 0, moveId: 55 }, { actor: 1, sync: true, wait: true }] }, fakeDeps(seen));
    const doc = seen.docs[0];
    expect(doc.team[0].state).toEqual({ level: 200, bonusLevel: 1, currentRarity: 6, exRoleEnabled: true });
    expect(doc.team[1].state).toBeNull();
    expect(doc.script).toEqual([{ actor: 0, moveId: 55 }, { actor: 1, sync: true, wait: true }]);
    // 寶數改了 → 問預設時也帶寶數 (預設石盤照這個練度配)
    expect(seen.teams[0]).toEqual([{ id: "10110100000", state: { bonusLevel: 1 } }, { id: "10000000000" }]);
  });
  it("不認得的拍組 / 不對的出招 → 錯誤講清楚", async () => {
    await expect(callTool("simulate", { event_id: "cyc-1", team: [{ id: "zz" }], script: [{ actor: 0, moveId: 1 }] }, fakeDeps())).rejects.toThrow(/不認得的拍組/);
    await expect(callTool("simulate", { event_id: "cyc-1", team: [{ id: "10110100000" }], script: [{ actor: 1, moveId: 1 }] }, fakeDeps())).rejects.toThrow(/第 1 招不對/);
    await expect(callTool("simulate", { event_id: "cyc-1", team: [{ id: "10110100000" }], script: [{ actor: 0 }] }, fakeDeps())).rejects.toThrow(/moveId 或 sync/);
  });
  it("跑 = 額度先算; open_url 解回來就是送引擎的那一份軸", async () => {
    const seen = { docs: [] as AxisDoc[], teams: [] };
    const kinds: string[] = [];
    const d = { ...fakeDeps(seen), limit: (k: "call" | "run") => void kinds.push(k) };
    const out = (await callTool("simulate", { event_id: "cyc-1", team: [{ id: "10110100000" }], script: [{ actor: 0, moveId: 55, target: 2 }] }, d)) as { open_url: string; score_range: number[]; steps: { t: number }[] };
    expect(kinds).toEqual(["run"]);
    expect(out.score_range).toEqual([900, 1100]);
    expect(out.steps[0].t).toBe(5);
    const u = new URL(out.open_url);
    expect(u.origin + u.pathname).toBe("https://example.test/axes");
    expect(await decodeImport(u.searchParams.get("import"))).toEqual(seen.docs[0]);
  });
});

// 遊戲資料的部分用真的圖鑑 + 真的關卡 (不經引擎)
describe("遊戲資料", () => {
  type Any = Record<string, unknown>;
  const real: McpDeps = {
    ...fakeDeps(), pairs: async () => catalogJson.records as unknown as ClientPairRecord[],
    engine: async () => ({ stages: async () => gameStages(), stage: async (d: string, i: number) => gameStageInfo(d, i), notSimulated: async () => [] }) as unknown as Awaited<ReturnType<McpDeps["engine"]>>,
  };
  const ask = async (name: string, args: Any) => (await callTool(name, args, real)) as Any;

  it("get_pair: 變體用全名, 能力值照練度, 招式 / 被動 / 主題 / 專屬潛能都有", async () => {
    const { pairs: [p] } = (await ask("get_pair", { ids: ["10000000000"], grid: true })) as { pairs: Any[] };
    expect(p).toMatchObject({ name: "美極套裝赤紅 & 噴火龍", type: "火", weak: "岩石", role: "特殊攻擊" });
    expect((p.moves as Any[])[0]).toMatchObject({ moveId: 257, name: "熱風", accuracy: 90 });
    for (const x of [...(p.passives as Any[]), p.super_awakening_passive as Any]) expect(x.name && x.desc).toBeTruthy();
    expect((p.themes as Any[])[0]).toMatchObject({ name: "火", bonus: ["我方全體使出火屬性攻擊時 攻擊・特攻 +30"] });
    expect((p.special_potentials as Any[]).length).toBeGreaterThan(0);
    expect((p.grid as { cells: Any[] }).cells.length).toBeGreaterThan(30);
    const low = (await ask("get_pair", { ids: ["10000000000"], state: { level: 1, bonusLevel: 1, currentRarity: 5, exRoleEnabled: false } })) as { pairs: Any[] };
    expect((low.pairs[0].stats as Any).HP).toBe(90);
    await expect(ask("get_pair", { ids: ["10000000000"], state: { level: 500 } })).rejects.toThrow(/level/);
  });
  it("站上看得到的每一對都查得到 (含主角的拍組), 沒有的講清楚", async () => {
    const none: string[] = [];
    for (const r of catalogJson.records) await ask("get_pair", { ids: [r.pairId] }).catch((e: Error) => { if (!/還沒有遊戲資料/.test(e.message)) throw e; none.push(r.pairId); });
    // 只剩上游只有名字的那幾筆 (不會出現在站上) 與七雄
    expect(none.filter((id) => !id.startsWith("19999"))).toEqual(["10074000000"]);
  }, 30_000);
  it("search_pairs 用效果找, 會講在哪裡", async () => {
    const out = (await ask("search_pairs", { effect: "水屬性抵抗 降低", type: "水" })) as { pairs: { id: string; found_in: string[] }[] };
    expect(out.pairs.length).toBeGreaterThan(0);
    for (const p of out.pairs) expect(p.found_in.length).toBeGreaterThan(0);
  });
  it("get_stage: 道館戰每一輪都列, 對手有招式說明與被動", async () => {
    const id = (await gameStages()).gvg![0].id;
    const out = (await ask("get_stage", { event_id: `gvg:${id}`, stage: 1, round: 4, all_rounds: true })) as { foes: Any[]; foe_moves: Any[]; gym: { all_rounds: Any[] } };
    expect(out.gym.all_rounds.length).toBeGreaterThanOrEqual(15);
    expect(out.gym.all_rounds.some((r) => (r.new_passives as Any[]).length)).toBe(true);
    for (const f of out.foes) { expect((f.passives as Any[]).length).toBeGreaterThan(0); }
    for (const f of out.foe_moves) expect((f.moves as Any[])[0].desc).toBeTruthy();
  });
  it("裝備: get_gear 的 id 拿去 simulate 就是那一套; 超過範圍的擋下來", async () => {
    const g = (await ask("get_gear", { on: "招式" })) as { skill_gear: { themes: { id: number }[]; skills: { id: number }[]; stats: { bracelet: { stat: string; max: number }[] } } };
    const seen = { docs: [] as AxisDoc[], teams: [] }, d = fakeDeps(seen);
    const base = { event_id: "cyc-1", team: [{ id: "10110100000" }], script: [{ actor: 0, moveId: 55 }] };
    const { stat, max } = g.skill_gear.stats.bracelet[0], t = g.skill_gear.themes[0].id, k = g.skill_gear.skills[0].id;
    await callTool("simulate", { ...base, gear: { bracelet: { themes: [t], stats: { [stat]: max }, skills: [k] }, pin: { type: "水" } } }, d);
    expect(seen.docs[0].gearSet).toMatchObject({ Bracelet: { kind: "skill", tags: [t], skills: [k], stats: { [stat]: max } }, Bandana: null, Pin: { kind: "type", type: 3 } });
    await callTool("simulate", base, d);
    expect(seen.docs[1].gearSet).toBeUndefined();
    await expect(callTool("simulate", { ...base, gear: { bracelet: { stats: { [stat]: max + 1 } } } }, d)).rejects.toThrow(/最高/);
    await expect(callTool("simulate", { ...base, gear: { pin: { skills: [1] } } }, d)).rejects.toThrow(/詞條/);
  });
});

describe("在排軸工具打開的連結 (import-link)", () => {
  const doc = normalizeDoc({ v: 1, dcId: "cyc-1", stage: 0, team: [{ id: "10110100000", state: null, grid: null }], orders: [], script: Array.from({ length: 60 }, (_, i) => ({ actor: 0, moveId: 55 + (i % 3) })), spans: [] })!;
  it("來回一樣、網址安全", async () => {
    const s = (await encodeImport(doc))!;
    expect(s).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(await decodeImport(s)).toEqual(doc);
  });
  it("讀不懂的一律 null (不丟例外)", async () => {
    for (const bad of [null, "", "zzzz", "!!", "a".repeat(IMPORT_MAX + 1)]) expect(await decodeImport(bad)).toBeNull();
  });
  it("打開 = 還沒存的一份, 按儲存才寫 (2026-12-23 「建立」視窗拿掉); 舊的 /axes?import= 照樣通", () => {
    expect(read("src/app/axes/page.tsx")).toContain("if (sp.import) redirect(importPath(sp.import));");
    expect(read("src/app/axes/[id]/page.tsx")).toContain("await decodeImport(imp)");
    expect(read("src/components/axis/home/axes-home.tsx")).not.toContain("createAxis");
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
