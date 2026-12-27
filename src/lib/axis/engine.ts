// 排軸工具: 叫引擎 (server 端專用) —— 引擎不在這個 repo (pm-gym 是公開 repo), 在 sim 那邊
//   線上: 同帳號 Worker 的 service binding `ENGINE` (RPC, 沒有網址、不用金鑰; sim 提案 sim-egtv, 12/10)
//   本機開發: 一樣走 binding —— next dev 底下 getCloudflareContext({ async: true }) 會用 wrangler 的 getPlatformProxy,
//     經 dev registry 叫本機的 poma-engine (port 8400; 12/14 起引擎由 gym 顧, 只有 C:\code\poma-sim 一棵 —— 重開用 C:/code/team/axis-tool/restart-engine.ps1, 細節 poma-sim/HANDOFF.md)。
//     ⚠ 不要退回打 sim 網站的 /api/lab (8795): 那邊的預設石盤帶「排行」資料 (我們算好的東西), 本機會跟線上不一樣 (sim 12/10)
//   只問引擎: 算一份軸 / 預設石盤 / 影片軸 / 哪些沒模擬 —— 關卡、招式、石盤、潛能是公開的遊戲資料 (lib/game); 推薦、計算佇列、機率樹那些一律不經過這裡
//   ⚠ 呼叫前登入與「這份軸你看得到嗎」由呼叫端 (route handler) 自己擋; 引擎不知道使用者是誰
import type { AxisDoc } from "./doc";
import { CALC_FAIL } from "./calc-error";
import { defaultOrders, enemyForRun, followsVideoEnemy, forceOf } from "./doc";
import { enemyFollowOf } from "./foe-order";
import { effectiveGearSet, gearSetBody } from "./gear-set";
import type { OddsAsk, OddsReply } from "./odds";
import { gridBoard } from "@/lib/game/grid";
import { gamePair, type TeamAsk } from "@/lib/game/pairs";
import { gameStageInfo, gameStages, stageWeak } from "@/lib/game/stages";
import { generalPotentials, loadPotentials } from "@/lib/pairs/potentials";
import type { EnemyEdit, EnginePair, FlatWhen, GearSlot, EngineResult, EngineStageInfo, EngineStages, PotentialGroup, VideoAxis, VideoAxisLight } from "./engine-types";
import type { GridBoard } from "@/components/axis/team/grid-state";

/** 計算引擎 (poma-engine, WorkerEntrypoint) 的方法 —— 改要兩邊一起改。
 *  只有這四件事要問它: 算一份軸 / 我們推的預設石盤 / 影片軸 / 哪些東西沒模擬。其他都是遊戲資料, 在 lib/game */
type EngineRpc = {
  run(body: EngineRunBody): Promise<EngineResult>;
  /** 只拿 grid (預設石盤) / gridFrom / gaps 與學院拍組會哪幾招 (moves 的 id); 招式與練度用 lib/game 的。state = 使用者改過的寶數 / 段數 → 石盤照這個練度配 */
  team(dcId: string, stage: number, team: TeamAsk[]): Promise<Pick<EnginePair, "grid" | "gridFrom" | "gaps" | "moves">[]>;
  /** 照著打一次的機率 / 難易度 / 是哪幾件: 一次一段 (lib/axis/odds.ts); 只回數字與事件 */
  odds(body: EngineRunBody & { vt: (number | null)[]; vtKind?: AxisDoc["vtKind"]; end?: number }, part: OddsAsk): Promise<OddsReply>;
  /** 影片軸清單 (輕的, 一支不到 1 KB) + 軸用到的舊期別; engine = 現在的引擎版本碼 (跟軸存的 engine 比) */
  videoIndex(): Promise<{ axes: VideoAxisLight[]; dcs?: EngineStages["dcs"]; engine?: string }>;
  /** 一支影片軸的整份; 沒有這一支 = null */
  video(id: string): Promise<VideoAxis | null>;
  /** 只拿道館戰的 warnings (沒模擬的館主被動 / 規則) */
  stage(dcId: string, stage: number): Promise<{ gym?: { warnings?: string[] } }>;
};
/** 排軸的資料入口: 遊戲資料 (本地) + 計算引擎 */
export type AxisEngine = Pick<EngineRpc, "run" | "odds" | "videoIndex" | "video"> & {
  stages(): Promise<EngineStages>;
  stage(dcId: string, stage: number): Promise<EngineStageInfo>;
  potentials(): Promise<PotentialGroup[]>;
  grid(pairId: string, bonusLevel: number, syncGrid?: number | null): Promise<GridBoard>;
  team(dcId: string, stage: number, team: TeamAsk[]): Promise<EnginePair[]>;
  /** 這一關引擎沒模擬的館主被動 / 規則 (問不到 = 空的) */
  notSimulated(dcId: string, stage: number): Promise<string[]>;
};
export type EngineRunBody = {
  dcId: string; stage: number;
  /** 整隊一套 (sim eae7b432 checkTeamGear): 三對都穿這一套; { flat } = 直接填的數值 (poma-sim checkFlatGear); 沒給 = 引擎的舊預設 (每一對自己屬性 ★3) */
  teamGear?: Record<GearSlot, unknown> | { flat: { atk: number; spa: number; move: number; sync: number; when?: FlatWhen[] } };
  team: { id: string; state: EnginePair["state"] & { targetOrder?: number }; potential: number | null; grid: string[]; noGrid: boolean }[];
  script: AxisDoc["script"]; carry?: AxisDoc["carry"]; cheer?: boolean; enemy?: AxisDoc["enemy"]; enemyFollow?: number; enemyEdit?: EnemyEditBody[]; spans?: AxisDoc["spans"]; mult?: boolean; range?: boolean;
  /** 機率事件: "majority" = 機率大的那一邊當預設 + 逐項開關 (sim c42a7589); 沒帶 = 舊的累加器 */
  chance?: "majority"; foeChances?: AxisDoc["foeChances"]; openChances?: AxisDoc["openChances"];
  /** 骰子浮動 (要害 / 降對手能力 / 隨機挑能力 全好 ~ 全壞) 另外算 → result.dice + rows[i].dice; 舊引擎不認 = 沒有這兩欄 */
  diceRange?: boolean;
};

// 本機開發才會看到的兩種錯誤 (線上照原文): 引擎沒開 / 引擎重開過 (next dev 手上的連線是舊的, 要重開 next dev)
const DEV_HINT = "本機引擎沒開: 跑 C:/code/team/axis-tool/restart-engine.ps1 (poma-engine, port 8400; 見 C:/code/poma-sim/HANDOFF.md)";
const OFFLINE = CALC_FAIL;
const NO_BINDING = "ENGINE binding 沒有設定";
const UNREACHABLE = /Network connection lost|Worker "[^"]*" not found|local dev session|Couldn.t find|not running|No such|fetch failed/i;
const DEV_STALE = "本機引擎重開過，這邊的連線還是舊的: 重開 next dev (npm run dev)";
/** 本機: 同一個 json 函式留著用 —— getPlatformProxy 的函式第一次呼叫是**同步**的 (整個 next dev 卡到引擎算完), 知道它回 Promise 之後才是非同步。
 *  每次重拿一個 = 每次都卡: 算機率那幾秒整個本機網站都打不開 (2026-12-27 量到 robots.txt 等 10 秒) */
type JsonFn = (op: string, ...a: unknown[]) => Promise<string | null>;
const devJson = new WeakMap<object, JsonFn>();
const jsonOf = (rpc: object): JsonFn => {
  const had = devJson.get(rpc);
  if (had) return had;
  const f = (rpc as { json: JsonFn }).json;
  devJson.set(rpc, f);
  return f;
};
/** 線上與本機都是 binding (wrangler.jsonc 的 services); 本機叫不到 = sim 的 poma-engine 沒開, 換成看得懂的錯誤
 *  ⚠ RPC 回來的東西不是普通物件 (傳給 Client Component 會整頁掛掉: "Only plain objects…"), 一律過一次 JSON 變成普通物件 */
async function remote(): Promise<EngineRpc> {
  const { getCloudflareContext } = await import("@opennextjs/cloudflare");
  const env = (await getCloudflareContext({ async: true })).env as unknown as { ENGINE?: EngineRpc };
  if (!env.ENGINE) throw new Error(NO_BINDING);
  const rpc = env.ENGINE;
  const dev = process.env.NODE_ENV !== "production";
  /** 本機引擎有沒有 json() (null = 還沒試過) */
  let hasJson: boolean | null = null;
  const wrap = <K extends keyof EngineRpc>(k: K) =>
    (async (...args: unknown[]) => {
      try {
        // 本機: 引擎的 json() 回 JSON 字串, 一趟傳完 (sim a37b2d17) —— next dev 經 getPlatformProxy 拿到的結果是 lazy proxy,
        //   下面那行 JSON 來回會每讀一個屬性跨 process 一趟 (run 的 55KB 結果 586 ms; 點一招卡 1.2 秒的大頭)。實測 run 679 → 76 ms
        //   ⚠ 只在本機: 線上的 poma-engine 還是 12/10 那版 (沒有 json()); 線上是真的 service binding (structured clone), 沒有這一層
        if (dev && hasJson !== false) {
          try {
            const s = await jsonOf(rpc)(k, ...args);
            hasJson = true;
            return s == null ? null : JSON.parse(s);
          } catch (err) {
            // 本機跑的是還沒有 json() 的舊引擎: 退回舊的那條 (慢, 但結果一樣)
            if (hasJson || !/does not implement|not a function|json/i.test(String((err as Error)?.message ?? err))) throw err;
            hasJson = false;
          }
        }
        const out = await (rpc[k] as (...a: unknown[]) => Promise<unknown>)(...args);
        return out == null ? out : JSON.parse(JSON.stringify(out));
      } catch (err) {
        const msg = String((err as Error)?.message ?? err);
        // 叫不到引擎 (sim 正在更新 poma-engine 的那幾分鐘也是): 使用者看到的是中文, 本機另外告訴你怎麼修
        if (UNREACHABLE.test(msg)) throw new Error(dev ? (/Network connection lost/i.test(msg) ? DEV_STALE : DEV_HINT) : OFFLINE);
        throw new Error(msg);
      }
    }) as EngineRpc[K];
  return { run: wrap("run"), odds: wrap("odds"), team: wrap("team"), videoIndex: wrap("videoIndex"), video: wrap("video"), stage: wrap("stage") };
}

/** 關卡 / 潛能 / 石盤 / 招式從公開的遊戲資料回答 (lib/game), 真的要算的才叫引擎 —— 引擎停著時, 看關卡與石盤照樣可以 */
export async function engine(): Promise<AxisEngine> {
  return {
    stages: () => gameStages(),
    stage: gameStageInfo,
    potentials: async () => generalPotentials(await loadPotentials()),
    grid: gridBoard,
    team: async (dcId, stage, team) => {
      const guess = await (await remote()).team(dcId, stage, team);
      return Promise.all(team.map(async (t, k) => ({ ...(await gamePair(t, guess[k].grid, guess[k].moves.map((m) => m.moveId))), gridFrom: guess[k].gridFrom, gaps: guess[k].gaps })));
    },
    notSimulated: async (dcId, stage) => (await (await remote()).stage(dcId, stage).catch(() => null))?.gym?.warnings ?? [],
    run: async (body) => (await remote()).run(body),
    odds: async (body, part) => (await remote()).odds(body, part),
    videoIndex: async () => (await remote()).videoIndex(),
    video: async (id) => (await remote()).video(id),
  };
}

/** 引擎叫不到 (停著 / 正在換版) —— 跟「這一份算不出來」分開: 前者之後再試, 後者記下來 */
export const engineDown = (e: unknown): boolean => [OFFLINE, DEV_HINT, DEV_STALE, NO_BINDING].includes(String((e as Error)?.message ?? e));
/** 引擎還沒有這個方法 (網站先換版) */
export const engineLacks = (e: unknown): boolean => /does not implement|not a function|沒有這個方法/i.test(String((e as Error)?.message ?? e));

/** 一份軸 → 引擎要的格式 (沒改過的練度 / 潛能 / 石盤用引擎的預設)
 *  weak = 這一關的弱點屬性 (裝備沒改過時的預設 = 三件弱點屬性 ★3; 不知道 = 不送, 交給引擎的舊預設) */
/** AI 軸送給引擎的敵方修改 = 改過的那幾格 (含拿掉 remove) + 多加的一動 (doc.foeAdds → { add: true }, sim 892d73a8) */
export type EnemyEditBody = EnemyEdit | { foe: number; add: true; moveId: number; after: number; id: string };
export function enemyEditForRun(doc: Pick<AxisDoc, "enemyEdit" | "foeAdds">): { enemyEdit?: EnemyEditBody[] } {
  const list: EnemyEditBody[] = [...(doc.enemyEdit ?? []), ...(doc.foeAdds ?? []).map((a) => ({ foe: a.foe, add: true as const, moveId: a.moveId, after: a.after, id: a.id }))];
  return list.length ? { enemyEdit: list } : {};
}

export function toRunBody(doc: AxisDoc, pairs: EnginePair[], weak: number | null): EngineRunBody | null {
  if (!doc.team.length || pairs.length !== doc.team.length || pairs.some((p, k) => p.id !== doc.team[k].id)) return null;
  const orders = doc.orders.length === doc.team.length ? doc.orders : defaultOrders(doc.team.length);
  const set = effectiveGearSet(doc.gearSet, weak), follow = enemyFollowOf(doc);
  return {
    dcId: doc.dcId, stage: doc.stage,
    ...(set ? { teamGear: gearSetBody(set) } : {}),
    team: doc.team.map((p, k) => ({
      id: p.id, state: { ...(p.state ?? pairs[k].state), targetOrder: orders[k] },
      potential: p.potential !== undefined ? p.potential : pairs[k].potential, grid: p.grid ?? pairs[k].grid, noGrid: false,
    })),
    // 影片上的秒數 (vt) 與數字 (vd) 只給畫面對照, 不送引擎; force (當作有出手) 只送 true —— 預設 = 有 vt 的那幾招 (forceOf)
    script: doc.script.map(({ vt, vd: _vd, force, ...c }) => (forceOf({ vt, force }) ? { ...c, force: true } : c)), // eslint-disable-line @typescript-eslint/no-unused-vars
    ...(doc.dcId.startsWith("gvg-") ? { carry: doc.carry ?? null, cheer: !!doc.cheer } : {}),
    // 敵方: 影片的時間軸 (enemy) 與使用者改的那幾次 (enemyEdit) 不能同時帶 —— 有影片以影片為準 (sim-ntd7)
    //   enemy 每個模式都送 (引擎 checkLab 收; 自訂關卡自己丟), 跟畫面的「敵方照影片」同一條 followsVideoEnemy
    //   每一招都有 vt 的影片軸另外帶 after (照順序插, enemyForRun); target 整筆帶過去
    //   多加的一動 (foeAdds) 併進 enemyEdit 的 add (sim 892d73a8)
    //   影片軸改過我方的出招: 另外帶 enemyFollow (影片照到第幾招, 之後引擎接著排), 接著排的那幾動改了什麼也一起送
    ...(followsVideoEnemy(doc) ? { enemy: enemyForRun(doc), ...(follow != null ? { enemyFollow: follow, ...enemyEditForRun(doc) } : {}) } : enemyEditForRun(doc)),
    ...(doc.spans.length ? { spans: doc.spans } : {}),
    mult: true,
    // 機率一律「過半預設發生 + 逐項開關」(2026-12-12 使用者:「不要幫使用者判斷機率的東西 超過50%就預設中 低於50%就預設不中 但都要有開關讓使用者開」)
    chance: "majority",
    // 骰子浮動 (2026-12-16 使用者:「骰子骰到降防的這種運氣事件 … 不影響軸 但會讓傷害浮動的 可以嘗試在UI裡面標註顯示」): 道館戰的分數是扣血封頂的點數, 不算
    ...(doc.dcId.startsWith("gvg-") ? {} : { diceRange: true }),
    ...(doc.foeChances ? { foeChances: doc.foeChances } : {}),
    ...(doc.openChances ? { openChances: doc.openChances } : {}),
  };
}

/** 算一份軸 (route handler 與排軸頁的 server 端共用): 先問引擎這三對的預設, 再照軸跑 */
async function docBody(e: AxisEngine, doc: AxisDoc): Promise<{ pairs: EnginePair[]; body: EngineRunBody | null }> {
  // 使用者改過練度就帶寶數 / 段數: 沒改過石盤時, 預設石盤要跟著練度 (不然降了寶數還在用寶5 / 70 的格子, 分數偏高)
  // 裝備沒改過 = 預設看這一關的弱點, 那要問一次關卡 (跟三對的預設平行問)
  const [pairs, weak] = await Promise.all([
    e.team(doc.dcId, doc.stage, doc.team.map((p) => ({
      id: p.id, ...(p.potential !== undefined ? { potential: p.potential } : {}), ...(p.grid ? { grid: p.grid } : {}),
      ...(p.state ? { state: { bonusLevel: p.state.bonusLevel, ...(p.state.syncGrid != null ? { syncGrid: p.state.syncGrid } : {}) } } : {}),
    }))),
    doc.gearSet ? Promise.resolve(null) : stageWeak(doc.dcId, doc.stage).catch(() => null),
  ]);
  return { pairs, body: toRunBody(doc, pairs, weak) };
}

export async function runDoc(doc: AxisDoc, timing?: Record<string, number>): Promise<{ pairs: EnginePair[]; result: EngineResult | null }> {
  if (!doc.team.length) return { pairs: [], result: null };
  const e = await engine();
  let t = Date.now();
  const lap = (k: string) => {
    if (timing) timing[k] = Date.now() - t;
    t = Date.now();
  };
  const { pairs, body } = await docBody(e, doc);
  lap("team");
  // 還沒出招也算一次: 要的是開場的狀態 (result.start = 拍招倒數 / 計量槽 / 能按什麼; sim-ntd7), 出招鍵照它亮 / 暗
  if (!body) return { pairs, result: null };
  const result = await e.run(body);
  lap("run");
  return { pairs, result };
}

/** 機率的一段 (排軸首頁, 自己的軸); 沒有拍組 / 送不出去 = empty。onVideo = 跟影片一樣 → 來不來得及照影片的秒數判斷 (end = 看影片量到的最後一招出手秒數, 沒量 = undefined), 不然照引擎 */
export async function oddsDoc(doc: AxisDoc, part: OddsAsk, onVideo?: { end?: number }): Promise<OddsReply> {
  if (!doc.team.length || !doc.script.length) return { empty: true };
  const e = await engine();
  const { body } = await docBody(e, doc);
  return body ? e.odds({ ...body, vt: doc.script.map((c) => (onVideo ? c.vt : null) ?? null), vtKind: doc.vtKind, end: onVideo?.end }, part) : { empty: true };
}
