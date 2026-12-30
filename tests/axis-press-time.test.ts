// 影片上幾秒排進 NEXT (script[i].pt): 引擎拿來判斷場地到期時那一招算不算「已經按好」。
//   網站要一路帶到引擎 (影片軸 → 存成自己的 → 送引擎), 不然存下來的分數會跟影片軸不一樣; 前面的出招改過就不準了, 要拿掉 (2026-12-30)
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { docFromVideo, normalizeDoc, type AxisDoc } from "@/lib/axis/doc";
import { toRunBody } from "@/lib/axis/engine";
import { insertCmd, moveCmd, patchCmd, removeCmd, replacePair } from "@/lib/axis/spans";

const base = {
  v: 1, dcId: "8080", stage: 0,
  team: [{ id: "10000000000", state: null, grid: null }, { id: "10001000000", state: null, grid: null }],
  orders: [], spans: [], vtKind: "act",
  script: [
    { actor: 0, moveId: 1, vt: 10 },
    { actor: 1, moveId: 2, vt: 20, pt: 12.5 },
    { actor: 0, moveId: 3, vt: 30 },
    { actor: 1, moveId: 4, vt: 40, pt: 31 },
  ],
  enemy: [{ t: 25, foe: 0, moveId: 9, after: 1 }],
};
const doc = () => normalizeDoc(base)!;
const pts = (d: AxisDoc) => d.script.map((c) => c.pt ?? null);

describe("影片上按下去的秒數", () => {
  it("影片軸 → 自己的一份 → 再讀進來 → 送引擎, 一路都在", () => {
    const mine = docFromVideo({ id: "v", site: { dcId: "8080", stage: 0 }, team: [], script: [], doc: base } as never)!;
    expect(pts(mine)).toEqual([null, 12.5, null, 31]);
    const again = normalizeDoc(JSON.parse(JSON.stringify(mine)))!;
    expect(pts(again)).toEqual([null, 12.5, null, 31]);
    const sent = toRunBody(again, again.team.map((p) => ({ id: p.id, state: {}, grid: [] })) as never, null)!.script as { pt?: number; vt?: number }[];
    expect(sent.map((c) => c.pt ?? null)).toEqual([null, 12.5, null, 31]);
    expect(sent.every((c) => c.vt === undefined)).toBe(true);
  });
  it("讀不懂的拿掉 (上限跟引擎一樣)", () => {
    const bad = [-1, 601, "12", null, NaN].map((pt) => normalizeDoc({ ...base, script: [{ actor: 0, moveId: 1, pt }] })!.script[0]);
    expect(bad.every((c) => !("pt" in c) || c.pt == null)).toBe(true);
  });
  it("加在最後 / 只改那一招的開關: 都留著", () => {
    expect(pts(insertCmd(doc(), 4, { actor: 0, moveId: 1 }))).toEqual([null, 12.5, null, 31, null]);
    expect(pts(patchCmd(doc(), 1, { crit: true }))).toEqual([null, 12.5, null, 31]);
  });
  it("插招 / 刪招 / 換位置: 從改的地方開始拿掉, 前面的留著; 影片對照秒數照舊跟著那一招", () => {
    const ins = insertCmd(doc(), 2, { actor: 0, moveId: 1 });
    expect(pts(ins)).toEqual([null, 12.5, null, null, null]);
    expect(ins.script[4].vt).toBe(40);
    expect(pts(removeCmd(doc(), 0))).toEqual([null, null, null]);
    expect(pts(removeCmd(doc(), 2))).toEqual([null, 12.5, null]);
    expect(pts(moveCmd(doc(), 3, 2))).toEqual([null, 12.5, null, null]);
    expect(pts(moveCmd(doc(), 0, 3))).toEqual([null, null, null, null]);
  });
  it("換掉一對: 對手改照系統, 全部拿掉", () => {
    expect(pts(replacePair(doc(), 0, "10002000000"))).toEqual([null, null]);
  });
});

// 旁邊有引擎的電腦才跑 (引擎不在這個 repo): 真的一支影片軸, 存成自己的那一份分數要跟影片軸一樣
const ROOT = path.resolve(process.env.ENGINE_ROOT ?? "../poma-sim"), FILE = path.join(ROOT, "data/axes/video/yt_ufiZlG5OSLM.json");
describe.skipIf(!existsSync(FILE) || !existsSync(path.join(ROOT, "lab/run.mjs")))("真的引擎: ufiZlG5OSLM", () => {
  it("影片軸 → 存成自己的 → 送引擎, 分數一樣; 少了按下去的秒數就不一樣", async () => {
    const { labTeam, labRun, checkLab } = await import(/* @vite-ignore */ pathToFileURL(path.join(ROOT, "lab/run.mjs")).href);
    const raw = JSON.parse(readFileSync(FILE, "utf8")).doc;
    const score = (d: AxisDoc): number => labRun(checkLab(JSON.parse(JSON.stringify(toRunBody(d, labTeam(d.dcId, d.stage, d.team), null))))).score;
    const video = normalizeDoc(raw)!, mine = normalizeDoc(JSON.parse(JSON.stringify(docFromVideo({ id: "v", site: { dcId: raw.dcId, stage: raw.stage }, team: [], script: [], doc: raw } as never))))!;
    expect(mine.script.filter((c) => c.pt != null)).toHaveLength(2);
    expect(score(mine)).toBe(score(video));
    // 在前面插一招再拿掉 = 後面的按下時間不準了, 引擎照自己推的算 (不會一直用舊的)
    expect(removeCmd(insertCmd(mine, 0, mine.script[0]), 0).script.some((c) => c.pt != null)).toBe(false);
    expect(score({ ...mine, script: mine.script.map(({ pt: _pt, ...c }) => c) })).toBeLessThan(score(video)); // eslint-disable-line @typescript-eslint/no-unused-vars
  }, 60_000);
});
