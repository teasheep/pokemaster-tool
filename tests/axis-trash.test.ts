// 「最近刪除」30 天 + 清單多選刪除 (0096, 2026-12-23)
import fs from "node:fs";
import { describe, expect, it } from "vitest";

import { deleteAxes, listTrash, restoreAxes, trashDaysLeft } from "@/lib/axis/rows";

const read = (f: string) => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const DAY = 86_400_000;

describe("最近刪除", () => {
  it("剩幾天: 剛刪 30, 最後一天 1", () => {
    const now = Date.parse("2026-12-23T04:00:00Z");
    const at = (ms: number) => trashDaysLeft(new Date(now - ms).toISOString(), now);
    expect([at(0), at(DAY * 1.5), at(DAY * 29.9), at(DAY * 31)]).toEqual([30, 29, 1, 1]);
    expect(at(-5000)).toBe(30); // 伺服器時鐘差一點
  });
  it("資料庫還沒套 0096 = null (不畫入口), 不丟例外", async () => {
    const sb = { rpc: async () => ({ data: null, error: { message: "no function" } }) };
    expect(await listTrash(sb as never, 0)).toBeNull();
  });
  it("還原只回真的還原的; 一份都沒選就不送刪除", async () => {
    const sb = { rpc: async (_: string, a: { p_id: string }) => ({ data: a.p_id === "a" }), from: () => { throw new Error("不該送"); } };
    expect(await restoreAxes(sb as never, ["a", "b"])).toEqual(["a"]);
    await deleteAxes(sb as never, []);
  });
  it("migration: 刪之前搬 (分享與歷史還在), 只有本人叫得到, 刪帳號不留", () => {
    const sql = read("supabase/migrations/0096_axis_trash.sql");
    expect(sql).toMatch(/before delete on public\.axes/);
    expect(sql).toContain("references auth.users(id) on delete cascade");
    expect(sql).toContain("if exists (select 1 from auth.users u where u.id = old.user_id)");
    for (const f of ["my_axis_trash()", "restore_axis(uuid)"]) expect(sql).toContain(`revoke all on function public.${f} from public, anon;`);
    for (const f of ["axis_trash_purge()", "axes_to_trash()"]) expect(sql).toContain(`revoke all on function public.${f} from public, anon, authenticated;`);
    expect(sql).not.toMatch(/create policy/);
  });
  it("多選: 只刪看得到的, 刪除按兩下", () => {
    const src = read("src/components/axis/home/axes-home.tsx");
    expect(src).toContain("const chosen = selecting ? onPage.filter((c) => picked.has(c.key)) : [];");
    expect(src).toContain("(armed ? void remove(chosen) : setArmed(true))");
  });
});
