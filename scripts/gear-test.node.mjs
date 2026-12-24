// 「裝備套裝」(0098) 與「裝備」(0099) 的端對端證明: 真的頁面填 → 真的資料庫 → 同館看得到、別人改不動、館外看不到。
//
// 為什麼要有這支: 預覽頁 (/pairs/gear-preview) 是假資料, 證明不了「有存進去」與「誰看得到」;
// 而「看不到」在畫面上跟「沒有資料」長得一樣, 所以權限那一半直接拿測試帳號的 JWT 打 PostgREST。
// 會建 5 個隔離的測試帳號與 2 個測試道館, 跑完 (含失敗) 一定刪掉。前置: dev server (3030)。
// 用法: npm run qa:gear
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";
import { createTestGym, dropTestGymCode } from "./qa-lib-gym.mjs";

const BASE = "http://localhost:3030";
const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]));
const SB = env.NEXT_PUBLIC_SUPABASE_URL;
const NAME = `sb-${new URL(SB).hostname.split(".")[0]}-auth-token`;
const admin = createClient(SB, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const newAnon = () => createClient(SB, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const must = ({ data, error }, what) => { if (error) throw new Error(`${what}: ${error.message}`); return data; };

let n = 0, ok = 0;
const check = (cond, name, detail = "") => { n++; if (cond) ok++; console.log(`${cond ? "✓" : "✗"} ${name}${detail !== "" ? "  — " + detail : ""}`); };
const uids = [], gyms = [], codes = [];
let browser = null;

async function mkUser(key, display) {
  const email = `qa-gear-${key}@example.invalid`;
  const user = must(await admin.auth.admin.createUser({ email, email_confirm: true, password: crypto.randomUUID() }), "建帳號 " + key).user;
  uids.push(user.id);
  must(await admin.from("profiles").update({ display_name: display, onboarded_at: new Date().toISOString() }).eq("id", user.id), "個人資料");
  const link = must(await admin.auth.admin.generateLink({ type: "magiclink", email }), "登入連結");
  const { session } = must(await newAnon().auth.verifyOtp({ type: "email", token_hash: link.properties.hashed_token }), "登入");
  const cli = createClient(SB, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${session.access_token}` } } });
  return { id: user.id, cli, session };
}
const pageOf = async (u, w, h) => {
  const raw = "base64-" + Buffer.from(JSON.stringify(u.session), "utf8").toString("base64url");
  const parts = raw.length <= 3180 ? [[NAME, raw]] : raw.match(/.{1,3180}/g).map((c, i) => [`${NAME}.${i}`, c]);
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  await ctx.addCookies(parts.map(([name, value]) => ({ name, value, domain: "localhost", path: "/" })));
  // 使用教學會擋寫入: 標成看過
  await ctx.addInitScript((id) => localStorage.setItem(`pm-gym:tour-seen:v1:${id}`, "1"), u.id);
  const p = await ctx.newPage(); p.errs = [];
  p.on("pageerror", (e) => p.errs.push(e.message.split("\n")[0]));
  p.on("response", (r) => { if (/user_gear|gym_pair_gear/.test(r.url()) && r.status() >= 400) p.errs.push(`${r.status()} ${r.url().split("?")[0].split("/").pop()}`); });
  return p;
};

try {
  const old = must(await admin.auth.admin.listUsers({ perPage: 1000 }), "列帳號").users.filter((u) => /^qa-gear-\w+@example\.invalid$/.test(u.email ?? ""));
  for (const u of old) await admin.auth.admin.deleteUser(u.id);
  const [me, mate, advisor, pending, stranger] = await Promise.all([["me", "裝備甲"], ["mate", "裝備乙"], ["advisor", "裝備丙"], ["pending", "裝備丁"], ["stranger", "裝備戊"]].map((x) => mkUser(...x)));
  const g1 = await createTestGym(admin, me.cli, "QA 裝備道館"); gyms.push(g1.gymId); codes.push(g1.code);
  const g2 = await createTestGym(admin, stranger.cli, "QA 裝備別館"); gyms.push(g2.gymId); codes.push(g2.code);
  const inv = must(await admin.from("gym_invites").select("code, advisor_code").eq("gym_id", g1.gymId).single(), "邀請碼");
  await Promise.all([mate.cli.rpc("join_gym", { p_code: inv.code }), advisor.cli.rpc("join_gym", { p_code: inv.advisor_code }), pending.cli.rpc("join_gym", { p_code: inv.code })]);
  must(await admin.from("gym_members").update({ status: "active" }).eq("gym_id", g1.gymId).in("user_id", [mate.id, advisor.id]), "放行");
  const mine = must(await admin.from("gym_members").select("id").eq("gym_id", g1.gymId).eq("user_id", me.id).single(), "名冊").id;

  const recs = JSON.parse(fs.readFileSync("src/data/pomatools-pairs.json", "utf8")).records
    .filter((r) => r.type === "fire" && r.releaseDate && r.releaseDate < "2026-01-01" && r.basePotential === 5).slice(0, 4);
  must(await me.cli.from("user_collection").upsert(recs.map((r) => ({ user_id: me.id, pair_id: r.pairId, owned: true, potential: 5 })), { onConflict: "user_id,pair_id" }), "收藏");

  // ── 1. 本人在「我的資源」填 (桌機) ──
  browser = await chromium.launch({ channel: "chrome", headless: !process.argv.includes("--headed") });
  const p = await pageOf(me, 1440, 900);
  await p.goto(`${BASE}/resources?tab=gear`); await p.locator("[data-axis=gear-values] input").first().waitFor({ timeout: 30000 });
  check((await p.getByRole("heading", { level: 1 }).first().innerText()).includes("我的資源"), "「我的資源」打得開, 裝備那一頁在");
  const nums = p.locator("[data-axis=gear-values] input"), picks = p.locator("[data-gear-pick]");
  await picks.first().waitFor(); check((await picks.count()) === 4, "選拍組列的是自己有的", await picks.count());
  for (const [i, v] of [[0, "100"], [1, "20"], [2, "9"], [3, "36"]]) { await nums.nth(i).fill(v); await nums.nth(i).blur(); }
  await p.getByLabel("名稱", { exact: true }).fill("測試主力");
  await p.locator(`[data-gear-pick="${recs[0].pairId}"]`).click(); await p.locator(`[data-gear-pick="${recs[2].pairId}"]`).click();
  await p.waitForTimeout(2500);
  const set = must(await admin.from("user_gear_sets").select("*").eq("user_id", me.id), "讀裝備")[0];
  const on = async () => must(await admin.from("user_gear_pairs").select("pair_id").eq("user_id", me.id), "讀套用").map((r) => r.pair_id).sort().join();
  check(set?.name === "測試主力" && set.atk === 100 && set.spa === 20 && set.move_pct === 9 && set.sync_pct === 36, "四個數字與名稱存進資料庫", JSON.stringify({ atk: set?.atk, spa: set?.spa, move: set?.move_pct, sync: set?.sync_pct }));
  check((await on()) === [recs[0].pairId, recs[2].pairId].sort().join(), "套用的兩對存進資料庫");
  await p.reload(); await picks.first().waitFor({ timeout: 30000 }); await p.waitForTimeout(800);
  check((await nums.evaluateAll((x) => x.map((e) => e.value).join())) === "100,20,9,36", "重新整理還在");
  check((await picks.evaluateAll((x) => x.map((e) => e.getAttribute("aria-pressed")).join())) === "true,true,false,false", "選到的排最前面");

  // ── 2. 誰看得到 / 改得動 (直接打資料庫) ──
  const see = (u) => u.cli.rpc("gym_pair_gear", { p_gym: g1.gymId }, { get: true });
  const mateSees = (await see(mate)).data ?? [];
  check(mateSees.length === 2 && mateSees.every((r) => r.member_id === mine && r.atk === 100 && r.sync_pct === 36), "同館成員看得到", mateSees.length + " 列");
  check(((await see(advisor)).data ?? []).length === 2, "顧問看得到");
  const pend = await see(pending), str = await see(stranger);
  check(!pend.error && pend.data.length === 0, "待確認的人看不到"); check(!str.error && str.data.length === 0, "別館的人看不到");
  check(!!(await newAnon().rpc("gym_pair_gear", { p_gym: g1.gymId }, { get: true })).error, "訪客叫不了"); check(!!(await newAnon().from("user_gear_sets").select("id")).error, "訪客讀不了表");
  await mate.cli.from("user_gear_sets").update({ atk: 5 }).eq("id", set.id); await mate.cli.from("user_gear_sets").delete().eq("id", set.id);
  check(must(await admin.from("user_gear_sets").select("atk").eq("id", set.id).single(), "再讀").atk === 100, "同館的人改不動也刪不掉");
  const own = randomSet(); must(await advisor.cli.from("user_gear_sets").insert({ id: own, atk: 50 }), "顧問加一套"); must(await advisor.cli.from("user_gear_pairs").insert({ pair_id: recs[1].pairId, set_id: own }), "顧問套上");
  check(((await see(mate)).data ?? []).length === 2, "顧問自己的裝備不出現在道館");

  // ── 3. 同館成員在比較表看得到 ──
  must(await admin.from("member_pairs").upsert(recs.map((r) => ({ gym_id: g1.gymId, member_id: mine, pair_label: `${r.trainerNameZh}&${r.pokemonNameZh}`, pair_id: r.pairId, grade: 5 })), { onConflict: "member_id,pair_label" }), "鏡像");
  const q = await pageOf(mate, 1440, 900);
  await q.goto(`${BASE}/gyms/${g1.gymId}/members?member=__compare__&cmp=all&types=fire&scope=all&gear=1`);
  const seen = await q.locator("[data-compare-layout=gear] tbody td").filter({ hasText: "100" }).first().waitFor({ timeout: 25000 }).then(() => q.locator("[data-compare-layout=gear] tbody td").evaluateAll((x) => x.map((e) => [...e.querySelectorAll("[data-gear-value]")].map((v) => v.textContent).join("")).filter(Boolean)), () => []);
  check(seen.length === 2 && seen.every((t) => t.replace(/\s/g, "") === "100209%36%"), "比較表的「裝備」看得到同館的人, 傷害帶 %", JSON.stringify(seen.map((t) => t.replace(/\s/g, " "))));

  // ── 4. 刪掉整套 ──
  await p.getByRole("button", { name: "刪除", exact: true }).first().click(); await p.getByRole("button", { name: "確定刪除", exact: true }).first().click(); await p.waitForTimeout(2500);
  check(must(await admin.from("user_gear_sets").select("id").eq("user_id", me.id), "刪完").length === 0 && (await on()) === "", "刪除整套, 套用的一起刪");
  // 裝備 (0099): 一筆一件, 只有本人看得到
  await p.goto(`${BASE}/resources?tab=pieces`); const form = p.locator("[data-item-form]"); await form.waitFor();
  await form.locator("[data-form-slot=Pin]").click(); const hp = form.getByLabel("胸針 HP", { exact: true }); await hp.fill("63"); await hp.blur();
  await form.locator("[data-tag=岩石]").click(); await p.waitForTimeout(1500);
  const items = async () => must(await admin.from("user_gear_items").select("*").eq("user_id", me.id), "裝備"); const it = (await items())[0];
  check(it?.slot === "Pin" && it.hp === 65 && it.tags.length === 1, "登記一件裝備, 存進資料庫", JSON.stringify([it?.slot, it?.hp, it?.tags]));
  await p.reload(); await p.locator("[data-gear-item]").first().waitFor(); check((await p.locator("[data-gear-item]").count()) === 1, "裝備重新整理還在");
  check(((await mate.cli.from("user_gear_items").select("id")).data ?? []).length === 0, "同館的人看不到裝備");
  await mate.cli.from("user_gear_items").update({ hp: 5 }).eq("id", it.id); await mate.cli.from("user_gear_items").delete().eq("id", it.id); check((await items())[0]?.hp === 65, "同館的人改不動也刪不掉裝備");
  check(!!(await newAnon().from("user_gear_items").select("id")).error, "訪客讀不了裝備");
  check(p.errs.length + q.errs.length === 0, "沒有前端錯誤, 裝備的請求沒有失敗的", [...p.errs, ...q.errs].slice(0, 4).join(" | "));
} catch (e) {
  check(false, "中途停掉", String(e.message).slice(0, 300));
} finally {
  await browser?.close();
  for (const g of gyms) await admin.from("gyms").delete().eq("id", g);
  for (const c of codes) await dropTestGymCode(admin, c);
  for (const u of uids) await admin.auth.admin.deleteUser(u);
  const left = uids.length ? ((await admin.from("user_gear_sets").select("id", { count: "exact", head: true }).in("user_id", uids)).count ?? -1) : 0;
  check(left === 0, "測試帳號的裝備跟著帳號一起清掉");
  console.log(`\n${ok}/${n} 通過\n測試帳號與道館已刪除`);
  process.exitCode = ok === n ? 0 : 1;
}
function randomSet() { return crypto.randomUUID(); }
