// 「照影片」回到軸裡原本存的位置, 不用影片秒數推 (2026-12-30)
//   軸庫有 265 份對手的秒數跟我方對不上 (分數只看 after 不看秒數), 用秒數推會放到別的地方
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { docFromVideo, emptyDoc, enemyForRun, normalizeDoc, type AxisDoc } from "@/lib/axis/doc";
import type { VideoAxis } from "@/lib/axis/engine-types";
import { addVideoFoe, canResetFoe, homesFromVideo, movedFoe, moveVideoFoe, needsHomes, removeVideoFoe, resetVideoFoe } from "@/lib/axis/foe-order";
import { axisDiff } from "@/lib/axis/history";
import { sameDoc } from "@/lib/axis/odds";
import { insertCmd, moveCmd, removeCmd } from "@/lib/axis/spans";

const wrap = (doc: AxisDoc, id = "x") => docFromVideo({ id, site: { dcId: doc.dcId, stage: doc.stage }, score: null, team: [], script: [], spans: [], doc } as unknown as VideoAxis)!;
const saved = (d: AxisDoc) => normalizeDoc(JSON.parse(JSON.stringify(d)))!;
/** 以前存的那種: 沒有 home */
const old = (d: AxisDoc): AxisDoc => ({ ...d, enemy: d.enemy!.map(({ home: _h, ...e }) => e) }); // eslint-disable-line @typescript-eslint/no-unused-vars
const cmd = { actor: 1, moveId: 9 };
type Change = (d: AxisDoc) => AxisDoc;
const at = (d: AxisDoc, seq: number) => d.enemy!.findIndex((e) => e.home?.seq === seq);
/** 第 seq 筆拖到 to, 存檔重開, 再按還原 */
function dragBack(d: AxisDoc, seq: number, to: number) {
  const moved = saved(moveVideoFoe(d, at(d, seq), to, []));
  return { moved, can: canResetFoe(moved, at(moved, seq)), back: resetVideoFoe(moved, at(moved, seq)) };
}

// 我方 10 / 20 / 40 / 60 秒四招; 對手的秒數全部是錯的 (影片播放秒數), after 是對的。每一筆都標 pinned = 軸庫的樣子
const lib: AxisDoc = {
  ...emptyDoc("gvg-8110-4-4-2", 0), vtKind: "act", team: [{ id: "a", state: null, grid: null }, { id: "b", state: null, grid: null }],
  script: [10, 20, 40, 60].map((vt, k) => ({ actor: k % 2, moveId: k + 1, vt })),
  enemy: [[-1, 0], [1, 1], [1, 2], [2, 0], [3, 1]].map(([after, foe], k) => ({ t: 90 + k * 20, foe: foe!, moveId: 50 + k, after: after!, pinned: true as const })),
};

describe("「照影片」回到原本存的位置", () => {
  const v = wrap(lib);
  it("沒移過: 沒有「照影片」; 送引擎的不帶 home; 不算改過", () => {
    expect(v.enemy!.map((_, j) => canResetFoe(v, j))).toEqual([false, false, false, false, false]);
    expect(enemyForRun(v)!.every((e) => !("home" in e))).toBe(true);
    expect(needsHomes(v)).toBe(false);
    expect(sameDoc(v, old(v))).toBe(true);
    expect(axisDiff(old(v), v)).not.toContain("對手出招");
  });
  it("每一動拖到每一個位置再還原 = 一字不差 (畫面不會標「未儲存」); 秒數種類是「按下去」的也一樣", () => {
    for (const d of [v, wrap({ ...lib, vtKind: "press" })])
      for (let seq = 0; seq < 5; seq++)
        for (let to = -1; to < 4; to++) {
          if (to === d.enemy![seq]!.after) continue;
          const { moved, can, back } = dragBack(d, seq, to);
          expect(can).toBe(true);
          expect(moved.enemy!.filter((_, j) => canResetFoe(moved, j)).length).toBe(1); // 旁邊沒移過的不會多一顆
          expect(JSON.stringify(back)).toBe(JSON.stringify(saved(d)));
        }
  });
  it("拖出去再拖回原本的那一段 = 還原 (同一段裡的先後也回去)", () => {
    const out = moveVideoFoe(v, 1, 3, []);
    expect(JSON.stringify(moveVideoFoe(out, at(out, 1), 1, []))).toBe(JSON.stringify(v));
  });
  it("移過兩動, 還原一動: 另一動照舊", () => {
    const two = moveVideoFoe(moveVideoFoe(v, 0, 2, []), 4, -1, []);
    const r = resetVideoFoe(two, at(two, 0));
    expect(r.enemy!.find((e) => e.home!.seq === 0)!.after).toBe(-1);
    expect(r.enemy!.find((e) => e.home!.seq === 4)!.after).toBe(two.enemy!.find((e) => e.home!.seq === 4)!.after);
  });
  it("移過之後我方加 / 刪 / 換順序: 原本的位置跟 after 用同一套規則挪", () => {
    const changes: Change[] = [(d) => insertCmd(d, 1, cmd), (d) => insertCmd(d, 2, cmd), (d) => insertCmd(d, 4, cmd), (d) => removeCmd(d, 0), (d) => removeCmd(d, 2), (d) => moveCmd(d, 0, 3)];
    for (const change of changes)
      for (let seq = 0; seq < 5; seq++) {
        const m = change(moveVideoFoe(v, seq, seq === 4 ? 0 : 3, []));
        expect(enemyForRun(resetVideoFoe(m, at(m, seq)))).toEqual(enemyForRun(change(v)));
      }
  });
  it("別的那一動刪掉 / 自己加了一動, 照樣回得去; 自己加的沒有「照影片」", () => {
    const m = addVideoFoe(removeVideoFoe(moveVideoFoe(v, 2, 3, []), 0), { t: 1, foe: 2, moveId: 77 }, 1, []);
    const r = resetVideoFoe(m, at(m, 2));
    expect(r.enemy!.find((e) => e.home?.seq === 2)!.after).toBe(1);
    expect(canResetFoe(m, m.enemy!.findIndex((e) => e.added))).toBe(false);
  });
});

describe("橘點「已移動」= 使用者改過 (跟還原鈕同一個判斷)", () => {
  const v = wrap(lib), dots = (d: AxisDoc) => d.enemy!.flatMap((e, j) => (movedFoe(d, j) ? [e.home?.seq ?? "加的"] : []));
  it("軸庫每一動都標 pinned, 沒拖過就不亮; 拖過的才亮, 還原就熄; 自己加的亮", () => {
    expect(v.enemy!.every((e) => e.pinned)).toBe(true);
    expect(dots(v)).toEqual([]);
    const m = moveVideoFoe(v, 1, 3, []);
    expect(dots(m)).toEqual([1]);
    expect(dots(resetVideoFoe(m, at(m, 1)))).toEqual([]);
    expect(dots(insertCmd(v, 1, cmd))).toEqual([]);
    expect(dots(addVideoFoe(v, { t: 1, foe: 2, moveId: 77 }, 1, []))).toEqual(["加的"]);
  });
  it("畫面的橘點不直接看 pinned", () => {
    expect(fs.readFileSync("src/components/axis/editor/axis-list.tsx", "utf8")).not.toMatch(/doc\.enemy\?\.\[vj\]\?\.pinned/);
  });
});

describe("以前存的軸 (沒有 home): 回影片軸對", () => {
  const v = wrap(lib);
  it("沒移過的不會冒出「照影片」, 移過的回到影片軸那一份的位置", () => {
    const was = old(moveVideoFoe(v, 1, 3, []));
    expect(needsHomes(was)).toBe(true);
    const d = homesFromVideo(was, v);
    expect(d.enemy!.filter((_, j) => canResetFoe(d, j)).map((e) => e.home!.seq)).toEqual([1]);
    expect(enemyForRun(d)).toEqual(enemyForRun(was)); // 分數不動
    expect(enemyForRun(resetVideoFoe(d, at(d, 1)))).toEqual(enemyForRun(v));
  });
  it("我方加過 / 刪過 / 換過順序的也對得回去", () => {
    const changes: Change[] = [(d) => insertCmd(d, 1, cmd), (d) => insertCmd(d, 3, cmd), (d) => removeCmd(d, 0), (d) => removeCmd(removeCmd(d, 2), 1), (d) => moveCmd(d, 0, 3)];
    for (const change of changes) {
      const now = change(moveVideoFoe(v, 1, 3, []));
      const homes = (d: AxisDoc) => d.enemy!.map((e) => e.home!.after);
      expect(homes(homesFromVideo(old(now), v))).toEqual(homes(now));
    }
  });
  it("對不到的那一動 (影片軸後來改過) 照舊用秒數推", () => {
    const changed: AxisDoc = { ...old(v), enemy: old(v).enemy!.map((e, k) => (k === 1 ? { ...e, t: 25, after: 3 } : e)) };
    const d = homesFromVideo(changed, v);
    expect(d.enemy![1]!.home).toBeUndefined();
    expect(canResetFoe(d, 1)).toBe(true);
    expect(resetVideoFoe(d, 1).enemy!.find((e) => e.t === 25)!.after).toBe(1);
  });
});

// 真的軸庫 (引擎那個 repo; 沒有的電腦跳過): 秒數偏晚 / 偏早 / 有早有晚 / 全是 0 各兩份, 再全部掃一次
const DIR = path.join(path.resolve(process.env.ENGINE_ROOT ?? "../poma-sim"), "data/axes/video");
const read = (id: string) => wrap((JSON.parse(fs.readFileSync(path.join(DIR, `yt_${id}.json`), "utf8")) as { doc: AxisDoc }).doc, id);
describe.skipIf(!fs.existsSync(DIR))("軸庫: 拖一下再還原 = 原本", () => {
  it.each(["--HcOPlAsyI-w", "El2WQDlLqAo", "yR_NjS2o5ZI", "sNCQ_bzkMa0", "WZijDBIuVqQ", "LfK0kUQI2R8", "5yafWVgcKYM", "W92ig-ijhJQ"])("%s (我方沒改 / 中間插一招)", (id) => {
    const v = read(id), n = v.script.length;
    for (const d of [v, insertCmd(v, Math.floor(n / 2), cmd)])
      for (const { home } of d.enemy!) expect(enemyForRun(dragBack(d, home!.seq, home!.after > n / 2 ? -1 : n - 1).back)).toEqual(enemyForRun(d));
  });
  it("全部", () => {
    const bad: string[] = [];
    for (const f of fs.readdirSync(DIR).filter((x) => /^yt_.*\.json$/.test(x))) {
      const v = read(f.slice(3, -5));
      if (!v.enemy) continue;
      if (v.enemy.some((_, j) => canResetFoe(v, j))) bad.push(`${f} 沒移過卻有還原`);
      const want = JSON.stringify(enemyForRun(v));
      for (const { home } of v.enemy) if (JSON.stringify(enemyForRun(dragBack(v, home!.seq, home!.after < 1 ? v.script.length - 1 : -1).back)) !== want) bad.push(`${f} ${home!.seq}`);
    }
    expect(bad).toEqual([]);
  }, 30_000);
});
