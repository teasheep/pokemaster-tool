// 給 AI 用的排軸介面 (MCP, Streamable HTTP, 無狀態): POST /api/mcp —— 2026-12-14 sim 網站要停, MCP 搬進 pm-gym
//   使用者:「線上的人不行 (跑 AI 排軸) 除非線上的人用 mcp 然後用他們自己的 AI 去跑排軸」「不想要多開一個 UI 類似的 sim」
//   - 跟排軸工具 (/axes) 同一個引擎、同一條路 (lib/axis/engine.ts 的 runDoc): AI 跑出來的分數 = 排軸頁打開看到的分數
//   - 只有五支, 全部唯讀: 活動清單 / 關卡 / 找拍組 / 招式與預設練度 / 跑一份軸;
//     **不給** 推薦隊伍 / 排行 / 算好的打法 (使用者:「我們算好的隊伍、排行、推薦出招都不准出現」—— sim 的 get_plan 不搬)
//   - 回傳帶 open_url (/axes?import=…, lib/axis/import-link.ts): 使用者在瀏覽器打開、按「建立」才存成自己的軸; MCP 本身不寫任何東西
//   - 授權 = 「資料連線」那把個人金鑰 (route.ts 擋); 這個檔不知道是誰, 依賴 (引擎 / 圖鑑) 從外面給 —— 測試換成假的
//   ⚠ 這個檔不可以標 "use client"
import { gvgId } from "@/components/axis/home/stage-text";
import { TYPE_LABELS } from "@/data/sync-pairs";
import { pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";

import { emptyDoc, normalizeDoc, type AxisDoc, type AxisPair } from "./doc";
import type { AxisEngine } from "./engine";
import type { Cmd, EnginePair, EngineResult, EngineStage, PairState } from "./engine-types";
import { encodeImport } from "./import-link";

export type McpDeps = {
  engine: () => Promise<Pick<AxisEngine, "stages" | "stage" | "team" | "potentials" | "notSimulated">>;
  /** 跟排軸頁同一支 (engine.ts runDoc) */
  runDoc: (doc: AxisDoc) => Promise<{ pairs: EnginePair[]; result: EngineResult | null }>;
  /** 對外的圖鑑 (loadPairsForClient: 未上市的已經濾掉) */
  pairs: () => Promise<ClientPairRecord[]>;
  /** 網站的 origin (open_url 用) */
  origin: string;
  /** 台北的今天 YYYY-MM-DD (測試換掉) */
  today: () => string;
  /** 額度: 超過就丟例外 (route.ts 的每把金鑰計數); run = 跑一份軸 */
  limit: (kind: "call" | "run") => void;
};

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]; // 認得的協定版本 (新到舊)
/** 引擎的屬性編號 1..18 (0 = 沒有) */
const TYPE_ZH = ["", ...Object.values(TYPE_LABELS)];
const TYPE_EN = ["", ...Object.keys(TYPE_LABELS)];
const ROLE_FILE = ["ROLE_001P", "ROLE_001S", "ROLE_002", "ROLE_004", "ROLE_008", "ROLE_016", "ROLE_032"];
const ROLE_ZH = ["物理攻擊", "特殊攻擊", "輔助", "技術", "速戰", "場地", "複合"];
/** 引擎的對手順序 (cmd.target / foeMoves): 0 中 / 1 右 / 2 左 */
const FOE_POS = ["中", "右", "左"];

export const MCP_INSTRUCTIONS = `寶可夢大師 EX 的排軸工具 (道館戰 / 每週傷害挑戰 / 激鬥訓練), 跟網站「排軸工具」同一個計算引擎。
流程: list_events (有哪些活動) → get_stage (那一關的對手 / 規則 / 時間) → search_pairs (找拍組 id) → get_pair_moves (三對的招式 moveId 與預設練度) → simulate (照出招順序跑一場, 拿總分與每一招的時間 / 傷害)。
這裡只算你給的隊伍與出招, 不提供推薦隊伍或算好的打法; 要比較就自己多跑幾種。
沒給練度 = 引擎的預設練度 (寶5、可以超覺醒的是超覺醒5、有 6★EX 的 6★EX、Lv200); 要照玩家自己的練度就在 team[].state 給 bonusLevel (1–5 = 寶1–5, 6–10 = 超覺醒1–5) / currentRarity / level。
裝備一律是這一關弱點屬性的 ★3 屬性裝備三件 (跟排軸工具的預設一樣)。
機率事件 (命中 / 要害 / 追加效果) 一律「機率過半的算發生」; 分數給區間 (score_range), 回答時請講區間; dice_range = 要害 / 降對手能力 / 隨機挑能力這些骰子全好 ~ 全壞時的分數 (不改出招, 只讓傷害浮動)。時間一律是戰鬥秒 (遊戲計時器)。
simulate 與 get_stage 回傳的 open_url 是「在排軸工具打開」的連結: 給使用者點, 他在網站上按建立就會存成自己的軸, 可以接著一招一招微調。`;

const S = { type: "string" } as const, I = { type: "integer" } as const, B = { type: "boolean" } as const;
const stageArgs = {
  event_id: { ...S, description: "活動代號 (list_events 的 event_id), 例 cyc-1030460600604010 / 8110 / gvg:5" },
  stage: { ...I, minimum: 1, description: "第幾關 (1 起算; 每週傷害挑戰只有 1 關, 激鬥訓練 3 關, 道館戰 8 關), 預設 1" },
  round: { ...I, minimum: 1, maximum: 18, description: "道館戰才用: 第幾輪 (1–3 = R1–R3, 4 = Ex1 …), 預設 1" },
  tickets: { ...I, minimum: 1, maximum: 3, description: "道館戰才用: 用幾張券 (R1–R3 固定 3 張), 預設 3" },
};
const stateSchema = {
  type: "object", additionalProperties: false,
  description: "練度 (沒給的照預設): bonusLevel 1–10 (1–5 = 寶1–5, 6–10 = 超覺醒1–5) / currentRarity 星數 (6 = 6★EX) / level / exRoleEnabled / syncGrid 石盤力量段數 0–5 (60–70)",
  properties: { bonusLevel: { ...I, minimum: 1, maximum: 10 }, currentRarity: { ...I, minimum: 1, maximum: 6 }, level: { ...I, minimum: 1, maximum: 200 }, exRoleEnabled: B, syncGrid: { ...I, minimum: 0, maximum: 5 } },
};
const teamItem = {
  type: "object", required: ["id"], additionalProperties: false,
  properties: {
    id: { ...S, description: "拍組 id (search_pairs 給的)" },
    potential: { type: ["integer", "null"], description: "潛能 id (get_pair_moves 給的選項); 不給 = 預設" },
    grid: { type: "array", items: S, description: "石盤點了哪些格子 (格子 id); 不給 = 預設石盤" },
    state: stateSchema,
  },
};
const scriptItem = {
  type: "object", required: ["actor"], additionalProperties: false,
  properties: {
    actor: { ...I, minimum: 0, maximum: 2, description: "哪一對出手 (team 的第幾個, 0 起算)" },
    moveId: { ...I, description: "招式 id (get_pair_moves 的 moves[].moveId); 拍組招式不用給, 改給 sync: true" },
    sync: { ...B, description: "拍組招式" },
    wait: { ...B, description: "拍組招式才用: true = 倒數還沒到就等它歸零再放" },
    target: { ...I, minimum: 0, maximum: 2, description: "單體招式打哪一隻 (0 = 中, 1 = 右, 2 = 左); 不給 = 前一招單體打的那隻" },
    allyTarget: { ...I, minimum: 0, maximum: 2, description: "給隊友的招式: 給誰 (team 的第幾個)" },
  },
};
const RO = { readOnlyHint: true, openWorldHint: false };

export const MCP_TOOLS = [
  {
    name: "list_events", title: "活動清單",
    description: "列出排得了軸的活動: 每週傷害挑戰、激鬥訓練、道館戰 (每一回)。每個活動有 event_id、日期、狀態 (進行中 / 即將開始 / 已結束) 與每一關的弱點屬性、對手。",
    inputSchema: { type: "object", additionalProperties: false, properties: { kind: { type: "string", enum: ["all", "weekly", "rank", "gym"], description: "weekly = 每週傷害挑戰, rank = 激鬥訓練, gym = 道館戰; 預設 all" }, include_past: { ...B, description: "連已結束的傷害挑戰 / 激鬥訓練也列 (預設不列)" } } },
    annotations: RO,
  },
  {
    name: "get_stage", title: "關卡資訊",
    description: "一關的詳細資料: 對手 (弱點 / 每一隻會用的招)、關卡規則、時間; 道館戰另外有那一輪的 HP、規則、基本分數。不含推薦隊伍。",
    inputSchema: { type: "object", required: ["event_id"], additionalProperties: false, properties: stageArgs },
    annotations: RO,
  },
  {
    name: "search_pairs", title: "找拍組",
    description: "用名字 (訓練家或寶可夢, 繁體中文, 部分符合即可) / 屬性 / 體系找拍組 id。",
    inputSchema: {
      type: "object", additionalProperties: false,
      properties: {
        query: { ...S, description: "名字的一部分, 例「小智」「皮卡丘」" },
        type: { type: "string", enum: TYPE_ZH.slice(1), description: "寶可夢屬性" },
        role: { type: "string", enum: ROLE_ZH, description: "體系" },
        limit: { ...I, minimum: 1, maximum: 50, description: "最多列幾個, 預設 20" },
      },
    },
    annotations: RO,
  },
  {
    name: "get_pair_moves", title: "拍組的招式與預設練度",
    description: "在某一關裡, 1–3 對拍組的招式 (moveId / 屬性 / 威力 / 計量槽 / 次數 / 效果)、拍組招式、預設練度 / 潛能 / 石盤、可以換的潛能, 以及引擎還沒模擬的被動。排 simulate 的出招要用這裡的 moveId。",
    inputSchema: {
      type: "object", required: ["event_id", "team"], additionalProperties: false,
      properties: {
        ...stageArgs,
        team: { type: "array", minItems: 1, maxItems: 3, items: { anyOf: [S, teamItem] }, description: "拍組 id 的陣列 (或 { id, potential?, grid?, state? })" },
        all_potentials: { ...B, description: "另外列出一般餅乾抽得到的全部潛能 (很長; 預設只列這一關常用的與每一對專屬的)" },
      },
    },
    annotations: RO,
  },
  {
    name: "simulate", title: "跑一份軸",
    description: "用指定的隊伍與出招順序跑一場 (跟排軸工具同一個引擎), 回傳總分區間、每一對打了多少、每一招的出手時間 / 傷害 / 沒出手的原因、對手的行動; 道館戰另外有每隻剩多少 HP、有沒有全倒、得幾分。附 open_url 可以在排軸工具打開這一份。",
    inputSchema: {
      type: "object", required: ["event_id", "team", "script"], additionalProperties: false,
      properties: {
        ...stageArgs,
        team: { type: "array", minItems: 1, maxItems: 3, items: teamItem, description: "1–3 對拍組 (遊戲編制的順序)" },
        script: { type: "array", minItems: 1, maxItems: 400, items: scriptItem, description: "出招順序 (照順序按; 按不出來的會標原因)" },
        orders: { type: "array", items: { ...I, minimum: 1, maximum: 3 }, description: "迎擊順位 (照 team 順序, 1 = 對手的單體攻擊先打這一對); 不給 = 遊戲預設" },
      },
    },
    annotations: RO,
  },
] as const;

type Args = Record<string, unknown>;
type Where = { dcId: string; engineStage: number; st: EngineStage; event: string; stageNo: number; round?: string; tickets?: number };

const ymd = (s: string) => String(s ?? "").replace(/\//g, "-").slice(0, 10);
const sec = (ms: number | null | undefined) => (ms == null ? null : Math.round(ms / 100) / 10);
const cleanTitle = (t: string) => t.replace(/\s+/g, " ").trim();
const int = (v: unknown, dflt: number) => (v == null ? dflt : Number.isInteger(v) ? (v as number) : NaN);

function statusOf(start: string, end: string, today: string, provisional?: boolean) {
  if (ymd(start) <= today && today <= ymd(end)) return "進行中";
  if (provisional) return "預估 (官方資料還沒出)";
  return ymd(start) > today ? "即將開始" : "已結束";
}

/** event_id + 第幾關 (+ 輪 / 券) → 引擎的關卡代號 (跟排軸工具的「新增軸」同一套: stage-text.ts 的 gvgId) */
async function resolve(a: Args, deps: McpDeps): Promise<Where> {
  const sf = await (await deps.engine()).stages();
  const ev = String(a.event_id ?? "").trim();
  const stageNo = int(a.stage, 1);
  if (ev.startsWith("gvg:")) {
    const ed = (sf.gvg ?? []).find((e) => e.id === ev.slice(4));
    if (!ed) throw new Error(`沒有這一回道館戰: ${ev} (用 list_events 看有哪些)`);
    if (!(stageNo >= 1 && stageNo <= ed.stages.length)) throw new Error(`道館戰的關卡是 1–${ed.stages.length}`);
    const st = ed.stages[stageNo - 1];
    const rounds = st.rounds ?? 18;
    const round = int(a.round, 1);
    if (!(round >= 1 && round <= rounds)) throw new Error(`輪次是 1–${rounds} (1–3 = R1–R3, 4 起 = Ex1…)`);
    const tickets = round <= 3 ? 3 : int(a.tickets, 3);
    if (![1, 2, 3].includes(tickets)) throw new Error("券是 1、2、3 張");
    return {
      dcId: gvgId({ edition: ed.id, stage: stageNo, round, tickets }), engineStage: 0, st, event: cleanTitle(ed.title), stageNo,
      round: round <= 3 ? `R${round}` : `Ex${round - 3}`, tickets,
    };
  }
  const d = sf.dcs.find((x) => x.id === ev);
  if (!d) throw new Error(`沒有這個活動: ${ev} (用 list_events 看有哪些)`);
  if (!(stageNo >= 1 && stageNo <= d.stages.length)) throw new Error(`這個活動的關卡是 1–${d.stages.length}`);
  return { dcId: d.id, engineStage: stageNo - 1, st: d.stages[stageNo - 1], event: cleanTitle(d.title), stageNo };
}
const whereOut = (w: Where) => ({ event: w.event, stage: w.stageNo, weak: TYPE_ZH[w.st.weakId] ?? null, ...(w.round ? { round: w.round, tickets: w.tickets } : {}) });

async function openUrl(deps: McpDeps, doc: AxisDoc): Promise<string | null> {
  const s = await encodeImport(doc);
  return s ? `${deps.origin}/axes?import=${s}` : null;
}

type TeamIn = { id: string; potential?: number | null; grid?: string[]; state?: Partial<PairState> };
function teamIn(raw: unknown, known: Set<string>): TeamIn[] {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 3) throw new Error("team 要 1–3 對");
  return raw.map((t) => {
    const o = (typeof t === "string" ? { id: t } : t) as Args | null;
    const id = String(o?.id ?? "");
    if (!known.has(id)) throw new Error(`不認得的拍組 id: ${id} (用 search_pairs 找)`);
    const out: TeamIn = { id };
    if (o && o.potential !== undefined) out.potential = o.potential == null ? null : Number(o.potential);
    if (o && Array.isArray(o.grid)) out.grid = o.grid.slice(0, 200).map(String);
    if (o?.state && typeof o.state === "object") {
      const s = o.state as Args, st: Partial<PairState> = {};
      for (const k of ["bonusLevel", "currentRarity", "level", "syncGrid"] as const) if (Number.isInteger(s[k])) st[k] = s[k] as number;
      if (typeof s.exRoleEnabled === "boolean") st.exRoleEnabled = s.exRoleEnabled;
      if (Object.keys(st).length) out.state = st;
    }
    return out;
  });
}
/** 引擎 team() 要的形狀 (寶數 / 石盤段數改過 = 預設石盤照這個練度配; 跟 runDoc 同一套) */
const teamForEngine = (team: TeamIn[]) =>
  team.map((t) => ({
    id: t.id, ...(t.potential !== undefined ? { potential: t.potential } : {}), ...(t.grid ? { grid: t.grid } : {}),
    ...(t.state?.bonusLevel != null || t.state?.syncGrid != null ? { state: { ...(t.state.bonusLevel != null ? { bonusLevel: t.state.bonusLevel } : {}), ...(t.state.syncGrid != null ? { syncGrid: t.state.syncGrid } : {}) } } : {}),
  }));

const targetText = (m: { target: number | string; ally: boolean }) => (m.ally ? "隊友" : Number(m.target) === 2 ? "對手單體" : Number(m.target) === 3 ? "對手全體" : "我方");
const catText = (c: string) => (c === "physical" ? "物理" : c === "special" ? "特殊" : "變化");

/** 一份跑完的軸 → 給 AI 看的摘要 */
function runSummary(res: EngineResult, info: EnginePair[], script: Cmd[]) {
  const moveName = (actor: number, c: { sync?: boolean; moveId?: number | null; release?: number }) => {
    const p = info[actor];
    if (!p) return "?";
    if (c.sync) return `拍組招式「${p.sync.name}」`;
    const id = c.release ?? c.moveId;
    return p.moves.find((m) => +m.moveId === +(id ?? -1))?.name ?? String(id);
  };
  return {
    score: res.score,
    ...(res.lo != null && res.hi != null ? { score_range: [res.lo, res.hi] } : {}),
    ...(res.dice ? { dice_range: [res.dice.lo, res.dice.hi] } : {}),
    per_pair: info.map((p, a) => ({ pair: p.name, damage: res.perActor[a] ?? 0 })),
    time_limit_sec: sec(res.limit),
    end_sec: sec(res.end?.t),
    steps: res.rows.map((r) => ({
      n: r.i + 1, pair: info[r.actor]?.name ?? "?", move: moveName(r.actor, { sync: r.sync || script[r.i]?.sync, moveId: r.moveId ?? script[r.i]?.moveId, release: r.release }),
      ...(r.t != null ? { t: sec(r.t) } : {}),
      damage: r.dmg,
      ...(r.lo != null && r.hi != null && r.hi > r.lo ? { range: [r.lo, r.hi] } : {}),
      ...(r.dice ? { dice_range: r.dice } : {}),
      ...(r.miss ? { miss: true } : {}),
      ...(r.late ? { after_time_up: true } : {}),
      ...(r.skip ? { not_used: r.skip } : {}),
      ...(r.defer ? { waited: r.defer } : {}),
    })),
    foe_actions: (res.foes ?? []).map((f) => ({ t: sec(f.t), foe: f.pos, move: f.move, ...(f.sync ? { sync: true } : {}) })),
    ...(res.gym ? { gym: { cleared: res.gym.cleared, points: res.gym.points ?? null, hp_max: res.gym.hpMax, hp_left: res.gym.hpLeft, ko_sec: res.gym.koT.map((t) => sec(t)) } } : {}),
    ...(res.gridIssues?.length ? { grid_issues: res.gridIssues.map((g) => ({ pair: info[g.actor]?.name ?? "?", errors: g.errors })) } : {}),
  };
}

export async function callTool(name: string, a: Args, deps: McpDeps): Promise<unknown> {
  if (name === "list_events") {
    const sf = await (await deps.engine()).stages();
    const kind = String(a.kind ?? "all"), past = a.include_past === true, t = deps.today();
    const events: { event_id: string; kind: string; title: string; start: string; end: string; status: string; stages: unknown[] }[] = [];
    for (const d of sf.dcs) {
      const k = d.id.startsWith("cyc-") ? "weekly" : "rank";
      if ((kind !== "all" && kind !== k) || !d.stages.length) continue;
      if (!past && ymd(d.end) < t) continue;
      events.push({
        event_id: d.id, kind: k === "weekly" ? "每週傷害挑戰" : "激鬥訓練", title: cleanTitle(d.title), start: ymd(d.start), end: ymd(d.end), status: statusOf(d.start, d.end, t),
        stages: d.stages.map((s, i) => ({ stage: i + 1, weak: TYPE_ZH[s.weakId] ?? null, foes: s.foes.map((f) => f.name).join(" / "), ...(s.npcs > 1 ? { three_foes: true } : {}), ...(s.theme ? { rule: s.theme.replace(/\s+/g, "") } : {}) })),
      });
    }
    if (kind === "all" || kind === "gym")
      for (const e of sf.gvg ?? [])
        events.push({
          event_id: `gvg:${e.id}`, kind: "道館戰", title: cleanTitle(e.title), start: ymd(e.start), end: ymd(e.end), status: statusOf(e.start, e.end, t, e.provisional),
          stages: e.stages.map((s, i) => ({ stage: i + 1, weak: TYPE_ZH[s.weakId] ?? null, ...(s.leader && s.leader !== "未公布" ? { leader: s.leader } : {}), foes: s.enemy || s.foes.map((f) => f.name).join(" / "), rounds: s.rounds })),
        });
    const order: Record<string, number> = { 進行中: 0, 即將開始: 1, "預估 (官方資料還沒出)": 1, 已結束: 2 };
    events.sort((x, y) => order[x.status] - order[y.status] || (order[x.status] === 2 ? y.start.localeCompare(x.start) : x.start.localeCompare(y.start)));
    return { today: t, events };
  }

  if (name === "search_pairs") {
    const all = await deps.pairs();
    const q = String(a.query ?? "").replace(/\s+/g, "").toLowerCase();
    const typeEn = a.type ? TYPE_EN[TYPE_ZH.indexOf(String(a.type))] : null;
    const roleFile = a.role ? ROLE_FILE[ROLE_ZH.indexOf(String(a.role))] : null;
    const hits = all.filter((p) =>
      (!q || `${p.trainerNameZh ?? ""}${p.pokemonNameZh ?? ""}${p.trainerName ?? ""}${p.pokemonName ?? ""}`.replace(/\s+/g, "").toLowerCase().includes(q))
      && (!typeEn || p.type === typeEn) && (!roleFile || p.roleAsset === roleFile));
    const lim = Math.min(50, Math.max(1, Number(a.limit) || 20));
    return {
      total: hits.length,
      pairs: hits.slice(0, lim).map((p) => ({
        id: p.pairId, name: pairName(p), type: TYPE_ZH[TYPE_EN.indexOf(p.type ?? "")] ?? p.type, role: ROLE_ZH[ROLE_FILE.indexOf(p.roleAsset ?? "")] ?? "",
        ...(p.hasExRole && p.exRole ? { ex_role: ROLE_ZH[ROLE_FILE.indexOf(p.exRole)] ?? p.exRole } : {}),
        star: p.basePotential, ...(p.hasSixEx ? { six_ex: true } : {}), ...(p.hasAwakening ? { super_awakening: true } : {}),
      })),
    };
  }

  const w = await resolve(a, deps);
  const e = await deps.engine();

  if (name === "get_stage") {
    const info = await e.stage(w.dcId, w.engineStage);
    const g = info.gym;
    const gaps = g ? await e.notSimulated(w.dcId, w.engineStage) : [];
    return {
      ...whereOut(w),
      foes: w.st.foes.map((f, k) => ({ pokemon: f.name, position: FOE_POS[k] ?? String(k), ...(f.weakId ? { weak: TYPE_ZH[f.weakId] } : {}) })),
      ...(w.st.theme ? { rule: w.st.theme.replace(/\s+/g, "") } : {}),
      ...(info.foeMoves?.length ? { foe_moves: info.foeMoves.map((m, k) => ({ position: FOE_POS[k] ?? String(k), moves: m.moves.map((x) => x.name), ...(m.sync ? { sync: m.sync.name } : {}) })) } : {}),
      ...(g ? {
        gym: {
          leader: g.leader, round: g.roundLabel, tickets: g.tickets, time_limit_sec: g.timeLimitSec, opening_sync_buff: g.syncBuffInit,
          hp: g.foes.map((f) => ({ pokemon: f.pokemon, hp: f.hp })), base_score: g.score ?? null, ...(g.scoreGuess ? { base_score_guess: true } : {}),
          rules: g.rules, ...(gaps.length ? { not_simulated: gaps } : {}),
        },
      } : {}),
      open_url: await openUrl(deps, emptyDoc(w.dcId, w.engineStage)),
    };
  }

  if (name === "get_pair_moves") {
    const known = new Set((await deps.pairs()).map((p) => p.pairId));
    const team = teamIn(a.team, known);
    const [info, stage, general] = await Promise.all([
      e.team(w.dcId, w.engineStage, teamForEngine(team)),
      e.stage(w.dcId, w.engineStage),
      a.all_potentials === true ? e.potentials() : Promise.resolve(null),
    ]);
    const names = new Map<number, string>();
    for (const o of stage.potentials ?? []) names.set(o.id, o.name);
    for (const gr of general ?? []) for (const o of gr.options) names.set(o.id, o.name);
    for (const p of info) for (const sp of p.special ?? []) for (const o of sp.options) names.set(o.id, o.name);
    return {
      ...whereOut(w),
      pairs: info.map((p, k) => ({
        slot: k, id: p.id, name: p.name, role: ROLE_ZH[p.role] ?? "", state: p.state,
        potential: { id: p.potential ?? null, name: p.potential == null ? "無" : (names.get(p.potential) ?? String(p.potential)) },
        grid: { cells: p.grid.length, from: p.gridFrom },
        sync: { name: p.sync.name, type: TYPE_ZH[p.sync.typeId ?? 0] || null, desc: p.sync.desc },
        moves: p.moves.map((m) => ({
          moveId: m.moveId, name: m.name, type: TYPE_ZH[m.typeId] || null, power: m.power || null, gauge: m.gauge, uses: m.uses, category: catText(m.category), target: targetText(m),
          ...(m.trainer ? { trainer_move: true } : {}), ...(m.extra ? { extra: true } : {}), ...(m.max ? { max_move: true } : {}), ...(m.unlock ? { unlock: m.unlock } : {}), desc: m.desc,
        })),
        special_potentials: (p.special ?? []).flatMap((sp) => sp.options.map((o) => ({ id: o.id, name: o.name, cookie: sp.label }))),
        ...(p.gaps?.length ? { not_simulated: p.gaps.map((x) => `${x.name}: ${x.text}`) } : {}),
      })),
      common_potentials: (stage.potentials ?? []).map((o) => ({ id: o.id, name: o.name })),
      ...(general ? { all_potentials: general.map((gr) => ({ cookie: gr.label, options: gr.options.map((o) => ({ id: o.id, name: o.name })) })) } : {}),
    };
  }

  if (name === "simulate") {
    deps.limit("run");
    const known = new Set((await deps.pairs()).map((p) => p.pairId));
    const team = teamIn(a.team, known);
    if (!Array.isArray(a.script) || !a.script.length) throw new Error("script 至少要一招");
    // 只給了部分練度: 先問引擎預設, 再蓋上去 (軸裡的 state 是整份; 跟排軸頁改練度同一件事)
    const defaults = team.some((t) => t.state) ? await e.team(w.dcId, w.engineStage, teamForEngine(team)) : null;
    const pairs: AxisPair[] = team.map((t, k) => ({
      id: t.id, state: t.state && defaults ? { ...defaults[k].state, ...t.state } : null,
      ...(t.potential !== undefined ? { potential: t.potential } : {}), grid: t.grid ?? null,
    }));
    const script = (a.script as Args[]).map((c): Cmd => ({
      actor: Number(c?.actor),
      ...(c?.sync === true ? { sync: true as const } : Number.isInteger(c?.moveId) ? { moveId: c.moveId as number } : {}),
      ...(c?.wait === true ? { wait: true as const } : {}),
      ...(Number.isInteger(c?.target) && (c.target as number) > 0 && (c.target as number) <= 2 ? { target: c.target as number } : {}),
      ...(Number.isInteger(c?.allyTarget) ? { allyTarget: c.allyTarget as number } : {}),
    }));
    const bad = script.findIndex((c) => !Number.isInteger(c.actor) || c.actor < 0 || c.actor >= team.length || (!c.sync && c.moveId == null));
    if (bad >= 0) throw new Error(`第 ${bad + 1} 招不對: actor 要是 0–${team.length - 1}, 而且要給 moveId 或 sync: true`);
    const orders = Array.isArray(a.orders) && a.orders.length === team.length ? (a.orders as unknown[]).map(Number) : [];
    const doc = normalizeDoc({ v: 1, dcId: w.dcId, stage: w.engineStage, team: pairs, orders, script, spans: [] });
    if (!doc) throw new Error("軸的格式不對");
    const { pairs: info, result } = await deps.runDoc(doc);
    if (!result) throw new Error("引擎沒有算出結果");
    return {
      ...whereOut(w),
      team: info.map((p, k) => ({ slot: k, name: p.name, state: doc.team[k]?.state ?? p.state })),
      ...runSummary(result, info, doc.script),
      open_url: await openUrl(deps, doc),
    };
  }
  throw new Error(`沒有這個工具: ${name}`);
}

// ── JSON-RPC (Streamable HTTP, 無狀態: 一個請求回一個 JSON, 沒有 SSE) ──
type Rpc = { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: Args };
const rpcError = (id: unknown, code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

export async function handleRpc(msg: Rpc, deps: McpDeps): Promise<object | null> {
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return rpcError(msg?.id, -32600, "Invalid Request");
  const { id, method } = msg;
  const params = (msg.params ?? {}) as Args;
  if (id === undefined) return null; // 通知 (notifications/initialized …): 不回
  if (method === "initialize") {
    const want = String(params.protocolVersion ?? "");
    return {
      jsonrpc: "2.0", id,
      result: {
        protocolVersion: VERSIONS.includes(want) ? want : VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "pm-gym-axes", title: "排軸工具", version: "1.0.0", websiteUrl: `${deps.origin}/axes` },
        instructions: MCP_INSTRUCTIONS,
      },
    };
  }
  if (method === "ping") return { jsonrpc: "2.0", id, result: {} };
  if (method === "tools/list") return { jsonrpc: "2.0", id, result: { tools: MCP_TOOLS } };
  if (method === "tools/call") {
    const name = String(params.name ?? "");
    if (!MCP_TOOLS.some((t) => t.name === name)) return rpcError(id, -32602, `Unknown tool: ${name}`);
    try {
      deps.limit("call");
      const out = await callTool(name, (params.arguments ?? {}) as Args, deps);
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(out) }], structuredContent: out } };
    } catch (err) {
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: `錯誤: ${String((err as Error)?.message ?? err)}` }], isError: true } };
    }
  }
  return rpcError(id, -32601, `Method not found: ${method}`);
}
