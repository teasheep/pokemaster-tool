// 拍組的裝備 (0098, 2026-12-23): 一套 = 物攻白值 / 特攻白值 / 招式傷害 % / 拍招傷害 %, 套用到幾組拍組
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { cleanFlat, FLAT_MAX, GEAR_VALUE_KEYS, GEAR_VALUES, snapTo, stepBy } from "@/lib/axis/gear-set";
import { cleanGear, GEAR_NAME_MAX, GEAR_NOTE_MAX, gearFromFlat, gearLabel, gearMissing, gearRows, gearTops, gearTitle, gearToDb, gearToFlat, applyGear, dropGear, mergeGear, undoGear, type GearData, type GearSetRow } from "@/lib/pairs/gear";
import { PIECES_IN_TABS, parseResourceParams } from "@/app/resources/resource-tabs";
import { bulkPlan, gearTagsOf, matchTags, tagCounts } from "@/lib/pairs/gear-tags";
import type { SkillGearData } from "@/lib/axis/skill-gear";

const read = (f: string) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const sql = read("supabase/migrations/0098_pair_gear.sql");

const row = (id: string, name = id, at = id): GearSetRow => ({ id, name, at, move: 0, sync: 0, atk: 5, spa: 0 });

describe("裝備的數字", () => {
  it("上限只有一份 (排軸的 FLAT_MAX), 資料庫的 check 是同一組數字", () => {
    expect(sql).toContain(`check (move_pct between 0 and ${FLAT_MAX.pct})`);
    expect(sql).toContain(`check (sync_pct between 0 and ${FLAT_MAX.pct})`);
    expect(sql).toContain(`check (move_pct + sync_pct <= ${FLAT_MAX.pct})`);
    expect(sql).toContain(`check (atk between 0 and ${FLAT_MAX.stat} and atk % ${GEAR_VALUES.atk.step} = 0)`);
    expect(sql).toContain(`check (spa between 0 and ${FLAT_MAX.stat} and spa % ${GEAR_VALUES.spa.step} = 0)`);
    expect(sql).toContain(`check (char_length(name) <= ${GEAR_NAME_MAX})`);
  });

  it("夾進範圍: 合計最多 45, 看不懂的當 0", () => {
    expect(cleanGear({ move: 40, sync: 30, atk: 999, spa: -5 })).toEqual({ move: 40, sync: 5, atk: 100, spa: 0 });
    expect(cleanGear({ move: "x", sync: 9.6 })).toEqual({ move: 0, sync: 10, atk: 0, spa: 0 });
  });

  it("四格跟排軸「填數值」來回不變 (物攻 = stat)", () => {
    const g = { move: 9, sync: 36, atk: 100, spa: 0 };
    expect(gearToFlat(g)).toEqual({ stat: 100, spa: 0, move: 9, sync: 36 });
    expect(gearFromFlat(gearToFlat(g))).toEqual(g);
  });

  it("名字只有這四個, 不簡寫; title 只寫有填的", () => {
    expect(GEAR_VALUE_KEYS.map((k) => GEAR_VALUES[k].name)).toEqual(["物攻白值", "特攻白值", "招式傷害", "拍招傷害"]);
    for (const k of GEAR_VALUE_KEYS) expect(existsSync(`public${GEAR_VALUES[k].icon}`), k).toBe(true);
    expect(gearTitle({ move: 9, sync: 0, atk: 40, spa: 0 })).toBe("物攻白值 +40 / 招式傷害 +9%");
    const sets = [row("a", ""), row("b", "主力")];
    expect([gearLabel(sets, "a"), gearLabel(sets, "b"), gearLabel(sets, "c")]).toEqual(["套裝 1", "主力", ""]);
  });

  it("白值一次 5 (不是倍數的先走到隔壁那個), % 一次 1, 到頂就停", () => {
    expect([stepBy(80, 1, 5, 100), stepBy(82, 1, 5, 100), stepBy(82, -1, 5, 100), stepBy(100, 1, 5, 100), stepBy(0, -1, 5, 100)]).toEqual([85, 85, 80, 100, 0]);
    expect([stepBy(9, 1, 1, 45), stepBy(9, -1, 1, 45), stepBy(9, 1, 1, 9)]).toEqual([10, 8, 9]);
    expect([snapTo(82, 5, 100), snapTo(83, 5, 100), snapTo(999, 5, 100), snapTo(30, 1, 5)]).toEqual([80, 85, 100, 5]);
    expect(cleanGear({ atk: 82, spa: 98 })).toMatchObject({ atk: 80, spa: 100 });
    // 影片軸反推的白值不是 5 的倍數: 讀進來不動它
    expect(cleanFlat({ stat: 82, spa: 13, move: 0, sync: 0 })).toEqual({ stat: 82, spa: 13, move: 0, sync: 0 });
  });
});

describe("改了就存: 一次變更 (GearPatch)", () => {
  const d: GearData = { sets: [row("s1"), row("s2")], byPair: new Map([["a", "s1"], ["b", "s1"], ["c", "s2"]]) };
  const pairs = (x: GearData) => Object.fromEntries(x.byPair);
  const put = (p: Record<string, string | null>) => ({ sets: {}, pairs: p });

  it("一隻只套一套: 在別套的換過來; 連著改的合成一份, 後面的蓋前面的", () => {
    expect(pairs(applyGear(d, put({ c: "s1", a: null })))).toEqual({ b: "s1", c: "s1" });
    expect(mergeGear(put({ a: "s2", b: null }), put({ a: null }))).toEqual(put({ a: null, b: null }));
    expect(sql).toContain("primary key (user_id, pair_id)");
  });

  it("刪掉一套 = 套用的一起拿掉; 還沒送出去的「套上去」也蓋掉; 復原 = 整套回到原本的位置", () => {
    const pending = applyGear(d, put({ z: "s1" }));
    const gone = dropGear(pending, "s1");
    expect(mergeGear(put({ z: "s1" }), gone).pairs.z).toBeNull();
    const after = applyGear(pending, gone);
    expect([after.sets.map((s) => s.id), pairs(after)]).toEqual([["s2"], { c: "s2" }]);
    const back = applyGear(after, undoGear(pending, gone, after));
    expect([back.sets.map((s) => s.id), pairs(back)]).toEqual([["s1", "s2"], { a: "s1", b: "s1", c: "s2", z: "s1" }]);
  });

  it("復原只還原還是那次改成的樣子的: 之後又改過的不動, 原本那一套不在了也不動", () => {
    const done = put({ a: "s2", b: "s2", x: "s2" });
    const now = applyGear(applyGear(d, done), put({ b: null }));
    expect(undoGear(d, done, now).pairs).toEqual({ a: "s1", x: null });
    const noS1 = applyGear(now, { sets: { s1: null }, pairs: {} });
    expect(undoGear(d, done, noS1).pairs).toEqual({ x: null });
  });

  it("名稱寫進資料庫時才修 (注音打到一半會超過字數); 建立時間一起寫, 復原的才回得到原位", () => {
    expect(gearToDb(row("a", "  一二三四五六七八九十一二三四  ", "2026"))).toMatchObject({ name: "一二三四五六七八九十一二", created_at: "2026" });
  });

  it("寫入合併 + 同一條隊; 送的順序 = 先有那一套 → 套上 / 換走 → 拿掉 → 才刪舊的那一套", () => {
    const src = read("src/lib/pairs/use-gear.ts");
    expect(src).toContain("useCoalescedWrite<GearPatch>(flush, mergeGear)");
    expect(src).toMatch(/^let queue: Promise<void>/m);
    expect(src).toContain("if (waiting.current || sending > 0) e.preventDefault();");
    const at = ['from("user_gear_sets").upsert', 'from("user_gear_pairs").upsert', 'from("user_gear_pairs").delete', 'from("user_gear_sets").delete'].map((x) => src.indexOf(x));
    expect(at.every((x) => x > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
});

describe("裝備標籤", () => {
  const data = JSON.parse(readFileSync("src/data/skill-gear.json", "utf8")) as SkillGearData;
  const id = (name: string) => data.tags.find((t) => t.name === name)!.id;
  const has = (own: string[], pick: string[]) => matchTags(own.map(id), new Set(pick.map(id)), data.tags);

  it("屬性 18 / 地區 9 / 身分 8; 同一排 = 或, 不同排 = 且", () => {
    expect(["type", "region", "class"].map((k) => data.tags.filter((t) => t.kind === k).length)).toEqual([18, 9, 8]);
    expect(has(["火", "關都", "主角"], ["火", "主角"])).toBe(true);
    expect(has(["水", "關都", "主角"], ["火", "主角"])).toBe(false);
    expect(has(["水", "關都", "主角"], ["火", "水", "主角"])).toBe(true);
    expect(has(["水", "關都"], [])).toBe(true);
  });

  it("數量: 自己那一排不算, 其他排照選好的算", () => {
    const n = tagCounts([["火", "主角"], ["水", "主角"], ["火", "勁敵"]].map((x) => x.map(id)), new Set([id("火")]), data.tags);
    expect([n.get(id("火")), n.get(id("水")), n.get(id("主角")), n.get(id("勁敵")), n.get(id("冰"))]).toEqual([2, 1, 1, 1, 0]);
  });

  it("主角的拍組 (player-*) 不在 skill-gear.json, 照圖鑑補 屬性 + 主角", () => {
    expect(gearTagsOf({ pairId: "player-torchic", type: "fire", themes: ["Main Character"] }, data)).toEqual([id("火"), id("主角")]);
    expect(gearTagsOf({ pairId: "x", type: "ice", themes: [] }, data)).toEqual([id("冰")]);
  });

  it("一鍵加入跳過套別套的; 都加了才變成移除, 只移除篩出來的", () => {
    const other = (x: string) => x === "c";
    expect(bulkPlan(["a", "b", "c"], new Set(["a"]), other)).toEqual({ kind: "add", ids: ["b"] });
    expect(bulkPlan(["a", "b", "c"], new Set(["a", "b", "z"]), other)).toEqual({ kind: "remove", ids: ["a", "b"] });
    expect(bulkPlan(["c"], new Set(), other)).toBeNull();
  });
});

describe("誰看得到", () => {
  it("表只有本人; 道館走 gym_pair_gear (正式成員的, 顧問 / 待確認的不列); 訪客叫不了", () => {
    expect(sql.match(/for all using \(user_id = auth\.uid\(\)\) with check \(user_id = auth\.uid\(\)\)/g)).toHaveLength(2);
    expect(sql).toMatch(/status = 'active'[\s\S]*role <> 'advisor'[\s\S]*is_gym_member\(p_gym\)/);
    expect(sql).toContain("revoke all on function public.gym_pair_gear(uuid) from public, anon;");
    expect(sql).toMatch(/enable row level security[\s\S]*enable row level security/);
  });

  it("不動既有的表, 也不做 member_pairs 的鏡像", () => {
    const code = sql.replace(/--.*$/gm, "");
    for (const t of code.matchAll(/alter table (?:public\.)?(\w+)/g)) expect(t[1]).toMatch(/^user_gear_/);
    expect(code).not.toMatch(/member_pairs|user_collection|drop table|drop function/);
  });

  it("道館那支 RPC 用 GET —— 使用教學會把 POST 的 RPC 擋成錯誤", () => {
    expect(read("src/lib/pairs/use-gear.ts")).toMatch(/rpc\("gym_pair_gear", [^)]*\{ get: true \}\)/);
  });

  it("還沒套 0098 = 沒有這個功能, 不是讀取失敗", () => {
    expect(gearMissing("Could not find the table 'public.user_gear_sets' in the schema cache")).toBe(true);
    expect(gearMissing('relation "public.user_gear_sets" does not exist')).toBe(true);
    expect(gearMissing("TypeError: Failed to fetch")).toBe(false);
  });
});

describe("畫面", () => {
  it("最高的那個標深: 四種數字各自算, 沒填的人不算, 都沒有 = 0", () => {
    const a = { atk: 100, spa: 0, move: 9, sync: 36 }, b = { atk: 60, spa: 60, move: 0, sync: 45 };
    expect(gearTops([a, undefined, b, null])).toEqual({ atk: 100, spa: 60, move: 9, sync: 45 });
    expect(gearTops([undefined])).toEqual({ atk: 0, spa: 0, move: 0, sync: 0 });
  });

  it("比較: 裝備是自己的一種看法 (圖只在欄頭, 下面純數字), 寶數表與卡片不塞裝備 (12/24「太醜而且太亂了」); 匯出圖同一個長相", () => {
    const cmp = read("src/app/gyms/[id]/members/compare-view.tsx");
    expect(cmp).not.toContain("GearLine");
    expect(cmp).toContain('gear: wantGear ? "1" : null');
    expect(read("src/app/gyms/[id]/members/page.tsx")).toContain('compareGear: sp.gear === "1"');
    expect(read("src/app/gyms/[id]/members/members-client.tsx")).toContain("gear: initialView.compareGear");
    // 沒有人填裝備 = 沒有「裝備」這一顆
    expect(cmp).toContain('gear.any ? (["grade", "gear", "cards"] as const) : (["grade", "cards"] as const)');
    const table = cmp.slice(cmp.indexOf("function GearTable("), cmp.indexOf("function MemberHead("));
    expect(table.match(/<img/g)).toHaveLength(1);
    expect(table.indexOf("<img")).toBeLessThan(table.indexOf("<tbody>"));
    expect(table).toContain("n > 0 && n === top[k]");
    expect(table).toContain("GEAR_VALUES[k].unit");
    expect(cmp).toContain("gears: g.rows.map(");
    expect(read("src/app/gyms/[id]/members/compare-image.ts")).toContain("GEAR_VALUE_KEYS.forEach(");
    // 招式傷害 / 拍招傷害在哪裡都帶 % (12/24 使用者): 畫面 (兩種大小) 與下載圖
    expect(read("src/app/gyms/[id]/members/compare-image.ts")).toContain("`${gear[k]}${GEAR_VALUES[k].unit}`");
    expect(read("src/components/gear/gear-line.tsx").match(/\{GEAR_VALUES\[k\]\.unit\}/g)).toHaveLength(2);
    expect(read("src/app/gyms/[id]/battles/[battleId]/battle-plan.tsx")).toContain("<GearLine gear={gear.of(m.id, p.pairId)} />");
  });

  it("側板: 只有自己的能換, 別人的只看得到 (管理員也是)", () => {
    expect(read("src/app/gyms/[id]/members/members-client.tsx")).toContain("gear={isSelf ? { mine: myGear } : { view: gymGear.of(memberId, panelPair.pairId) }}");
  });

  it("數字只在裝備頁填: 側板的「新增」帶著這一隻過去, 鉛筆到那一套", () => {
    const f = read("src/components/gear/gear-field.tsx");
    expect(f).toContain("&new=${encodeURIComponent(pairId)}");
    expect(f).toContain("&set=${shortId(cur.id)}");
    expect(f).not.toContain("FlatEditor");
    // 「新增」在「未裝備」下面: 套數多的時候不用捲到底
    expect(f.indexOf("value={NONE}>")).toBeLessThan(f.indexOf("value={NEW}>"));
    expect(f.indexOf("value={NEW}>")).toBeLessThan(f.indexOf("sets.map((s) => <SelectItem"));
  });
});

describe("我的資源的四個分頁", () => {
  it("網址: 預設道具; 看不懂的當沒有; client 寫的名字 = server 讀的", () => {
    const none = { piece: null, slot: "all", tags: [] };
    expect(parseResourceParams({})).toEqual({ initialTab: "items", initialSet: null, initialPair: null, initialPieces: none });
    expect(parseResourceParams({ tab: "gear", set: "a1b20000", new: "10195100000" })).toEqual({ initialTab: "gear", initialSet: "a1b20000", initialPair: "10195100000", initialPieces: none });
    expect(parseResourceParams({ tab: "pieces", piece: "c1000003", slot: "Pin", tags: "20010002_20020001" })).toMatchObject({ initialTab: "pieces", initialPieces: { piece: "c1000003", slot: "Pin", tags: [20010002, 20020001] } });
    expect(parseResourceParams({ slot: "Hat", tags: "1,2", piece: "x" }).initialPieces).toEqual(none);
    expect(parseResourceParams({ tab: "x", set: "<script>", new: ["a", "b"] })).toEqual({ initialTab: "items", initialSet: null, initialPair: null, initialPieces: none });
    expect(read("src/app/resources/resources-client.tsx")).toContain("useUrlState({ tab:");
    expect(read("src/components/gear/gear-page.tsx")).toContain("useUrlState({ set:");
  });

  it("沒加入道館也有裝備; 資料庫還沒有裝備 = 沒有那個分頁", () => {
    const src = read("src/app/resources/resources-client.tsx");
    expect(src).toContain('(tab === "items" || tab === "types") && !memberId');
    expect(src).toContain('t.key !== "pieces" || (pieces.status !== "off" && (PIECES_IN_TABS || initialTab === "pieces"))');
    // 12/24 使用者:「入口隱藏」—— 分頁不出現, 網址照樣進得去 (要開回來先問)
    expect(PIECES_IN_TABS).toBe(false);
    expect(src).toContain('t.key !== "gear" || gear.status !== "off"');
  });

  it("裝備跟裝備套裝同一種用法: 左邊窄清單選, 右邊寬的填 (12/24 使用者:「左右的用法為什麼是反過來的」)", () => {
    const cols = "lg:grid-cols-[17rem_minmax(0,1fr)]";
    for (const f of ["gear-page.tsx", "item-page.tsx"]) expect(read(`src/components/gear/${f}`), f).toContain(cols);
    const src = read("src/components/gear/item-page.tsx");
    expect(src.indexOf("<ItemCard")).toBeLessThan(src.indexOf('aria-label="編輯"'));
  });

  it("「我的背包」不要長回來", () => {
    for (const f of ["src/components/site-header.tsx", "src/components/mobile-tab-bar.tsx", "src/app/resources/page.tsx", "src/app/privacy/page.tsx", "src/components/tour/tour-steps.ts", "src/components/gear/gear-field.tsx"]) expect(read(f), f).not.toContain("我的背包");
  });
});

describe("備註 (0100, 2026-12-25 使用者:「備註好像還是好一點 … 放得下幾個字就好」)", () => {
  const row = (id: string, note?: string) => ({ id, name: "", move: 0, sync: 45, atk: 0, spa: 0, at: "2026-12-25T00:00:00Z", ...(note === undefined ? {} : { note }) });
  it("字數上限前端 = 資料庫; 存的時候去空白、切到上限", () => {
    const sql = read("supabase/migrations/0100_gear_note.sql");
    expect(sql).toContain(`check (char_length(note) <= ${GEAR_NOTE_MAX})`);
    expect(gearToDb(row("a", " 對手麻痺或灼傷時才有呀 ")).note).toBe("對手麻痺或灼傷時才有");
    expect(gearTitle(row("a", "麻痺時"))).toBe("拍招傷害 +45% / 麻痺時");
  });
  it("沒寫過備註就不帶那一欄 (資料庫還沒套 0100 也存得進去); 一起送時每一套都帶, 不會被寫成 null", () => {
    expect("note" in gearRows([row("a")])[0]!).toBe(false);
    expect(gearRows([row("a"), row("b", "無傷")]).map((r) => r.note)).toEqual(["", "無傷"]);
  });
  it("重建 gym_pair_gear 之後權限重收, 顧問 / 待確認的照樣不列", () => {
    const sql = read("supabase/migrations/0100_gear_note.sql");
    expect(sql).toContain("drop function if exists public.gym_pair_gear(uuid);");
    expect(sql).toContain("revoke all on function public.gym_pair_gear(uuid) from public, anon;");
    expect(sql).toMatch(/m\.status = 'active'\s+and m\.role <> 'advisor'\s+and public\.is_gym_member\(p_gym\)/);
  });
});
