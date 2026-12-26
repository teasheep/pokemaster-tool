// 排軸會用到的遊戲資料 → src/data/game/*.json   (npm run data:build)
//
//   moves.json              招式 (名稱 / 說明 / 屬性 / 威力 / 命中 / 計量槽 / 次數 / 物理特殊 / 目標)
//   pairs.json              每一對拍組: 招式欄、拍招、極巨招、太晶 / 換形態 / 超級進化多出來的招、星數與體系、
//                           能力值 (七個等級)、弱點、被動、超覺醒被動、主題、變了形態之後不一樣的地方
//   passives.json           被動 / 石盤技能 / 對手被動的名稱與說明 [名稱, 說明]
//   grids.json              每一對的拍檔石盤 (座標 / 能量 / 要幾寶 / 種類 / 名稱說明)
//   damage-challenges.json  激鬥訓練各期 + 每週傷害挑戰 34 關 (對手 / 弱點 / 會的招 / 被動 / 主題)
//   gym-foes.json           道館戰每一關的三隻對手 (會的招 / 弱點 / 被動) 與每一輪的基本分數
//                           (每一輪的規則、館主被動、HP 在 gvg-stage-rules.json = npm run data:build, 這裡不重複)
//   潛能 = pair-potentials.json (npm run data:build)、技能裝備 = skill-gear.json (npm run data:build)
//
// 這裡只有遊戲裡查得到的東西。傷害 / 時間怎麼算、我們推出來的預設石盤不在這個 repo (排軸的計算引擎是另一個服務)。
//
// 來源: www.pomatools.site 的公開 JSON (官方繁中文字 + 招式 / 石盤 / 關卡結構) 與 brybry datamine (每週傷害挑戰的輪替)。
// 讀 .game-source/ (npm run data:fetch 下載的那一份), 自己不連網。
import fs from "node:fs";
import path from "node:path";
import { HELD_COOKIES, ROOT, SKIPPED, STAMP, bry as bryFile, bryRows as bry, ids, inCatalog, opensAt, poma, sourceHash } from "./lib-game-source.mjs";

const OUT = path.join(ROOT, "src/data/game");
const zh = poma("locales/zh");
const moveDb = poma("core/move_database");
// 圖鑑沒有的拍組整對跳過 (招式 / 被動 / 石盤都不帶); 圖鑑補上之後重跑就自己進來
const allIds = ids("pairs"), pairIds = allIds.filter(inCatalog), skipped = allIds.filter((id) => !inCatalog(id));
const raw0 = (id) => poma(`pairs/${id}`), raw = new Map(pairIds.map((id) => [id, raw0(id)]));

// ── 招式 ──
const moves = {};
const isTrainerMove = (id, m) => m.user === "Trainer" || m.group === 1 || /^19\d{3}$/.test(String(id));
/** 收進 moves.json, 回傳 id (資料庫沒有的 = null) */
function keepMove(id) {
  const k = String(id), m = moveDb[k];
  if (!m && !zh[`move_name_${k}`]) return null;
  moves[k] ??= {
    name: zh[`move_name_${k}`] ?? k, desc: String(zh[`move_desc_${k}`] ?? "").trim(),
    type: +(m?.type ?? 0), power: +(m?.power ?? 0), acc: +(m?.accuracy ?? 0) || null, gauge: +(m?.gauge ?? 0), uses: +(m?.uses ?? 0) || null,
    category: m?.category === 1 ? "physical" : m?.category === 2 ? "special" : "status",
    // 遊戲的目標代號: 0 = 我方一位 / 1 = 自己 / 2 = 對手單體 / 3 = 對手全體 / 4 = 我方全體 …
    target: m ? +m.target : -1, ...(m && isTrainerMove(k, m) ? { trainer: true } : {}),
  };
  return +k;
}

// ── 被動 ──
const passives = {};
/** 收進 passives.json, 回傳 id (沒有名字的 = null, 上游還沒翻的內部被動) */
function keepPassive(id) {
  const name = zh[`passive_name_${id}`];
  if (!name) return null;
  passives[id] ??= [name, String(zh[`passive_desc_${id}`] ?? "").trim()];
  return +id;
}
const keepPassives = (list) => (list ?? []).map(keepPassive).filter((x) => x != null);

// ── 主題 (tag = 主題 id; 兩對以上帶同一個主題才發動) ──
const themes = {};
const TEAM_SKILL = { 4001: "hp", 4002: "type", 4003: "atk", 4004: "spe" };
function themeOf(t) {
  themes[t.tag] ??= zh[`theme_tag_${t.tag}`];
  if (!themes[t.tag]) throw new Error(`主題 ${t.tag} 沒有繁中名`);
  // 滿級的加成: hp = 最大 HP / atk = 攻擊與特攻 / type = 那個屬性的攻擊才加的攻擊與特攻 / spe = 速度
  return [+t.tag, Object.fromEntries(t.description.map((e) => {
    const kind = TEAM_SKILL[String(e.effectId).slice(0, 4)];
    if (!kind || growth.get(String(e.growthId)) !== e.value) throw new Error(`看不懂的主題效果 ${JSON.stringify(e)}`);
    return [kind, e.value];
  }))];
}
const growth = new Map(bry("TeamSkillGrowth").filter((x) => x.teamSkillLevel === 4).map((x) => [String(x.teamSkillGrowthId), x.teamSkillStatGrowth]));
const STATS = ["hp", "atk", "def", "spa", "spd", "spe"];
const FORM = { 1: "mega", 2: "change", 3: "change", 4: "max", 5: "sync", 6: "primal", 7: "tera" };
const same = (a, b) => (a ?? []).join() === (b ?? []).join();
/** 變了形態之後: 只列跟原本不一樣的 */
function formOf(q, first) {
  const kind = FORM[q.variationType];
  if (!kind) throw new Error(`沒看過的形態種類 ${q.variationType}`);
  const gained = keepPassives((q.passives ?? []).filter((x) => !first.passives.includes(x))), lost = (q.passives?.length ? first.passives.filter((x) => !q.passives.includes(x)) : []).map(Number);
  return {
    kind, name: zh[`pokemon_name_${q.name}`] ?? "", ...(q.type !== first.type ? { type: q.type } : {}), ...(q.weakness !== first.weakness ? { weak: q.weakness } : {}),
    ...(q.scale?.some((x) => x !== 100) ? { scale: q.scale } : {}), ...(gained.length ? { gained } : {}), ...(lost.length ? { lost } : {}),
    ...(q.moves?.length && !same(q.moves, first.moves) ? { moves: q.moves.map(keepMove).filter((x) => x != null) } : {}),
    ...(q.syncMove && q.syncMove !== first.syncMove ? { sync: keepMove(q.syncMove) } : {}),
  };
}

// ── 名稱照站上圖鑑 (變體要用全名: 「美極套裝小霞」不是「小霞」); 主角的拍組在圖鑑是 player-*, 用寶可夢圖鑑號對 ──
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/pomatools-pairs.json"), "utf8")).records;
const siteName = new Map(catalog.map((r) => [r.pairId, `${r.trainerNameZh || r.trainerName} & ${r.pokemonNameZh || r.pokemonName}`]));
function siteOf(id, p) {
  if (!id.startsWith("18")) return null;
  const hits = catalog.filter((r) => r.pairId.startsWith("player-") && r.pokemonId.startsWith(`pmp${String(p.dexNumber).padStart(3, "0")}_`));
  if (hits.length !== 1) throw new Error(`主角拍組 ${id} 對不到唯一一筆 player-* (候選 ${hits.length})`);
  return hits[0].pairId;
}

// ── 拍組 ──
const PICKS_FORM = /變成\S+?形態直到對戰結束|讓自己的招式變化成其他招式/;
// 石盤格的開放時間: 還沒到的多記一欄, 讀的時候 (lib/game/data.ts) 跟現在比, 到了自己出現。AbilityPanel 沒有的格子是上線很久的舊拍組
const openOf = new Map(); // 格號 → 毫秒 (同一格好幾筆 = 最早的); null = 時間表沒有
for (const c of bry("AbilityPanel")) {
  const id = String(c.cellId), t = opensAt(c.scheduleId), old = openOf.get(id);
  openOf.set(id, old != null && t != null ? Math.min(old, t) : (old ?? t));
}
const NOW = Date.now(), taipei = (ms) => `${new Date(ms + 8 * 3600e3).toISOString().slice(0, 16)}+08:00`;
/** [] = 開放中; ["2026-12-25T14:00+08:00"] = 那時候才開放; [null] = 不知道哪天 (當作還沒開放) */
const lockOf = (cellId) => { const t = openOf.get(String(cellId)); return t === undefined || (t !== null && t <= NOW) ? [] : [t === null ? null : taipei(t)]; };
const inDb = (ids) => ids.map(String).filter((id) => moveDb[id]);
const pairs = {}, grids = {};
// 上游還沒拿掉的舊格子 (同一格換過內容, 舊的那一筆還在)
const STALE_CELLS = { 10101420000: [["1800102046", "15012401"]] };
const STAT_ZH = { 1: "HP", 2: "攻擊", 3: "防禦", 4: "特攻", 5: "特防", 6: "速度" };
/** 格子的顏色 = 種類 */
const KIND = { "#779EFF": "stat", "#47D147": "move", "#BF80FF": "sync", "#FF80BF": "max", "#FFC266": "passive", "#FF0066": "moveEffect", "#7ADAF4": "learn" };

function cellName(c, kind) {
  const mv = c.move ? (zh[`move_name_${c.move}`] ?? String(c.move)) : "";
  if (kind === "stat") return `${STAT_ZH[c.tileType] ?? "能力"} +${c.value}`;
  if (kind === "move" || kind === "sync" || kind === "max") {
    // 招式格不一定是威力 (例「落石：命中率 +5」): 官方格名寫的不是威力就照它
    const official = zh[`tile_name_${c.abilityId}`];
    return official && !/威力/.test(official) ? official.replace(/\s*\+\s*/, " +") : `${mv} 威力 +${c.value}`;
  }
  const pn = c.passive ? (zh[`passive_name_${c.passive}`] ?? String(c.passive)) : "";
  return mv && pn ? `${mv}: ${pn}` : pn || mv || String(c.cellId);
}

for (const [id, p] of raw) {
  const t = p.trainer, forms = p.pokemon, first = forms[0];
  const own = inDb(first.moves), list = own.map((m) => ({ id: +m }));
  const add = (ids, flag) => { for (const m of new Set(inDb(ids))) if (!list.some((x) => x.id === +m)) list.push({ id: +m, ...flag }); };
  // 太晶招式
  add(forms.map((f) => f.moveTera).filter(Boolean), { tera: true });
  const later = forms.slice(1).flatMap((f) => f.moves ?? []);
  // 用招式選形態的 (代歐奇希斯): 選了之後整組換
  const key = (f) => (f.moves ?? []).map(String).join(",");
  if (forms.length > 1 && first.moves.some((m) => PICKS_FORM.test(zh[`move_desc_${m}`] ?? "")) && forms.some((f) => f.moves?.length && key(f) !== key(first))) add(later, { form: true });
  // 拍招超級進化之後, 招式欄有一格換掉的 (空氣斬 → 空氣斬・天刃)
  if (forms.length === 2 && [1, 5].includes(forms[1].variationType)) add(later, { mega: true });
  const dyn = forms.find((f) => f.moveDynamaxs?.length);
  const max = [...new Set(inDb(dyn?.moveDynamaxs ?? []))].map(Number);
  const cells = (p.grid ?? []).filter((c) => !(STALE_CELLS[id] ?? []).some(([cell, pid]) => String(c.cellId) === cell && String(c.passive) === pid));
  // 學院拍組: 整盤 0 能量、每格花寶珠; 招式要點學招格才會
  const academy = cells.length > 0 && cells.every((c) => c.energy === 0) && cells.some((c) => c.requiredItems);
  for (const m of [...list.map((x) => x.id), ...max, first.syncMove]) keepMove(m);
  const site = siteOf(id, p);
  pairs[id] = {
    name: siteName.get(site ?? id) ?? `${zh[`trainer_name_${t.actor}`] ?? id} & ${zh[`pokemon_name_${first.name}`] ?? ""}`, ...(site ? { site } : {}),
    role: t.role, rarity: t.rarity, ...(t.hasEX ? { sixEx: true } : {}), ...(t.exRole != null && t.exRole >= 0 ? { exRole: t.exRole } : {}),
    ...(p.specialAwaking ? { awakening: true } : {}), ...(academy ? { academy: true } : {}),
    type: first.type, weak: first.weakness, stats: STATS.map((k) => first.stat[k]),
    passives: keepPassives(first.passives), ...(p.specialAwaking ? { awakenPassive: keepPassive(p.specialAwaking) } : {}),
    ...(+first.formPassive ? { formPassive: keepPassive(first.formPassive) } : {}), themes: p.themes.map(themeOf),
    moves: list, ...(max.length ? { max } : {}), sync: +first.syncMove, ...(forms.length > 1 ? { forms: forms.slice(1).map((q) => formOf(q, first)) } : {}),
  };
  grids[id] = cells.map((c) => {
    const kind = KIND[c.originalColor ?? c.color] ?? "other";
    if (c.passive) keepPassive(c.passive);
    if (c.move) keepMove(c.move);
    // [格號, x, y, 能量, 要幾寶, 種類, 名稱, 被動 id, 招式 id, 開放時間 (還沒開放的才有)]
    return [+c.cellId, c.x, c.y, c.energy, c.level ?? 1, kind, cellName(c, kind), c.passive ? +c.passive : 0, c.move ? +c.move : 0, ...lockOf(c.cellId)];
  });
}

// ── 對手 ──
const monsterBase = bry("MonsterBase");
const baseOf = new Map(); for (const b of monsterBase) if (!baseOf.has(b.actorId)) baseOf.set(b.actorId, b.monsterBaseId);
/** pm0408_00_zugaidos → 圖鑑號 + 型態碼 (語系檔的鍵) */
const dexKey = (actor) => { const m = /^pm(\d{4})((?:_\d{2})+)/.exec(actor); return m ? { dex: `pokemon_name_2${m[1].padStart(5, "0")}`, form: m[2].replaceAll("_", "") } : null; };
const monsterName = (actor) => { const k = dexKey(actor); return zh[`pokemon_name_${baseOf.get(actor)}`] ?? (k && zh[k.dex + k.form]) ?? actor; };
const localeKeys = Object.keys(zh).filter((k) => k.startsWith("pokemon_name_"));
/** 道館戰的對手常是 NPC 專用型態: 語系檔只有別的型態時, 同一個圖鑑號名字一樣 */
const gymMonsterName = (actor) => { const k = dexKey(actor); return !k ? actor : (zh[k.dex + k.form] ?? zh[localeKeys.find((x) => x.startsWith(k.dex)) ?? ""] ?? actor); };
const foeMoves = (n) => [...new Map((n.moves ?? []).map((m) => [+m.moveId, m])).values()].filter((m) => keepMove(m.moveId) != null).map((m) => ({ id: +m.moveId, uses: m.uses > 0 ? m.uses : null }));
const foeOf = (n) => ({ monster: n.monsterActorId, trainer: n.traninerActorId, name: monsterName(n.monsterActorId), weak: n.weak, moves: foeMoves(n), passives: keepPassives(n.passives), sync: n.syncMove ? (keepMove(n.syncMove) ?? +n.syncMove) : null });
const npcsOf = (b) => [b.npc1, b.npc2, b.npc3].filter(Boolean);

// ── 激鬥訓練 (新到舊) ──
const strong = ids("dc").reverse().map((id) => {
  const d = poma(`dc/${id}`).dc;
  return { id, title: d.title.map((t) => zh[`event_title_${t}`] ?? String(t)).join(" "), start: d.startDate, end: d.endDate, stages: d.battleList.map((b) => ({ theme: b.theme ? (zh[b.theme] ?? b.theme) : "", foes: npcsOf(b).map(foeOf) })) };
});

// ── 每週傷害挑戰: 34 關照順序輪替, 4 天 / 3 天交替換關 ──
const banner = bryFile("lsd/banner_text_zh-TW");
const byId = (rows, k) => new Map(rows.map((x) => [String(x[k]), x]));
const setting = byId(bry("DamageChallengeQuestSetting"), "storyQuestId"), detail = byId(bry("StoryQuestDetail"), "storyQuestId");
const battles = byId(bry("Battle"), "battleId"), params = byId(bry("BattleParameter"), "battleParameterId"), units = byId(bry("BattleNpcUnit"), "npcUnitId");
const cycle = (bry("CyclicRankingEvent")[0]?.secondsBeforeCycling ?? [345600, 259200]).map(Number);
// 錨點: 第 1 關 = 2026-10-09 (五) 15:00 日本時間 (遊戲內看到的結束時間對過前五關); 之後照順序推算
const startOf = (num) => { let t = Date.UTC(2026, 9, 9, 6, 0); for (let k = 1; k < num; k++) t += cycle[(k - 1) % cycle.length] * 1000; return t; };
const jst = (ms) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 16).replace("T", " ").replaceAll("-", "/");
const weekly = bry("CyclicRankingQuestGroup").sort((a, b) => a.cyclicRankingQuestNum - b.cyclicRankingQuestNum).map((g) => {
  const sq = String(g.storyQuestId), num = g.cyclicRankingQuestNum, rule = setting.get(sq)?.damageChallengeRule;
  const bp = params.get(String(battles.get(String(detail.get(sq)?.battleIds?.[0]))?.battleParameterId));
  if (!bp) throw new Error(`每週傷害挑戰 ${sq}: 找不到對戰資料`);
  const ns = [bp.npcUnitId1, bp.npcUnitId2, bp.npcUnitId3].filter((x) => x > 0).map((x) => units.get(String(x))).filter(Boolean).map((u) => ({
    traninerActorId: u.trainerActorId, monsterActorId: u.monsterActorId, weak: u.weakType, syncMove: u.syncMoveId, passives: Array.from({ length: 20 }, (_, i) => u[`passive${i + 1}Id`]).filter((x) => x > 0),
    moves: [1, 2, 3, 4, 5, 6].map((i) => ({ moveId: u[`move${i}Id`], uses: u[`move${i}Uses`] })).filter((m) => m.moveId > 0),
  }));
  const actor = ns[0].traninerActorId.slice(0, 6);
  const title = (num <= 9 && banner[String(21606005 + 2 * (num - 1))]) || `與${zh[`trainer_name_${actor}`] ?? actor}一起特訓！`;
  return { id: `cyc-${sq}`, title: `每週傷害挑戰「${title}」`, start: jst(startOf(num)), end: jst(startOf(num + 1) - 60e3), stages: [{ theme: rule && rule !== "none" ? (zh[`damage_challenge_rule_${rule}`] ?? "") : "", foes: ns.map(foeOf) }] };
});

// ── 道館戰的對手 (規則 / HP 在 gvg-stage-rules.json) ──
// 每一輪的基本分數: 第 1 次的 pomatools 資料沒有 → 解包 GvGRound (第 8 輪以後是重複輪, 停在 90,000)
const awarded = bry("GvGRound").filter((r) => String(r.gvgEventId) === "80101001").sort((a, b) => a.roundNum - b.roundNum).map((r) => r.pointsAwarded);
if (awarded.length !== 8 || !awarded.every((n) => n > 0)) throw new Error("GvGRound: 第 1 次道館對戰的基本分數不是 8 輪");
const gym = ids("gvg").map((id, k) => {
  const g = poma(`gvg/${id}`).gvg;
  return {
    id, nth: k + 1, start: g.startDate, end: g.endDate,
    stages: g.bossList.map((b) => ({
      foes: npcsOf(b.base).map((n) => ({ ...foeOf(n), trainerName: zh[`trainer_name_${n.traninerActorId.split("_")[0]}`] ?? n.traninerActorId, pokemon: gymMonsterName(n.monsterActorId) })),
      // 每一輪的基本分數 (分數 = 基本分數 × 打掉的 HP 比例); 第 2 次的資料沒有 (照後面幾次的表, src/lib/game/stages.ts)
      scores: b.rounds.map((r, i) => (r.score > 0 ? r.score : id === "8010" ? (awarded[i] ?? null) : null)),
      // 每一輪加上去的被動 (那一輪生效的全部, 三隻各自一份)
      added: b.rounds.map((r) => ["npc1", "npc2", "npc3"].map((k) => keepPassives(r.overwrites?.[k]?.addedPassives))),
    })),
  };
});

// ── 寫檔: 一筆一行 (改版時 diff 看得懂) ──
fs.mkdirSync(OUT, { recursive: true });
const lines = (o) => `{\n${Object.keys(o).map((k) => `${JSON.stringify(k)}:${JSON.stringify(o[k])}`).join(",\n")}\n}\n`;
const arr = (a) => `[\n${a.map((x) => JSON.stringify(x)).join(",\n")}\n]`;
const out = {
  "moves.json": lines(moves), "pairs.json": lines(pairs),
  "grids.json": lines(grids), "passives.json": lines(passives), "themes.json": lines(themes),
  "damage-challenges.json": `{"strong":${arr(strong)},\n"weekly":${arr(weekly)}}\n`, "gym-foes.json": `${arr(gym)}\n`,
};
for (const [f, s] of Object.entries(out)) { JSON.parse(s); fs.writeFileSync(path.join(OUT, f), s); console.log(`${f.padEnd(24)} ${(s.length / 1024).toFixed(0)} KB`); }
console.log(`拍組 ${pairIds.length} · 招式 ${Object.keys(moves).length} · 被動 ${Object.keys(passives).length} · 激鬥 ${strong.length} 期 · 每週 ${weekly.length} 關 · 道館戰 ${gym.length} 回`);
const held = Object.entries(HELD_COOKIES);
fs.writeFileSync(SKIPPED, `{"pairs":${JSON.stringify(skipped)},"cookies":${JSON.stringify(held.map(([id]) => id))}}\n`);
if (skipped.length) console.log(`跳過 ${skipped.length} 對 (圖鑑還沒有, 補上之後重跑就會進來): ${skipped.map((id) => { const p = raw0(id); return `${id} ${zh[`trainer_name_${p.trainer.actor}`] ?? ""} & ${zh[`pokemon_name_${p.pokemon[0].name}`] ?? ""}`; }).join(" / ")}`);
if (held.length) console.log(`先不收的專用潛能餅乾 ${held.length} (查不到開放日): ${held.map(([id, name]) => `${id} ${name}`).join(" / ")}`);
const locks = {};
for (const [id, cs] of Object.entries(grids)) for (const c of cs) if (c.length > 9) { const k = c[9] ?? "時間表沒有日期"; ((locks[k] ??= {})[id] ??= []).push(c[0]); }
for (const [when, by] of Object.entries(locks).sort()) console.log(`還沒開放的石盤格 ${when}: ${Object.entries(by).map(([id, cs]) => `${pairs[id].name} ${cs.length} 格`).join(" / ")}`);
// 這一批資料出自哪一版原始檔 (計算引擎建置與 tests/game-data-engine.test.ts 對這個)
fs.writeFileSync(STAMP, JSON.stringify({ hash: sourceHash() }) + "\n");
