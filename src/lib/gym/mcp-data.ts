// MCP (/api/mcp) 的道館資料兩支工具: 把 /api/export 那一份 (lib/gym/export-data.ts) 切成 AI 一次讀得下的大小
//   2026-12-25 使用者:「為什麼需要分開阿 就一起放同一個MCP裡就好」—— 道館資料與排軸同一個 MCP、同一把金鑰
//   整份匯出一館就有幾千筆持有 → 總覽 (get_gym) 不帶每個人的拍組, 拍組用 get_owned_pairs 問 (某個人 / 某個屬性 / 某一對誰有)
//   只做挑選與投影, 不碰資料庫 (資料從外面給, 測試換成假的)。⚠ 不可以標 "use client"
import { TYPE_LABELS } from "@/data/sync-pairs";

import type { ExportData } from "./export-data";
import { GRADE_LABELS } from "./types";

type Args = Record<string, unknown>;
type Gym = ExportData["gyms"][number];
const S = { type: "string" } as const;
const RO = { readOnlyHint: true, openWorldHint: false };
const TYPES = Object.values(TYPE_LABELS);

export const GYM_TOOLS = [
  {
    name: "get_gym", title: "道館資料",
    description: "玩家加入的道館: 成員 (身分 / 出沒時段 / 剩餘挑戰券 / 道具 / 投入屬性 / 持有拍組數)、道館拍組、隊伍庫 (隊伍與要求的寶數)、進行中或最近一場道館對戰 (每一關的弱點屬性與對戰紀錄)。每個人有哪些拍組用 get_owned_pairs 查。",
    inputSchema: { type: "object", additionalProperties: false, properties: { gym: { ...S, description: "道館名稱 (加入好幾間時指定; 不給 = 全部)" } } },
    annotations: RO,
  },
  {
    name: "get_owned_pairs", title: "持有的拍組",
    description: "持有的拍組與練度。不給 member / gym / pair = 玩家自己的全部拍組 (寶數 / 星數 / 等級)。給 member = 那位成員的; 給 pair = 道館裡誰有這一對、各是寶幾。grade: 1–5 = 寶1–寶5, 6–10 = 超覺醒1–5。排軸時 pair_id 就是 simulate 的 team[].id, grade 就是 state.bonusLevel。",
    inputSchema: {
      type: "object", additionalProperties: false,
      properties: {
        gym: { ...S, description: "道館名稱 (加入好幾間時指定)" },
        member: { ...S, description: "成員名稱 (get_gym 給的 name)" },
        pair: { ...S, description: "拍組名稱的一部分，例「小優」「噴火龍」" },
        type: { type: "string", enum: TYPES, description: "拍組的屬性" },
      },
    },
    annotations: RO,
  },
];

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const typeZh = (t: string | undefined) => (t ? ((TYPE_LABELS as Record<string, string>)[t] ?? t) : null);
const gradeZh = (g: number) => (GRADE_LABELS as Record<number, string>)[g] ?? String(g);

function pickGyms(data: ExportData, want: string): Gym[] {
  if (!data.gyms.length) throw new Error("尚未加入任何道館");
  if (!want) return data.gyms;
  const hit = data.gyms.filter((g) => g.name === want);
  const out = hit.length ? hit : data.gyms.filter((g) => g.name.includes(want));
  if (!out.length) throw new Error(`無符合的道館: ${want} (${data.gyms.map((g) => g.name).join(" / ")})`);
  return out;
}

const pairOut = (p: Gym["members"][number]["pairs"][number]) => ({ pair_id: p.pairId, name: p.name, type: typeZh("type" in p ? p.type : undefined), grade: p.grade, grade_name: gradeZh(p.grade) });

export async function callGymTool(name: string, a: Args, load: (withGyms: boolean) => Promise<ExportData>): Promise<unknown> {
  const gym = text(a.gym), member = text(a.member), pair = text(a.pair), type = text(a.type);
  if (name === "get_gym") {
    return {
      gyms: pickGyms(await load(true), gym).map((g) => ({
        name: g.name, my_role: g.myRole,
        members: g.members.map(({ id: _id, pairs, ...m }) => ({ ...m, owned_pairs: pairs.length })), // eslint-disable-line @typescript-eslint/no-unused-vars
        gym_pairs: g.gymPairs.map((p) => ({ pair_id: p.pairId, name: p.name, type: typeZh("type" in p ? p.type : undefined) })),
        teams: g.teams.map((t) => ({ name: t.name, type: typeZh(t.type), tag: t.tag, note: t.note, pairs: t.pairs.map((p) => ({ pair_id: p.pairId, name: p.name, min_grade: p.minGrade })) })),
        battle: g.battle && {
          name: g.battle.name, status: g.battle.status, current_round: g.battle.currentRound, starts_on: g.battle.startsOn, ends_on: g.battle.endsOn,
          stages: g.battle.stages.map((s) => ({
            stage: s.seq, weak: typeZh(s.weakType),
            logs: s.logs.map((l) => ({ member: g.members.find((m) => m.id === l.memberId)?.name ?? null, round: l.round, role: l.role, tickets: l.ticketsUsed })),
          })),
        },
      })),
    };
  }
  if (name !== "get_owned_pairs") throw new Error(`沒有這個工具: ${name}`);
  const fits = (p: { name: string; type?: string }) => (!pair || p.name.includes(pair)) && (!type || typeZh(p.type) === type);
  // 只問自己的 = 不用撈整館
  if (!gym && !member && !pair) {
    const me = (await load(false)).me.pairs.filter(fits);
    return { owner: "me", total: me.length, pairs: me.map((p) => ({ pair_id: p.pairId, name: p.name, type: typeZh("type" in p ? p.type : undefined), grade: p.superAwakening > 0 ? 5 + p.superAwakening : p.potential, star: p.star, level: p.level, six_ex: p.sixEx })) };
  }
  const data = await load(true);
  const members = pickGyms(data, gym).flatMap((g) => g.members.map((m) => ({ gym: g.name, m })));
  if (member) {
    const exact = members.filter((x) => x.m.name === member), who = exact.length ? exact : members.filter((x) => (x.m.name ?? "").includes(member));
    if (!who.length) throw new Error(`無符合的成員: ${member}`);
    return { members: who.map(({ gym: g, m }) => ({ gym: g, member: m.name, pairs: m.pairs.filter(fits).map(pairOut) })) };
  }
  // 不指定人: 一定要縮小到某一對或某個屬性, 不然一次就是幾千筆
  if (!pair && !type) throw new Error("請指定 member、pair 或 type");
  const by = new Map<string, { gym: string; pair_id: string | null; name: string; type: string | null; owners: { member: string | null; grade: number; grade_name: string }[] }>();
  for (const { gym: g, m } of members) for (const p of m.pairs) {
    if (!fits(p)) continue;
    const k = `${g}|${p.pairId ?? p.name}`, o = pairOut(p);
    if (!by.has(k)) by.set(k, { gym: g, pair_id: o.pair_id, name: o.name, type: o.type, owners: [] });
    by.get(k)!.owners.push({ member: m.name, grade: o.grade, grade_name: o.grade_name });
  }
  const list = [...by.values()].sort((x, y) => y.owners.length - x.owners.length);
  for (const x of list) x.owners.sort((p, q) => q.grade - p.grade);
  return { total: list.length, pairs: list };
}
