// 拍組的裝備 (0098, 2026-12-23): 一套 = 招式 % / 拍招 % / 物攻 / 特攻, 套用到幾組拍組
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { FLAT_MAX } from "@/lib/axis/gear-set";
import { cleanGear, GEAR_NAME_MAX, gearFromFlat, gearMissing, gearPairDiff, gearParts, gearTitle, gearToFlat } from "@/lib/pairs/gear";

const read = (f: string) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const sql = read("supabase/migrations/0098_pair_gear.sql");

describe("裝備的數字", () => {
  it("上限只有一份 (排軸的 FLAT_MAX), 資料庫的 check 是同一組數字", () => {
    expect(sql).toContain(`check (move_pct between 0 and ${FLAT_MAX.pct})`);
    expect(sql).toContain(`check (sync_pct between 0 and ${FLAT_MAX.pct})`);
    expect(sql).toContain(`check (move_pct + sync_pct <= ${FLAT_MAX.pct})`);
    expect(sql).toContain(`check (atk between 0 and ${FLAT_MAX.stat})`);
    expect(sql).toContain(`check (spa between 0 and ${FLAT_MAX.stat})`);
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

  it("只寫有填的", () => {
    expect(gearParts({ move: 9, sync: 36, atk: 100, spa: 0 }).map((p) => `${p.short} ${p.value}`)).toEqual(["招 9", "拍 36", "物攻 100"]);
    expect(gearTitle({ move: 0, sync: 0, atk: 40, spa: 0 })).toBe("物攻 +40");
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
  it("比較表 (精簡 / 卡片) 與排刀側板同一個元件, 匯出圖同一份 gearParts", () => {
    const cmp = read("src/app/gyms/[id]/members/compare-view.tsx");
    expect(cmp).toContain("footer: gear ? <GearLine gear={gear} /> : undefined");
    expect(cmp).toContain("<GearLine gear={item.gear}");
    expect(cmp).toContain("gears: g.rows.map(");
    expect(read("src/app/gyms/[id]/members/compare-image.ts")).toContain("gearParts(gear)");
    expect(read("src/app/gyms/[id]/battles/[battleId]/battle-plan.tsx")).toContain("<GearLine gear={gear.of(m.id, p.pairId)} />");
  });

  it("側板: 只有自己的能換, 別人的只看得到 (管理員也是)", () => {
    expect(read("src/app/gyms/[id]/members/members-client.tsx")).toContain("gear={isSelf ? { mine: myGear } : { view: gymGear.of(memberId, panelPair.pairId) }}");
  });
});
