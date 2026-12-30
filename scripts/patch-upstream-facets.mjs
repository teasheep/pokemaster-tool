// 上游 (pomasters/SyncPairsTracker) 的篩選面向 → 我們的 catalog。
//
// 抄的是**資料**不是畫面: 弱點、主題、標籤、招式屬性四樣, 我方原本沒有 (或不可靠)。
//   - weakType  : 我方 forms[].weak 只有 TYPE_0NN 且不是每筆都有 → 直接用上游的
//   - themes    : 角色/造型/身分 (冠軍、道館館主、眼鏡、美極套裝…)
//   - tags      : 戰鬥機制與寶可夢分類 (天候、場地、屬性抵抗、傳說、御三家…)
//   - moveTypes : 我方那份**其實只是拍組自己的屬性** (658 筆全是單一值 = type),
//                 上游的 MoveType* 標籤才是真的招式屬性 → 覆寫
//
// join 走 official-card-map.json 的 entries (已經是 654/654 零歧義的對照),
// 用 files 裡的檔名回頭找上游那一筆 —— 不要再寫第二套名稱比對。
//
// 冪等: 重跑結果一樣。上游出現沒見過的 themes/tags 時**印出來**,
// 由 tests/pair-facets.test.ts 擋住「沒有繁中名就上線」(使用者會看到英文)。
//
// 用法: node scripts/patch-upstream-facets.mjs

import fs from "node:fs";
import { upstreamDate } from "./lib-upstream.mjs";

const CATALOG = "src/data/pomatools-pairs.json";
const UPSTREAM = "src/data/pomasters/syncpairs.json";
const MAP = "src/data/official-card-map.json";

/** 上游的標籤裡混了「取得管道」與追蹤器自己的統計旗標 —— 那些我們已經有或不需要 */
const DROP_TAGS = new Set([
  // 與 series / acquisitions 重複 (同一件事兩個篩選器 = 使用者不知道該點哪個)
  "Limited", "Anniversary", "Summer", "Holiday", "New Year", "Fall", "Palentine",
  "Main Story: PML Arc", "Ticket Scout (after Victory Road)",
  "Log-in from February 14 to March 16, 2020 and from August 28, 2020 indefinitely",
  // 追蹤器自己的統計 (這位訓練家有幾組拍組之類), 不是拍組的性質
  "Multiple Units", "Multiple Pokemon", "Multiple Pairs", "First Unit",
  // 點播機的樂曲鑰匙 —— 那是音樂收藏, 與道館戰無關 (2026-09-10 使用者:「這個系統用不到」)
  "Song Key",
  // 空值
  "MoveType",
]);

/** 能力升降 ("Stat Boost: SpAtk: All Allies" 這種, v2.76.0 起四十幾種): 站上沒有這個篩選, 先不收。要做篩選時拿掉這一條 + 補譯名 */
const isStatTag = (t) => /^Stat (Boost|Drop): /.test(t);

/** 上游把幾個「章節/活動」放在 tags, 但那比較像主題 → 併進 themes */
const TAG_AS_THEME = new Set([
  "Villain Arc", "Neo Champion", "Legendary Adventures", "Academy Sync Pair",
  "Hisui", "Lumiose City",
]);

/** themes 裡與既有面向重複的 (屬性 / 地區) —— 那兩個面向已經有 chips 了 */
const TYPE_THEMES = new Set([
  "Normal", "Fire", "Water", "Electric", "Grass", "Ice", "Fighting", "Poison",
  "Ground", "Flying", "Psychic", "Bug", "Rock", "Ghost", "Dragon", "Dark", "Steel", "Fairy",
]);

/**
 * 上游的取得方式 → 我方 [series, acquisitions]。只給 pomatools 沒收的拍組用 (它沒寫 acquisitions):
 * 4c 對那些只能用上架天數猜 (90 天內 = upcoming, 之後 = general), 結果小光（冠軍）這種 EX 大師拍組會變成「一般」。
 * 對照是拿 pomatools 有收的六百多對比出來的 (2026-12-30)。
 */
const ACQ_SERIES = {
  "Poké Fair Scout": ["fair", ["fair", "limited"]],
  "EX Fair Scout": ["fair", ["fair", "limited"]],
  "Master Fair Scout": ["master", ["limited"]],
  "EX Master Fair Scout": ["exmaster", ["limited"]],
  "Arc Suit Fair Scout": ["arc", ["limited"]],
  "Mix Scout": ["limited", ["limited"]],
  "Variety Scout": ["limited", ["limited"]],
  "Seasonal Scout": ["seasonal", ["seasonal", "limited"]],
  "Special Costume Scout": ["seasonal", ["seasonal", "limited"]],
  "Spotlight Scout / General Pool": ["general", []],
  "Gym Scout": ["general", []],
  "Battle Points Exchange": ["bp", ["bp"]],
  "Trainer Lodge Exchange": ["lodge", ["lodge"]],
  "Training Ticket Exchange": ["ticket", ["ticket"]],
  "Event Reward": ["event", ["event"]],
  "Main Story: PML Arc": ["story", ["story"]],
  "Legendary Adventures": ["legendary", ["legendary"]],
};
/** 上游的徽章 → 我方 pairKind。徽章蓋過取得方式 (掛大師徽章的 BP 兌換拍組 series = master, 跟 4c 同一條) */
const ICON_KIND = { Master: "master", MasterEX: "exmaster", Arc: "arc" };

const catalog = JSON.parse(fs.readFileSync(CATALOG, "utf8"));
const upstream = JSON.parse(fs.readFileSync(UPSTREAM, "utf8")).SYNCPAIRS;
const map = JSON.parse(fs.readFileSync(MAP, "utf8"));

const REGION_THEMES = new Set(upstream.map((r) => r.syncPairRegion).filter(Boolean));

// 上游檔名 → 上游那一筆
const byFile = new Map();
for (const r of upstream) for (const f of r.images ?? []) byFile.set(f, r);

const recById = new Map(catalog.records.map((r) => [r.pairId, r]));
const seenThemes = new Set();
const seenTags = new Set();
let patched = 0;
let missed = 0;
/** 這一趟從上游補上架日的拍組 */
const datedFromUpstream = [];
/** 這一趟系列取自上游的拍組 / 對照表沒有的取得方式 */
const seriesFromUpstream = [];
const unknownAcq = new Set();

for (const e of Object.values(map.entries)) {
  const file = Object.values(e.files ?? {})[0];
  const up = file ? byFile.get(file) : null;
  const rec = recById.get(e.pairId);
  if (!up || !rec) {
    missed += 1;
    continue;
  }

  const themes = [];
  const tags = [];
  const moveTypes = [];
  for (const t of up.themes ?? []) {
    if (TYPE_THEMES.has(t) || REGION_THEMES.has(t)) continue;
    const v = t === "Villain." ? "Villain" : t; // 上游有一筆多打了句點
    if (!themes.includes(v)) themes.push(v);
  }
  for (const t of up.tags ?? []) {
    if (DROP_TAGS.has(t) || isStatTag(t)) continue;
    if (TAG_AS_THEME.has(t)) {
      if (!themes.includes(t)) themes.push(t);
      continue;
    }
    if (t.startsWith("MoveType") && t !== "MoveTypeStellar") {
      const mt = t.slice("MoveType".length).toLowerCase();
      if (mt && !moveTypes.includes(mt)) moveTypes.push(mt);
      continue;
    }
    if (!tags.includes(t)) tags.push(t);
  }
  themes.forEach((t) => seenThemes.add(t));
  tags.forEach((t) => seenTags.add(t));

  // 上架日: 我方所有來源 (pomatools / wiki / 登記簿) 都沒有時, 用上游的, 並記 releaseDateUncertain
  // (2026-09-28 使用者:「以我們找資料的那些站為準」)。旗標只是來源紀錄, 畫面不標 ——
  // 2026-10-30 使用者:「有上架日期就不標未確定了 時間到正常用就可以了」(不進 CLIENT_PAIR_FIELDS)。
  // 上游對**還沒上市**的拍組寫的日期與官方公告曾差 1-4 天 (實測 v2.73.0 那一波), 查日期來源時看這欄;
  // 之後 pomatools / wiki 跟上、4c 寫進確定的日期時, 這裡就不會再碰它, 旗標自然消失
  // (stage 1 每次都從 brybry 重建 record, 不會殘留舊旗標)。
  // 上游 2026-11-26 起是 unix 秒數, 一律過 upstreamDate (lib-upstream.mjs)
  const upDate = upstreamDate(up.releaseDate);
  if (!rec.releaseDate && upDate) {
    rec.releaseDate = upDate;
    rec.releaseDateUncertain = true;
    datedFromUpstream.push(`${rec.pairId} ${rec.trainerNameZh ?? rec.trainerName} & ${rec.pokemonNameZh ?? rec.pokemonName} → ${upDate}`);
  }

  if (rec.acquisitions === undefined) {
    const hit = ACQ_SERIES[up.syncPairAcquisition];
    if (!hit) unknownAcq.add(up.syncPairAcquisition);
    else {
      const kind = ICON_KIND[up.syncPairIcon];
      rec.series = kind ?? hit[0];
      rec.acquisitions = [...hit[1]];
      if (kind) rec.pairKind = kind;
      seriesFromUpstream.push(`${rec.trainerNameZh ?? rec.trainerName} & ${rec.pokemonNameZh ?? rec.pokemonName} → ${rec.series}`);
    }
  }

  rec.weakType = String(up.pokemonWeak ?? "").toLowerCase() || null;
  rec.themes = themes.sort();
  rec.tags = tags.sort();
  // 上游一個 MoveType 標籤都沒有時保留舊值 (至少還有拍組自己的屬性)
  if (moveTypes.length > 0) rec.moveTypes = moveTypes.sort();
  patched += 1;
}

fs.writeFileSync(CATALOG, JSON.stringify(catalog, null, 2) + "\n");
console.log(`已寫入 ${patched} 筆 (對不到上游: ${missed})`);
if (datedFromUpstream.length) {
  console.log(`上架日取自上游 (我方來源還沒有) ${datedFromUpstream.length} 筆:`);
  for (const s of datedFromUpstream) console.log(`  ${s}`);
}
if (seriesFromUpstream.length) console.log(`系列取自上游 (pomatools 沒收) ${seriesFromUpstream.length} 筆: ${seriesFromUpstream.join(", ")}`);
if (unknownAcq.size) {
  console.error(`✗ 上游有沒見過的取得方式, 先補 ACQ_SERIES: ${[...unknownAcq].join(", ")}`);
  process.exitCode = 1;
}
console.log(`themes ${seenThemes.size} 種 / tags ${seenTags.size} 種`);
console.log("themes:", [...seenThemes].sort().join(" | "));
console.log("tags:", [...seenTags].sort().join(" | "));
