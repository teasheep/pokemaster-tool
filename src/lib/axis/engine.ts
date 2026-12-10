// 排軸工具: 叫引擎 (server 端專用) —— 引擎不在這個 repo (pm-gym 是公開 repo), 在 sim 那邊
//   線上: 同帳號 Worker 的 service binding `ENGINE` (RPC, 沒有網址、不用金鑰; sim 提案 sim-egtv, 12/10)
//   本機開發: binding 還沒接好之前, 打 sim 本機 wrangler 的 HTTP (ENGINE_DEV_URL, 預設 http://127.0.0.1:8795)
//   只開白名單: 關卡清單 / 一關的資訊 / 三對的招式 / 算一份軸 / 影片軸 / 一般潛能 —— 推薦、計算佇列、機率樹那些一律不經過這裡
//   ⚠ 呼叫前登入與「這份軸你看得到嗎」由呼叫端 (route handler) 自己擋; 引擎不知道使用者是誰
import type { AxisDoc } from "./doc";
import { defaultOrders } from "./doc";
import type { EngineEventIndex, EnginePair, EngineResult, EngineStageInfo, EngineStages, PotentialGroup, VideoAxis } from "./engine-types";

/** sim 的 poma-engine RPC 入口 (WorkerEntrypoint) 的方法 —— 跟 sim 約好的名字, 改要兩邊一起改 */
export type EngineRpc = {
  stages(): Promise<EngineStages>;
  index(): Promise<EngineEventIndex>;
  videos(): Promise<{ axes: VideoAxis[] }>;
  stage(dcId: string, stage: number): Promise<EngineStageInfo>;
  potentials(): Promise<PotentialGroup[]>;
  team(dcId: string, stage: number, team: { id: string; potential?: number | null; grid?: string[] }[]): Promise<EnginePair[]>;
  run(body: EngineRunBody): Promise<EngineResult>;
};
export type EngineRunBody = {
  dcId: string; stage: number; gear: AxisDoc["teamGear"];
  team: { id: string; state: EnginePair["state"] & { targetOrder?: number }; potential: number | null; grid: string[]; noGrid: boolean; gear?: NonNullable<AxisDoc["team"][number]["gear"]> }[];
  script: AxisDoc["script"]; carry?: AxisDoc["carry"]; cheer?: boolean; spans?: AxisDoc["spans"]; mult?: boolean; range?: boolean;
};

const DEV_URL = process.env.ENGINE_DEV_URL ?? "http://127.0.0.1:8795";

async function devGet<T>(path: string): Promise<T> {
  const r = await fetch(`${DEV_URL}${path}`, { cache: "no-store" });
  if (!r.ok) throw new Error(`engine ${r.status}`);
  return (await r.json()) as T;
}
async function devPost<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(`${DEV_URL}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
  const j = await r.json().catch(() => ({ error: `${r.status}` }));
  if (!r.ok || (j && typeof j === "object" && "error" in j && j.error)) throw new Error(`engine ${(j as { error?: string }).error ?? r.status}`);
  return j as T;
}

/** 本機開發的 HTTP 版 (sim 網站的 /api/lab/*): 推薦資料在這一層就拿掉 */
const devEngine: EngineRpc = {
  stages: () => devGet<EngineStages>("/data/stages.json"),
  index: () => devGet<EngineEventIndex>("/data/index.json"),
  videos: async () => {
    const j = await devGet<{ axes: VideoAxis[] }>("/data/axes.json");
    return { axes: (j.axes ?? []).filter((a) => /^https?:\/\//.test(a.source?.url ?? "")) }; // 一定要有公開影片
  },
  stage: async (dcId, stage) => {
    const { recommended: _r, candidates: _c, ...info } = await devGet<EngineStageInfo & { recommended?: unknown; candidates?: unknown }>(`/api/lab/stage?dc=${encodeURIComponent(dcId)}&s=${stage}`);
    return info;
  },
  potentials: () => devGet<PotentialGroup[]>("/api/lab/potentials"),
  team: (dcId, stage, team) => devPost<EnginePair[]>("/api/lab/team", { dcId, stage, team }),
  run: (body) => devPost<EngineResult>("/api/lab/run", body),
};

/** 線上 = binding; 沒有 binding (本機 next dev) = HTTP */
export async function engine(): Promise<EngineRpc> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const env = (await getCloudflareContext({ async: true })).env as unknown as { ENGINE?: EngineRpc };
    if (env.ENGINE) return env.ENGINE;
  } catch {
    // next dev 底下沒有 Cloudflare context
  }
  if (process.env.NODE_ENV === "production") throw new Error("ENGINE binding 沒有設定");
  return devEngine;
}

/** 一份軸 → 引擎要的格式 (沒改過的練度 / 潛能 / 石盤用引擎的預設) */
export function toRunBody(doc: AxisDoc, pairs: EnginePair[]): EngineRunBody | null {
  if (!doc.team.length || pairs.length !== doc.team.length || pairs.some((p, k) => p.id !== doc.team[k].id)) return null;
  const orders = doc.orders.length === doc.team.length ? doc.orders : defaultOrders(doc.team.length);
  return {
    dcId: doc.dcId, stage: doc.stage, gear: doc.teamGear,
    team: doc.team.map((p, k) => ({
      id: p.id, state: { ...(p.state ?? pairs[k].state), targetOrder: orders[k] },
      potential: p.potential !== undefined ? p.potential : pairs[k].potential, grid: p.grid ?? pairs[k].grid, noGrid: false,
      ...(p.gear ? { gear: p.gear } : {}),
    })),
    script: doc.script,
    ...(doc.dcId.startsWith("gvg-") ? { carry: doc.carry ?? null, cheer: !!doc.cheer } : {}),
    ...(doc.spans.length ? { spans: doc.spans } : {}),
    mult: true,
  };
}
