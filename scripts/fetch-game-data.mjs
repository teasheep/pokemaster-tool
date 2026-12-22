// 排軸會用到的遊戲資料 → src/data/game/*.json   (npm run data:game)
//
//   moves.json              招式 (名稱 / 說明 / 屬性 / 威力 / 計量槽 / 次數 / 物理特殊 / 目標)
//   pairs.json              每一對拍組: 招式欄、拍招、極巨招、太晶 / 換形態 / 超級進化多出來的招、星數與體系
//   grids.json              每一對的拍檔石盤 (座標 / 能量 / 要幾寶 / 種類 / 名稱說明)
//   damage-challenges.json  激鬥訓練各期 + 每週傷害挑戰 34 關 (對手 / 弱點 / 會的招 / 主題)
//   gym-foes.json           道館戰每一關的三隻對手 (會的招 / 弱點) 與每一輪的基本分數
//                           (每一輪的規則、館主被動、HP 在 gvg-stage-rules.json = npm run data:gvg, 這裡不重複)
//   潛能 = pair-potentials.json (npm run data:potentials)、技能裝備 = skill-gear.json (npm run data:gear)
//
// 這裡只有遊戲裡查得到的東西。傷害 / 時間怎麼算、我們推出來的預設石盤不在這個 repo (排軸的計算引擎是另一個服務)。
//
// 來源: www.pomatools.site 的公開 JSON (官方繁中文字 + 招式 / 石盤 / 關卡結構) 與 brybry datamine (每週傷害挑戰的輪替)。
// 抓下來的原檔快取在 .cache/game-data/ (不進 git); --force 全部重抓。
// 已經有鏡像的話: POMATOOLS_DIR=<資料夾> BRYBRY_DIR=<資料夾> 直接讀, 不連網。
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "src/data/game");
const CACHE = path.join(ROOT, ".cache/game-data");
const POMA_DIR = process.env.POMATOOLS_DIR ?? path.join(CACHE, "pomatools");
const BRY_DIR = process.env.BRYBRY_DIR ?? path.join(CACHE, "brybry");
const POMA = "https://www.pomatools.site";
const BRY = "https://pokemon.brybry.ch/masters/data";
const force = process.argv.includes("--force");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const rowsOf = (j) => (Array.isArray(j) ? j : Object.values(j).find(Array.isArray));

async function get(url, { text = false, tries = 3 } = {}) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url);
      const t = await r.text();
      // pomatools 是 SPA, 不存在的路徑回 200 的首頁 —— 看內容不看狀態碼
      if (!r.ok || (!text && t.trimStart().startsWith("<"))) throw new Error(`HTTP ${r.status}`);
      return text ? t : JSON.parse(t);
    } catch (e) {
      if (i >= tries) throw new Error(`${url}: ${e.message}`);
      await sleep(1000 * i);
    }
  }
}
/** 快取檔有就讀, 沒有才抓 */
async function cached(file, load) {
  if (!force && fs.existsSync(file)) return read(file);
  const data = await load();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data));
  await sleep(120);
  return data;
}

async function download() {
  if (process.env.POMATOOLS_DIR && process.env.BRYBRY_DIR) return;
  if (!process.env.POMATOOLS_DIR) {
    const p = (...x) => path.join(POMA_DIR, ...x);
    await cached(p("core/move_database.json"), () => get(`${POMA}/data/core/move_database.json`));
    const meta = await cached(p("core/sync_meta_list.json"), () => get(`${POMA}/data/sync_meta_list.json`));
    await cached(p("locales/zh.json"), async () => Object.assign({}, ...(await Promise.all(["base", "moves", "passives", "tiles", "events"].map((m) => get(`${POMA}/locales/modules/zh/${m}.json`))))));
    // 六百多對, 一次 5 支 (一支約 1 秒)
    const ids = Object.values(meta).map((x) => x.meta?.id).filter(Boolean);
    await Promise.all(Array.from({ length: 5 }, async () => { for (let id = ids.pop(); id; id = ids.pop()) { const one = id; await cached(p("pairs", `${one}.json`), () => get(`${POMA}/data/pairs/${one}.json`)); } }));
    // 激鬥訓練包在網頁的 JS chunk 裡, 有哪幾期寫在那一頁的 chunk
    const main = (await get(`${POMA}/`, { text: true })).match(/src="(\/assets\/index-[^"]+\.js)"/)[1];
    const js = await get(POMA + main, { text: true });
    const view = async (prefix) => {
      const m = js.match(new RegExp(`assets/${prefix}[A-Za-z0-9_.-]*\\.js`));
      if (!m) throw new Error(`pomatools 改版了? 找不到 ${prefix}`);
      return get(`${POMA}/${m[0]}`, { text: true });
    };
    for (const [, id, file] of (await view("DcView-")).matchAll(/"\/public\/data\/dc\/(\d+)\.json":\(\)=>[a-z]\(\(\)=>import\("\.\/([^"]+)"\)/g))
      // 只取物件字面值 (`const e={…};export…`), 不執行抓回來的程式
      await cached(p("dc", `${id}.json`), async () => ({ dc: parseChunk(await get(`${POMA}/assets/${file}`, { text: true }), file) }));
    // 道館戰有哪幾回: 跟規則那一份同一個清單 (fetch-gvg-templates.mjs 的 EDITIONS) —— 新的一回先跑 data:gvg
    for (const { gvgId: id } of Object.values(read(path.join(ROOT, "src/data/gvg-stage-rules.json")).editions)) await cached(p("gvg", `${id}.json`), () => get(`${POMA}/data/gvg/${id}.json`));
  }
  if (!process.env.BRYBRY_DIR) {
    const proto = ["CyclicRankingQuestGroup", "DamageChallengeQuestSetting", "StoryQuestDetail", "Battle", "BattleParameter", "BattleNpcUnit", "CyclicRankingEvent", "MonsterBase"];
    for (const f of proto) await cached(path.join(BRY_DIR, `${f}.json`), () => get(`${BRY}/proto/${f}.json`));
    await cached(path.join(BRY_DIR, "lsd/banner_text_zh-TW.json"), () => get(`${BRY}/lsd/banner_text_zh-TW.json`));
  }
}
/** `const e={title:[…],npc1:{…}};export{e as default};` → 物件: 補上鍵的引號、把壓縮器的 !0 / !1 / 反引號字串換回 JSON */
function parseChunk(js, file) {
  const start = js.indexOf("{"), strings = [];
  const body = js.slice(start).replace(/`((?:[^`\\]|\\.)*)`|"((?:[^"\\]|\\.)*)"/g, (_, a, b) => `\u0001${strings.push(JSON.stringify((a ?? b).replace(/\\(["`\\])/g, "$1"))) - 1}\u0001`);
  let depth = 0, end = 0;
  for (; end < body.length; end++) { if (body[end] === "{") depth++; else if (body[end] === "}" && --depth === 0) break; }
  const json = body.slice(0, end + 1)
    .replace(/([{,])([A-Za-z_$][\w$]*|\d+):/g, '$1"$2":').replace(/!0/g, "true").replace(/!1/g, "false").replace(/([:[,-])\./g, "$10.").replace(/\u0001(\d+)\u0001/g, (_, i) => strings[+i]);
  try { return JSON.parse(json); } catch (e) { throw new Error(`${file}: 看不懂的格式 (pomatools 改版了?) ${e.message}`); }
}

await download();
const zh = read(path.join(POMA_DIR, "locales/zh.json"));
const moveDb = read(path.join(POMA_DIR, "core/move_database.json"));
const pairIds = fs.readdirSync(path.join(POMA_DIR, "pairs")).filter((f) => f.endsWith(".json")).map((f) => f.replace(".json", "")).sort();
const raw = new Map(pairIds.map((id) => [id, read(path.join(POMA_DIR, "pairs", `${id}.json`))]));

// ── 招式 ──
const moves = {};
const isTrainerMove = (id, m) => m.user === "Trainer" || m.group === 1 || /^19\d{3}$/.test(String(id));
/** 收進 moves.json, 回傳 id (資料庫沒有的 = null) */
function keepMove(id) {
  const k = String(id), m = moveDb[k];
  if (!m && !zh[`move_name_${k}`]) return null;
  moves[k] ??= {
    name: zh[`move_name_${k}`] ?? k, desc: String(zh[`move_desc_${k}`] ?? "").trim(),
    type: +(m?.type ?? 0), power: +(m?.power ?? 0), gauge: +(m?.gauge ?? 0), uses: +(m?.uses ?? 0) || null,
    category: m?.category === 1 ? "physical" : m?.category === 2 ? "special" : "status",
    // 遊戲的目標代號: 0 = 我方一位 / 1 = 自己 / 2 = 對手單體 / 3 = 對手全體 / 4 = 我方全體 …
    target: m ? +m.target : -1, ...(m && isTrainerMove(k, m) ? { trainer: true } : {}),
  };
  return +k;
}

// ── 拍組 ──
const PICKS_FORM = /變成\S+?形態直到對戰結束|讓自己的招式變化成其他招式/;
const inDb = (ids) => ids.map(String).filter((id) => moveDb[id]);
const pairs = {}, grids = { passives: {}, pairs: {} };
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
  pairs[id] = {
    name: `${zh[`trainer_name_${t.actor}`] ?? id} & ${zh[`pokemon_name_${first.name}`] ?? ""}`,
    role: t.role, rarity: t.rarity, ...(t.hasEX ? { sixEx: true } : {}), ...(t.exRole != null && t.exRole >= 0 ? { exRole: t.exRole } : {}),
    ...(p.specialAwaking ? { awakening: true } : {}), ...(academy ? { academy: true } : {}),
    moves: list, ...(max.length ? { max } : {}), sync: +first.syncMove,
  };
  grids.pairs[id] = cells.map((c) => {
    const kind = KIND[c.originalColor ?? c.color] ?? "other";
    if (c.passive) grids.passives[c.passive] ??= zh[`passive_desc_${c.passive}`] ?? "";
    if (c.move) keepMove(c.move);
    // [格號, x, y, 能量, 要幾寶, 種類, 名稱, 被動 id, 招式 id]
    return [+c.cellId, c.x, c.y, c.energy, c.level ?? 1, kind, cellName(c, kind), c.passive ? +c.passive : 0, c.move ? +c.move : 0];
  });
}

// ── 對手 ──
const monsterBase = rowsOf(read(path.join(BRY_DIR, "MonsterBase.json")));
const baseOf = new Map(); for (const b of monsterBase) if (!baseOf.has(b.actorId)) baseOf.set(b.actorId, b.monsterBaseId);
/** pm0408_00_zugaidos → 圖鑑號 + 型態碼 (語系檔的鍵) */
const dexKey = (actor) => { const m = /^pm(\d{4})((?:_\d{2})+)/.exec(actor); return m ? { dex: `pokemon_name_2${m[1].padStart(5, "0")}`, form: m[2].replaceAll("_", "") } : null; };
const monsterName = (actor) => { const k = dexKey(actor); return zh[`pokemon_name_${baseOf.get(actor)}`] ?? (k && zh[k.dex + k.form]) ?? actor; };
const localeKeys = Object.keys(zh).filter((k) => k.startsWith("pokemon_name_"));
/** 道館戰的對手常是 NPC 專用型態: 語系檔只有別的型態時, 同一個圖鑑號名字一樣 */
const gymMonsterName = (actor) => { const k = dexKey(actor); return !k ? actor : (zh[k.dex + k.form] ?? zh[localeKeys.find((x) => x.startsWith(k.dex)) ?? ""] ?? actor); };
const foeMoves = (n) => [...new Map((n.moves ?? []).map((m) => [+m.moveId, m])).values()].filter((m) => keepMove(m.moveId) != null).map((m) => ({ id: +m.moveId, uses: m.uses > 0 ? m.uses : null }));
const foeOf = (n) => ({ monster: n.monsterActorId, trainer: n.traninerActorId, name: monsterName(n.monsterActorId), weak: n.weak, moves: foeMoves(n), sync: n.syncMove ? (keepMove(n.syncMove) ?? +n.syncMove) : null });
const npcsOf = (b) => [b.npc1, b.npc2, b.npc3].filter(Boolean);

// ── 激鬥訓練 (新到舊) ──
const strong = fs.readdirSync(path.join(POMA_DIR, "dc")).map((f) => f.replace(".json", "")).sort((a, b) => b - a).map((id) => {
  const d = read(path.join(POMA_DIR, "dc", `${id}.json`)).dc;
  return { id, title: d.title.map((t) => zh[`event_title_${t}`] ?? String(t)).join(" "), start: d.startDate, end: d.endDate, stages: d.battleList.map((b) => ({ theme: b.theme ? (zh[b.theme] ?? b.theme) : "", foes: npcsOf(b).map(foeOf) })) };
});

// ── 每週傷害挑戰: 34 關照順序輪替, 4 天 / 3 天交替換關 ──
const bry = (f) => rowsOf(read(path.join(BRY_DIR, `${f}.json`)));
const banner = read(path.join(BRY_DIR, "lsd/banner_text_zh-TW.json"));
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
    traninerActorId: u.trainerActorId, monsterActorId: u.monsterActorId, weak: u.weakType, syncMove: u.syncMoveId,
    moves: [1, 2, 3, 4, 5, 6].map((i) => ({ moveId: u[`move${i}Id`], uses: u[`move${i}Uses`] })).filter((m) => m.moveId > 0),
  }));
  const actor = ns[0].traninerActorId.slice(0, 6);
  const title = (num <= 9 && banner[String(21606005 + 2 * (num - 1))]) || `與${zh[`trainer_name_${actor}`] ?? actor}一起特訓！`;
  return { id: `cyc-${sq}`, title: `每週傷害挑戰「${title}」`, start: jst(startOf(num)), end: jst(startOf(num + 1) - 60e3), stages: [{ theme: rule && rule !== "none" ? (zh[`damage_challenge_rule_${rule}`] ?? "") : "", foes: ns.map(foeOf) }] };
});

// ── 道館戰的對手 (規則 / HP 在 gvg-stage-rules.json) ──
const gym = fs.readdirSync(path.join(POMA_DIR, "gvg")).filter((f) => /^\d+\.json$/.test(f)).map((f) => f.replace(".json", "")).sort((a, b) => a - b).map((id, k) => {
  const g = read(path.join(POMA_DIR, "gvg", `${id}.json`)).gvg;
  return {
    id, nth: k + 1, start: g.startDate, end: g.endDate,
    stages: g.bossList.map((b) => ({
      foes: npcsOf(b.base).map((n) => ({ ...foeOf(n), trainerName: zh[`trainer_name_${n.traninerActorId.split("_")[0]}`] ?? n.traninerActorId, pokemon: gymMonsterName(n.monsterActorId) })),
      // 每一輪的基本分數 (分數 = 基本分數 × 打掉的 HP 比例); 前兩回的資料沒有
      scores: b.rounds.map((r) => (r.score > 0 ? r.score : null)),
    })),
  };
});

// ── 寫檔: 一筆一行 (改版時 diff 看得懂) ──
fs.mkdirSync(OUT, { recursive: true });
const lines = (o) => `{\n${Object.keys(o).map((k) => `${JSON.stringify(k)}:${JSON.stringify(o[k])}`).join(",\n")}\n}\n`;
const arr = (a) => `[\n${a.map((x) => JSON.stringify(x)).join(",\n")}\n]`;
const out = {
  "moves.json": lines(moves), "pairs.json": lines(pairs),
  "grids.json": `{"passives":${lines(grids.passives).trim()},\n"pairs":${lines(grids.pairs).trim()}}\n`,
  "damage-challenges.json": `{"strong":${arr(strong)},\n"weekly":${arr(weekly)}}\n`, "gym-foes.json": `${arr(gym)}\n`,
};
for (const [f, s] of Object.entries(out)) { JSON.parse(s); fs.writeFileSync(path.join(OUT, f), s); console.log(`${f.padEnd(24)} ${(s.length / 1024).toFixed(0)} KB`); }
console.log(`拍組 ${pairIds.length} · 招式 ${Object.keys(moves).length} · 激鬥 ${strong.length} 期 · 每週 ${weekly.length} 關 · 道館戰 ${gym.length} 回`);
