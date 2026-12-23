// 遊戲資料更新, 一條龍: 抓原始檔 → 產生網站用的資料 → 引擎跟著更新並回歸 → 兩邊逐欄比對
//
//   npm run data:refresh                 全部 (約 2 分鐘)
//   npm run data:refresh -- --accept     上游欄位改過名, 程式也改好了
//   npm run data:build                   不抓, 用手上的原始檔重產
//
// 原始檔只有一份: .game-source/ (不進 git; 引擎的 data/raw/{brybry,pomatools} 是指過來的 junction)。
// 產出 (進 git, 不要手改): src/data/game/*.json · gvg-stage-rules.json · pair-potentials.json · skill-gear.json
// 圖鑑 (拍組卡面 / 篩選 / 上架日) 是另一條: npm run data:update:fast。有新拍組時先跑那條 —— 拍組名稱以圖鑑為準。
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { BRY_DIR, POMA_DIR, ROOT } from "./lib-game-source.mjs";

const args = process.argv.slice(2);
const ENGINE = path.resolve(ROOT, process.env.ENGINE_ROOT ?? "../poma-sim");
const stop = (msg) => { console.error(`\n✗ ${msg}`); process.exit(1); };
const node = (file, more = [], cwd = ROOT) => new Promise((done) => {
  let out = "";
  const p = spawn(process.execPath, [file, ...more], { cwd });
  for (const s of [p.stdout, p.stderr]) s.on("data", (d) => { out += d; });
  p.on("close", (code) => { console.log(`\n── ${path.basename(file)} ──\n${out.trim()}`); done(code === 0); });
});

if (!args.includes("--no-fetch")) {
  if (!(await node("scripts/fetch-game-source.mjs", args.filter((a) => a === "--accept" || a === "--all")))) stop("沒有更新, 原本的資料都沒動");
}
if (!(await node("scripts/build-game-data.mjs"))) stop("產生失敗");
if (!(await Promise.all(["scripts/build-gvg-rules.mjs", "scripts/build-potentials.mjs", "scripts/build-skill-gear.mjs"].map((f) => node(f)))).every(Boolean)) stop("產生失敗");

if (!(await node("scripts/fetch-foe-images.mjs"))) stop("對手的圖不齊, 畫面會是空的");

// 引擎不在這個 repo: 旁邊有的電腦才跑
const engine = fs.existsSync(path.join(ENGINE, "scripts/refresh.mjs"));
if (engine) {
  for (const [dir, to] of [["brybry", BRY_DIR], ["pomatools", POMA_DIR]])
    if (fs.realpathSync(path.join(ENGINE, "data/raw", dir)) !== fs.realpathSync(to)) stop(`引擎的 data/raw/${dir} 不是這一份原始檔 (要是指到 ${to} 的 junction)`);
}
const tests = ["game-data", "axis-mcp", "axis-gear", "battle-templates", "potentials"].map((t) => `tests/${t}`);
// 引擎先重產自己的關卡檔, 再兩邊的檢查一起跑
if (engine && !(await node("scripts/refresh.mjs", ["--derive"], ENGINE))) stop("引擎的關卡檔重產失敗");
const ok = await Promise.all([!engine || node("scripts/refresh.mjs", ["--check"], ENGINE), node("node_modules/vitest/vitest.mjs", ["run", ...tests])]);
if (!engine) console.log("\n旁邊沒有引擎, 略過引擎回歸與逐欄比對");

const diff = spawnSync("git", ["diff", "--stat", "HEAD", "--", "src/data"], { cwd: ROOT, encoding: "utf8" }).stdout.trim();
console.log(`\n── 變了什麼 ──\n${diff || "跟上次一樣"}`);
if (!ok.every(Boolean)) stop("檢查沒過, 上面有是哪一條; 先不要 commit / 部署");
console.log("\n✓ 完成。commit 兩個 repo; 資料有變就先部署引擎, 再部署網站");
