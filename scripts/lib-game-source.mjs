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
  "DamageChallengeBattle", "DamageChallengeQuestSetting", "DeckItem", "DeckItemParam", "EnemyOverwriteParameter", "GvGBoss", "GvGBossRound", "GvGEnemyOverwrite",
  "Monster", "MonsterBase", "Move", "PassioTower", "PassioTowerQuest", "PassiveDefaultLevel", "PassiveSkillChild", "PassiveSkillElement", "PotentialItem", "PotentialLot",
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

/** 原始檔的版本: 會用到的每一個檔的內容雜湊 */
export function sourceHash() {
  const h = crypto.createHash("sha256");
  const add = (dir, rel) => h.update(rel).update(fs.readFileSync(path.join(dir, rel)));
  for (const f of ["core/move_database", "core/passive_database", "core/generated_passive_models", "core/sync_meta_list", "locales/zh", "locales/ja", "locales/common_zh"]) add(POMA_DIR, `${f}.json`);
  for (const d of ["pairs", "dc", "gvg"]) for (const id of ids(d)) add(POMA_DIR, `${d}/${id}.json`);
  for (const f of [...BRY_FILES].sort()) add(BRY_DIR, `${f}.json`);
  return h.digest("hex").slice(0, 16);
}
