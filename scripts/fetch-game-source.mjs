// 下載遊戲原始資料 → .game-source/ (唯一會上網抓 pomatools / brybry 資料的腳本)
//
//   node scripts/fetch-game-source.mjs            (npm run data:fetch)
//   node scripts/fetch-game-source.mjs --accept   欄位改名 / 列數大減 看過了, 照樣換上
//   node scripts/fetch-game-source.mjs --all      brybry 其他用不到的結構檔與全部語系也更新 (兩千多個檔)
//
// 先全部抓到旁邊、每個檔都驗過是 JSON, 沒有任何一個失敗才換上去; 換掉的舊檔留在 .game-source/_prev/<時間>/ (留最近 5 次)。
// 欄位不見 (上游常把 u32 改成有意義的名字) 或列數大減 = 停下來不換: 讀那一欄的程式會靜靜拿到空值, 先改程式再 --accept。
// 上游拿掉的東西 (打完的活動、舊文字) 照舊留著 —— 那些之後抓不回來。
import fs from "node:fs";
import path from "node:path";
import { BRY_DIR, BRY_FILES, rowsOf, SOURCE } from "./lib-game-source.mjs";

const POMA = "https://www.pomatools.site", BRY = "https://pokemon.brybry.ch/masters/data";
const all = process.argv.includes("--all");
const NEXT = path.join(SOURCE, "_next");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failed = [];

async function get(url, { text = false, tries = 4, missingOk = false } = {}) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (r.status === 404 && missingOk) return null;
      const t = await r.text();
      // pomatools 是 SPA, 不存在的路徑回 200 的首頁 —— 看內容不看狀態碼
      const html = !text && t.trimStart().startsWith("<");
      if (html && missingOk) return null;
      if (!r.ok || html) throw new Error(r.ok ? "不是 JSON" : `HTTP ${r.status}`);
      return text ? t : JSON.parse(t);
    } catch (e) {
      if (i >= tries) throw new Error(`${url}: ${e.message}`);
      await sleep(1000 * i);
    }
  }
}
const cur = (rel) => { try { return JSON.parse(fs.readFileSync(path.join(SOURCE, rel), "utf8")); } catch { return null; } };
const put = (rel, data) => { const f = path.join(NEXT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(data)); };
/** 一次 n 支 */
async function pool(jobs, n, name) {
  const total = jobs.length; let done = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    for (let j = jobs.shift(); j; j = jobs.shift()) {
      try { await j(); } catch (e) { failed.push(e.message); }
      if (++done % 200 === 0) console.log(`  ${name} ${done} / ${total}`);
    }
  }));
  console.log(`${name}: ${total}`);
}

async function pomatools() {
  const p = (rel, data) => put(`pomatools/${rel}.json`, data);
  const core = {};
  for (const [rel, url] of [["core/move_database", "data/core/move_database"], ["core/passive_database", "data/core/passive_database"], ["core/generated_passive_models", "data/generated_passive_models"], ["core/sync_meta_list", "data/sync_meta_list"], ["cookies", "data/potential/cookies"]]) p(rel, (core[rel] = await get(`${POMA}/${url}.json`)));
  // 語系檔拆成模組; 新模組裡已經沒有的舊文字 (banner_text_* …) 從手上這一份留著
  for (const lang of ["zh", "en", "ja"]) {
    const parts = await Promise.all(["base", "moves", "passives", "tiles", "events"].map((m) => get(`${POMA}/locales/modules/${lang}/${m}.json`)));
    p(`locales/${lang}`, Object.assign({}, cur(`pomatools/locales/${lang}.json`), ...parts));
    if (lang !== "ja") p(`locales/common_${lang}`, await get(`${POMA}/locales/modules/${lang}/common.json`));
  }
  const pairIds = Object.values(core["core/sync_meta_list"]).map((x) => x.meta?.id).filter(Boolean);
  if (pairIds.length < 600) throw new Error(`拍組清單只有 ${pairIds.length} 對, pomatools 改版了?`);
  const jobs = pairIds.map((id) => async () => p(`pairs/${id}`, await get(`${POMA}/data/pairs/${id}.json`)));

  // 激鬥訓練包在網頁的 JS chunk 裡; 道館戰有哪幾回也寫在那一頁的 chunk
  const main = (await get(`${POMA}/`, { text: true })).match(/src="(\/assets\/index-[^"]+\.js)"/)[1];
  const js = await get(POMA + main, { text: true });
  const view = async (prefix) => {
    const m = js.match(new RegExp(`assets/${prefix}[A-Za-z0-9_.-]*\\.js`));
    if (!m) throw new Error(`pomatools 改版了? 找不到 ${prefix}`);
    return get(`${POMA}/${m[0]}`, { text: true });
  };
  for (const [, id, file] of (await view("DcView-")).matchAll(/"\/public\/data\/dc\/(\d+)\.json":\(\)=>[a-z]\(\(\)=>import\("\.\/([^"]+)"\)/g))
    jobs.push(async () => p(`dc/${id}`, { dc: parseChunk(await get(`${POMA}/assets/${file}`, { text: true }), file) }));
  for (const id of new Set([...(await view("GvgView-")).matchAll(/\/data\/gvg\/(\d+)\.json/g)].map((m) => m[1]))) jobs.push(async () => p(`gvg/${id}`, await get(`${POMA}/data/gvg/${id}.json`)));
  await pool(jobs, 6, "pomatools");
}
/** `const e={title:[…],npc1:{…}};export{e as default};` → 物件 (只解析字面值, 不執行抓回來的程式) */
function parseChunk(js, file) {
  const start = js.indexOf("{"), strings = [];
  const body = js.slice(start).replace(/`((?:[^`\\]|\\.)*)`|"((?:[^"\\]|\\.)*)"/g, (_, a, b) => `\u0001${strings.push(JSON.stringify((a ?? b).replace(/\\(["`\\])/g, "$1"))) - 1}\u0001`);
  let depth = 0, end = 0;
  for (; end < body.length; end++) { if (body[end] === "{") depth++; else if (body[end] === "}" && --depth === 0) break; }
  const json = body.slice(0, end + 1)
    .replace(/([{,])([A-Za-z_$][\w$]*|\d+):/g, '$1"$2":').replace(/!0/g, "true").replace(/!1/g, "false").replace(/([:[,-])\./g, "$10.").replace(/\u0001(\d+)\u0001/g, (_, i) => strings[+i]);
  try { return JSON.parse(json); } catch (e) { throw new Error(`${file}: 看不懂的格式 (pomatools 改版了?) ${e.message}`); }
}

async function brybry() {
  const have = fs.existsSync(BRY_DIR) && all ? fs.readdirSync(BRY_DIR, { recursive: true }).map((f) => String(f).replaceAll("\\", "/")).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)) : [];
  const must = new Set(BRY_FILES);
  await pool([...new Set([...BRY_FILES, ...have])].map((rel) => async () => {
    const j = await get(`${BRY}/${rel.includes("/") ? rel : `proto/${rel}`}.json`, { missingOk: !must.has(rel) });
    if (j) put(`brybry/${rel}.json`, j);
  }), 6, "brybry");
}

fs.rmSync(NEXT, { recursive: true, force: true });
await Promise.all([pomatools(), brybry()]);
if (failed.length) {
  console.error(`✗ ${failed.length} 個抓不到, 原本的資料沒有動:\n  ${failed.slice(0, 10).join("\n  ")}`);
  process.exit(1);
}

// ── 欄位不見 / 列數大減 ──
const warn = [], nextFiles = fs.readdirSync(NEXT, { recursive: true }).map((x) => String(x).replaceAll("\\", "/")).filter((x) => x.endsWith(".json"));
for (const f of nextFiles.filter((x) => /^brybry\/[^/]+$/.test(x))) {
  const old = cur(f), a = old && rowsOf(old), b = rowsOf(JSON.parse(fs.readFileSync(path.join(NEXT, f), "utf8")));
  if (!a?.length) continue;
  if (!b?.length) { warn.push(`${f}: 變成空的`); continue; }
  const keys = (rows) => new Set(rows.flatMap((r) => Object.keys(r))), kb = keys(b), ka = keys(a);
  const gone = [...ka].filter((k) => !kb.has(k));
  if (gone.length) warn.push(`${f}: 不見的欄位 ${gone.join(", ")} (新的欄位 ${[...kb].filter((k) => !ka.has(k)).join(", ") || "沒有"})`);
  if (b.length < a.length * 0.9) warn.push(`${f}: ${a.length} 列 → ${b.length} 列`);
}
if (warn.length) {
  console.log(`⚠ 上游的格式變了:\n  ${warn.join("\n  ")}`);
  if (!process.argv.includes("--accept")) {
    fs.rmSync(NEXT, { recursive: true, force: true });
    console.error("✗ 原本的資料沒有動。確認讀這幾欄的程式都改好之後: npm run data:fetch -- --accept");
    process.exit(2);
  }
}

// ── 換上去: 內容 (解析後) 不一樣的才換, 舊的留一份 ──
const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
const PREV = path.join(SOURCE, "_prev"), changed = [], added = [];
for (const f of nextFiles) {
  const old = cur(f), next = path.join(NEXT, f), to = path.join(SOURCE, f);
  if (old && JSON.stringify(old) === fs.readFileSync(next, "utf8")) continue;
  if (old) { const b = path.join(PREV, stamp, f); fs.mkdirSync(path.dirname(b), { recursive: true }); fs.copyFileSync(to, b); }
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.renameSync(next, to);
  (old ? changed : added).push(f);
}
fs.rmSync(NEXT, { recursive: true, force: true });
if (fs.existsSync(PREV)) for (const d of fs.readdirSync(PREV).sort().slice(0, -5)) fs.rmSync(path.join(PREV, d), { recursive: true, force: true });
const show = (name, list) => list.length && console.log(`${name} ${list.length}: ${list.slice(0, 40).join("  ")}${list.length > 40 ? " …" : ""}`);
show("新的", added); show("變了", changed);
if (!added.length && !changed.length) console.log("跟手上的一樣");
