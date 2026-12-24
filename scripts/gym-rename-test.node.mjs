// 道館改名端對端: 管理員用真的瀏覽器點館名旁的鉛筆改名 (Enter 存 / Esc 取消 / 空白不送),
// 手機寬度也點得到; 一般成員與顧問看不到鉛筆, 直接打 API 也改不動 (RLS 0 列)。
//
// 會建三個隔離的測試帳號與一個測試道館, 跑完 (含失敗) 一定刪掉 —— 不碰任何真實道館的名字。
// 用法: node scripts/gym-rename-test.node.mjs   (dev server 要在 3030 跑著)
//       QA_BASE=https://pokemaster-tool.com node scripts/gym-rename-test.node.mjs   (部署後驗收)
import fs from "node:fs";
import { chromium } from "playwright";
import { createClient } from "@supabase/supabase-js";
import { createTestGym, dropTestGymCode } from "./qa-lib-gym.mjs";
const BASE = process.env.QA_BASE ?? "http://localhost:3030";
const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/)
  .filter((l) => l && !l.startsWith("#") && l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const DOMAIN = new URL(BASE).hostname;
const SB = env.NEXT_PUBLIC_SUPABASE_URL, ref = new URL(SB).hostname.split(".")[0];
const admin = createClient(SB, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const newAnon = () => createClient(SB, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const ids = [];
let gymId = null, browser = null, createCode = null;
const results = [];
const check = (ok, name, detail = "") => { results.push(ok); console.log(`${ok ? "✓" : "✗"} ${name}${detail ? "  " + detail : ""}`); };

async function mkUser(email, display) {
  const { data: c, error } = await admin.auth.admin.createUser({ email, email_confirm: true, password: crypto.randomUUID() });
  if (error) throw new Error(email + ": " + error.message);
  ids.push(c.user.id);
  await admin.from("profiles").update({ display_name: display, onboarded_at: new Date().toISOString() }).eq("id", c.user.id);
  const { data: link } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  const { data: sess } = await newAnon().auth.verifyOtp({ type: "email", token_hash: link.properties.hashed_token });
  const cli = createClient(SB, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${sess.session.access_token}` } } });
  return { userId: c.user.id, session: sess.session, cli };
}

async function openAs(u, opts = {}) {
  const raw = "base64-" + Buffer.from(JSON.stringify(u.session), "utf8").toString("base64url");
  const NAME = `sb-${ref}-auth-token`;
  const parts = raw.length <= 3180 ? [[NAME, raw]] : raw.match(/.{1,3180}/g).map((x, i) => [`${NAME}.${i}`, x]);
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, ...opts });
  await ctx.addCookies(parts.map(([name, value]) => ({ name, value, domain: DOMAIN, path: "/" })));
  await ctx.addInitScript((k) => { try { localStorage.setItem(k, "1"); } catch {} }, `pm-gym:tour-seen:v1:${u.userId}`);
  const page = await ctx.newPage();
  page.errs = [];
  page.on("pageerror", (e) => page.errs.push("pageerror: " + String(e.message).split("\n")[0]));
  page.on("console", (m) => { if (m.type() === "error") page.errs.push("console: " + m.text().slice(0, 200)); });
  await page.goto(`${BASE}/gyms/${gymId}/members`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  return page;
}

const dbName = async () => (await admin.from("gyms").select("name").eq("id", gymId).single()).data.name;
const shown = async (page) => (await page.locator("[data-tour='gym-switcher']:visible").first().innerText()).trim();
const PEN = "button[aria-label='變更道館名稱']";

try {
  const A = await mkUser("qa-rename-a@example.invalid", "改名甲");
  const B = await mkUser("qa-rename-b@example.invalid", "改名乙");
  const C = await mkUser("qa-rename-c@example.invalid", "改名丙");
  const made = await createTestGym(admin, A.cli, "改名測試館");
  gymId = made.gymId;
  createCode = made.code;
  const { data: inv } = await admin.from("gym_invites").select("code").eq("gym_id", gymId).single();
  for (const u of [B, C]) await u.cli.rpc("join_gym", { p_code: inv.code });
  await admin.from("gym_members").update({ status: "active" }).eq("gym_id", gymId).in("user_id", [B.userId, C.userId]);
  await admin.from("gym_members").update({ role: "advisor" }).eq("gym_id", gymId).eq("user_id", C.userId);

  browser = await chromium.launch({ channel: "chrome", headless: !process.argv.includes("--headed") });
  const out = process.env.QA_OUT;

  // 管理員 (桌機)
  const pa = await openAs(A);
  check(await pa.locator(PEN).count() === 1, "管理員看得到鉛筆");
  await pa.locator(PEN).click();
  const input = pa.getByRole("textbox", { name: "道館名稱" });
  check(await input.isVisible(), "點鉛筆 → 館名變成輸入框");
  await input.fill("改名測試館 新名字");
  await input.press("Enter");
  await pa.waitForTimeout(400);
  check((await shown(pa)).includes("改名測試館 新名字"), "Enter 之後切換器馬上換成新名字");
  await pa.waitForTimeout(2000);
  check(await dbName() === "改名測試館 新名字", "Enter → 存進資料庫", await dbName());
  if (out) await pa.screenshot({ path: `${out}/rename-desktop.png` });

  await pa.locator(PEN).click();
  await pa.getByRole("textbox", { name: "道館名稱" }).fill("不該存的名字");
  await pa.getByRole("textbox", { name: "道館名稱" }).press("Escape");
  await pa.waitForTimeout(1500);
  check(await dbName() === "改名測試館 新名字" && !(await shown(pa)).includes("不該存"), "Esc → 取消, 不存");

  await pa.locator(PEN).click();
  await pa.getByRole("textbox", { name: "道館名稱" }).fill("   ");
  await pa.getByRole("textbox", { name: "道館名稱" }).press("Enter");
  await pa.waitForTimeout(1500);
  check(await dbName() === "改名測試館 新名字", "空白 → 不送出");

  await pa.locator(PEN).click();
  const max = await pa.getByRole("textbox", { name: "道館名稱" }).getAttribute("maxlength");
  check(max === "50", "輸入框上限 50 字 (= 資料庫 check)", max ?? "");
  await pa.getByRole("textbox", { name: "道館名稱" }).fill("  改名測試館  ");
  await pa.getByRole("textbox", { name: "道館名稱" }).blur();
  await pa.waitForTimeout(2000);
  check(await dbName() === "改名測試館", "離開輸入框也存, 頭尾空白去掉", await dbName());

  await pa.reload({ waitUntil: "networkidle" });
  await pa.waitForTimeout(1000);
  check((await shown(pa)).includes("改名測試館"), "重新整理後是新名字");
  await pa.locator("[data-tour='gym-switcher']:visible").first().click();
  await pa.waitForTimeout(500);
  check(await pa.getByRole("menuitem", { name: /改名測試館/ }).count() === 1, "切換器下拉選單裡也是新名字");
  await pa.keyboard.press("Escape");
  check(pa.errs.length === 0, "管理員那頁沒有前端錯誤", pa.errs.join(" | "));

  // 管理員 (手機)
  const pm = await openAs(A, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const box = await pm.locator(`${PEN}:visible`).first().boundingBox();
  check(!!box && box.x + box.width <= 390 && box.width >= 44 && box.height >= 44, "手機: 鉛筆在畫面內、觸控目標 ≥ 44px", JSON.stringify(box));
  await pm.locator(`${PEN}:visible`).first().tap();
  await pm.getByRole("textbox", { name: "道館名稱" }).fill("手機改的名字");
  await pm.getByRole("textbox", { name: "道館名稱" }).press("Enter");
  await pm.waitForTimeout(2000);
  check(await dbName() === "手機改的名字", "手機點得到、存得進去", await dbName());
  if (out) await pm.screenshot({ path: `${out}/rename-mobile.png` });
  check(pm.errs.length === 0, "手機那頁沒有前端錯誤", pm.errs.join(" | "));

  // 一般成員 / 顧問
  for (const [u, who] of [[B, "一般成員"], [C, "顧問"]]) {
    const p = await openAs(u);
    check((await shown(p)).includes("手機改的名字"), `${who}看得到新名字`);
    check(await p.locator(PEN).count() === 0, `${who}看不到鉛筆`);
    const { data, error } = await u.cli.from("gyms").update({ name: `${who}偷改` }).eq("id", gymId).select("id");
    check(!error && (data ?? []).length === 0 && (await dbName()) === "手機改的名字", `${who}直接打 API 也改不動 (RLS 0 列)`, error?.message ?? "");
    check(p.errs.length === 0, `${who}那頁沒有前端錯誤`, p.errs.join(" | "));
  }

  console.log(`\n${results.filter(Boolean).length}/${results.length} 通過`);
  if (results.some((ok) => !ok)) process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (gymId) await admin.from("gyms").delete().eq("id", gymId);
  await dropTestGymCode(admin, createCode);
  for (const id of ids) await admin.auth.admin.deleteUser(id);
  console.log("已清除測試道館與帳號");
}
