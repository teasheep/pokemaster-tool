// 對手的招上下移 (2026-12-13 使用者:「時機 那個詞跟邏輯也很怪 不需要吧 就讓使用者可以手動調整對手的招式上下就好」)
//   after = 排在我方第 after 招之後 (−1 = 開場); AI 軸存 enemyEdit[].after, 影片軸存 doc.enemy[j].after (sim xlwf / 引擎 7e64b713)
//   「照影片晚按」(waitUntil) / 「等對面出招」(waitFoe) 整個拿掉, 碼錶 (當作有出手) 留在那一列本身
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { emptyDoc, enemyForRun, normalizeDoc, type AxisDoc } from "@/lib/axis/doc";
import { toRunBody } from "@/lib/axis/engine";
import type { EnginePair } from "@/lib/axis/engine-types";
import { addFoe, addVideoFoe, canResetFoe, dragAddedFoe, dragAiFoe, dragVideoFoe, editsMove, enemyFollowOf, sentFoes, unplayedFoes, takeoverAt, moveVideoFoe, movedAfters, removeVideoFoe, resetVideoFoe, setFoeAfter, shiftFoeAfter, videoFoeIndex, vtAfters } from "@/lib/axis/foe-order";
import { insertCmd, moveCmd, patchCmd, removeCmd, removePair, replacePair } from "@/lib/axis/spans";

const base = emptyDoc("gvg-8110-4-4-2", 0);
const four = [0, 1, 2, 0].map((actor) => ({ actor, moveId: 1 }));

describe("我方插一招 / 刪一招, 對手移過的位置跟著挪 (shiftFoeAfter)", () => {
  const doc: AxisDoc = { ...base, script: four, enemyEdit: [{ foe: 0, n: 0, after: -1 }, { foe: 1, n: 0, after: 1 }, { foe: 2, n: 0, moveId: 9 }, { foe: 0, n: 1, after: 3 }] };
  it("插在第 1 招: after ≥ 1 的 +1, 沒有 after 的不動", () => {
    expect(shiftFoeAfter(doc, { insert: 1 }).enemyEdit!.map((e) => e.after)).toEqual([-1, 2, undefined, 4]);
  });
  it("刪第 1 招: after ≥ 1 的 −1 (== 1 的變成接在前一招後面), 最小 −1", () => {
    expect(shiftFoeAfter(doc, { remove: 1 }).enemyEdit!.map((e) => e.after)).toEqual([-1, 0, undefined, 2]);
    const head: AxisDoc = { ...doc, enemyEdit: [{ foe: 0, n: 0, after: 0 }] };
    expect(shiftFoeAfter(head, { remove: 0 }).enemyEdit![0]!.after).toBe(-1);
  });
  it("接在 spans 的 insertCmd / removeCmd 上; 我方的招換位置不動錨點", () => {
    expect(insertCmd(doc, 1, { actor: 1, moveId: 2 }).enemyEdit!.map((e) => e.after)).toEqual([-1, 2, undefined, 4]);
    expect(removeCmd(doc, 1).enemyEdit!.map((e) => e.after)).toEqual([-1, 0, undefined, 2]);
    expect(moveCmd(doc, 0, 2).enemyEdit).toEqual(doc.enemyEdit);
  });
});

describe("AI 軸: enemyEdit 的 after (setFoeAfter)", () => {
  it("可以只有 after (招式照 AI); 改過招式的那一格留著招式", () => {
    const a = setFoeAfter(base, 1, 2, 3);
    expect(a.enemyEdit).toEqual([{ foe: 1, n: 2, after: 3 }]);
    const b = setFoeAfter({ ...base, enemyEdit: [{ foe: 1, n: 2, moveId: 7 }, { foe: 0, n: 0, skip: "para" }] }, 1, 2, -1);
    expect(b.enemyEdit).toEqual([{ foe: 0, n: 0, skip: "para" }, { foe: 1, n: 2, moveId: 7, after: -1 }]);
  });
  it("改回 (null): 只有位置的整筆拿掉, 有招式的留招式; 全空 = 沒有 enemyEdit", () => {
    expect(setFoeAfter(setFoeAfter(base, 1, 2, 3), 1, 2, null).enemyEdit).toBeUndefined();
    expect(setFoeAfter({ ...base, enemyEdit: [{ foe: 1, n: 2, moveId: 7, after: 3 }] }, 1, 2, null).enemyEdit).toEqual([{ foe: 1, n: 2, moveId: 7 }]);
  });
  it("「已改 / 沒生效」只講招式: 只移了位置的不算", () => {
    expect(editsMove({ foe: 0, n: 0, after: 1 })).toBe(false);
    expect(editsMove({ foe: 0, n: 0, moveId: 1 })).toBe(true);
    expect(editsMove({ foe: 0, n: 0, skip: "flinch", after: 1 })).toBe(true);
    expect(editsMove(undefined)).toBe(false);
  });
  it("送引擎: 只有 after 的那一筆照送", () => {
    const pairs = ["1", "2", "3"].map((id) => ({ id, state: { level: 200, bonusLevel: 5, currentRarity: 5, exRoleEnabled: false }, potential: null, grid: [] })) as unknown as EnginePair[];
    const doc = setFoeAfter({ ...base, script: four, team: pairs.map((p) => ({ id: p.id, state: null, grid: null })) }, 0, 1, 2);
    expect(toRunBody(doc, pairs, null)!.enemyEdit).toEqual([{ foe: 0, n: 1, after: 2 }]);
  });
});

describe("讀進來 (normalizeDoc)", () => {
  it("舊的 waitUntil / waitFoe 丟掉 (線上 30 份一份都沒用到), 碼錶 force 留著", () => {
    const team = [{ id: "a", state: null, grid: null }, { id: "b", state: null, grid: null }];
    const d = normalizeDoc({ ...base, team, script: [{ actor: 0, moveId: 1, waitUntil: 12.5, force: true }, { actor: 1, moveId: 2, waitFoe: true }] })!;
    expect(d.script).toEqual([{ actor: 0, moveId: 1, force: true }, { actor: 1, moveId: 2 }]);
  });
  it("enemyEdit: 只有 after 的留著; after 不合法的丟掉那一欄; 什麼都沒有的整筆丟", () => {
    const d = normalizeDoc({ ...base, enemyEdit: [{ foe: 0, n: 1, after: 2 }, { foe: 1, n: 0, moveId: 3, after: -2 }, { foe: 2, n: 0, after: "x" }, { foe: 2, n: 1, skip: "para", junk: 1 }] })!;
    expect(d.enemyEdit).toEqual([{ foe: 0, n: 1, after: 2 }, { foe: 1, n: 0, moveId: 3 }, { foe: 2, n: 1, skip: "para" }]);
  });
  it("影片的 enemy: pinned 只在有 after 時留", () => {
    const d = normalizeDoc({ ...base, enemy: [{ t: 1, foe: 0, moveId: 1, after: 0, pinned: true }, { t: 2, foe: 1, moveId: 2, pinned: true }, { t: 3, foe: 0, moveId: 1, after: 1, pinned: "yes" }] })!;
    expect(d.enemy).toEqual([{ t: 1, foe: 0, moveId: 1, after: 0, pinned: true }, { t: 2, foe: 1, moveId: 2 }, { t: 3, foe: 0, moveId: 1, after: 1 }]);
  });
});

describe("影片軸: doc.enemy 的 after", () => {
  const vdoc: AxisDoc = {
    ...base,
    script: [{ actor: 0, moveId: 1, vt: 14 }, { actor: 1, moveId: 2, vt: 20 }, { actor: 2, moveId: 1, vt: 40 }],
    enemy: [{ t: 10, foe: 0, moveId: 1 }, { t: 30, foe: 1, moveId: 2 }, { t: 35, foe: 0, moveId: 3 }, { t: 50, foe: 1, sync: true }],
  };
  it("沒移過: 照 vt 推 (存著的 after 不看 —— sim 寫進 doc 的有一份跟 vt 推的不一樣)", () => {
    expect(vtAfters(vdoc)).toEqual([-1, 1, 1, 2]);
    expect(enemyForRun({ ...vdoc, enemy: vdoc.enemy!.map((e) => ({ ...e, after: 0 })) })!.map((e) => e.after)).toEqual([-1, 1, 1, 2]);
    expect(movedAfters(vdoc)).toBeNull();
  });
  it("第一次移: 整份補上 after (照 vt), 移的那一筆 pinned, 陣列照 after 排 (穩定); 送引擎照存的、不送 pinned", () => {
    const m = moveVideoFoe(vdoc, 2, 0, []);
    expect(m.enemy!.map((e) => [e.t, e.after, !!e.pinned])).toEqual([[10, -1, false], [35, 0, true], [30, 1, false], [50, 2, false]]);
    const sent = enemyForRun(m)!;
    expect(sent.map((e) => e.after)).toEqual([-1, 0, 1, 2]);
    expect(sent.some((e) => "pinned" in e)).toBe(false);
  });
  it("移過之後照存的 (不再看 vt); 同一隻的先後不會被換掉", () => {
    const m2 = moveVideoFoe(moveVideoFoe(vdoc, 2, 0, []), 3, 0, []);
    expect(m2.enemy!.map((e) => [e.t, e.after])).toEqual([[10, -1], [35, 0], [50, 0], [30, 1]]);
  });
  it("我方有一招沒有 vt: 第一次移照畫面上的位置 (對不到的接前一筆)", () => {
    const untimed: AxisDoc = { ...vdoc, script: vdoc.script.map(({ vt: _v, ...c }) => c) }; // eslint-disable-line @typescript-eslint/no-unused-vars
    const m = moveVideoFoe(untimed, 3, 1, [0, 1, null, 2]);
    expect(m.enemy!.map((e) => [e.t, e.after])).toEqual([[10, 0], [30, 1], [35, 1], [50, 1]]);
  });
  it("改回照影片: 只剩這一筆移過 = 整份拿掉存的; 還有別的 = 這一筆回到 vt 推的位置", () => {
    const m = moveVideoFoe(vdoc, 2, 0, []);
    expect(resetVideoFoe(m, 1).enemy!.every((e) => !("after" in e) && !("pinned" in e))).toBe(true);
    const m2 = moveVideoFoe(m, 3, 0, []);
    const r = resetVideoFoe(m2, m2.enemy!.findIndex((e) => e.t === 35));
    expect(r.enemy!.map((e) => [e.t, e.after, !!e.pinned])).toEqual([[10, -1, false], [50, 0, true], [30, 1, false], [35, 1, false]]);
  });
  it("引擎回的 foes 對回 doc.enemy: 同一隻的第 k 次 = 那一隻的第 k 筆", () => {
    expect(videoFoeIndex(vdoc, [{ foe: 0 }, { foe: 1 }, { foe: 0 }, { foe: 1 }])).toEqual([0, 1, 2, 3]);
    expect(videoFoeIndex(vdoc, [{ foe: 1 }, { foe: 0 }, { foe: 2 }])).toEqual([1, 0, null]);
  });
});

describe("畫面: 拿掉「時機」, 對手那一列上下移 = 拖曳 (12/14 拿掉往前 / 往後)", () => {
  const list = readFileSync("src/components/axis/editor/axis-list.tsx", "utf8");
  const card = readFileSync("src/components/axis/editor/axis-card-image.ts", "utf8");
  const foeLine = list.slice(list.indexOf("function FoeLine("), list.indexOf("function RowDetail("));
  it("沒有「時機」那一區, 也沒有照影片晚按 / 等對面出招 (註解不算)", () => {
    const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    for (const src of [list, card].map(code)) {
      expect(src).not.toMatch(/時機|照影片晚按|等對面出招|waitUntil|waitFoe/);
    }
    expect(list).not.toMatch(/<Section label="時機">/);
  });
  it("碼錶 (當作有出手) 留在那一列本身: 桌機點開的那一列 + 手機抽屜的標題那一列", () => {
    expect(list).toContain("toggles={open && !narrow ? forceToggle(i) : [...randomOf(i), ...chipsOf(i, false)]}");
    expect(list).toContain("extra={forceToggle(i, 17)}");
  });
  it("對手那一列: 沒有往前 / 往後, 拖曳 (onDragStart) 落在我方第幾招後面 = foeMover", () => {
    expect(foeLine).not.toContain("<ArrowUp");
    expect(foeLine).not.toContain("<ArrowDown");
    expect(foeLine).toContain("onPointerDown={onDragStart}");
    expect(list).toContain('onDragStart={editable && foeMover(x) ? (e) => dragStart(e, { kind: "foe", key: x.key, gap: gapOf.get(x.key) ?? -1 }) : undefined}');
    expect(list).toMatch(/if \(to === src\.gap\) return;[\s\S]{0,200}foeMover\(x\)\?\.\(to\)/);
  });
  it("引擎有給 after 就照它擺 (不自己比時間); 移過的畫琥珀點", () => {
    expect(list).toContain("er.every((e) => Number.isInteger(e.after))");
    expect(foeLine).toContain('{it.pinned && <span className="size-1.5 shrink-0 rounded-full bg-amber-500" aria-label="已移動" />}');
  });
});

describe("影片軸改我方的出招: 對手照影片 (12/23 使用者:「有影片就照影片」)", () => {
  // 影片: 我方 10 / 20 / 40 秒三招; 對手 5 (開場) / 25 / 30 (第 2 招後) / 50 秒 (第 3 招後)
  const v: AxisDoc = {
    ...base, vtKind: "act", team: [{ id: "a", state: null, grid: null }, { id: "b", state: null, grid: null }],
    script: [{ actor: 0, moveId: 1, vt: 10 }, { actor: 1, moveId: 2, vt: 20 }, { actor: 0, moveId: 3, vt: 40 }],
    enemy: [{ t: 5, foe: 0, moveId: 1 }, { t: 25, foe: 1, moveId: 2 }, { t: 30, foe: 0, moveId: 3 }, { t: 50, foe: 1, sync: true }],
  };
  const at = (d: AxisDoc) => enemyForRun(d)?.map((e) => e.after);
  const cmd = { actor: 1, moveId: 9 };
  it("沒改過 = 不標、送出去的跟以前一樣", () => {
    expect(at(v)).toEqual([-1, 1, 1, 2]);
    expect(normalizeDoc(v)!.enemyEdited).toBeUndefined();
  });
  it("加 / 刪 / 移 / 改一招: 一動都不少, 位置跟著挪", () => {
    expect(at(insertCmd(v, 1, cmd))).toEqual([-1, 2, 2, 3]);
    expect(at(insertCmd(v, 3, cmd))).toEqual([-1, 1, 1, 2]); // 加在最後: 對手的排在它前面
    expect(at(removeCmd(v, 0))).toEqual([-1, 0, 0, 1]);
    expect(at(removeCmd(v, 1))).toEqual([-1, 0, 0, 1]);
    expect(at(moveCmd(v, 0, 2))).toEqual([-1, 1, 1, 2]);
    expect(at(patchCmd(v, 1, { target: 2 }))).toEqual([-1, 1, 1, 2]);
    for (const d of [insertCmd(v, 1, cmd), removeCmd(v, 0), moveCmd(v, 0, 2), patchCmd(v, 1, { target: 2 })]) expect(d.enemyEdited).toBe(true);
    let d = v;
    for (let i = 0; i < 3; i++) d = removeCmd(d, 0);
    expect(at(d)).toEqual([-1, -1, -1, -1]);
  });
  it("連改好幾次, 存檔重開 (normalizeDoc) 送出去的一模一樣", () => {
    const d = moveCmd(removeCmd(insertCmd(insertCmd(v, 0, cmd), 4, cmd), 2), 0, 2);
    const again = normalizeDoc(JSON.parse(JSON.stringify(d)))!;
    expect(again.enemyEdited).toBe(true);
    expect(enemyForRun(again)).toEqual(enemyForRun(d));
    expect(enemyForRun(d)!.every((e) => !("enemyEdited" in e) && !("pinned" in e))).toBe(true);
  });
  it("使用者加的 / 拿掉的 / 移過的留著, 位置一起挪", () => {
    const mine = addVideoFoe(removeVideoFoe(moveVideoFoe(v, 1, 0, []), 0), { t: 41, foe: 2, moveId: 7 }, 2, []);
    const d = insertCmd(mine, 0, cmd);
    expect(d.enemy!.map((e) => [e.t, e.after, !!e.pinned, !!e.added])).toEqual(mine.enemy!.map((e) => [e.t, e.after! + 1, !!e.pinned, !!e.added]));
    expect(normalizeDoc(d)!.enemy).toEqual(d.enemy);
  });
  it("改過之後按「照影片」: 只動那一筆, 回到影片上的位置 (算上自己加的招)", () => {
    const d = insertCmd(v, 1, cmd); // 對手 25 秒那一動: 影片第 2 招後 = 現在第 3 招後 (序號 2)
    const m = moveVideoFoe(d, 1, 0, []);
    const r = resetVideoFoe(m, m.enemy!.findIndex((e) => e.t === 25));
    expect(r.enemy!.map(({ home: _h, ...e }) => e)).toEqual(d.enemy); // eslint-disable-line @typescript-eslint/no-unused-vars
    expect(r.enemyEdited).toBe(true);
  });
  it("秒數是「按下去」的: 推不出原本的位置 = 沒有「照影片」, 不會把整份位置洗掉", () => {
    const p: AxisDoc = { ...v, vtKind: "press", enemy: v.enemy!.map((e, k) => ({ ...e, after: [-1, 1, 1, 2][k], pinned: true as const })) };
    expect(canResetFoe(p, 1)).toBe(false);
    expect(resetVideoFoe(p, 1)).toBe(p);
    expect(at(insertCmd(p, 1, cmd))).toEqual([-1, 2, 2, 3]);
  });
  const pairs = v.team.map((p) => ({ id: p.id, state: {}, potential: null, grid: [], moves: [] })) as unknown as EnginePair[];
  it("送引擎: 沒改過 = 沒有 enemyFollow, 也不送改 AI 的那幾格; 改過 = 影片照到第幾招 + 接著排的改了什麼", () => {
    const old: AxisDoc = { ...v, enemyEdit: [{ foe: 0, n: 0, after: 1 }], foeAdds: [{ foe: 0, moveId: 1, after: 0, id: "a1" }] };
    const b = toRunBody(old, pairs, null)!;
    expect("enemyFollow" in b || "enemyEdit" in b).toBe(false);
    // 以前留下來的那幾格不可以因為改了一招突然生效
    expect(toRunBody(patchCmd(old, 0, { target: 1 }), pairs, null)!.enemyEdit).toBeUndefined();
    const two = insertCmd(insertCmd(v, 3, cmd), 4, cmd);
    const c = toRunBody({ ...two, enemyEdit: [{ foe: 0, n: 0, moveId: 5 }], foeAdds: [{ foe: 1, moveId: 7, after: 4, id: "a1" }] }, pairs, null)!;
    expect(c.enemyFollow).toBe(2);
    expect(c.enemyEdit).toEqual([{ foe: 0, n: 0, moveId: 5 }, { foe: 1, add: true, moveId: 7, after: 4, id: "a1" }]);
    expect(c.enemy!.map((e) => e.after)).toEqual([-1, 1, 1, 2]);
    expect(enemyFollowOf({ ...two, script: two.script.map((x) => ({ actor: x.actor, moveId: x.moveId })) })).toBe(-1);
  });
  it("＋ 對手與拖曳: 照影片的那一段放 enemy, 引擎接手之後放 foeAdds, 拖過界就換邊", () => {
    const d = insertCmd(insertCmd(v, 3, cmd), 4, cmd); // 影片照到序號 2, 後面兩招自己加的
    expect(takeoverAt(d)).toBe(2);
    const late = addFoe(d, { t: 60, foe: 0, moveId: 8 }, 4, []);
    expect(late.foeAdds).toEqual([{ foe: 0, moveId: 8, after: 4, id: "a1" }]);
    const early = dragAddedFoe(late, "a1", 0, false);
    expect(early.foeAdds).toBeUndefined();
    expect(early.enemy!.map((e) => [e.moveId ?? "拍", e.after, !!e.added])).toEqual([[1, -1, false], [8, 0, true], [2, 1, false], [3, 1, false], ["拍", 2, false]]);
    expect(dragVideoFoe(early, 1, 4, []).foeAdds).toEqual([{ foe: 0, moveId: 8, after: 4, id: "a1" }]);
    // 影片上的那一動拖到後面: 還是照影片那一套, 接手的地方跟著延後
    const far = dragVideoFoe(d, 3, 3, []);
    expect([far.foeAdds, takeoverAt(far)]).toEqual([undefined, 3]);
    expect(addFoe(far, { t: 60, foe: 0, moveId: 8 }, 3, []).foeAdds).toBeUndefined();
    // 引擎接著排的那一格不能拖進照影片的那一段
    expect(dragAiFoe(d, 0, 0, 0).enemyEdit).toEqual([{ foe: 0, n: 0, after: 2 }]);
    // 沒改過出招的影片軸 / AI 軸照舊
    expect(addFoe(v, { t: 60, foe: 0, moveId: 8 }, 2, []).foeAdds).toBeUndefined();
    expect(dragAiFoe({ ...base, script: four }, 0, 0, 0).enemyEdit).toEqual([{ foe: 0, n: 0, after: 0 }]);
  });
  it("引擎的 v 數的是收得進去的那幾筆: 沒寫是哪一招的 (只看得出畏縮) 跳過, 按 × 才不會刪到前一動", () => {
    const d: AxisDoc = { ...v, enemy: [{ t: 1, foe: 0, after: 0 }, { t: 2, foe: 1, moveId: 5, after: 1 }, { t: 3, foe: 0, sync: true, after: 2 }] };
    expect(sentFoes(d)).toEqual([1, 2]);
    expect(sentFoes({})).toEqual([]);
    expect(videoFoeIndex(d, [{ foe: 1 }, { foe: 0 }])).toEqual([1, 2]);
  });
  it("自己加的那一動引擎沒演到 (加在最後) = 還是列得出來; 影片本來的不列", () => {
    const d = addFoe(v, { t: 60, foe: 0, moveId: 8 }, v.script.length - 1, []);
    const j = d.enemy!.findIndex((e) => e.added);
    expect(unplayedFoes(d, new Set()).map((x) => [x.key, x.after, x.vj])).toEqual([[`v${j}`, v.script.length - 1, j]]);
    expect(unplayedFoes(d, new Set([`v${j}`]))).toEqual([]);
    expect(unplayedFoes({ ...v, foeAdds: [{ foe: 1, moveId: 7, after: 0, id: "a1" }] }, new Set())).toEqual([]);
    expect(unplayedFoes({ ...base, script: four, foeAdds: [{ foe: 1, moveId: 7, after: 9, id: "a1" }] }, new Set()).map((x) => [x.key, x.after, x.addId])).toEqual([["aa1", 3, "a1"]]);
  });
  it("換掉 / 拿掉一對 = 不是影片那一隊了, 對手改照 AI", () => {
    for (const d of [replacePair(v, 0, "z"), removePair(v, 1)]) {
      expect(d.enemy).toBeUndefined();
      expect(d.enemyEdited).toBeUndefined();
    }
  });
});
