// 遊戲原始資料的唯一一份 (.game-source/, 不進 git) —— 全部的資料腳本與計算引擎都讀這裡, 不要各自上網抓。
//   .game-source/pomatools/  www.pomatools.site 的公開 JSON (官方繁中文字、招式 / 石盤 / 關卡結構)
//   .game-source/brybry/     brybry datamine 的結構檔 (lsd/ = 各語言名稱)
// 更新 = npm run data:refresh (下載 + 重新產生 + 驗證); 只下載 = npm run data:fetch。
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const ROOT = path.resolve(import.meta.dirname, "..");
export const SOURCE = path.resolve(process.env.GAME_SOURCE ?? path.join(ROOT, ".game-source"));
export const POMA_DIR = path.join(SOURCE, "pomatools"), BRY_DIR = path.join(SOURCE, "brybry");
/** 哪一版原始檔產生了 src/data 底下的遊戲資料 (進 git) */
export const STAMP = path.join(ROOT, "src/data/game/source.json");

/** 產生公開資料與計算引擎會讀的 datamine 檔 (少一個就算沒下載完) */
export const BRY_FILES = [
  "AbilityPanel", "Ability", "Banner", "Battle", "BattleChampionRule", "BattleChampionTheme", "BattleNpcUnit", "BattleParameter", "ChallengeToStrongTrainerQuestGroup", "ChampionBattleQuest", "CyclicRankingEvent", "CyclicRankingQuestGroup",
  "DamageChallengeBattle", "DamageChallengeQuestSetting", "DeckItem", "DeckItemParam", "EnemyOverwriteParameter", "GvGBoss", "GvGBossRound", "GvGEnemyOverwrite", "GvGRound",
  "Monster", "MonsterBase", "Move", "PassioTower", "PassioTowerQuest", "PassiveDefaultLevel", "PassiveSkillChild", "PassiveSkillElement", "PotentialItem", "PotentialLot", "Schedule",
  "SkillDeckItemConditionTeamSkillTagLot", "SkillDeckItemEffect", "SkillDeckItemEffectLot", "SkillDeckItemLotParamCoefficient", "SkillDeckItemParamLot",
  "StoryQuest", "StoryQuestDetail", "TeamSkillGrowth", "TeamSkillTag", "Trainer", "TrainerBase", "TrainerExRole", "TrainerSpecialAwaking",
  ...["banner_text", "story_quest_name", "champion_battle_rule"].map((f) => `lsd/${f}_zh-TW`), "lsd/banner_text_ja", "lsd/story_quest_name_ja",
  ...["trainer_name", "trainer_verbose_name", "monster_name", "monster_form"].flatMap((f) => [`lsd/${f}_zh-TW`, `lsd/${f}_en`]),
];

const load = (file) => {
  if (!fs.existsSync(file)) throw new Error(`沒有 ${path.relative(ROOT, file)} —— 先跑 npm run data:fetch`);
  return JSON.parse(fs.readFileSync(file, "utf8"));
};
export const rowsOf = (j) => (Array.isArray(j) ? j : Object.values(j).find(Array.isArray));
/** poma("core/move_database") */
export const poma = (rel) => load(path.join(POMA_DIR, `${rel}.json`));
/** bry("Move") → 整個檔; bryRows("Move") → 每一列 */
export const bry = (rel) => load(path.join(BRY_DIR, `${rel}.json`));
export const bryRows = (rel) => rowsOf(bry(rel));
/** pairs / dc / gvg 底下有哪些 id */
export const ids = (dir) => fs.readdirSync(path.join(POMA_DIR, dir)).filter((f) => /^\d+\.json$/.test(f)).map((f) => f.slice(0, -5)).sort((a, b) => (a.length - b.length) || (a < b ? -1 : 1));

// ── 還不收的東西 (2026-12-23: 上游的遊戲資料比圖鑑早到, 新拍組 / 新石盤格還沒開放就先出現在畫面上) ──
/** 這次跳過了什麼 (進 git): 跟引擎逐欄比對的測試只排除這裡列的 */
export const SKIPPED = path.join(ROOT, "src/data/game/skipped.json");
let catalogIds;
/** 站上圖鑑有沒有這一對; 沒有 = 整對先不收, 圖鑑補上之後重跑就自己進來 (主角的拍組 18xxx 在圖鑑是 player-*, 各支腳本自己對) */
export const inCatalog = (id) => {
  catalogIds ??= new Set(JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/pomatools-pairs.json"), "utf8")).records.map((r) => r.pairId));
  return String(id).startsWith("18") || catalogIds.has(String(id));
};
/** 先不收的專用潛能餅乾 (PotentialItem 的 itemId)。原始檔沒有開放日, 而且編號夾在還沒上架的新拍組中間 (540000000704–710) = 多半也還沒開放。
 *  下次更新時看遊戲裡有沒有了, 有就從這裡拿掉再 npm run data:build */
export const HELD_COOKIES = {
  540000000705: "辛俐 & 雄偉牙",
  540000000707: "鎯琊 & 胡帕",
  540000000710: "古魯夏 & 浩大鯨 (2024 年那一對)",
};
let starts;
/** 時間表上的開放時間 (毫秒); 時間表沒有這一筆 = null = 當作還沒開放, 不從名稱猜 */
export const opensAt = (scheduleId) => {
  starts ??= new Map(bryRows("Schedule").map((x) => [x.scheduleId, Number(x.startDate) * 1000]));
  return starts.get(scheduleId) ?? null;
};

/** 原始檔的版本: 會用到的每一個檔的內容雜湊 */
export function sourceHash() {
  const h = crypto.createHash("sha256");
  const add = (dir, rel) => h.update(rel).update(fs.readFileSync(path.join(dir, rel)));
  for (const f of ["core/move_database", "core/passive_database", "core/generated_passive_models", "core/sync_meta_list", "locales/zh", "locales/ja", "locales/common_zh"]) add(POMA_DIR, `${f}.json`);
  for (const d of ["pairs", "dc", "gvg"]) for (const id of ids(d)) add(POMA_DIR, `${d}/${id}.json`);
  for (const f of [...BRY_FILES].sort()) add(BRY_DIR, `${f}.json`);
  return h.digest("hex").slice(0, 16);
}
