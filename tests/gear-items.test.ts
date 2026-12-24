// 裝備清單 (0099, 2026-12-24): 一筆一件, 只有自己看得到, 不計入比較與選人
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { GEAR_MAX, GEAR_SLOTS, type SkillGearData } from "@/lib/axis/skill-gear";
import { applyItems, ITEM_STATS, itemEmpty, itemFromDb, itemPiece, itemToDb, matchItem, snapStat, withPiece, withSlot, type GearItem } from "@/lib/pairs/gear-items";

const read = (f: string) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const sql = read("supabase/migrations/0099_gear_items.sql").replace(/--.*$/gm, "");
const data = JSON.parse(read("src/data/skill-gear.json")) as SkillGearData;
const tag = (n: string) => data.tags.find((t) => t.name === n)!.id;
const item = (x: Partial<GearItem> = {}): GearItem => ({ id: "a", slot: "Bracelet", tags: [], stats: {}, skills: [], at: "1", ...x });

describe("數字照遊戲", () => {
  it("資料庫的上限 = 遊戲資料裡這一項最大的那個部位; 全部是 5 的倍數; 主題 / 白值 / 詞條各最多 3", () => {
    for (const k of ITEM_STATS) {
      const max = Math.max(...GEAR_SLOTS.flatMap((s) => data.stats[s].filter((r) => r.stat === k).map((r) => r.max)));
      expect(sql, k).toContain(`check (${k} between 0 and ${max} and ${k} % 5 = 0)`);
    }
    for (const s of GEAR_SLOTS) for (const r of data.stats[s]) expect([r.min % 5, r.max % 5]).toEqual([0, 0]);
    expect(sql).toContain(`cardinality(tags) <= ${GEAR_MAX.tags}`);
    expect(sql).toContain(`cardinality(skills) <= ${GEAR_MAX.skills}`);
    expect(sql).toMatch(new RegExp(`num_nonnulls[\\s\\S]*<= ${GEAR_MAX.stats}\\)`));
  });

  it("打字進到 5 的倍數, 不低於下限; 空白 / 0 = 沒有這一項", () => {
    const r = { min: 40, max: 80 };
    expect([snapStat(63, r), snapStat(12, r), snapStat(999, r), snapStat(0, r), snapStat(NaN, r)]).toEqual([65, 40, 80, 0, 0]);
  });

  it("換部位: 新的部位抽不到的白值拿掉, 主題與詞條留著", () => {
    const x = item({ stats: { atk: 80, hp: 20 }, tags: [tag("火")], skills: [30010101] });
    expect(withSlot(x, "Bandana", data.stats)).toMatchObject({ slot: "Bandana", stats: { hp: 20 }, tags: [tag("火")], skills: [30010101] });
    expect(withSlot(x, "Pin", data.stats).stats).toEqual({});
  });
});

describe("清單", () => {
  it("資料庫來回不變; 編輯器來回不變 (0 = 拿掉那一項)", () => {
    const x = item({ slot: "Pin", stats: { hp: 45, spd: 15 }, tags: [tag("關都"), tag("毒")], skills: [30010101, 30010101] });
    expect(itemFromDb(itemToDb(x))).toEqual(x);
    expect(withPiece(x, itemPiece(x))).toEqual(x);
    expect(withPiece(x, { ...itemPiece(x), stats: { hp: 0, spd: 15 } }).stats).toEqual({ spd: 15 });
    expect([itemEmpty(item()), itemEmpty(x)]).toEqual([true, false]);
  });

  it("新的在前面; 刪掉又復原的回到原位", () => {
    const l = [item({ id: "c", at: "3" }), item({ id: "b", at: "2" }), item({ id: "a", at: "1" })];
    expect(applyItems([...l].reverse(), {}).map((x) => x.id)).toEqual(["c", "b", "a"]);
    const gone = applyItems(l, { b: null });
    expect(gone.map((x) => x.id)).toEqual(["c", "a"]);
    expect(applyItems(gone, { b: l[1]! }).map((x) => x.id)).toEqual(["c", "b", "a"]);
  });

  it("篩選: 部位 + 主題 (同一排 = 或, 不同排 = 且) + 搜尋 (空格 = 都要有)", () => {
    const s = data.skills.find((k) => k.name === "物理招式威力提升1%")!;
    const x = item({ tags: [tag("火"), tag("關都")], stats: { atk: 80 }, skills: [s.id] });
    const f = (slot: "all" | "Pin", tags: string[], query = "") => matchItem(x, { slot, tags: new Set(tags.map(tag)), query }, data);
    expect([f("all", []), f("Pin", []), f("all", ["火", "水"]), f("all", ["火", "城都"]), f("all", [], "關都 物理"), f("all", [], "關都 特殊招式")]).toEqual([true, false, true, false, true, false]);
  });
});

describe("只有自己看得到, 不計入比較與選人", () => {
  it("表只有本人; 沒有給道館看的函式; 不動別的表", () => {
    expect(sql).toContain("for all using (user_id = auth.uid()) with check (user_id = auth.uid())");
    expect(sql).toContain("enable row level security");
    expect(sql).toContain("revoke all on public.user_gear_items from anon");
    expect(sql).not.toMatch(/create (or replace )?function|gym_|drop table/);
    for (const t of sql.matchAll(/alter table (?:public\.)?(\w+)/g)) expect(t[1]).toBe("user_gear_items");
  });

  it("道館 / 拍組側板 / 匯出都不讀它", () => {
    for (const f of ["src/app/gyms/[id]/members/compare-view.tsx", "src/app/gyms/[id]/members/compare-image.ts", "src/app/gyms/[id]/members/members-client.tsx", "src/app/gyms/[id]/battles/[battleId]/battle-plan.tsx", "src/components/pair-edit-panel.tsx", "src/app/api/export/route.ts"])
      expect(read(f), f).not.toMatch(/gear-items|user_gear_items/);
  });

  it("改了就存: 合併 + 同一條隊, 先寫再刪; 還沒存完離開會提醒", () => {
    const src = read("src/lib/pairs/use-gear-items.ts");
    expect(src).toContain("useCoalescedWrite<ItemPatch>(flush, merge)");
    expect(src).toMatch(/^let queue: Promise<void>/m);
    expect(src.indexOf(".upsert(")).toBeLessThan(src.indexOf(".delete()"));
    expect(src).toContain("if (waiting.current || sending > 0) e.preventDefault();");
  });
});
