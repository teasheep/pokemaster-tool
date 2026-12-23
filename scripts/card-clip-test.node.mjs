// 拍組卡左下角的寶數六角有沒有被切到 (2026-12-23 使用者:「左下會被裁掉 可以不要再有類似的問題嗎?應該修了很多次了」)。
// 把有拍組卡的畫面用真的瀏覽器走一遍 (桌機 + 手機), 每一顆六角往外量: 任何一層會裁的祖先切到它就算失敗。
// **新的畫面有拍組卡 = 在 SCREENS 加一筆。**
//
// 會建一個隔離的測試帳號與測試道館, 跑完 (含失敗) 一定刪掉, 不碰真實成員的資料。
// 用法: npm run qa:cards   (dev server 要在 3030 跑著; QA_OUT=<資料夾> 會存截圖)
import fs from "node:fs";
import { chromium } from "playwright";
import { createClient } from "@supabase/supabase-js";
import { createTestGym, dropTestGymCode } from "./qa-lib-gym.mjs";

const BASE = process.env.QA_BASE ?? "http://localhost:3030";
const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/)
  .filter((l) => l && !l.startsWith("#") && l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const SB = env.NEXT_PUBLIC_SUPABASE_URL, ref = new URL(SB).hostname.split(".")[0];
const admin = createClient(SB, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const must = ({ data, error }, what) => { if (error) throw new Error(`${what}: ${error.message}`); return data; };
const results = [];
const check = (ok, name, detail = "") => { results.push(ok); console.log(`${ok ? "✓" : "✗"} ${name}${detail ? "  " + detail : ""}`); };

/** 在頁面裡量: 回 { n: 看得到的六角數, cut: [被誰切了多少] } */
function measure() {
  const cut = []; let n = 0;
  for (const im of document.querySelectorAll('image[href*="sync_icon"], image[href*="awakening_level"]')) {
    const r = im.getBoundingClientRect();
    if (r.width < 4 || !im.closest("svg").checkVisibility()) continue;
    n++;
    // 六角 / 旋風大約填滿那一格: 取左、下、左下斜邊三個點 (往內縮一點點, 不算透明的邊)
    const pts = [[r.left + r.width * 0.06, r.top + r.height * 0.5], [r.left + r.width * 0.5, r.bottom - r.height * 0.04], [r.left + r.width * 0.2, r.bottom - r.height * 0.15]];
    for (let el = im.parentElement; el && el !== document.body; el = el.parentElement) {
      const cs = getComputedStyle(el);
      const root = el.tagName === "svg";
      if (!root && !(el instanceof HTMLElement)) continue;
      const vx = cs.overflowX !== "visible", vy = cs.overflowY !== "visible";
      if (!vx && !vy) continue;
      const b = el.getBoundingClientRect();
      const scrX = /auto|scroll/.test(cs.overflowX), scrY = /auto|scroll/.test(cs.overflowY);
      // 會捲的框: 換成內容座標 (捲出去看不到是正常的, 捲到底還是看不到才算切掉)
      const L = b.left + (el.clientLeft || 0) - (scrX ? el.scrollLeft : 0);
      const T = b.top + (el.clientTop || 0) - (scrY ? el.scrollTop : 0);
      const B = scrY ? T + el.scrollHeight : b.bottom;
      const rad = !scrX && !scrY ? parseFloat(cs.borderBottomLeftRadius) || 0 : 0;
      for (const [x, y] of pts) {
        let over = Math.max(vx ? L - x : 0, vy ? y - B : 0);
        // 圓角也會裁 (卡片外框 rounded-xl 固定 12px, 卡越小切掉越多)
        const cx = b.left + rad, cy = b.bottom - rad;
        if (rad && x < cx && y > cy) over = Math.max(over, Math.hypot(cx - x, y - cy) - rad);
        if (over > 0.3) { cut.push(`${el.tagName.toLowerCase()}.${String(el.getAttribute("class") ?? "").slice(0, 60)} 切 ${over.toFixed(1)}px`); break; }
      }
    }
  }
  return { n, cut: [...new Set(cut)].slice(0, 3), total: cut.length };
}

let userId = null, gymId = null, code = null, browser = null;
try {
  const email = "qa-cards@example.invalid";
  userId = must(await admin.auth.admin.createUser({ email, email_confirm: true, password: crypto.randomUUID() }), "建帳號").user.id;
  must(await admin.from("profiles").update({ display_name: "卡片檢查", onboarded_at: new Date().toISOString() }).eq("id", userId), "個人資料");
  const link = must(await admin.auth.admin.generateLink({ type: "magiclink", email }), "登入連結");
  const anon = createClient(SB, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { session } = must(await anon.auth.verifyOtp({ type: "email", token_hash: link.properties.hashed_token }), "登入");
  const me = createClient(SB, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${session.access_token}` } } });
  ({ gymId, code } = await createTestGym(admin, me, "卡片檢查"));
  const mem = must(await admin.from("gym_members").select("id").eq("gym_id", gymId).eq("user_id", userId).single(), "成員");

  // 草屬性 8 組 (寶 1-5 與超覺醒都有), 前 4 組是道館拍組
  const recs = JSON.parse(fs.readFileSync("src/data/pomatools-pairs.json", "utf8")).records.filter((p) => p.type === "grass" && p.releaseDate && p.releaseDate < "2026-12" && p.trainerNameZh && p.pokemonNameZh);
  const picks = [...recs.filter((p) => p.hasAwakening).slice(0, 4), ...recs.filter((p) => !p.hasAwakening).slice(0, 4)];
  const label = (p) => `${p.trainerNameZh}&${p.pokemonNameZh}`;
  const gradeOf = (p, i) => (p.hasAwakening ? 6 + (i % 5) : 1 + (i % 5));
  must(await admin.from("user_collection").insert(picks.map((p, i) => ({ user_id: userId, pair_id: p.pairId, owned: true, potential: Math.min(5, gradeOf(p, i)), super_awakening: Math.max(0, gradeOf(p, i) - 5) }))), "收藏");
  must(await me.from("member_pairs").insert(picks.map((p, i) => ({ gym_id: gymId, member_id: mem.id, pair_label: label(p), pair_id: p.pairId, grade: gradeOf(p, i) }))), "道館練度");
  must(await me.from("gym_pairs").insert(picks.slice(0, 4).map((p) => ({ gym_id: gymId, pair_label: label(p), pair_id: p.pairId, type: "grass" }))), "道館拍組");
  const battle = must(await me.from("gym_battles").insert({ gym_id: gymId, name: "卡片檢查賽" }).select("id").single(), "賽事");
  const stage = must(await admin.from("battle_stages").select("id").eq("battle_id", battle.id).eq("seq", 1).single(), "關卡");
  must(await me.from("battle_stages").update({ weak_type: "grass" }).eq("id", stage.id), "關卡屬性");
  const team = must(await me.from("gym_teams").insert({ gym_id: gymId, type: "grass", name: "草隊", tag: "physical" }).select("id").single(), "隊伍");
  must(await me.from("gym_team_pairs").insert(picks.slice(2, 5).map((p, i) => ({ team_id: team.id, gym_id: gymId, slot: i + 1, pair_id: p.pairId, min_grade: gradeOf(p, i) }))), "隊伍拍組");
  must(await me.from("stage_teams").insert({ gym_id: gymId, battle_id: battle.id, stage_id: stage.id, team_id: team.id }), "關卡隊伍");
  must(await me.from("stage_required_pairs").insert(picks.slice(3, 6).map((p, i) => ({ gym_id: gymId, battle_id: battle.id, stage_id: stage.id, pair_id: p.pairId, min_grade: 3, sort_order: i }))), "必要拍組");

  const g = `/gyms/${gymId}`, b = `${g}/battles/${battle.id}`;
  const SCREENS = [
    ["首頁示範", "/", null, true],
    ["拍組", "/pairs?tab=all"],
    ["成員明細", `${g}/members?member=${mem.id}&scope=all`],
    ["成員明細 · 側板", `${g}/members?member=${mem.id}&scope=all`, async (p) => { await p.locator("[data-pair-cell] [role=img], [data-pair-cell] > button, [data-pair-cell] > div").first().click({ position: { x: 45, y: 40 } }); }],
    ["比較 · 卡片", `${g}/members?member=__compare__&cmp=all&types=grass&cards=1`],
    ["隊伍庫", `${g}/teams`],
    ["隊伍庫 · 換拍組", `${g}/teams`, async (p) => { await p.getByTitle("點一下換拍組 / 改要求練度").first().click(); }],
    ["道館戰看板", b, async (p, dev) => { if (dev === "手機") await p.locator("button[aria-expanded]").filter({ hasText: "挑戰隊伍" }).first().click(); }],
    ["排刀表 · 選人側板", `${b}?plan=1`, async (p) => { await p.getByRole("button", { name: /＋ 指派/ }).first().click(); }],
    ["道館紀錄", `${g}/activity`, async (p) => { await p.locator("[data-activity-group]").filter({ hasText: "拍組練度" }).first().click(); }],
    ["排軸首頁 · 影片軸", "/axes?tab=videos"],
  ];

  const raw = "base64-" + Buffer.from(JSON.stringify(session), "utf8").toString("base64url");
  const NAME = `sb-${ref}-auth-token`;
  const cookies = (raw.length <= 3180 ? [[NAME, raw]] : raw.match(/.{1,3180}/g).map((x, i) => [`${NAME}.${i}`, x])).map(([name, value]) => ({ name, value, domain: new URL(BASE).hostname, path: "/" }));
  browser = await chromium.launch({ channel: "chrome", headless: true }); // 一支腳本只開一次
  await Promise.all([["桌機", { viewport: { width: 1400, height: 950 } }], ["手機", { viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true }]].map(async ([dev, opt]) => {
    const ctx = await browser.newContext(opt);
    await ctx.addCookies(cookies);
    await ctx.addInitScript((k) => { try { localStorage.setItem(k, "1"); } catch {} }, `pm-gym:tour-seen:v1:${userId}`);
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    for (const [name, url, act] of SCREENS) {
      try {
        if (name === "首頁示範") await ctx.clearCookies();
        await page.goto(BASE + url, { waitUntil: "load", timeout: 60000 });
        if (name === "首頁示範") await ctx.addCookies(cookies);
        await page.waitForFunction(() => document.querySelector('image[href*="sync_icon"], image[href*="awakening_level"]'), null, { timeout: 4000 }).catch(() => {});
        await page.waitForTimeout(700);
        if (act) { await act(page, dev); await page.waitForTimeout(900); }
        const m = await page.evaluate(measure);
        check(m.n > 0 && m.total === 0, `${dev} ${name}`, `${m.n} 顆${m.total ? `, 被切 ${m.total}: ${m.cut.join(" / ")}` : ""}${m.n ? "" : " (沒量到, 檢查網址或步驟)"}`);
        if (process.env.QA_OUT) await page.screenshot({ path: `${process.env.QA_OUT}/cards-${dev}-${name.replace(/[ ·]+/g, "_")}.png` });
        // 自我檢查: 把舊的壞法 (卡片外框會裁) 塞回去, 量得出來才算這支檢查有用
        if (name.startsWith("排刀表")) {
          await page.addStyleTag({ content: "[role=img].rounded-xl{overflow:hidden!important}" });
          const old = await page.evaluate(measure);
          check(old.total > 0, `${dev} 自我檢查: 卡片會裁的話量得到`, `${old.total} 處`);
        }
      } catch (e) { check(false, `${dev} ${name}`, String(e.message).split("\n")[0]); }
    }
    await ctx.close();
  }));
  console.log(`\n${results.filter(Boolean).length}/${results.length} 通過`);
  if (results.some((ok) => !ok)) process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (gymId) await admin.from("gyms").delete().eq("id", gymId);
  await dropTestGymCode(admin, code);
  if (userId) await admin.auth.admin.deleteUser(userId);
  console.log("已清除測試道館與帳號");
}
