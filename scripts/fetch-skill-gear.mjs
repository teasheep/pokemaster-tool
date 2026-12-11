// 技能裝備 (手環 / 頭巾 / 胸針) 的全部可能值 → src/data/skill-gear.json (排軸工具的裝備編輯器)
//
//   node scripts/fetch-skill-gear.mjs          (npm run data:gear)
//
// 2026-12-11 使用者:「裝備我要做詳細一點的版本 把效果詞條白質那些都做進去 篩選也是 然後UI也是去靠近遊戲」
//   遊戲的技能裝備一件 = 主題 (最多 3 個) + 能力值 (白值, 最多 3 項) + 詞條 (最多 3 個; 最高階的那一階遊戲寫紅字)
//   主題有一個跟穿的那一對相符, 能力值與詞條才生效 —— 判斷在引擎 (poma-sim gear.js resolveGear: tags ∩ 拍組的 themes);
//   這份資料只是給畫面: 列得出全部選項、標得出「這一對相不相符」
//
// 來源:
//   結構  brybry datamine  SkillDeckItemConditionTeamSkillTagLot (抽得到的主題) / TeamSkillTag (主題的種類)
//                          SkillDeckItemEffectLot (抽得到的詞條) / SkillDeckItemEffect (isBest = 紅字那一階)
//                          SkillDeckItemParamLot × SkillDeckItemLotParamCoefficient (能力值範圍, 101 = Lv.MAX 那一套)
//   名稱  www.pomatools.site /locales/modules/zh/{base,passives}.json (theme_tag_* / passive_name_* / passive_desc_*)
//   拍組的主題  www.pomatools.site /data/sync_meta_list.json 的 meta.themes (引擎吃的是同一份: pairs/<id>.json 的 themes[].tag)
import fs from "node:fs";
import path from "node:path";

const BRYBRY = "https://pokemon.brybry.ch/masters/data/proto";
const POMA = "https://www.pomatools.site";
const OUT = path.join(process.cwd(), "src/data/skill-gear.json");

async function getJson(url) {
  const res = await fetch(url);
  const text = await res.text();
  // pomatools 是 SPA, 不存在的路徑一律回 200 的首頁 —— 看內容不看狀態碼
  if (!res.ok || text.trimStart().startsWith("<")) throw new Error(`${url} 不是 JSON (HTTP ${res.status})`);
  return JSON.parse(text);
}
const rowsOf = (j) => (Array.isArray(j) ? j : Object.values(j).find(Array.isArray));

const [tagLot, tagDefs, effLot, effDefs, paramLot, coef, zh, meta] = await Promise.all([
  getJson(`${BRYBRY}/SkillDeckItemConditionTeamSkillTagLot.json`).then(rowsOf),
  getJson(`${BRYBRY}/TeamSkillTag.json`).then(rowsOf),
  getJson(`${BRYBRY}/SkillDeckItemEffectLot.json`).then(rowsOf),
  getJson(`${BRYBRY}/SkillDeckItemEffect.json`).then(rowsOf),
  getJson(`${BRYBRY}/SkillDeckItemParamLot.json`).then(rowsOf),
  getJson(`${BRYBRY}/SkillDeckItemLotParamCoefficient.json`).then(rowsOf),
  Promise.all(["base", "passives"].map((m) => getJson(`${POMA}/locales/modules/zh/${m}.json`))).then((parts) => Object.assign({}, ...parts)),
  getJson(`${POMA}/data/sync_meta_list.json`),
]);

// ── 主題: 只收技能裝備抽得到的 (屬性 18 / 地區 / 身分) ──
const KIND = { 1: "type", 2: "region", 3: "class" };
const pool = new Set(tagLot.map((x) => +x.teamSkillTagId));
const tags = tagDefs
  .filter((t) => pool.has(+t.teamSkillTagId))
  .map((t) => {
    const id = +t.teamSkillTagId;
    const name = zh[`theme_tag_${id}`];
    if (!name) throw new Error(`主題 ${id} 沒有繁中名`);
    const kind = KIND[t.u3];
    if (!kind) throw new Error(`主題 ${id} (${name}) 的種類 ${t.u3} 不認得`);
    return { id, name, kind, ...(kind === "type" ? { type: +t.teamSkillTagType } : {}), order: +t.u4 };
  })
  .sort((a, b) => ["type", "region", "class"].indexOf(a.kind) - ["type", "region", "class"].indexOf(b.kind) || a.order - b.order)
  .map(({ order: _order, ...t }) => t); // eslint-disable-line @typescript-eslint/no-unused-vars

// ── 能力值 (白值): 101 = Lv.MAX 的那一套 (引擎 gear.js skillGearStatRanges 同一份) ──
const mul = Object.fromEntries(coef.map((c) => [c.stat, c.coefficient]));
const stats = {};
for (const p of paramLot.filter((p) => +p.skillDeckItemNumLot === 101)) {
  (stats[p.equipmentType] ??= []).push({ stat: p.stat, min: p.minStat * mul[p.stat], max: p.maxStat * mul[p.stat], guaranteed: !!p.isPriority });
}
for (const s of ["Bracelet", "Bandana", "Pin"]) if (!stats[s]?.length) throw new Error(`${s} 沒有能力值範圍`);

// ── 詞條 ──
const best = new Map(effDefs.map((e) => [+e.passiveSkillId, !!e.isBest]));
/** 這個詞條作用在什麼 (招式 / 拍組招式 / 減傷) 與條件 (篩選用) —— 照說明文字分, 分不出來就丟錯 (上游加了新句型要先看過) */
function classify(desc) {
  const on = /減輕/.test(desc) ? "guard" : /拍組招式/.test(desc) ? "sync" : "move";
  const cond =
    /要害/.test(desc) ? "crit"
    : /對手陷入/.test(desc) ? "status"
    : /天氣為/.test(desc) ? "weather"
    : /場地為/.test(desc) ? "terrain"
    : /領域為/.test(desc) ? "zone"
    : /天氣、場地或領域/.test(desc) ? "field"
    : /危機|HP全滿|自己陷入/.test(desc) ? "self"
    : /屬性/.test(desc) ? "type"
    : /^(提高|減輕受到)(物理|特殊)/.test(desc) ? "category"
    : /^(提高招式|提高拍組招式|減輕受到(招式|拍組招式)攻擊)/.test(desc) ? "all"
    : null;
  if (!cond) throw new Error(`詞條說明分不出條件: ${desc}`);
  const pct = +(desc.match(/(\d+)%/)?.[1] ?? NaN);
  if (!Number.isFinite(pct)) throw new Error(`詞條說明讀不到 %: ${desc}`);
  return { on, cond, pct };
}
const skillIds = [...new Set(effLot.map((l) => +l.passiveSkillId))].sort((a, b) => a - b);
const skills = skillIds.map((id) => {
  const name = zh[`passive_name_${id}`], desc = zh[`passive_desc_${id}`];
  if (!name || !desc) throw new Error(`詞條 ${id} 沒有繁中名或說明`);
  return { id, name, desc, best: best.get(id) ?? false, ...classify(desc) };
});

// ── 拍組的主題 (只留技能裝備抽得到的那幾個; 其他的永遠對不上) ──
const pairs = {};
for (const row of Object.values(meta)) {
  const m = row.meta ?? row;
  const ts = (m.themes ?? []).map(Number).filter((t) => pool.has(t));
  if (m.id && ts.length) pairs[m.id] = ts;
}
if (Object.keys(pairs).length < 600) throw new Error(`拍組的主題只有 ${Object.keys(pairs).length} 筆, 上游格式可能改了`);

// ── 三件的圖 (遊戲素材, 神奇寶貝百科「道具列表（Masters）」的「開放技能」那一版 = 遊戲裡技能裝備清單上的樣子) ──
//   官方繁中: 技能手繩 / 技能領巾 / 技能胸針 (站上的部位名跟著用 手繩 / 領巾 / 胸針)
const WIKI = "https://media.52poke.com/wiki";
const ICONS = [
  ["Bracelet", `${WIKI}/1/1a/PM_%E6%8A%80%E8%83%BD%E6%89%8B%E7%B9%A9_%E9%96%8B%E6%94%BE%E6%8A%80%E8%83%BD_icon.png`],
  ["Bandana", `${WIKI}/7/72/PM_%E6%8A%80%E8%83%BD%E9%A0%98%E5%B7%BE_%E9%96%8B%E6%94%BE%E6%8A%80%E8%83%BD_icon.png`],
  ["Pin", `${WIKI}/b/b1/PM_%E6%8A%80%E8%83%BD%E8%83%B8%E9%87%9D_%E9%96%8B%E6%94%BE%E6%8A%80%E8%83%BD_icon.png`],
];
{
  const sharp = (await import("sharp")).default;
  const dir = path.join(process.cwd(), "public/reference/ui/gear");
  fs.mkdirSync(dir, { recursive: true });
  for (const [slot, url] of ICONS) {
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0", Referer: "https://wiki.52poke.com/" } });
    if (!res.ok || !String(res.headers.get("content-type")).startsWith("image/")) throw new Error(`${slot} 的圖抓不到 (HTTP ${res.status})`);
    // 最大顯示約 40px × DPR3 → 128px
    await sharp(Buffer.from(await res.arrayBuffer()))
      .trim()
      .resize(128, 128, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ quality: 92, alphaQuality: 100 })
      .toFile(path.join(dir, `skill_${slot.toLowerCase()}.webp`));
  }
}

fs.writeFileSync(OUT, JSON.stringify({ tags, stats, skills, pairs }) + "\n");
const count = (k) => Object.entries(skills.reduce((o, s) => ((o[s[k]] = (o[s[k]] ?? 0) + 1), o), {})).map(([a, b]) => `${a} ${b}`).join(" / ");
console.log(`主題 ${tags.length}: ${["type", "region", "class"].map((k) => `${k} ${tags.filter((t) => t.kind === k).length}`).join(" / ")}`);
console.log(`詞條 ${skills.length}: ${count("on")} · 條件 ${count("cond")} · 紅字 ${skills.filter((s) => s.best).length}`);
console.log(`拍組 ${Object.keys(pairs).length} · ${(fs.statSync(OUT).size / 1024).toFixed(1)} KB → ${path.relative(process.cwd(), OUT)}`);
