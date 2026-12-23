// 排軸用的遊戲資料 (src/data/game/*.json, npm run data:build 產生) —— 只給 server 端用 (石盤 1.8 MB, 不可以進前端 bundle;
//   tests/game-data.test.ts 擋 "use client" 的檔案 import lib/game)。前端照舊打 /api/axis/<op>。
//   這裡放的是遊戲裡查得到的事實; 傷害與時間怎麼算、我們推的預設石盤在計算引擎 (lib/axis/engine.ts)
export type GameMove = {
  name: string; desc: string; type: number; power: number; /** 命中率 (null = 必中 / 不判定) */ acc: number | null; gauge: number; uses: number | null; category: "physical" | "special" | "status";
  /** 遊戲的目標代號: 0 我方一位 / 1 自己 / 2 對手單體 / 3 對手全體 / 4 我方全體 … */
  target: number; trainer?: true;
};
/** 招式欄以外的招: tera 太晶 / form 選了形態之後 / mega 拍招超級進化之後 */
export type GamePairMove = { id: number; tera?: true; form?: true; mega?: true };
export type GamePair = {
  /** 站上圖鑑的名稱 */
  name: string; /** 站上圖鑑的 id 跟遊戲編號不一樣時才有 (主角的拍組) */ site?: string; role: number; rarity: number; sixEx?: true; exRole?: number; awakening?: true;
  /** 學院拍組: 整盤 0 能量、花寶珠, 其他招要點學招格才會 */
  academy?: true;
  type: number; weak: number;
  /** HP / 攻擊 / 防禦 / 特攻 / 特防 / 速度, 各在 Lv 1 / 30 / 45 / 100 / 120 / 140 / 200 */
  stats: number[][];
  passives: number[]; /** 超覺醒5 開的那一個 */ awakenPassive?: number; formPassive?: number;
  /** [主題 id, 滿級加成] —— 隊裡兩對以上帶同一個主題才發動, 給全隊 */
  themes: [number, ThemeBonus][];
  moves: GamePairMove[]; max?: number[]; sync: number; forms?: GameForm[];
};
/** hp 最大 HP / atk 攻擊與特攻 / type 用那個屬性攻擊時的攻擊與特攻 / spe 速度 */
export type ThemeBonus = { hp?: number; atk?: number; type?: number; spe?: number };
/** 變了形態之後跟原本不一樣的地方; mega 超級進化 / change 換形態 / max 極巨化 / sync 拍招之後 / primal 原始回歸 / tera 太晶化; scale = 六項能力值的 % */
export type GameForm = { kind: "mega" | "change" | "max" | "sync" | "primal" | "tera"; name: string; type?: number; weak?: number; scale?: number[]; gained?: number[]; lost?: number[]; moves?: number[]; sync?: number };
/** [格號, x, y, 能量, 要幾寶, 種類, 名稱, 被動 id, 招式 id, 開放時間] (沒有 = 0; 開放時間只有還沒開放的才有, null = 不知道哪天) */
export type GameCell = [number, number, number, number, number, string, string, number, number, (string | null)?];
export type GameFoe = { monster: string; trainer: string; name: string; weak: number; moves: { id: number; uses: number | null }[]; passives: number[]; /** 拍招; 上游沒有名字的 (-1) = 有拍招但不知道是哪一招 */ sync: number | null };
export type GameChallenge = { id: string; title: string; start: string; end: string; stages: { theme: string; foes: GameFoe[] }[] };
export type GymFoes = { id: string; nth: number; start: string; end: string; stages: { foes: (GameFoe & { trainerName: string; pokemon: string })[]; scores: (number | null)[]; /** 每一輪另外加上的被動 (輪 → 三隻) */ added: number[][][] }[] };

const lazy = <T>(load: () => Promise<unknown>) => {
  let p: Promise<T> | null = null;
  return () => (p ??= load().then((m) => (m as { default?: T }).default ?? (m as T)).catch((e: unknown) => { p = null; throw e; }));
};
export const loadMoves = lazy<Record<string, GameMove>>(() => import("@/data/game/moves.json"));
export const loadGamePairs = lazy<Record<string, GamePair>>(() => import("@/data/game/pairs.json"));
const loadAllCells = lazy<Record<string, GameCell[]>>(() => import("@/data/game/grids.json"));
const locked = (c: GameCell, now: number) => c.length > 9 && !(c[9] && Date.parse(c[9]) <= now);
/** 每一對的石盤, **只有現在已經開放的格子** (時間到了自己出現, 不用重新部署) —— 畫面 / 能量 / MCP 都從這裡拿 */
export async function loadGrids(now = Date.now()): Promise<Record<string, GameCell[]>> {
  const all = await loadAllCells();
  return { ...all, ...Object.fromEntries(Object.entries(all).filter(([, cs]) => cs.some((c) => locked(c, now))).map(([id, cs]) => [id, cs.filter((c) => !locked(c, now))])) };
}
/** 這一對還沒開放的格號 */
export async function lockedCells(id: string, now = Date.now()): Promise<Set<string>> {
  return new Set(((await loadAllCells())[id] ?? []).filter((c) => locked(c, now)).map((c) => String(c[0])));
}
/** 被動 id → [名稱, 說明] */
export const loadPassives = lazy<Record<string, [string, string]>>(() => import("@/data/game/passives.json"));
/** 主題 id → 名稱 */
export const loadThemes = lazy<Record<string, string>>(() => import("@/data/game/themes.json"));
export const loadChallenges = lazy<{ strong: GameChallenge[]; weekly: GameChallenge[] }>(() => import("@/data/game/damage-challenges.json"));
export const loadGymFoes = lazy<GymFoes[]>(() => import("@/data/game/gym-foes.json"));

export const TYPE_ZH = ["", "一般", "火", "水", "電", "草", "冰", "格鬥", "毒", "地面", "飛行", "超能力", "蟲", "岩石", "幽靈", "龍", "惡", "鋼", "妖精"];
/** 招式的目標代號 (照 2,151 招的說明核對過) */
export const TARGET_ZH: Record<number, string> = { 0: "我方一位", 1: "我方全體", 2: "對手單體", 3: "對手全體", 4: "自己", 7: "我方場地", 8: "對手場地", 9: "整個場地" };
