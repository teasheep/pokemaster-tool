// 「抽到幾階」的多選一 (引擎 19038712 #56) 與當年的傷害上限 (#57)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { amountOf, setChances, type PickChance } from "@/lib/axis/chances";
import { emptyDoc, normalizeDoc, type AxisDoc } from "@/lib/axis/doc";
import { toRunBody } from "@/lib/axis/engine";
import type { EnginePair } from "@/lib/axis/engine-types";
import { effectIconFile } from "@/lib/axis/status-icons";

const ID = "amount|1|special|0~10#0";
const opts = Array.from({ length: 11 }, (_, k) => `下次特殊招式威力增強 +${k}`);
const amount: PickChance = { id: ID, what: "pick", kind: "amount", options: opts, probs: opts.map(() => 1 / 11), def: 5, pick: 5, set: false };
const src = (f: string) => readFileSync(`src/components/axis/editor/${f}`, "utf8");

const doc = (extra: Partial<AxisDoc> = {}): AxisDoc => ({ ...emptyDoc("8090", 1), team: [{ id: "10000400000", state: null, grid: null }], script: [{ actor: 0, moveId: 1, chances: { [ID]: 10 } }], ...extra } as AxisDoc);

describe("抽到幾階", () => {
  it("圖用去掉 +N 的名字找, N 另外給 (0 也有); 其他事件不拆", () => {
    expect(amountOf(ID, opts[10]!)).toEqual({ base: "下次特殊招式威力增強", n: 10 });
    expect(amountOf(ID, opts[0]!)).toEqual({ base: "下次特殊招式威力增強", n: 0 });
    expect(amountOf("rank|2|atk/def|-1#0", "攻擊 +1")).toBeNull();
    expect(amountOf("proc|0|x|anyMove|0#0", "招式次數回復 +1")).toBeNull();
  });
  it("物理或特殊二選一 = 兩張不同的圖 + 同一個 +N", () => {
    const [a, b] = ["下次物理招式威力增強 +2", "下次特殊招式威力增強 +2"].map((o) => amountOf("amount|0|physical/special|2#0", o)!);
    expect(effectIconFile(a!.base)).toBe("boost_physical");
    expect(effectIconFile(b!.base)).toBe("boost_special");
    expect([a!.n, b!.n]).toEqual([2, 2]);
  });
  it("選 10 存得住 (引擎 cleanChances 收 < 20), 20 以上丟掉; 改回預設拿掉那一鍵", () => {
    expect(normalizeDoc(doc())!.script[0]!.chances).toEqual({ [ID]: 10 });
    const at = (v: number) => normalizeDoc(doc({ script: [{ actor: 0, moveId: 1, chances: { [ID]: v } }] as AxisDoc["script"] }))!.script[0]!.chances;
    expect(at(19)).toEqual({ [ID]: 19 });
    expect(at(20)).toBeUndefined();
    const set = setChances(undefined, [[amount, 10]]);
    expect(set).toEqual({ [ID]: 10 });
    expect(setChances(set, [[{ ...amount, pick: 10, set: true }, 5]])).toBeUndefined();
  });
  it("排軸頁與圖卡都畫層數", () => {
    expect(src("axis-list.tsx").match(/<PickBadge /g)).toHaveLength(2);
    expect(src("axis-card-image.ts")).toContain("amountOf(c.id, chanceName(c))");
  });
});

describe("當年的傷害上限 (damageCap)", () => {
  const pairs = [{ id: "10000400000", state: {}, potential: null, grid: [] }] as unknown as EnginePair[];
  it("只收 999999, 讀寫都留著, 帶給引擎; 新的軸沒有", () => {
    const d = normalizeDoc(doc({ damageCap: 999999 }))!;
    expect(d.damageCap).toBe(999999);
    expect(toRunBody(d, pairs, null)!.damageCap).toBe(999999);
    for (const v of [9999999, 1, "999999", true]) expect(normalizeDoc({ ...doc(), damageCap: v })).not.toHaveProperty("damageCap");
    expect(toRunBody(normalizeDoc(doc())!, pairs, null)).not.toHaveProperty("damageCap");
    expect(emptyDoc("8090", 1)).not.toHaveProperty("damageCap");
  });
});
