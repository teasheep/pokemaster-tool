// 給 AI 用的介面 (MCP, Streamable HTTP, 無狀態): POST /api/mcp —— 2026-12-14 sim 網站要停, MCP 搬進 pm-gym
//   使用者:「線上的人不行 (跑 AI 排軸) 除非線上的人用 mcp 然後用他們自己的 AI 去跑排軸」「不想要多開一個 UI 類似的 sim」
//   - 跟排軸工具 (/axes) 同一個引擎、同一條路 (lib/axis/engine.ts 的 runDoc): AI 跑出來的分數 = 排軸頁打開看到的分數
//   - 七支, 全部唯讀: 活動清單 / 關卡 / 找拍組 / 一對拍組的全部資料 / 排軸用的招式與預設練度 / 裝備 / 跑一份軸;
//     遊戲資料一律讀 lib/game (src/data/game, npm run data:refresh), 不要在這裡抄第二份;
//     **不給** 推薦隊伍 / 排行 / 算好的打法 (使用者:「我們算好的隊伍、排行、推薦出招都不准出現」—— sim 的 get_plan 不搬)
//   - 回傳帶 open_url (/axes?import=…, lib/axis/import-link.ts): 使用者在瀏覽器打開、按「儲存」才存成自己的軸; MCP 本身不寫任何東西
//   - 道館資料也在這一個 MCP (2026-12-25 使用者:「就一起放同一個MCP裡就好」): get_gym / get_owned_pairs = lib/gym/mcp-data.ts, 範圍跟 /api/export 一樣
//   - 授權 = 「資料連線」那把個人金鑰 (route.ts 擋); 這個檔不知道是誰, 依賴 (引擎 / 圖鑑) 從外面給 —— 測試換成假的
//   ⚠ 這個檔不可以標 "use client"
import { gvgId } from "@/components/axis/home/stage-text";
import { TYPE_LABELS } from "@/data/sync-pairs";
import { lockedCells, TARGET_ZH } from "@/lib/game/data";
import { findEffect, gameId, pairDetail, ROLE_ZH } from "@/lib/game/detail";
import { gymRounds, stagePassives } from "@/lib/game/stages";
import type { ExportData } from "@/lib/gym/export-data";
import { callGymTool, GYM_TOOLS } from "@/lib/gym/mcp-data";
import { pairName } from "@/lib/pairs/name";
import type { ClientPairRecord } from "@/lib/pairs/types";

import { emptyDoc, normalizeDoc, type AxisDoc, type AxisPair } from "./doc";
import type { AxisEngine } from "./engine";
import { chanceName, chanceShown, chanceTarget, possibleChances } from "./chances";
import type { Chance, ChanceSet, Cmd, EnginePair, EngineResult, EngineStage, PairState } from "./engine-types";
import { moveIn } from "./pair-move";
import { effectiveGearSet, FLAT_MAX, normalizeGearSet, SET_SLOTS, TYPE_GEAR_STATS } from "./gear-set";
import { encodeImport } from "./import-link";
import { GEAR_COND_ZH, GEAR_MAX, GEAR_ON_ZH, GEAR_SLOT_ZH, GEAR_STAT_ZH, loadSkillGear } from "./skill-gear";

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
  /** 金鑰主人看得到的資料 (跟 /api/export 同一支); false = 只要自己的收藏 */
  data: (withGyms: boolean) => Promise<ExportData>;
  /** 額度: 超過就丟例外 (route.ts 的每把金鑰計數); run = 跑一份軸 */
  limit: (kind: "call" | "run") => void;
};

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]; // 認得的協定版本 (新到舊)
/** 引擎的屬性編號 1..18 (0 = 沒有) */
const TYPE_ZH = ["", ...Object.values(TYPE_LABELS)];
const TYPE_EN = ["", ...Object.keys(TYPE_LABELS)];
const ROLE_FILE = ["ROLE_001P", "ROLE_001S", "ROLE_002", "ROLE_004", "ROLE_008", "ROLE_016", "ROLE_032"];
/** 引擎的對手順序 (cmd.target / foeMoves): 0 中 / 1 右 / 2 左 */
const FOE_POS = ["中", "右", "左"];

export const MCP_INSTRUCTIONS = `教練休息室 (寶可夢大師 EX 道館協作站): 玩家自己與道館的資料, 加上排軸 (道館對戰 / 每週傷害挑戰 / 激鬥訓練), 計算引擎跟網站的排軸工具同一個。全部唯讀。
玩家與道館的資料: get_gym (成員 / 挑戰券 / 道具 / 隊伍庫 / 道館對戰) 與 get_owned_pairs (自己有哪些拍組與寶數 / 某位成員的 / 某一對誰有)。排隊伍時先查持有的拍組。
排軸的流程: list_events (有哪些活動) → get_stage (那一關的對手 / 規則 / 時間) → search_pairs (用名字 / 屬性 / 體系 / 效果找拍組) → get_pair (一對的全部資料: 能力值 / 招式 / 被動 / 主題 / 石盤 / 潛能) → get_pair_moves (三對的招式 moveId 與預設練度) → simulate (照出招順序跑一場, 拿總分與每一招的時間 / 傷害)。
這裡只算你給的隊伍與出招, 不提供推薦隊伍或算好的打法; 要比較就自己多跑幾種。
沒給練度 = 引擎的預設練度 (寶5、可以超覺醒的是超覺醒5、有 6★EX 的 6★EX、Lv200); 要照玩家自己的練度就在 team[].state 給 bonusLevel (1–5 = 寶1–5, 6–10 = 超覺醒1–5) / currentRarity / level。
招式的 power 是寶1 的威力 (寶數每多 1 級 +5%, 寶5 = ×1.2; 超覺醒再加)。招式、被動、數值一律以這裡回的遊戲資料為準, 不要憑記憶補。
裝備一隊共用三件 (手繩 / 領巾 / 胸針); 沒給 gear = 這一關弱點屬性的 ★3 屬性裝備三件 (跟排軸工具的預設一樣), 技能裝備的主題 / 能力值 / 詞條用 get_gear 查。
機率事件 (命中 / 要害 / 追加效果) 一律「機率過半的算發生」; 分數給區間 (score_range), 回答時請講區間; dice_range = 要害 / 降對手能力 / 隨機挑能力這些骰子全好 ~ 全壞時的分數 (不改出招, 只讓傷害浮動)。時間一律是戰鬥秒 (遊戲計時器)。
simulate 與 get_stage 回傳的 open_url 是「在排軸工具打開」的連結: 給使用者點, 他在網站上按儲存就會存成自己的軸, 可以接著一招一招微調。`;

const S = { type: "string" } as const, I = { type: "integer" } as const, B = { type: "boolean" } as const;
const stageArgs = {
  event_id: { ...S, description: "活動代號 (list_events 的 event_id), 例 cyc-1030460600604010 / 8110 / gvg:5" },
  stage: { ...I, minimum: 1, description: "第幾關 (1 起算; 每週傷害挑戰只有 1 關, 激鬥訓練 3 關, 道館對戰 8 關), 預設 1" },
  round: { ...I, minimum: 1, maximum: 18, description: "道館對戰才用: 第幾輪 (1–3 = R1–R3, 4 = Ex1 …), 預設 1" },
  tickets: { ...I, minimum: 1, maximum: 3, description: "道館對戰才用: 用幾張券 (R1–R3 固定 3 張), 預設 3" },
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
/** 機率事件的開關 (key = 上一次 simulate 回答的 id 原封不動) */
const chancesSchema = {
  type: "object", additionalProperties: { type: ["boolean", "integer"] },
  description: "key = 上一次 simulate 回答裡 chances 的 id (原封不動), 值 = true 發生 / false 沒發生; 有 options 的給第幾個 (0 起算)。沒寫到的照預設",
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
    chances: { ...chancesSchema, description: `這一招的機率事件這次算不算發生。${chancesSchema.description}` },
  },
};
const pieceSchema = {
  type: ["object", "null"], additionalProperties: false,
  description: "屬性裝備 = { type } (那個屬性的 ★3); 技能裝備 = { themes, stats, skills } (get_gear 查 id 與範圍); null = 沒穿",
  properties: {
    type: { type: "string", enum: TYPE_ZH.slice(1), description: "屬性裝備的屬性" },
    themes: { type: "array", items: I, maxItems: 3, description: "技能裝備的主題 id; 隊裡帶其中一個主題的拍組才吃得到這一件" },
    stats: { type: "object", additionalProperties: false, description: "技能裝備的能力值", properties: Object.fromEntries(["hp", "atk", "def", "spa", "spd", "spe"].map((k) => [k, I])) },
    skills: { type: "array", items: I, maxItems: 3, description: "技能裝備的詞條 id" },
  },
};
const gearSchema = {
  type: "object", additionalProperties: false, description: "整隊共用的三件裝備; 不給 = 這一關弱點屬性的 ★3 屬性裝備三件。沒寫到的部位 = 沒穿",
  properties: {
    bracelet: { ...pieceSchema, description: `手繩。${pieceSchema.description}` }, bandana: { ...pieceSchema, description: `領巾。${pieceSchema.description}` }, pin: { ...pieceSchema, description: `胸針。${pieceSchema.description}` },
    flat: {
      type: "object", additionalProperties: false, description: "不分三件, 直接給合計: 攻擊・特攻各加多少 / 招式威力 % / 拍組招式威力 % (給了就不看三件)",
      properties: { stat: { ...I, minimum: 0, maximum: FLAT_MAX.stat }, move: { ...I, minimum: 0, maximum: FLAT_MAX.pct }, sync: { ...I, minimum: 0, maximum: FLAT_MAX.pct } },
    },
  },
};
const RO = { readOnlyHint: true, openWorldHint: false };

export const MCP_TOOLS = [
  ...GYM_TOOLS,
  {
    name: "list_events", title: "活動清單",
    description: "列出排得了軸的活動: 每週傷害挑戰、激鬥訓練、道館對戰 (每一回)。每個活動有 event_id、日期、狀態 (進行中 / 即將開始 / 已結束) 與每一關的弱點屬性、對手。",
    inputSchema: { type: "object", additionalProperties: false, properties: { kind: { type: "string", enum: ["all", "weekly", "rank", "gym"], description: "weekly = 每週傷害挑戰, rank = 激鬥訓練, gym = 道館對戰; 預設 all" }, include_past: { ...B, description: "連已結束的傷害挑戰 / 激鬥訓練也列 (預設不列)" } } },
    annotations: RO,
  },
  {
    name: "get_stage", title: "關卡資訊",
    description: "一關的詳細資料: 對手 (弱點 / 每一隻會用的招與說明 / 被動)、關卡規則、時間; 道館對戰另外有那一輪的 HP、規則、館主被動、基本分數, all_rounds = 每一輪都列。不含推薦隊伍。",
    inputSchema: { type: "object", required: ["event_id"], additionalProperties: false, properties: { ...stageArgs, all_rounds: { ...B, description: "道館對戰才用: 另外列出這一關每一輪的 HP / 規則 / 新加的被動 / 基本分數" } } },
    annotations: RO,
  },
  {
    name: "search_pairs", title: "找拍組",
    description: "用名字 (訓練家或寶可夢, 繁體中文, 部分符合即可) / 屬性 / 弱點 / 體系 / 效果找拍組 id。效果 = 招式、拍組招式、被動、石盤的名稱或說明裡有的字, 會附上是哪一招 / 哪個被動。",
    inputSchema: {
      type: "object", additionalProperties: false,
      properties: {
        query: { ...S, description: "名字的一部分, 例「小智」「皮卡丘」" },
        type: { type: "string", enum: TYPE_ZH.slice(1), description: "寶可夢屬性" },
        weak: { type: "string", enum: TYPE_ZH.slice(1), description: "拍組自己的弱點屬性" },
        role: { type: "string", enum: ROLE_ZH, description: "體系 (EX 體系也算)" },
        effect: { ...S, description: "效果的關鍵字, 空白隔開 = 同一條說明裡都要有, 例「水屬性抵抗」「特防 降低」「下雨」" },
        limit: { ...I, minimum: 1, maximum: 50, description: "最多列幾個, 預設 20" },
      },
    },
    annotations: RO,
  },
  {
    name: "get_pair", title: "拍組的全部資料",
    description: "1–3 對拍組的完整遊戲資料 (不用先選關卡): 屬性 / 弱點 / 體系 / EX 體系、指定練度的能力值、每一招與拍組招式 (威力 / 命中 / 計量槽 / 次數 / 說明)、被動、超覺醒被動、主題加成、變了形態之後的差別、專屬潛能; grid: true 另外列出整張石盤。",
    inputSchema: {
      type: "object", required: ["ids"], additionalProperties: false,
      properties: {
        ids: { type: "array", minItems: 1, maxItems: 3, items: S, description: "拍組 id (search_pairs 給的)" },
        state: { ...stateSchema, description: `能力值用的${stateSchema.description}` },
        grid: { ...B, description: "列出石盤每一格 (很長)" },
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
    name: "get_gear", title: "裝備",
    description: "整隊共用的三件裝備: 屬性裝備的能力值、技能裝備每個部位的能力值範圍、可以抽到的主題與詞條 (simulate 的 gear 用這裡的 id)。詞條預設只列最高階。",
    inputSchema: {
      type: "object", additionalProperties: false,
      properties: {
        query: { ...S, description: "詞條的名稱或說明裡有這段字, 例「要害」「水屬性」" },
        on: { type: "string", enum: Object.values(GEAR_ON_ZH), description: "詞條加在哪裡" },
        all_tiers: { ...B, description: "每一階都列 (預設只列最高階)" },
      },
    },
    annotations: RO,
  },
  {
    name: "simulate", title: "跑一份軸",
    description: "用指定的隊伍與出招順序跑一場 (跟排軸工具同一個引擎), 回傳總分區間、每一對打了多少、每一招的出手時間 / 傷害 / 沒出手的原因、對手的行動; 道館對戰另外有每隻剩多少 HP、有沒有全倒、得幾分。機率超過一半的當作發生，其他當作沒有；每一招的 chances 列出各個事件, 要改用 script 的 chances 指定。附 open_url 可以在排軸工具打開這一份。",
    inputSchema: {
      type: "object", required: ["event_id", "team", "script"], additionalProperties: false,
      properties: {
        ...stageArgs,
        team: { type: "array", minItems: 1, maxItems: 3, items: teamItem, description: "1–3 對拍組 (遊戲編制的順序)" },
        gear: gearSchema,
        script: { type: "array", minItems: 1, maxItems: 400, items: scriptItem, description: "出招順序 (照順序按; 按不出來的會標原因)" },
        orders: { type: "array", items: { ...I, minimum: 1, maximum: 3 }, description: "迎擊順位 (照 team 順序, 1 = 對手的單體攻擊先打這一對); 不給 = 遊戲預設" },
        foeChances: { type: "object", additionalProperties: chancesSchema, description: "對手行動的機率事件: key = foe_actions 的 key (第幾隻:第幾次), 值 = 那一次的開關" },
        openChances: { ...chancesSchema, description: `第一招之前的機率事件 (opening_chances)。${chancesSchema.description}` },
      },
    },
    annotations: RO,
  },
] as const;

type Args = Record<string, unknown>;
type Where = { dcId: string; engineStage: number; st: EngineStage; event: string; stageNo: number; round?: string; tickets?: number };

const ymd = (s: string) => String(s ?? "").replace(/\//g, "-").slice(0, 10);
const sec = (ms: number | null | undefined) => (ms == null ? null : Math.round(ms / 100) / 10);
const pct = (p: number) => Math.round(p * 1000) / 10;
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
    if (!ed) throw new Error(`沒有這次道館對戰: ${ev} (用 list_events 看有哪些)`);
    if (!(stageNo >= 1 && stageNo <= ed.stages.length)) throw new Error(`道館對戰的關卡是 1–${ed.stages.length}`);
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

const knownIds = async (deps: McpDeps) => new Map((await deps.pairs()).map((p) => [p.pairId, pairName(p)]));
/** 站上的拍組 id → 引擎與遊戲資料用的 id (主角的拍組不一樣); 不對外的 / 沒有資料的 = 丟例外 */
async function playable(id: string, known: Map<string, string>): Promise<string> {
  if (!known.has(id)) throw new Error(`不認得的拍組 id: ${id} (用 search_pairs 找)`);
  const g = await gameId(id);
  if (!g) throw new Error(`${known.get(id)} 還沒有遊戲資料`);
  return g;
}

/** simulate 的 gear → 軸裡的 gearSet; 每個 id 與數值都對過遊戲資料, 不對就丟例外 (不要默默夾掉) */
async function gearIn(raw: unknown): Promise<AxisDoc["gearSet"]> {
  if (raw == null) return undefined;
  const o = raw as Args, d = await loadSkillGear();
  const piece = (slot: (typeof SET_SLOTS)[number]) => {
    const x = o[slot.toLowerCase()] as Args | null | undefined, zh = GEAR_SLOT_ZH[slot];
    if (x == null) return null;
    if (x.type != null) {
      const type = TYPE_ZH.indexOf(String(x.type));
      if (type < 1) throw new Error(`${zh}: 沒有這個屬性「${String(x.type)}」`);
      return { kind: "type", type };
    }
    const tags = ((x.themes ?? []) as unknown[]).map(Number), skills = ((x.skills ?? []) as unknown[]).map(Number), stats = (x.stats ?? {}) as Record<string, number>;
    if (tags.length > GEAR_MAX.tags || skills.length > GEAR_MAX.skills || Object.keys(stats).length > GEAR_MAX.stats) throw new Error(`${zh}: 主題 / 能力值 / 詞條各最多 3 個`);
    for (const t of tags) if (!d.tags.some((y) => y.id === t)) throw new Error(`${zh}: 沒有這個主題 id ${t} (用 get_gear 查)`);
    for (const t of skills) if (!d.skills.some((y) => y.id === t)) throw new Error(`${zh}: 沒有這個詞條 id ${t} (用 get_gear 查)`);
    for (const [k, v] of Object.entries(stats)) {
      const r = d.stats[slot].find((y) => y.stat === k);
      if (!r) throw new Error(`${zh}沒有「${GEAR_STAT_ZH[k] ?? k}」這項能力值`);
      if (!(v >= 0 && v <= r.max)) throw new Error(`${zh}的${GEAR_STAT_ZH[k]}最高 ${r.max}`);
    }
    return { kind: "skill", tags, skills, stats };
  };
  const set = normalizeGearSet({ ...Object.fromEntries(SET_SLOTS.map((k) => [k, piece(k)])), ...(o.flat ? { flat: { stat: 0, move: 0, sync: 0, ...(o.flat as object) } } : {}) });
  const flat = o.flat as Args | undefined;
  if (flat && Number(flat.move ?? 0) + Number(flat.sync ?? 0) > FLAT_MAX.pct) throw new Error(`招式 % 與拍組招式 % 合計最高 ${FLAT_MAX.pct}`);
  return set;
}

type TeamIn = { id: string; potential?: number | null; grid?: string[]; state?: Partial<PairState> };
function stateIn(s: Args): Partial<PairState> {
  const st: Partial<PairState> = {};
  for (const [k, lo, hi] of [["bonusLevel", 1, 10], ["currentRarity", 1, 6], ["level", 1, 200], ["syncGrid", 0, 5]] as const) {
    if (s[k] == null) continue;
    if (!Number.isInteger(s[k]) || (s[k] as number) < lo || (s[k] as number) > hi) throw new Error(`練度的 ${k} 要是 ${lo}–${hi}`);
    st[k] = s[k] as number;
  }
  if (typeof s.exRoleEnabled === "boolean") st.exRoleEnabled = s.exRoleEnabled;
  return st;
}
async function teamIn(raw: unknown, deps: McpDeps): Promise<TeamIn[]> {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 3) throw new Error("team 要 1–3 對");
  const known = await knownIds(deps);
  return Promise.all(raw.map(async (t) => {
    const o = (typeof t === "string" ? { id: t } : t) as Args | null;
    const id = await playable(String(o?.id ?? ""), known);
    const out: TeamIn = { id };
    if (o && o.potential !== undefined) out.potential = o.potential == null ? null : Number(o.potential);
    if (o && Array.isArray(o.grid)) {
      out.grid = o.grid.slice(0, 200).map(String);
      const lock = await lockedCells(id), bad = out.grid.filter((c) => lock.has(c));
      if (bad.length) throw new Error(`尚未開放的石盤格: ${bad.join(", ")}`);
    }
    if (o?.state && typeof o.state === "object") {
      const st = stateIn(o.state as Args);
      if (Object.keys(st).length) out.state = st;
    }
    return out;
  }));
}
/** 引擎 team() 要的形狀 (寶數 / 石盤段數改過 = 預設石盤照這個練度配; 跟 runDoc 同一套) */
const teamForEngine = (team: TeamIn[]) =>
  team.map((t) => ({
    id: t.id, ...(t.potential !== undefined ? { potential: t.potential } : {}), ...(t.grid ? { grid: t.grid } : {}),
    ...(t.state?.bonusLevel != null || t.state?.syncGrid != null ? { state: { ...(t.state.bonusLevel != null ? { bonusLevel: t.state.bonusLevel } : {}), ...(t.state.syncGrid != null ? { syncGrid: t.state.syncGrid } : {}) } } : {}),
  }));

const targetText = (m: { target: number | string; ally: boolean }) => (m.ally ? "隊友一位" : TARGET_ZH[Number(m.target)] ?? "我方");
const catText = (c: string) => (c === "physical" ? "物理" : c === "special" ? "特殊" : "變化");

/** 實際穿的那一套 → 看得懂的字 */
async function gearOut(set: ReturnType<typeof effectiveGearSet>) {
  if (!set) return null;
  if (set.flat) return { flat: set.flat };
  const d = await loadSkillGear();
  return Object.fromEntries(SET_SLOTS.map((k) => {
    const p = set[k];
    if (!p) return [k.toLowerCase(), null];
    if (p.kind === "type") return [k.toLowerCase(), `${TYPE_ZH[p.type]}屬性 ★${p.rarity ?? 3}`];
    return [k.toLowerCase(), { themes: (p.tags ?? []).map((t) => d.tags.find((x) => x.id === t)?.name), stats: p.stats, skills: (p.skills ?? []).map((t) => d.skills.find((x) => x.id === t)?.name) }];
  }));
}

/** 機率事件 → 給 AI 看的 (只列真的會擲骰的 1–99% 與改過的); id 原封不動拿回來填 chances 就能改 */
function chanceList(list: Chance[] | undefined, info: EnginePair[]) {
  return (list ?? []).filter(chanceShown).map((c) => {
    const t = chanceTarget(c);
    const on = t && (t.ally ? info[t.at]?.name : FOE_POS[t.at]);
    const set = c.set ? { set: true } : {};
    return c.what === "pick"
      ? { id: c.id, name: c.label ?? "隨機", ...(on ? { on } : {}), options: c.options, percent: c.probs.map(pct), picked: c.pick, ...set }
      : { id: c.id, name: chanceName(c), ...(on ? { on } : {}), percent: pct(c.p), happened: c.on, ...set };
  });
}
/** 指定了、但這一場沒有照著用的 (id 認不得 / 值不對): 列出來, 不要默默吞掉 */
function unusedChances(given: unknown, list: Chance[] | undefined): string[] {
  if (!given || typeof given !== "object") return [];
  return Object.entries(given).flatMap(([id, v]) => (list?.some((c) => c.id === id && (c.what === "pick" ? c.pick : c.on) === v) ? [] : [id]));
}

/** 一份跑完的軸 → 給 AI 看的摘要 */
function runSummary(res: EngineResult, info: EnginePair[], script: Cmd[]) {
  const moveName = (actor: number, c: { sync?: boolean; moveId?: number | null; release?: number }) => {
    const p = info[actor];
    if (!p) return "?";
    if (c.sync) return `拍組招式「${p.sync.name}」`;
    const id = c.release ?? c.moveId;
    return moveIn(p, id)?.name ?? String(id);
  };
  const steps = res.rows.map((r) => ({ r, chances: chanceList(possibleChances(r.chances ?? [], script[r.i] ?? {}, info[r.actor], r), info) }));
  const foes = res.enemyRows?.filter((f) => !f.removed && !f.cancel).map((f) => ({ f, chances: chanceList(f.chances, info) }));
  const opening = chanceList(res.openChances, info);
  const all = [...steps, ...(foes ?? []), { chances: opening }].flatMap((x) => x.chances).flatMap((c) => ("happened" in c && !("set" in c) ? [c.happened] : []));
  return {
    score: res.score,
    ...(res.lo != null && res.hi != null ? { score_range: [res.lo, res.hi] } : {}),
    ...(res.dice ? { dice_range: [res.dice.lo, res.dice.hi] } : {}),
    per_pair: info.map((p, a) => ({ pair: p.name, damage: res.perActor[a] ?? 0 })),
    time_limit_sec: sec(res.limit),
    end_sec: sec(res.end?.t),
    // 沒指定的機率事件照預設算了幾個 (多選一不算在內)
    assumed: { happened: all.filter(Boolean).length, not_happened: all.filter((x) => !x).length },
    ...(opening.length ? { opening_chances: opening } : {}),
    steps: steps.map(({ r, chances }) => ({
      n: r.i + 1, pair: info[r.actor]?.name ?? "?", move: moveName(r.actor, { sync: r.sync || script[r.i]?.sync, moveId: r.moveId ?? script[r.i]?.moveId, release: r.release }),
      ...(r.t != null ? { t: sec(r.t) } : {}),
      damage: r.dmg,
      ...(r.lo != null && r.hi != null && r.hi > r.lo ? { range: [r.lo, r.hi] } : {}),
      ...(r.dice ? { dice_range: r.dice } : {}),
      ...(r.miss ? { miss: true } : {}),
      ...(r.late ? { after_time_up: true } : {}),
      ...(r.skip ? { not_used: r.skip } : {}),
      ...(r.defer ? { waited: r.defer } : {}),
      ...(chances.length ? { chances } : {}),
    })),
    foe_actions: foes
      ? foes.map(({ f, chances }) => ({ ...(f.n != null ? { key: `${f.foe}:${f.n}` } : {}), t: sec(f.t), foe: FOE_POS[f.foe] ?? String(f.foe), move: f.name, ...(f.sync ? { sync: true } : {}), ...(f.skipped ? { not_used: f.skipped } : {}), ...(chances.length ? { chances } : {}) }))
      : (res.foes ?? []).map((f) => ({ t: sec(f.t), foe: f.pos, move: f.move, ...(f.sync ? { sync: true } : {}) })),
    ...(res.gym ? { gym: { cleared: res.gym.cleared, points: res.gym.points ?? null, hp_max: res.gym.hpMax, hp_left: res.gym.hpLeft, ko_sec: res.gym.koT.map((t) => sec(t)) } } : {}),
    ...(res.gridIssues?.length ? { grid_issues: res.gridIssues.map((g) => ({ pair: info[g.actor]?.name ?? "?", errors: g.errors })) } : {}),
  };
}

export async function callTool(name: string, a: Args, deps: McpDeps): Promise<unknown> {
  if (GYM_TOOLS.some((t) => t.name === name)) return callGymTool(name, a, deps.data);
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
          event_id: `gvg:${e.id}`, kind: "道館對戰", title: cleanTitle(e.title), start: ymd(e.start), end: ymd(e.end), status: statusOf(e.start, e.end, t, e.provisional),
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
    const found = String(a.effect ?? "").trim() ? await findEffect(String(a.effect)) : null;
    const weakEn = a.weak ? TYPE_EN[TYPE_ZH.indexOf(String(a.weak))] : null;
    const hits = all.filter((p) =>
      (!q || `${p.trainerNameZh ?? ""}${p.pokemonNameZh ?? ""}${p.trainerName ?? ""}${p.pokemonName ?? ""}`.replace(/\s+/g, "").toLowerCase().includes(q))
      && (!typeEn || p.type === typeEn) && (!roleFile || p.roleAsset === roleFile || (p.hasExRole && p.exRole === roleFile))
      && (!weakEn || p.weakType === weakEn) && (!found || found.has(p.pairId)));
    const lim = Math.min(50, Math.max(1, Number(a.limit) || 20));
    return {
      total: hits.length,
      pairs: hits.slice(0, lim).map((p) => ({
        id: p.pairId, name: pairName(p), type: TYPE_ZH[TYPE_EN.indexOf(p.type ?? "")] ?? p.type, role: ROLE_ZH[ROLE_FILE.indexOf(p.roleAsset ?? "")] ?? "",
        ...(p.hasExRole && p.exRole ? { ex_role: ROLE_ZH[ROLE_FILE.indexOf(p.exRole)] ?? p.exRole } : {}),
        star: p.basePotential, ...(p.hasSixEx ? { six_ex: true } : {}), ...(p.hasAwakening ? { super_awakening: true } : {}), ...(p.weakType ? { weak: TYPE_ZH[TYPE_EN.indexOf(p.weakType)] } : {}),
        ...(found ? { found_in: found.get(p.pairId) } : {}),
      })),
    };
  }

  if (name === "get_pair") {
    if (!Array.isArray(a.ids) || a.ids.length < 1 || a.ids.length > 3) throw new Error("ids 要 1–3 個");
    const known = await knownIds(deps), state = a.state && typeof a.state === "object" ? stateIn(a.state as Args) : undefined;
    return { pairs: await Promise.all(a.ids.map(async (id) => pairDetail(await playable(String(id), known), { state, grid: a.grid === true }))) };
  }

  if (name === "get_gear") {
    const d = await loadSkillGear(), q = String(a.query ?? "").replace(/\s+/g, "");
    const skills = d.skills.filter((x) => (a.all_tiers === true || x.best) && (!a.on || GEAR_ON_ZH[x.on] === a.on) && (!q || `${x.name}${x.desc}`.replace(/\s+/g, "").includes(q)));
    return {
      type_gear: SET_SLOTS.map((k) => ({ slot: k.toLowerCase(), name: GEAR_SLOT_ZH[k], stats: Object.fromEntries(TYPE_GEAR_STATS[k].map(([x, v]) => [GEAR_STAT_ZH[x], v])) })),
      type_gear_note: "★3 Lv15; 拍組的屬性跟裝備不同 = 能力值只有一半",
      skill_gear: {
        max: { themes: GEAR_MAX.tags, stats: GEAR_MAX.stats, skills: GEAR_MAX.skills }, note: "拍組要帶這一件的其中一個主題, 能力值與詞條才生效 (沒給主題 = 當作都生效); 減傷的詞條 simulate 不算",
        stats: Object.fromEntries(SET_SLOTS.map((k) => [k.toLowerCase(), d.stats[k].map((r) => ({ stat: r.stat, name: GEAR_STAT_ZH[r.stat], min: r.min, max: r.max, ...(r.guaranteed ? { always: true } : {}) }))])),
        themes: d.tags.map((t) => ({ id: t.id, name: t.name })),
        skills: skills.map((x) => ({ id: x.id, name: x.name, desc: x.desc, on: GEAR_ON_ZH[x.on], when: GEAR_COND_ZH[x.cond], pct: x.pct })),
      },
    };
  }

  const w = await resolve(a, deps);
  const e = await deps.engine();

  if (name === "get_stage") {
    const info = await e.stage(w.dcId, w.engineStage);
    const g = info.gym;
    const own = await stagePassives(w.dcId, w.engineStage);
    const gaps = g ? await e.notSimulated(w.dcId, w.engineStage) : [];
    return {
      ...whereOut(w),
      foes: w.st.foes.map((f, k) => ({ pokemon: f.name, position: FOE_POS[k] ?? String(k), ...(f.weakId ? { weak: TYPE_ZH[f.weakId] } : {}), passives: own.passives[k] ?? [] })),
      ...(w.st.theme ? { rule: w.st.theme.replace(/\s+/g, "") } : {}),
      ...(info.foeMoves?.length ? { foe_moves: info.foeMoves.map((m, k) => ({ position: FOE_POS[k] ?? String(k), moves: m.moves.map((x) => ({ name: x.name, uses: x.uses, ...own.move(x.moveId) })), ...(m.sync ? { sync: { name: m.sync.name, ...own.move(m.sync.moveId) } } : {}) })) } : {}),
      ...(g ? {
        gym: {
          leader: g.leader, round: g.roundLabel, tickets: g.tickets, time_limit_sec: g.timeLimitSec, opening_sync_buff: g.syncBuffInit,
          hp: g.foes.map((f) => ({ pokemon: f.pokemon, hp: f.hp })), base_score: g.score ?? null, ...(g.scoreGuess ? { base_score_guess: true } : {}),
          rules: g.rules, ...(a.all_rounds === true ? { all_rounds: await gymRounds(w.dcId) } : {}), ...(gaps.length ? { not_simulated: gaps } : {}),
        },
      } : {}),
      open_url: await openUrl(deps, emptyDoc(w.dcId, w.engineStage)),
    };
  }

  if (name === "get_pair_moves") {
    const team = await teamIn(a.team, deps);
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
          moveId: m.moveId, name: m.name, type: TYPE_ZH[m.typeId] || null, power: m.power || null, accuracy: m.acc ?? null, gauge: m.gauge, uses: m.uses, category: catText(m.category), target: targetText(m),
          ...(m.trainer ? { trainer_move: true } : {}), ...(m.extra ? { extra: true } : {}), ...(m.max ? { max_move: true } : {}), ...(m.unlock ? { unlock: m.unlock } : {}), desc: m.desc,
        })),
        special_potentials: (p.special ?? []).flatMap((sp) => sp.options.map((o) => ({ id: o.id, name: o.name, desc: o.desc, cookie: sp.label }))),
        ...(p.gaps?.length ? { not_simulated: p.gaps.map((x) => `${x.name}: ${x.text}`) } : {}),
      })),
      common_potentials: (stage.potentials ?? []).map((o) => ({ id: o.id, name: o.name, desc: o.desc })),
      ...(general ? { all_potentials: general.map((gr) => ({ cookie: gr.label, options: gr.options.map((o) => ({ id: o.id, name: o.name, desc: o.desc })) })) } : {}),
    };
  }

  if (name === "simulate") {
    deps.limit("run");
    const team = await teamIn(a.team, deps);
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
      ...(c?.chances ? { chances: c.chances as ChanceSet } : {}),
    }));
    const bad = script.findIndex((c) => !Number.isInteger(c.actor) || c.actor < 0 || c.actor >= team.length || (!c.sync && c.moveId == null));
    if (bad >= 0) throw new Error(`第 ${bad + 1} 招不對: actor 要是 0–${team.length - 1}, 而且要給 moveId 或 sync: true`);
    const gearSet = await gearIn(a.gear);
    const orders = Array.isArray(a.orders) && a.orders.length === team.length ? (a.orders as unknown[]).map(Number) : [];
    const doc = normalizeDoc({ v: 1, dcId: w.dcId, stage: w.engineStage, team: pairs, orders, ...(gearSet ? { gearSet } : {}), script, spans: [], foeChances: a.foeChances, openChances: a.openChances });
    if (!doc) throw new Error("軸的格式不對");
    const { pairs: info, result } = await deps.runDoc(doc);
    if (!result) throw new Error("引擎沒有算出結果");
    const unknown = [
      ...(a.script as Args[]).flatMap((c, i) => unusedChances(c?.chances, result.rows.find((r) => r.i === i)?.chances).map((id) => ({ n: i + 1, id }))),
      ...Object.entries((a.foeChances ?? {}) as Args).flatMap(([key, set]) => unusedChances(set, result.enemyRows?.find((f) => `${f.foe}:${f.n}` === key)?.chances).map((id) => ({ foe: key, id }))),
      ...unusedChances(a.openChances, result.openChances).map((id) => ({ opening: true, id })),
    ];
    return {
      ...whereOut(w),
      ...(unknown.length ? { unknown_chances: unknown } : {}),
      team: info.map((p, k) => ({ slot: k, name: p.name, state: doc.team[k]?.state ?? p.state })),
      gear: await gearOut(effectiveGearSet(doc.gearSet, w.st.weakId)),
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
        serverInfo: { name: "pm-gym", title: "教練休息室", version: "3.0.0", websiteUrl: deps.origin },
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
