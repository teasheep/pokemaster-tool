// 排軸用的遊戲資料 (src/data/game/*.json, npm run data:game 產生) —— 只給 server 端用 (石盤 1.8 MB, 不可以進前端 bundle;
//   tests/game-data.test.ts 擋 "use client" 的檔案 import lib/game)。前端照舊打 /api/axis/<op>。
//   這裡放的是遊戲裡查得到的事實; 傷害與時間怎麼算、我們推的預設石盤在計算引擎 (lib/axis/engine.ts)
export type GameMove = {
  name: string; desc: string; type: number; power: number; gauge: number; uses: number | null; category: "physical" | "special" | "status";
  /** 遊戲的目標代號: 0 我方一位 / 1 自己 / 2 對手單體 / 3 對手全體 / 4 我方全體 … */
  target: number; trainer?: true;
};
/** 招式欄以外的招: tera 太晶 / form 選了形態之後 / mega 拍招超級進化之後 */
export type GamePairMove = { id: number; tera?: true; form?: true; mega?: true };
export type GamePair = {
  name: string; role: number; rarity: number; sixEx?: true; exRole?: number; awakening?: true;
  /** 學院拍組: 整盤 0 能量、花寶珠, 其他招要點學招格才會 */
  academy?: true;
  moves: GamePairMove[]; max?: number[]; sync: number;
};
/** [格號, x, y, 能量, 要幾寶, 種類, 名稱, 被動 id, 招式 id] (沒有 = 0) */
export type GameCell = [number, number, number, number, number, string, string, number, number];
export type GameFoe = { monster: string; trainer: string; name: string; weak: number; moves: { id: number; uses: number | null }[]; /** 拍招; 上游沒有名字的 (-1) = 有拍招但不知道是哪一招 */ sync: number | null };
export type GameChallenge = { id: string; title: string; start: string; end: string; stages: { theme: string; foes: GameFoe[] }[] };
export type GymFoes = { id: string; nth: number; start: string; end: string; stages: { foes: (GameFoe & { trainerName: string; pokemon: string })[]; scores: (number | null)[] }[] };

const lazy = <T>(load: () => Promise<unknown>) => {
  let p: Promise<T> | null = null;
  return () => (p ??= load().then((m) => (m as { default?: T }).default ?? (m as T)).catch((e: unknown) => { p = null; throw e; }));
};
export const loadMoves = lazy<Record<string, GameMove>>(() => import("@/data/game/moves.json"));
export const loadGamePairs = lazy<Record<string, GamePair>>(() => import("@/data/game/pairs.json"));
export const loadGrids = lazy<{ passives: Record<string, string>; pairs: Record<string, GameCell[]> }>(() => import("@/data/game/grids.json"));
export const loadChallenges = lazy<{ strong: GameChallenge[]; weekly: GameChallenge[] }>(() => import("@/data/game/damage-challenges.json"));
export const loadGymFoes = lazy<GymFoes[]>(() => import("@/data/game/gym-foes.json"));

export const TYPE_ZH = ["", "一般", "火", "水", "電", "草", "冰", "格鬥", "毒", "地面", "飛行", "超能力", "蟲", "岩石", "幽靈", "龍", "惡", "鋼", "妖精"];
