// 編輯鎖 + 歷史紀錄 (2026-12-22 使用者:「不然很容易不小心動到 最好加個歷史紀錄功能」「點了以後 就可以無限編輯」)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { emptyDoc, type AxisDoc } from "@/lib/axis/doc";
import type { Cmd } from "@/lib/axis/engine-types";
import { axisDiff } from "@/lib/axis/history";
import { videoAxisPath, videoRow } from "@/lib/axis/rows";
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

describe("改得動的只有自己的軸 (2026-12-23 使用者:「影片軸跟道館軸 我應該動不了才對」「現在跳視窗正確」)", () => {
  const read = (f: string) => readFileSync(f, "utf8");
  it("影片軸點開 = 唯讀的那一份, 不是默默複製", () => {
    const home = read("src/components/axis/home/axes-home.tsx");
    expect(home).not.toMatch(/docFromVideo\(|onFork/);
    expect(read("src/components/axis/home/axis-card.tsx")).toContain("videoAxisPath(card.videoId)");
    const row = videoRow({ id: "abc", title: "t", mode: null, modeLabel: "", site: { dcId: video.dcId, stage: video.stage }, source: { url: "u", author: "頻道" }, score: 1, status: "", team: [], script: [], spans: [], hits: [], doc: video as never });
    expect(row).toMatchObject({ id: "v:abc", mine: false, videoUrl: "u", author: { displayName: "頻道" } });
    expect(videoAxisPath("a-B_1")).toBe("/axes/v-a-B_1");
  });
  it("自己的軸按編輯 = 跳一次視窗, 只有一句", () => {
    expect(read("src/components/axis/editor/axis-editor.tsx")).toContain("onEdit={() => setGateOpen(true)}");
    const gate = read("src/components/axis/editor/edit-gate.tsx");
    expect(gate).toContain("變更出招後，對手的招式將由系統重新安排。");
    const dlg = gate.slice(gate.indexOf("export function EditGateDialog"), gate.indexOf("export function SavedCopyDialog"));
    expect(dlg.match(/<p /g)).toHaveLength(1);
    expect(gate).not.toContain("<li");
  });
});

describe("排軸頁", () => {
  const ed = readFileSync("src/components/axis/editor/axis-editor.tsx", "utf8").replace(/\r\n/g, "\n");
  it("自己的軸打開是鎖著的 (還沒有出招的除外), 按開始編輯才能改", () => {
    expect(ed).toContain("useState(row.mine && (startEditing || row.doc.script.length === 0))");
    expect(ed).toContain("const editable = row.mine ? editing : loggedIn;");
  });
  it("另存一份來改 = 新的那一份直接可以改, 不再跳一次視窗", () => {
    expect(ed).toContain('void fork();');
    expect(ed).toContain('router.push(`/axes/${id}?edit=1`)');
    expect(ed).toContain('guard.go({ href: `/axes/${id}?edit=1` })');
    expect(ed).toContain("useUrlState({ edit: null })");
    expect(readFileSync("src/app/axes/[id]/page.tsx", "utf8")).toContain('startEditing={edit === "1"}');
  });
  it("鎖回去之後還沒存的照樣會存 (自動存檔看是不是自己的, 不看鎖)", () => {
    expect(ed).toContain("if (!row.mine || !touched.current) return;");
  });
  it("只改名稱 / 分享不送 doc 與分數", () => {
    expect(ed).toContain("...(docTouched.current ? { doc, score, engine: fp");
  });
  it("引擎更新過、分數不一樣時不自動蓋掉存的分數 (排軸頁與清單的明細都是)", () => {
    expect(ed).toContain("row.score !== Math.round(score)) return;");
    expect(readFileSync("src/app/api/axis/[op]/route.ts", "utf8")).toContain("row.score == null || row.score === Math.round(out.score");
  });
  it("還原之前先留現在這一版, 留不成就不還原", () => {
    const r = ed.slice(ed.indexOf("const restore = async"), ed.indexOf("已還原"));
    expect(r.indexOf("snapshotAxis")).toBeGreaterThan(0);
    expect(r.indexOf("snapshotAxis")).toBeLessThan(r.indexOf("edit(() => v.doc)"));
  });
});

describe("0095", () => {
  const sql = readFileSync("supabase/migrations/0095_axis_versions.sql", "utf8");
  it("留版本失敗不擋存檔; 每一支函式都收掉 public / anon", () => {
    expect(sql).toContain("exception when others then");
    for (const f of ["axis_version_push(uuid, jsonb, bigint, text) from public, anon, authenticated", "axis_versions_on_edit() from public, anon, authenticated", "snapshot_axis(uuid) from public, anon"]) expect(sql).toContain(f);
  });
});
