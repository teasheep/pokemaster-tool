// 排軸工具的權限證明 (0091 axes + 0092 axis_shares + get_link_axis / axis_authors) —— npm run qa:axes
//
// 2026-12-10 使用者定案「分享權限三選一: 只有自己 / 道館成員可以看 / 有連結就能看 (免登入、唯讀); 沒有共同編輯」。
// 這支證明的是**資料庫那一層真的照這個擋**: 每一種帳號拿自己的 JWT 去打 PostgREST ——
// 「讀不到」在畫面上跟「沒有資料」長得一樣, 只有這樣才看得出來 (與 qa:approval 同一個理由)。
// 不開瀏覽器, 不需要 dev server。
//
// 帳號 (全部是隔離的測試帳號; 跑完 (含失敗) 一定刪掉, **不碰真實成員的任何資料**):
//   作者甲 = 道館 A 的管理員 (正式成員), 下面六份軸都是他建的
//   成員乙 = 道館 A 正式成員 / 顧問丁 = 道館 A 正式顧問 / 待確認丙 = 貼了成員碼、還沒放行
//   外人戊 = 不在道館 A (自己開了道館 B —— 拿來試「分享到自己不在的道館」, 不必碰真實道館)
//   未登入 = 只有 anon key
// 作者的六份軸: 只有自己 / 只有自己但勾著道館 A / 道館 A / 道館 A 不含顧問 / 有連結 / 有連結 + 道館 A
// 0092 (12/10 使用者「顧問可以分享他的軸 反正分享跟權限你可以做細一點」): 分享到哪幾館 = axis_shares, 每一館的 advisors 決定顧問看不看得到
//
// 預期全部照 0092 寫的 (不是照畫面): 清單 (select) 與作者名 (axis_authors) 是同一個條件 ——
//   自己的全部 + 別人的 visibility 是 gym / link 且 axis_shares 有我看得到的那一館 (advisors: is_gym_member; 不含顧問: is_gym_editor);
//   get_link_axis 只認 visibility = link, 誰都拿得到 (含未登入), 而且不吐 user_id。
//
// 收尾連 0082 的封存 (deleted_rows) 也清: 只清這次的 —— 測試道館的 gym_id、測試帳號的軸, 都是這次新產生的 uuid。
//
// 用法: npm run qa:axes
// 檔名 .node.mjs = 本機工具 (需要 service key), 線上建置不會碰到它。
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createTestGym, dropTestGymCode } from "./qa-lib-gym.mjs";

const env = Object.fromEntries(
  fs
    .readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)])
);
const SB = env.NEXT_PUBLIC_SUPABASE_URL;
const admin = createClient(SB, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const newAnon = () => createClient(SB, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });

const results = [];
const check = (ok, name, detail = "") => {
  results.push({ ok, name });
  console.log(`${ok ? "✓" : "✗"} ${name}${detail ? "  — " + detail : ""}`);
};

const userIds = [];
const gymIds = [];
const codes = [];
const axisIds = [];

/** 照 email 找帳號 (上一次中途掛掉留下來的) —— listUsers 一頁有上限, 要翻頁 */
async function findUser(email) {
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error("listUsers: " + error.message);
    const hit = data.users.find((u) => u.email === email);
    if (hit) return hit;
    if (data.users.length < 1000) return null;
  }
  return null;
}

async function mkUser(email, display) {
  const old = await findUser(email);
  if (old) await admin.auth.admin.deleteUser(old.id);
  const { data: c, error } = await admin.auth.admin.createUser({ email, email_confirm: true, password: crypto.randomUUID() });
  if (error) throw new Error(email + ": " + error.message);
  userIds.push(c.user.id);
  await admin.from("profiles").update({ display_name: display, onboarded_at: new Date().toISOString() }).eq("id", c.user.id);
  const { data: link, error: lErr } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (lErr) throw new Error(email + " generateLink: " + lErr.message);
  const { data: sess, error: vErr } = await newAnon().auth.verifyOtp({ type: "email", token_hash: link.properties.hashed_token });
  if (vErr || !sess?.session) throw new Error(email + " verifyOtp: " + (vErr?.message ?? "沒有 session"));
  const cli = createClient(SB, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${sess.session.access_token}` } },
  });
  return { userId: c.user.id, cli };
}

/** 一份最小的軸 (lib/axis/doc.ts 的 AxisDoc 形狀; 這裡只驗權限, 內容不重要) */
const DOC = { v: 1, dcId: "8110", stage: 0, team: [], orders: [], teamGear: "type", script: [], spans: [] };
const insertAxis = (cli, row) =>
  cli.from("axes").insert({ dc_id: "8110", stage: 0, doc: DOC, ...row }).select("id").single();
const DENIED = "42501"; // permission denied (anon 對 axes 整張表、對 axis_authors 都沒有權限)

// 終端機對齊: 中文字算兩格
const width = (s) => [...s].reduce((n, ch) => n + (ch.codePointAt(0) > 0x2e80 ? 2 : 1), 0);
const pad = (s, n) => s + " ".repeat(Math.max(0, n - width(s)));

const readTable = [];
/** 寫的那張表: 帳號 → [改刪作者的, 新增私人, 分享到館 A] */
let writeRows = null;
const COL = 11;

try {
  // ── 準備: 五個帳號 + 道館 A (作者建) + 道館 B (外人建) ──
  const A = await mkUser("qa-axes-author@example.invalid", "作者甲");
  const B = await mkUser("qa-axes-member@example.invalid", "成員乙");
  const P = await mkUser("qa-axes-pending@example.invalid", "待確認丙");
  const V = await mkUser("qa-axes-advisor@example.invalid", "顧問丁");
  const O = await mkUser("qa-axes-outsider@example.invalid", "外人戊");

  const gymA = await createTestGym(admin, A.cli, "排軸權限測試A");
  gymIds.push(gymA.gymId);
  codes.push(gymA.code);
  const gymB = await createTestGym(admin, O.cli, "排軸權限測試B");
  gymIds.push(gymB.gymId);
  codes.push(gymB.code);
  const G = gymA.gymId;

  const { data: inv } = await admin.from("gym_invites").select("code, advisor_code").eq("gym_id", G).single();
  await B.cli.rpc("join_gym", { p_code: inv.code });
  await P.cli.rpc("join_gym", { p_code: inv.code });
  await V.cli.rpc("join_gym", { p_code: inv.advisor_code });
  // 放行乙與丁 (管理員按勾勾的那一步; 0071), 丙留在待確認
  await admin.from("gym_members").update({ status: "active" }).eq("gym_id", G).in("user_id", [B.userId, V.userId]);
  const { data: roster } = await admin.from("gym_members").select("user_id, role, status").eq("gym_id", G);
  const st = (u) => {
    const r = (roster ?? []).find((x) => x.user_id === u.userId);
    return r ? `${r.role}/${r.status}` : "不在";
  };
  check(
    st(A) === "admin/active" && st(B) === "member/active" && st(V) === "advisor/active" && st(P) === "member/pending" && st(O) === "不在",
    "道館 A 的名冊: 甲管理員 / 乙成員 / 丁顧問 / 丙待確認 / 戊不在",
    `甲 ${st(A)} · 乙 ${st(B)} · 丁 ${st(V)} · 丙 ${st(P)} · 戊 ${st(O)}`
  );

  // ── 作者的六份軸 ──
  const KINDS = [
    { key: "priv", label: "只有自己", visibility: "private", share: null },
    { key: "privGym", label: "自己+勾館", visibility: "private", share: true },
    { key: "gym", label: "道館", visibility: "gym", share: true },
    { key: "gymNoAdv", label: "道館無顧問", visibility: "gym", share: false },
    { key: "link", label: "連結", visibility: "link", share: null },
    { key: "linkGym", label: "連結+館", visibility: "link", share: true },
  ];
  const axis = {};
  for (const k of KINDS) {
    const { data, error } = await insertAxis(A.cli, { title: `QA ${k.label}`, visibility: k.visibility });
    if (error) throw new Error(`作者建「${k.label}」: ${error.message}`);
    axis[k.key] = data.id;
    axisIds.push(data.id);
    if (k.share !== null) {
      const { error: sErr } = await A.cli.from("axis_shares").insert({ axis_id: data.id, gym_id: G, advisors: k.share });
      if (sErr) throw new Error(`作者分享「${k.label}」: ${sErr.message}`);
    }
  }
  const ids = KINDS.map((k) => axis[k.key]);

  const WHO = [
    { key: "author", label: "作者甲", cli: A.cli },
    { key: "member", label: "成員乙", cli: B.cli },
    { key: "advisor", label: "顧問丁", cli: V.cli },
    { key: "pending", label: "待確認丙", cli: P.cli },
    { key: "outsider", label: "外人戊", cli: O.cli },
    { key: "anon", label: "未登入", cli: newAnon() },
  ];
  // 0092: 自己的, 或 visibility gym/link + 分享到 A 而且 (成員 / 管理員: 一律; 顧問: advisors = true)
  const seesGym = (who, k) => k.share !== null && (who.key === "member" || (who.key === "advisor" && k.share === true));
  const expectList = (who, k) => who.key === "author" || (k.visibility !== "private" && seesGym(who, k));
  const expectLink = (_who, k) => k.visibility === "link";

  // ── 1. 讀: 清單 / 有連結 / 作者名 / 分享列, 每個帳號 × 每一份 ──
  console.log("\n讀 (清單 = select axes, 連結 = get_link_axis, 作者名 = axis_authors, 館 = select axis_shares)");
  for (const who of WHO) {
    const anon = who.key === "anon";
    const { data: listed, error: lErr } = await who.cli.from("axes").select("id").in("id", ids);
    const { data: names, error: nErr } = await who.cli.rpc("axis_authors", { p_ids: ids });
    const { data: shares, error: sErr } = await who.cli.from("axis_shares").select("axis_id, gym_id").in("axis_id", ids);
    const seen = new Set((listed ?? []).map((r) => r.id));
    const named = new Map((names ?? []).map((r) => [r.axis_id, r]));
    const shared = new Set((shares ?? []).map((r) => r.axis_id));
    // 未登入: 兩張表與 axis_authors 都要是「沒有權限」(不是「0 列」—— 0 列代表 anon 其實碰得到表, 只是被 policy 擋)
    if (anon) {
      check(lErr?.code === DENIED, "未登入直接讀 axes → 沒有權限", lErr ? `${lErr.code} ${lErr.message}` : `沒報錯, ${seen.size} 列`);
      check(sErr?.code === DENIED, "未登入直接讀 axis_shares → 沒有權限", sErr ? `${sErr.code} ${sErr.message}` : `沒報錯, ${shared.size} 列`);
      check(nErr?.code === DENIED, "未登入叫 axis_authors → 沒有權限", nErr ? `${nErr.code} ${nErr.message}` : `沒報錯, ${named.size} 列`);
    } else if (lErr || nErr || sErr) {
      check(false, `${who.label} 讀取報錯`, (lErr ?? nErr ?? sErr).message);
    }
    const row = { who: who.label, cells: [] };
    for (const k of KINDS) {
      const id = axis[k.key];
      const { data: viaLink, error: gErr } = await who.cli.rpc("get_link_axis", { p_id: id });
      // 分享列: 作者看得到自己全部的 (含 private 時留著的); 別人只看得到「我透過那一館看得到這份」的那一列
      const wantShare = who.key === "author" ? k.share !== null : expectList(who, k) && k.share !== null;
      const got = { list: seen.has(id), link: !!viaLink, name: named.has(id), share: shared.has(id) };
      const want = { list: expectList(who, k), link: expectLink(who, k), name: expectList(who, k), share: wantShare };
      const bad = [];
      if (gErr) bad.push(`get_link_axis 報錯 ${gErr.code}`);
      for (const fld of ["list", "link", "name", "share"]) if (got[fld] !== want[fld]) bad.push(`${fld} 應該 ${want[fld] ? "有" : "沒有"}`);
      if (viaLink) {
        if (viaLink.id !== id) bad.push("連結回錯的軸");
        if ("user_id" in viaLink) bad.push("連結吐出 user_id");
        if ("gym_id" in viaLink) bad.push("連結還有 gym_id (0092 應該拿掉了)");
        if (viaLink.author_name !== "作者甲") bad.push(`連結的作者名 = ${JSON.stringify(viaLink.author_name)}`);
        if (viaLink.mine !== (who.key === "author")) bad.push(`mine = ${viaLink.mine}`);
      }
      const n = named.get(id);
      if (n && n.author_name !== "作者甲") bad.push(`作者名 = ${JSON.stringify(n.author_name)}`);
      check(!bad.length, `${who.label} × ${k.label}`, bad.join(", ") || `清單 ${got.list ? "有" : "無"} / 連結 ${got.link ? "有" : "無"} / 作者名 ${got.name ? "有" : "無"} / 館 ${got.share ? "有" : "無"}`);
      row.cells.push(`${got.list ? "讀" : "－"}${got.link ? "連" : "－"}${got.share ? "館" : "－"}${bad.length ? "✗" : ""}`);
    }
    readTable.push(row);
  }

  // ── 2. 寫: 別人改 / 刪作者的軸與分享設定 → 0 列 (未登入 → 沒有權限) ──
  console.log("\n寫");
  const snap = async () => {
    const { data: a } = await admin.from("axes").select("id, title, visibility").in("id", ids).order("id");
    const { data: sh } = await admin.from("axis_shares").select("axis_id, gym_id, advisors").in("axis_id", ids).order("axis_id");
    return JSON.stringify([a, sh]);
  };
  const snapBefore = await snap();
  const wrow = new Map(WHO.map((w) => [w.key, { who: w.label, cells: [] }]));
  writeRows = wrow;
  for (const who of WHO.filter((w) => w.key !== "author")) {
    const anon = who.key === "anon";
    let changed = 0;
    let deleted = 0;
    const errs = new Set();
    for (const id of ids) {
      const u = await who.cli.from("axes").update({ title: "偷改", visibility: "link" }).eq("id", id).select("id");
      const su = await who.cli.from("axis_shares").update({ advisors: true }).eq("axis_id", id).select("axis_id");
      const sd = await who.cli.from("axis_shares").delete().eq("axis_id", id).select("axis_id");
      const d = await who.cli.from("axes").delete().eq("id", id).select("id");
      changed += (u.data ?? []).length + (su.data ?? []).length;
      deleted += (d.data ?? []).length + (sd.data ?? []).length;
      for (const r of [u, su, sd, d]) if (r.error) errs.add(r.error.code);
    }
    // 替作者的軸加分享 (塞到我在的館, 讓我看得到): 一律擋
    const steal = await who.cli.from("axis_shares").insert({ axis_id: axis.priv, gym_id: G }).select("axis_id");
    const added = (steal.data ?? []).length;
    const ok = changed + deleted + added === 0 && (anon ? errs.size === 1 && errs.has(DENIED) : errs.size === 0) && !!steal.error;
    check(ok, `${who.label} 改 / 刪作者的六份 (含分享設定)、替作者加分享 → ${anon ? "沒有權限" : "0 列 / 擋"}`, `改到 ${changed} · 刪到 ${deleted} · 加到 ${added}${errs.size ? " · 錯誤 " + [...errs].join(",") : ""}${steal.error ? " · 加分享 " + steal.error.code : ""}`);
    wrow.get(who.key).cells.push(ok ? (anon ? "擋" : "0列") : `改${changed}刪${deleted}加${added}✗`);
  }
  check((await snap()) === snapBefore, "對帳 (service role): 作者的六份都還在, 標題 / 權限 / 分享到哪幾館都沒變");

  // 作者自己改得動、刪得掉 (不然上面的 0 列是白證)
  const own = await A.cli.from("axes").update({ title: "QA 作者自己改" }).eq("id", axis.priv).select("id");
  const ownAdv = await A.cli.from("axis_shares").update({ advisors: false }).eq("axis_id", axis.privGym).select("axis_id");
  const { data: scratch } = await insertAxis(A.cli, { title: "QA 要刪的" });
  if (scratch) axisIds.push(scratch.id);
  const ownDel = scratch ? await A.cli.from("axes").delete().eq("id", scratch.id).select("id") : { data: [] };
  const authorOwn = own.data?.length === 1 && ownAdv.data?.length === 1 && ownDel.data?.length === 1;
  check(authorOwn, "作者改得動、刪得掉自己的軸, 改得動自己的分享設定", `改 ${own.data?.length ?? own.error?.message} · 改分享 ${ownAdv.data?.length ?? ownAdv.error?.message} · 刪 ${ownDel.data?.length ?? ownDel.error?.message}`);
  wrow.get("author").cells.push(authorOwn ? "自己的可" : "✗");

  // 新增自己的私人軸: 登入的人都可以 (個人功能, 待確認 / 外人也一樣); 未登入擋
  for (const who of WHO) {
    const anon = who.key === "anon";
    const { data, error } = await insertAxis(who.cli, { title: `QA ${who.label} 私人` });
    if (data) axisIds.push(data.id);
    const ok = anon ? !data && error?.code === DENIED : !!data && !error;
    check(ok, `${who.label} 新增自己的私人軸 → ${anon ? "沒有權限" : "可以"}`, error ? `${error.code} ${error.message}` : "");
    wrow.get(who.key).cells.push(ok ? (anon ? "擋" : "可") : `${data ? "可" : "擋"}✗`);
  }

  // 分享到道館 A: 甲 / 乙 / 丁 (顧問也可以 —— 使用者 12/10 明講) 可以; 丙 (待確認) / 戊 (外人) 擋在分享那一步; 未登入連軸都建不了
  const sharedBy = {};
  for (const who of WHO) {
    const { data, error } = await insertAxis(who.cli, { title: `QA ${who.label} 分享`, visibility: "gym" });
    if (data) axisIds.push(data.id);
    const sh = data ? await who.cli.from("axis_shares").insert({ axis_id: data.id, gym_id: G }).select("axis_id") : { data: null, error };
    const okShare = !!sh.data?.length && !sh.error;
    if (okShare) sharedBy[who.key] = data.id;
    const want = ["author", "member", "advisor"].includes(who.key);
    const ok = want === okShare;
    check(ok, `${who.label} 把自己的軸分享到道館 A → ${want ? "可以" : "擋"}`, sh.error ? `${sh.error.code} ${sh.error.message}` : "");
    wrow.get(who.key).cells.push(ok ? (okShare ? "可" : "擋") : `${okShare ? "可" : "擋"}✗`);
  }
  if (sharedBy.advisor) {
    const { data: seenAdv } = await B.cli.from("axes").select("id").eq("id", sharedBy.advisor);
    const { data: advName } = await B.cli.rpc("axis_authors", { p_ids: [sharedBy.advisor] });
    check(seenAdv?.length === 1 && advName?.[0]?.author_name === "顧問丁", "成員乙看得到顧問丁分享到道館 A 的軸 (含作者名)", `${seenAdv?.length ?? 0} 份 · ${advName?.[0]?.author_name ?? "沒有作者名"}`);
  }

  // 作者把軸塞到自己不在的道館 B: 新增分享 / 把既有的分享改過去 都要擋, 而且原本的不變
  const toB = await A.cli.from("axis_shares").insert({ axis_id: axis.gym, gym_id: gymB.gymId }).select("axis_id");
  check(!toB.data?.length && !!toB.error, "作者分享到自己不在的道館 B → 擋", toB.error ? `${toB.error.code} ${toB.error.message}` : "竟然成功");
  const moveB = await A.cli.from("axis_shares").update({ gym_id: gymB.gymId }).eq("axis_id", axis.gym).select("axis_id");
  const { data: still } = await admin.from("axis_shares").select("gym_id").eq("axis_id", axis.gym);
  check(!!moveB.error && still?.length === 1 && still[0].gym_id === G, "作者把既有的分享改到自己不在的道館 B → 擋, 原本的不變", moveB.error ? `${moveB.error.code} ${moveB.error.message}` : `改到 ${moveB.data?.length} 列`);
  // 道館但一館都沒勾 (畫面擋, 資料庫不擋): 別人一律看不到 = 等於只有自己
  const noGym = await insertAxis(A.cli, { title: "QA 道館但沒勾館", visibility: "gym" });
  if (noGym.data) axisIds.push(noGym.data.id);
  const { data: noGymSeen } = noGym.data ? await B.cli.from("axes").select("id").eq("id", noGym.data.id) : { data: [] };
  check(!!noGym.data && !noGymSeen?.length, "visibility = 道館但一館都沒勾 → 成員乙看不到 (= 只有自己)", noGym.error?.message ?? `乙看到 ${noGymSeen?.length ?? 0} 份`);
  // 取消分享: 作者拿掉連結軸的道館 A → 乙的清單上沒了, 但連結照樣打得開
  await A.cli.from("axis_shares").delete().eq("axis_id", axis.linkGym).eq("gym_id", G);
  const { data: afterUn } = await B.cli.from("axes").select("id").eq("id", axis.linkGym);
  const { data: linkStill } = await B.cli.rpc("get_link_axis", { p_id: axis.linkGym });
  check(!afterUn?.length && !!linkStill, "作者取消連結軸的道館分享 → 乙清單上沒了, 連結照樣打得開", `清單 ${afterUn?.length ?? 0} · 連結 ${linkStill ? "有" : "無"}`);
  const spoof = await insertAxis(B.cli, { title: "QA 冒名", user_id: A.userId });
  if (spoof.data) axisIds.push(spoof.data.id);
  check(!spoof.data && !!spoof.error, "成員乙用作者的 user_id 新增 (冒名) → 擋", spoof.error ? `${spoof.error.code} ${spoof.error.message}` : "竟然建起來了");
} catch (e) {
  check(false, "中斷", e.message);
} finally {
  // 收尾: 跑到哪都要清乾淨 —— 軸 → 道館 (cascade 成員 / 邀請碼 / 紀錄) → 建館碼 → 帳號 → 這次進封存的列
  let cleaned = "";
  try {
    if (axisIds.length) await admin.from("axes").delete().in("id", axisIds);
    for (const g of gymIds) await admin.from("gyms").delete().eq("id", g);
    for (const c of codes) await dropTestGymCode(admin, c);
    for (const id of userIds) {
      await admin.from("code_attempts").delete().eq("user_id", id);
      await admin.auth.admin.deleteUser(id).catch(() => {});
    }
    let archived = 0;
    if (gymIds.length) {
      const { count } = await admin.from("deleted_rows").delete({ count: "exact" }).in("gym_id", gymIds);
      archived += count ?? 0;
    }
    if (userIds.length) {
      const { count } = await admin.from("deleted_rows").delete({ count: "exact" }).eq("table_name", "axes").in("data->>user_id", userIds);
      archived += count ?? 0;
    }
    const { count: leftAxes } = await admin.from("axes").select("id", { count: "exact", head: true }).in("id", axisIds.length ? axisIds : ["00000000-0000-0000-0000-000000000000"]);
    cleaned = `帳號 ${userIds.length} · 道館 ${gymIds.length} · 軸 ${axisIds.length} (剩 ${leftAxes ?? "?"}) · 封存 ${archived} 列`;
  } catch (e) {
    cleaned = "收尾出錯: " + e.message;
    results.push({ ok: false, name: "收尾" });
  }
  console.log("\n收尾: " + cleaned);
}

// ── 表: 帳號 × 權限 ──
const printTable = (title, heads, rows) => {
  console.log(`\n${title}`);
  console.log(pad("", 10) + heads.map((h) => pad(h, COL)).join(""));
  for (const r of rows) console.log(pad(r.who, 10) + r.cells.map((c) => pad(c, COL)).join(""));
};
if (readTable.length) {
  printTable("讀    讀 = 清單看得到 · 連 = 用連結打得開 · 館 = 讀得到分享列 · ✗ = 跟 0092 不符", ["只有自己", "自己+勾館", "道館", "道館無顧問", "連結", "連結+館"], readTable);
}
if (writeRows) {
  printTable("寫    0列 = 沒改到 · 擋 = 被拒 · 可 = 成功 · ✗ = 跟 0092 不符", ["改刪作者的", "新增私人", "分享到館A"], [...writeRows.values()]);
}

const fail = results.filter((r) => !r.ok);
console.log(`\n${results.length - fail.length}/${results.length} 通過` + (fail.length ? " — 要看的: " + fail.map((f) => f.name).join(", ") : ""));
process.exit(fail.length ? 1 : 0);
