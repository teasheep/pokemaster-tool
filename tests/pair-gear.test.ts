// 拍組的裝備 (0098, 2026-12-23): 一套 = 物攻白值 / 特攻白值 / 招式傷害 % / 拍招傷害 %, 套用到幾組拍組
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { cleanFlat, FLAT_MAX, GEAR_VALUE_KEYS, GEAR_VALUES, snapTo, stepBy } from "@/lib/axis/gear-set";
import { cleanGear, GEAR_NAME_MAX, gearFromFlat, gearLabel, gearMissing, gearPairDiff, gearTitle, gearToFlat } from "@/lib/pairs/gear";
import { bulkPlan, gearTagsOf, matchTags, tagCounts } from "@/lib/pairs/gear-tags";
import type { SkillGearData } from "@/lib/axis/skill-gear";

const read = (f: string) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const sql = read("supabase/migrations/0098_pair_gear.sql");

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
    const sets = [{ id: "a", name: "", move: 0, sync: 0, atk: 5, spa: 0 }, { id: "b", name: "主力", move: 0, sync: 0, atk: 5, spa: 0 }];
    expect([gearLabel(sets, "a"), gearLabel(sets, "b"), gearLabel(sets, "c")]).toEqual(["裝備 1", "主力", ""]);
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

describe("套用", () => {
  it("一隻只套一套: 在別套的換過來, 拿掉的才刪, 本來就在的不動", () => {
    const byPair = new Map([["a", "s1"], ["b", "s1"], ["c", "s2"]]);
    expect(gearPairDiff(byPair, "s1", ["b", "c", "d"])).toEqual({ add: ["c", "d"], remove: ["a"] });
    expect(gearPairDiff(byPair, "s1", ["a", "b"])).toEqual({ add: [], remove: [] });
    expect(sql).toContain("primary key (user_id, pair_id)");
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
  it("比較表 (精簡 / 卡片) 與排刀側板同一個元件, 匯出圖畫同一個 2×2", () => {
    const cmp = read("src/app/gyms/[id]/members/compare-view.tsx");
    expect(cmp).toContain("footer: gear ? <GearLine gear={gear} /> : undefined");
    expect(cmp).toContain("<GearLine gear={item.gear}");
    expect(cmp).toContain("gears: g.rows.map(");
    expect(read("src/app/gyms/[id]/members/compare-image.ts")).toContain("GEAR_VALUE_KEYS.forEach(");
    expect(read("src/app/gyms/[id]/battles/[battleId]/battle-plan.tsx")).toContain("<GearLine gear={gear.of(m.id, p.pairId)} />");
  });

  it("側板: 只有自己的能換, 別人的只看得到 (管理員也是)", () => {
    expect(read("src/app/gyms/[id]/members/members-client.tsx")).toContain("gear={isSelf ? { mine: myGear } : { view: gymGear.of(memberId, panelPair.pairId) }}");
  });
});
