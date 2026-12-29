// 關卡: 激鬥訓練 / 每週傷害挑戰 / 道館戰的清單與一關的資訊 (對手 / 會的招 / 規則 / HP / 券)
import type { GymPassives } from "@/lib/axis/detail";
import type { EngineStage, EngineStageInfo, EngineStages, FoeMoves, GymStageInfo } from "@/lib/axis/engine-types";
import rulesFile from "@/data/gvg-stage-rules.json";
import { loadPotentials, commonPotentials } from "@/lib/pairs/potentials";
import { roundLabel } from "@/lib/gym/types";
import { loadChallenges, loadGymFoes, loadMoves, loadPassives, TARGET_ZH, TYPE_ZH, type GameChallenge, type GameFoe, type GymFoes } from "./data";

type Rules = { gvgId: number; title: string[]; stages: { leader: string; own: string[]; rounds: { round: number; rules: string[]; fresh: string[]; hp: number[] }[] }[] };
const RULES = new Map((Object.values(rulesFile.editions) as unknown as Rules[]).map((e) => [String(e.gvgId), e]));
/** 遊戲裡打得到第幾輪 (R1–R3 + Ex1–Ex15); 資料只列到 Ex12 (前幾回更少), 之後照最後一輪推 */
const MAX_ROUND = 18;
/** 用幾張券 → 時間 / 開場氣魄 (官方公告) */
const TICKETS: Record<number, { sec: number; syncBuff: number }> = { 1: { sec: 90, syncBuff: 0 }, 2: { sec: 180, syncBuff: 2 }, 3: { sec: 270, syncBuff: 5 } };

const day = (s: string) => s.slice(0, 10);
const foeRow = (f: GameFoe) => ({ monster: f.monster, trainer: f.trainer, name: f.name, weakId: f.weak });
const stageRow = (i: number, theme: string, foes: GameFoe[]): EngineStage => ({ i, weak: TYPE_ZH[foes[0].weak], weakId: foes[0].weak, npcs: foes.length, theme, enemy: foes.map((f) => f.name).join(" / "), foes: foes.map(foeRow) });
const challengeRow = (d: GameChallenge) => ({ id: d.id, title: d.title, start: day(d.start), end: day(d.end), stages: d.stages.map((s, i) => stageRow(i, s.theme, s.foes)) });
const jstMs = (s: string) => Date.parse(`${s.replaceAll("/", "-").replace(" ", "T")}:00+09:00`);

/** 關卡清單: 每週傷害挑戰 (這一關 + 之後已經公布的全部, 12/23) → 激鬥訓練 (新到舊) → 打完的每週傷害挑戰 (新到舊); 道館戰新到舊 */
export async function gameStages(now = Date.now()): Promise<EngineStages> {
  const [{ strong, weekly }, gym] = await Promise.all([loadChallenges(), loadGymFoes()]);
  const live = weekly.filter((q) => jstMs(q.end) >= now), ended = weekly.filter((q) => jstMs(q.end) < now).reverse();
  return {
    dcs: [...live, ...strong, ...ended].map(challengeRow),
    gvg: [...gym].reverse().map((e) => ({
      id: e.id, nth: e.nth, title: `第${e.nth}次道館對戰`, start: day(e.start), end: day(e.end), provisional: false,
      stages: e.stages.map((s, i) => ({ ...stageRow(i, "", s.foes), enemy: s.foes.map((f) => f.pokemon).join(" / "), leader: s.foes[0].trainerName, rounds: Math.max(s.scores.length, MAX_ROUND), dataRounds: s.scores.length })),
    })),
  };
}

const GVG_ID = /^gvg-(\d+)-([1-8])-(\d{1,2})-([123])(?:-r\d+)?$/;
/** 關卡代號 → 三隻對手; 代號不對就丟例外 */
async function foesOf(dcId: string, stage: number): Promise<GameFoe[]> {
  const g = GVG_ID.exec(dcId);
  if (g) {
    const s = (await loadGymFoes()).find((e) => e.id === g[1])?.stages[+g[2] - 1];
    if (s && +g[3] >= 1 && +g[3] <= MAX_ROUND) return s.foes;
  } else {
    const { strong, weekly } = await loadChallenges();
    const s = [...strong, ...weekly].find((d) => d.id === dcId)?.stages[stage];
    if (s) return s.foes;
  }
  throw new Error("關卡代號 / 第幾關不對");
}
/** 這一關的弱點屬性 (1 一般 … 18 妖精) */
export const stageWeak = async (dcId: string, stage: number) => (await foesOf(dcId, stage))[0].weak;

/** 每一輪的基本分數: 第 1 回有自己的表 (解包 GvGRound, 第 8 輪以後停在 90,000); 第 2 回的資料沒有 → 照後面幾回的表 (第 9 輪起停在第 8 輪的 200,000, 影片) */
function scoreOf(all: GymFoes[], e: GymFoes, stage: number, round: number): { score: number | null; guess: boolean } {
  const own = e.stages[stage].scores, s = own[Math.min(round, own.length) - 1];
  if (s) return { score: s, guess: false };
  const table = all.filter((x) => x.nth > 2).flatMap((x) => x.stages).map((x) => x.scores).filter((x) => x.every((n) => n)).at(-1);
  return { score: table?.[Math.min(round, e.nth === 2 ? 8 : table.length) - 1] ?? null, guess: true };
}

async function gymInfo(m: RegExpExecArray): Promise<Omit<GymStageInfo, "warnings">> {
  const all = await loadGymFoes(), e = all.find((x) => x.id === m[1])!, stage = +m[2], round = +m[3], tickets = +m[4];
  const rules = RULES.get(m[1]);
  if (!rules) throw new Error("此次道館對戰的規則尚未收錄 (npm run data:refresh)");
  const { leader, rounds } = rules.stages[stage - 1], foes = e.stages[stage - 1].foes;
  // 資料最後一輪之後: HP 沿用最後一輪
  const last = rounds.length, ruleRound = ruleRoundOf(round, last);
  const { score, guess } = scoreOf(all, e, stage - 1, round);
  return {
    edition: { id: e.id, nth: e.nth, title: rules.title, provisional: false }, stage, weak: TYPE_ZH[foes[0].weak], leader, round, roundLabel: roundLabel(round), rounds: Math.max(last, MAX_ROUND),
    tickets, timeLimitSec: TICKETS[tickets].sec, syncBuffInit: TICKETS[tickets].syncBuff, rules: rounds[ruleRound - 1].rules,
    foes: foes.map((f, k) => ({ trainer: f.trainerName, pokemon: f.pokemon, weak: TYPE_ZH[f.weak], hp: rounds[Math.min(round, last) - 1].hp[k] })),
    score, ...(guess ? { scoreGuess: true } : {}),
  };
}

/** 資料最後一輪之後: 規則三輪一循環, 取同一個位置的那一輪 */
const ruleRoundOf = (round: number, last: number) => (round > last ? round - 3 * Math.ceil((round - last) / 3) : round);

/** 第一、二次的限制寫成整句 → 後面幾次同一個效果的官方名稱 */
const LIMIT_NAMES: Record<string, string> = {
  對手不會受到物理攻擊所造成的傷害: "物理傷害0",
  對手不會受到特殊攻擊所造成的傷害: "特殊傷害0",
  "對手不會受到效果絕佳以外的攻擊所造成的傷害": "非效果絕佳時傷害0",
  "對手非異常或妨害時不會受到攻擊所造成的傷害": "非異常或妨害時傷害0",
};
/** 道館對戰這一輪的被動: 限制 (第一個 = 三輪一循環的那一個) + 館主身上到這一輪為止的; tag = 清單上的標籤 (Ex = 限制的第一個, R1–R3 沒有限制 = 這一輪新加的) */
export function gymPassives(dcId: string): GymPassives | null {
  const m = GVG_ID.exec(dcId), st = m && RULES.get(m[1])?.stages[+m[2] - 1];
  if (!m || !st) return null;
  const round = +m[3], last = st.rounds.length, r = st.rounds[ruleRoundOf(round, last) - 1];
  if (!r) return null;
  const whole = LIMIT_NAMES[r.rules.join("")];
  const limit = whole ? [whole] : r.rules;
  return { tag: limit[0] ?? r.fresh[0] ?? null, limit, leader: [...st.rounds.slice(0, Math.min(round, last)).flatMap((x) => x.fresh), ...st.own] };
}

/** 對手的被動 (0 中 / 1 右 / 2 左; 道館戰 = 到這一輪生效的全部) 與每一招的屬性 / 威力 / 說明 */
export async function stagePassives(dcId: string, stage: number) {
  const [foes, moves, passives] = await Promise.all([foesOf(dcId, stage), loadMoves(), loadPassives()]);
  const g = GVG_ID.exec(dcId), added = g && (await loadGymFoes()).find((e) => e.id === g[1])!.stages[+g[2] - 1].added;
  const now = added?.[Math.min(+g![3], added.length) - 1];
  return {
    passives: foes.map((f, k) => [...new Set([...f.passives, ...(now?.[k] ?? [])])].map((id) => ({ name: passives[id][0], desc: passives[id][1] }))),
    move: (id: number | null) => { const m = id == null ? null : moves[id]; return m ? { type: TYPE_ZH[m.type] || null, power: m.power || null, target: TARGET_ZH[m.target], desc: m.desc } : {}; },
  };
}

/** 道館戰一關的每一輪: 規則 / 三隻 HP / 這一輪新加的被動 / 基本分數 */
export async function gymRounds(dcId: string) {
  const m = GVG_ID.exec(dcId), rules = m && RULES.get(m[1]);
  if (!m || !rules) throw new Error("僅道館對戰有輪次");
  const [all, passives] = await Promise.all([loadGymFoes(), loadPassives()]);
  const e = all.find((x) => x.id === m[1])!, k = +m[2] - 1, { added } = e.stages[k];
  return rules.stages[k].rounds.map((r, i) => ({
    round: roundLabel(r.round), hp: r.hp, rules: r.rules, base_score: scoreOf(all, e, k, r.round).score,
    new_passives: [...new Set(added[i].flat())].filter((x) => !added[i - 1]?.flat().includes(x)).map((x) => ({ name: passives[x][0], desc: passives[x][1] })),
  }));
}

/** 一關的資訊: 弱點 / 對手會的招 / 常用潛能 / 道館戰的規則、HP、券 */
export async function gameStageInfo(dcId: string, stage: number): Promise<EngineStageInfo> {
  const [foes, moves, pot] = await Promise.all([foesOf(dcId, stage), loadMoves(), loadPotentials()]);
  const g = GVG_ID.exec(dcId);
  const foeMoves: FoeMoves[] = foes.map((f) => ({
    moves: f.moves.map((m) => ({ moveId: m.id, name: moves[m.id].name, uses: m.uses, ...(moves[m.id].trainer ? { trainer: true as const } : {}) })),
    sync: f.sync != null ? { moveId: f.sync, name: moves[f.sync]?.name ?? "拍組招式" } : null,
  }));
  return { dcId, stage, weak: foes[0].weak, nFoes: foes.length, foeMoves, potentials: commonPotentials(pot), ...(g ? { gym: await gymInfo(g) } : {}) };
}
