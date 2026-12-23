// 對手血條 = 引擎給的那一刻剩多少 (foes[].hpLeft, 含持續傷害; poma-sim 01bb45ed) —— 原本用「開場 − 每一招的傷害」, 被毒打倒的停在 1%
import { describe, expect, it } from "vitest";

import { liveStateAt } from "@/components/axis/editor/live-state";
import type { Avail, EngineResult } from "@/lib/axis/engine-types";

const avail = (hpLeft?: number) => ({ t: 0, state: { allies: [], foes: [{ ranks: {}, ...(hpLeft != null ? { hpLeft } : {}) }] } }) as unknown as Avail;
const result = (before?: number) =>
  ({
    gym: { hpMax: [1000], hpFull: [1000] },
    rows: [
      { i: 0, per: [400], perLo: [380], perHi: [420], avail: avail(before != null ? 1000 : undefined) },
      { i: 1, per: [300], perLo: [290], perHi: [310], avail: avail(before) },
    ],
  }) as unknown as EngineResult;
const hp = (r: EngineResult, a: Avail, at: number) => liveStateAt(r, a, 0, at, 1, 0)!.foeHp![0];

describe("對手剩多少血", () => {
  it("引擎有給 = 照引擎的 (兩招之間的持續傷害也扣了), 區間以它為中間張開", () => {
    const x = hp(result(550), avail(200), 2);
    expect(x).toMatchObject({ left: 200, pct: 0.2, fainted: false, hit: 300, prevPct: 0.5, leftLo: 170, leftHi: 230 });
  });
  it("被持續傷害打倒 = 倒下, 不會停在 1%", () => {
    expect(hp(result(550), avail(0), 2)).toMatchObject({ left: 0, pct: 0, fainted: true });
  });
  it("打掉的不超過打之前真的剩的", () => {
    expect(hp(result(120), avail(0), 2)).toMatchObject({ hit: 120, hitLo: 120, hitHi: 120, prevPct: 0.12 });
  });
  it("舊引擎沒有這一欄 = 照舊用減的", () => {
    expect(hp(result(), avail(), 2)).toMatchObject({ left: 300, hit: 300, prevPct: 0.6, leftLo: 270, leftHi: 330 });
  });
  it("開場 = 滿血, 沒有上一招", () => {
    expect(hp(result(550), avail(1000), 0)).toMatchObject({ left: 1000, pct: 1, hit: 0, leftLo: 1000, leftHi: 1000 });
  });
});
