// 排軸的歷史紀錄 (0095 axis_versions; 2026-12-22 使用者:「最好加個歷史紀錄功能」) + 編輯前要讓人知道會影響什麼
//   axisDiff / editImpact 是純函式; 這個檔不可以標 "use client"
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/types";
import { followsVideoEnemy, normalizeDoc, type AxisDoc } from "./doc";
import type { Cmd } from "./engine-types";

type Db = SupabaseClient<Database>;
export type AxisVersion = { id: string; doc: AxisDoc; score: number | null; at: string };

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const cmdKey = (c: Cmd) => `${c.actor}:${c.sync ? "sync" : c.moveId}`;

/** 兩串出招最長的共同順序 (一份軸最多 400 招) */
function lcs(a: string[], b: string[]): [number, number][] {
  const n = a.length, m = b.length;
  const t = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i]![j] = a[i] === b[j] ? t[i + 1]![j + 1]! + 1 : Math.max(t[i + 1]![j]!, t[i]![j + 1]!);
  const out: [number, number][] = [];
  for (let i = 0, j = 0; i < n && j < m; ) {
    if (a[i] === b[j]) out.push([i++, j++]);
    else if (t[i + 1]![j]! >= t[i]![j + 1]!) i++;
    else j++;
  }
  return out;
}

/** 舊的 → 新的 改了什麼 (短名詞, 沒改 = 空的) */
export function axisDiff(from: AxisDoc, to: AxisDoc): string[] {
  const out: string[] = [];
  if (from.dcId !== to.dcId || from.stage !== to.stage) out.push("關卡");
  const ids = (d: AxisDoc) => d.team.map((p) => p.id);
  if (!same(ids(from), ids(to))) out.push("拍組");
  else if (from.team.some((p, k) => !same([p.state, p.potential, p.grid], [to.team[k]!.state, to.team[k]!.potential, to.team[k]!.grid]))) out.push("練度");
  if (!same(from.gearSet, to.gearSet)) out.push("裝備");
  if (!same(from.orders, to.orders)) out.push("迎擊");

  const a = from.script.map(cmdKey), b = to.script.map(cmdKey);
  const left = new Map<string, number>();
  for (const k of a) left.set(k, (left.get(k) ?? 0) + 1);
  let common = 0;
  for (const k of b) if ((left.get(k) ?? 0) > 0) { left.set(k, left.get(k)! - 1); common++; }
  const added = b.length - common, removed = a.length - common;
  if (added || removed) out.push(`出招${added ? ` +${added}` : ""}${removed ? ` −${removed}` : ""}`);
  const kept = lcs(a, b);
  if (common > kept.length) out.push(`順序 ${common - kept.length} 招`);
  const tuned = kept.filter(([i, j]) => !same(from.script[i], to.script[j])).length;
  if (tuned) out.push(`微調 ${tuned} 招`);

  if (followsVideoEnemy(from) && !followsVideoEnemy(to)) out.push("對手改為自動");
  else if (!same([from.enemy, from.enemyEdit, from.foeAdds, from.foeChances], [to.enemy, to.enemyEdit, to.foeAdds, to.foeChances])) out.push("對手出招");
  if (!same([from.carry, !!from.cheer, from.openChances], [to.carry, !!to.cheer, to.openChances])) out.push("開場");
  if (!same(from.spans, to.spans) && !out.some((x) => x.startsWith("出招"))) out.push("效果");
  return out;
}

/** 編輯前列給人看的: 改什麼 → 連帶影響什麼 (照這一份軸真的有的東西列) */
export type EditImpact = { edit: string; effect: string; strong?: boolean };
export function editImpact(doc: AxisDoc): EditImpact[] {
  const out: EditImpact[] = [];
  if (doc.script.length) out.push({ edit: "出招順序", effect: "後面每一招的時間、效果、傷害" });
  if (followsVideoEnemy(doc)) out.push({ edit: "任何一招", effect: `影片上的對手出招 ${doc.enemy!.length} 動改為自動`, strong: true });
  if (doc.team.length) out.push({ edit: "練度、裝備", effect: "全部傷害" });
  if (doc.team.length && doc.script.length) out.push({ edit: "換拍組", effect: "刪除那一對的出招" });
  return out;
}

/** 現在這一份留一版 (開始編輯 / 還原之前)。失敗 = false (0095 還沒套 / 斷線) */
export async function snapshotAxis(sb: Db, id: string): Promise<boolean> {
  const { data, error } = await sb.rpc("snapshot_axis", { p_id: id });
  return !error && !!data;
}

/** 以前的版本, 新的在前 (一份軸最多 50 版, 0095) */
export async function listVersions(sb: Db, id: string): Promise<AxisVersion[]> {
  const { data, error } = await sb.from("axis_versions").select("id, doc, score, created_at").eq("axis_id", id).order("created_at", { ascending: false }).order("id").limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []).flatMap((v) => {
    const doc = normalizeDoc(v.doc);
    return doc ? [{ id: v.id, doc, score: v.score, at: v.created_at }] : [];
  });
}
