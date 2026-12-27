// 儲存 + 歷史紀錄 (2026-12-22 使用者:「不然很容易不小心動到 最好加個歷史紀錄功能」「點了以後 就可以無限編輯」)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { emptyDoc, type AxisDoc } from "@/lib/axis/doc";
import type { Cmd } from "@/lib/axis/engine-types";
import { axisDiff } from "@/lib/axis/history";
import { videoAxisPath, videoRow, AXIS_GONE, isAxisGone, updateAxis } from "@/lib/axis/rows";
import { insertCmd, moveCmd, patchCmd, removeCmd, replacePair } from "@/lib/axis/spans";

const c = (actor: number, moveId: number) => ({ actor, moveId }) as Cmd;
const base: AxisDoc = {
  ...emptyDoc("8110", 0),
  team: ["10000000000", "10110100000", "18000020000"].map((id) => ({ id, state: null, grid: null })),
  script: [c(0, 1), c(1, 2), c(2, 3), c(0, 1), { actor: 0, sync: true } as Cmd],
};
const video = { ...base, enemy: [{ t: 1, foe: 0, moveId: 9 }, { t: 5, foe: 0, moveId: 9 }] } as unknown as AxisDoc;

describe("改了什麼 (axisDiff)", () => {
  it("沒改 = 空的", () => expect(axisDiff(base, structuredClone(base))).toEqual([]));
  it("加 / 刪 / 換順序 / 微調", () => {
    expect(axisDiff(base, insertCmd(base, 2, c(1, 7)))).toEqual(["出招 +1"]);
    expect(axisDiff(base, removeCmd(base, 1))).toEqual(["出招 −1"]);
    expect(axisDiff(base, moveCmd(base, 0, 2))).toEqual(["順序 1 招"]);
    expect(axisDiff(base, patchCmd(base, 1, { target: 2 }))).toEqual(["微調 1 招"]);
  });
  it("影片軸改了出招 = 寫出對手改為自動", () => {
    expect(axisDiff(video, moveCmd(video, 0, 2))).toEqual(["順序 1 招", "對手改為自動"]);
  });
  it("練度 / 裝備 / 換拍組", () => {
    expect(axisDiff(base, { ...base, team: base.team.map((p, k) => (k ? p : { ...p, potential: 5 })) })).toEqual(["練度"]);
    expect(axisDiff(base, { ...base, gearSet: { flat: { stat: 1, move: 0, sync: 0 } } as never })).toEqual(["裝備"]);
    expect(axisDiff(base, replacePair(base, 1, "10250000000"))).toEqual(["拍組", "出招 −1"]);
  });
});

describe("影片軸不屬於任何人", () => {
  const read = (f: string) => readFileSync(f, "utf8");
  it("點開 = 那一份, 不是默默複製", () => {
    const home = read("src/components/axis/home/axes-home.tsx");
    expect(home).not.toMatch(/docFromVideo\(|onFork/);
    expect(read("src/components/axis/home/axis-card.tsx")).toContain("videoAxisPath(card.videoId)");
    const row = videoRow({ id: "abc", title: "t", mode: null, modeLabel: "", site: { dcId: video.dcId, stage: video.stage }, source: { url: "u", author: "頻道" }, score: 1, status: "", team: [], script: [], spans: [], hits: [], doc: video as never });
    expect(row).toMatchObject({ id: "v:abc", mine: false, videoUrl: "u", author: { displayName: "頻道" } });
    expect(videoAxisPath("a-B_1")).toBe("/axes/v-a-B_1");
  });
});

describe("排軸頁: 打開就能改, 按儲存才存 (2026-12-23 使用者:「反正不幫他存 或要存 要離開的時候提示他 那他就應該要可以隨便改」「一起改 該推翻的東西就要推翻」)", () => {
  const ed = readFileSync("src/components/axis/editor/axis-editor.tsx", "utf8").replace(/\r\n/g, "\n");
  const save = ed.slice(ed.indexOf("const saveMine ="), ed.indexOf("const settled ="));
  it("沒有編輯鎖 / 編輯前的視窗 / ?edit=1", () => {
    expect(ed).toContain("const editable = loggedIn;");
    expect(ed + readFileSync("src/components/axis/editor/save-bar.tsx", "utf8")).not.toMatch(/setEditing|EditGate|EditToggle|edit=1|將由系統重新安排/);
  });
  it("寫入出招只有一條路 = 按儲存 (沒有計時器自己存)", () => {
    expect(ed.match(/updateAxis\(sb/g)).toHaveLength(2);
    expect(save).toContain("updateAxis(sb, id, { doc: d,");
    expect(ed).toContain("updateAxis(sb, axisId, { title: meta.title, visibility: meta.visibility, note: meta.note, videoUrl: meta.videoUrl })");
  });
  it("改之前那一版先進歷史再蓋掉", () => {
    expect(save.indexOf("snapshotAxis")).toBeGreaterThan(0);
    expect(save.indexOf("snapshotAxis")).toBeLessThan(save.indexOf("updateAxis"));
  });
  it("還原歷史 = 放回畫面, 不寫資料庫", () => {
    const r = ed.slice(ed.indexOf("const restore ="), ed.indexOf("const customTitle"));
    expect(r).toContain("edit(() => v.doc)");
    expect(r).not.toMatch(/Axis\(sb/);
  });
  it("引擎換版後分數不一樣 = 直接換, 沒有「重算」要按 (12/23 使用者:「不用 直接換」「我不想再去按重算」)", () => {
    const fx = ed.slice(ed.indexOf("const settled ="), ed.indexOf("// 名稱 / 分享不算內容"));
    expect(fx).toContain("!dirty && !computing && calcDoc === doc"); // 沒按儲存的試排不可以寫進去
    expect(fx).toContain("if (!settled ||");
    expect(fx).not.toMatch(/savedScore !== score/);
    for (const f of ["src/components/axis/editor/axis-editor.tsx", "src/components/axis/editor/save-bar.tsx", "src/components/axis/home/axis-card.tsx"]) expect(readFileSync(f, "utf8"), f).not.toMatch(/「重算|>重算|"重算|RecalcButton/);
  });
  it("算的期間內容又存過 = 不寫 (舊分數不可以配到新內容); 沒算出分數也不寫", () => {
    const route = readFileSync("src/app/api/axis/[op]/route.ts", "utf8");
    expect(route).toContain("if (row.mine && out.score != null && !same) await saveAxisStats(sb, row.id, out, row.updatedAt);");
    expect(readFileSync("src/lib/axis/rows.ts", "utf8")).toContain('if (ifUpdatedAt) q = q.eq("updated_at", ifUpdatedAt);');
    expect(ed).toContain("engine: fp }, savedAt.current)"); // 改了又復原 / 這一頁存過之後也要帶
  });
});

describe("0095", () => {
  const sql = readFileSync("supabase/migrations/0095_axis_versions.sql", "utf8");
  it("留版本失敗不擋存檔; 每一支函式都收掉 public / anon", () => {
    expect(sql).toContain("exception when others then");
    for (const f of ["axis_version_push(uuid, jsonb, bigint, text) from public, anon, authenticated", "axis_versions_on_edit() from public, anon, authenticated", "snapshot_axis(uuid) from public, anon"]) expect(sql).toContain(f);
  });
});

describe("存的時候那一份已經被刪掉 (12/23 L75: 「未儲存」消失、哪裡都沒有存到)", () => {
  const sbOf = (rows: { updated_at: string }[]) => ({ from: () => ({ update: () => ({ eq: () => ({ select: async () => ({ data: rows, error: null }) }) }) }) }) as never;
  it("更新到 0 列 = 失敗, 不可以當成存好了", async () => {
    await expect(updateAxis(sbOf([]), "x", { title: "a" })).rejects.toThrow(AXIS_GONE);
    await updateAxis(sbOf([]), "x", { title: "a" }).catch((e) => expect(isAxisGone(e)).toBe(true));
    await expect(updateAxis(sbOf([{ updated_at: "t" }]), "x", { title: "a" })).resolves.toBe("t");
  });
});
