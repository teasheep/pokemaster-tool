// 出招回饋 (跳字 / 狀態圖飛進格子) + 超時的招可以改成有出手 —— 12/13 使用者:
//   「拍組倒數的效果 跟出招之後的效果 可以跳一個 -1 -2 -3 的小字 然後消失 打在敵人身上的招式也會跳一個 2000 3000 1000000 這樣」
//   「加各種狀態也是 從中間跳狀態icon 然後直接跳進現在的icon列裡面」
//   「現在系統沒有出手的招式 我也沒辦法改成有成功出手阿 秒數不要那麼相信系統 只是輔助用」
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { possibleChances } from "@/components/axis/editor/axis-list";
import type { LiveState, StatusItem } from "@/components/axis/editor/live-state";
import { docFromVideo, emptyDoc, forceOf, noShow, normalizeDoc, setForce } from "@/lib/axis/doc";
import { toRunBody } from "@/lib/axis/engine";
import type { Chance, EnginePair, Row, VideoAxis } from "@/lib/axis/engine-types";
import { fxDamage, fxEvents, fxSigned, hasFx } from "@/lib/axis/fx";

const read = (p: string) => readFileSync(p, "utf8");
const item = (key: string, n?: number, cap?: number): StatusItem => ({ key, name: key, icon: { kind: "text", short: "x" }, ...(n != null ? { n } : {}), ...(cap ? { cap } : {}) });
const live = (p: Partial<LiveState> = {}): LiveState => ({ t: 0, field: [], side: [], foes: [[], [], []], foeHp: null, allies: [[], [], []], allyHp: null, detailed: true, ...p });
const row = (p: Partial<Row> = {}): Row =>
  ({ i: 3, actor: 1, sync: false, moveId: 1, t: 40_000, wall: null, dmg: 0, lo: null, hi: null, crit: null, miss: false, late: false, lock: null, gauge: null, cd: null, skip: null, passives: [], ...p }) as Row;

describe("算出這一招造成的變化 (lib/axis/fx.ts)", () => {
  it("傷害: 每一隻被打的一個數字 (引擎的期望值); 只有一隻 = 整招的傷害; 沒出手不跳", () => {
    expect(fxEvents(null, null, row({ dmg: 9000, per: [3000.4, 0, 5999.6] }), null, null, 3).dmg).toEqual([{ foe: 0, n: 3000 }, { foe: 2, n: 6000 }]);
    expect(fxEvents(null, null, row({ dmg: 1_234_567 }), null, null, 1).dmg).toEqual([{ foe: 0, n: 1_234_567 }]);
    expect(fxEvents(null, null, row({ dmg: 9000, t: null }), null, null, 1).dmg).toEqual([]);
    // 三隻的關卡沒給 per = 不知道打誰 → 不亂跳
    expect(fxEvents(null, null, row({ dmg: 9000 }), null, null, 3).dmg).toEqual([]);
  });
  it("拍招倒數: 只有變少才跳 (跳在出招那一對); 放了拍招 (倒數重來) / 本來就 0 不跳", () => {
    expect(fxEvents(null, null, row(), 5, 3, 1).cd).toEqual({ d: -2, actor: 1 });
    expect(fxEvents(null, null, row({ sync: true }), 2, 1, 1).cd).toBeNull();
    expect(fxEvents(null, null, row(), 0, 0, 1).cd).toBeNull();
    expect(fxEvents(null, null, row(), 1, 6, 1).cd).toBeNull();
  });
  it("狀態: 數字變了 = 跳 ±; 新的 = 從被加的那一隻 / 那一對 / 場地 (中間) 飛進去; 倒下的不跳", () => {
    const before = live({ foes: [[item("f0rank:atk", -1, 6)], [], []], allies: [[item("a0tag:x")], [], []] });
    const after = live({
      field: [item("zone|1")],
      foes: [[item("f0rank:atk", -3, 6), item("f0rebuff:地面", -1, 3)], [item("f1abnormal:灼傷")], [item("f2rank:def", -1, 6)]],
      allies: [[item("a0tag:x"), item("a0rank:spa", 2, 6)], [], []],
      foeHp: [null, null, { pct: 0, fainted: true }] as unknown as LiveState["foeHp"],
    });
    const ev = fxEvents(before, after, row(), null, null, 3);
    expect(ev.deltas).toEqual([{ key: "f0rank:atk", d: -2 }]);
    expect(ev.added).toEqual([
      { key: "zone|1", from: { kind: "field" } },
      { key: "f0rebuff:地面", from: { kind: "foe", f: 0 }, d: -1 },
      { key: "f1abnormal:灼傷", from: { kind: "foe", f: 1 } },
      { key: "a0rank:spa", from: { kind: "ally", k: 0 }, d: 2 },
    ]);
    expect(hasFx(fxEvents(before, before, row(), null, null, 3))).toBe(false);
  });
  it("字: 傷害照遊戲寫完整數字 + 千分位; ± 用全形減號", () => {
    expect(fxDamage(1_000_000)).toBe("1,000,000");
    expect(fxDamage(2000.4)).toBe("2,000");
    expect([fxSigned(2), fxSigned(-1)]).toEqual(["+2", "−1"]);
  });
});

describe("畫法接上了 (錨點 / 圖層 / 只播一次)", () => {
  it("錨點: 狀態列每一格 / 對手每一隻 / 對手那一塊 / 拍招六角 / 那一對的頭像", () => {
    const ls = read("src/components/axis/editor/live-state.tsx");
    expect(ls.match(/data-fx-key=\{it\.key\}/g)?.length).toBe(2);
    expect(ls.match(/data-fx-foe=\{f\}/g)?.length).toBe(2);
    expect(ls).toContain("data-fx-hit={f}");
    expect(ls).toContain("data-fx-arena");
    const pad = read("src/components/axis/editor/battle-pad.tsx");
    expect(pad).toContain('data-fx-cd={counting ? String(k) : undefined}');
    expect(pad).toContain("data-fx-ally={k}");
  });
  it("結果回來那一刻 (layout effect, paint 之前藏好新的那一格) 播一次; 只記按下去的那一招", () => {
    const ed = read("src/components/axis/editor/axis-editor.tsx");
    expect(ed).toMatch(/useLayoutEffect\(\(\) => \{\n\s+const c = fxPending\.current;/);
    expect(ed).toContain("fxPending.current = null;");
    expect(ed).toContain("if (hasFx(ev)) playFx(ev);");
    expect(ed).not.toMatch(/console\.log\("FX/);
  });
  it("CSS: 圖層點不到; reduced-motion 只淡入淡出", () => {
    const css = read("src/app/globals.css");
    expect(css).toMatch(/\.ax-fx-layer \{[^}]*position: fixed;[^}]*pointer-events: none;/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.ax-fx-dmg, \.ax-fx-num \{ animation-name: ax-fx-still; \}/);
    const play = read("src/components/axis/editor/fx-play.ts");
    expect(play).toContain("prefers-reduced-motion: reduce");
    // 新狀態飛的是那一格本人的複製; 狀態圖的大小 (--s) 要帶過去
    expect(play).toContain('getPropertyValue("--s")');
  });
  it("lib/axis/fx.ts 不可以標 use client", () => {
    expect(read("src/lib/axis/fx.ts")).not.toMatch(/^"use client"/m);
  });
});

describe("沒出手的招可以改成有出手 (script[i].force)", () => {
  const pairs = ["1", "2"].map((id) => ({ id, state: { level: 200, bonusLevel: 5, currentRarity: 5, exRoleEnabled: false }, potential: null, grid: [] })) as unknown as EnginePair[];
  const team = pairs.map((p) => ({ id: p.id, state: null, grid: null }));
  it("預設: 影片上的招 (有 vt) 當作有出手, 其他照引擎; 存了就照存的", () => {
    expect(forceOf({})).toBe(false);
    expect(forceOf({ vt: 12 })).toBe(true);
    expect(forceOf({ vt: 12, force: false })).toBe(false);
    expect(forceOf({ force: true })).toBe(true);
  });
  it("改回預設 = 不存", () => {
    const s = [{ actor: 0, moveId: 1 }, { actor: 0, moveId: 1, vt: 3 }];
    expect(setForce(s, 0, true)[0]).toEqual({ actor: 0, moveId: 1, force: true });
    expect(setForce(setForce(s, 0, true), 0, false)[0]).toEqual({ actor: 0, moveId: 1 });
    expect(setForce(s, 1, false)[1]).toEqual({ actor: 0, moveId: 1, vt: 3, force: false });
    expect(setForce(setForce(s, 1, false), 1, true)[1]).toEqual({ actor: 0, moveId: 1, vt: 3 });
  });
  it("讀回來: 不是布林 / 跟預設一樣的拿掉", () => {
    const d = normalizeDoc({ ...emptyDoc("lab-8100-26", 0), team: [{ id: "1", state: null, grid: null }], script: [{ actor: 0, moveId: 1, force: "y" }, { actor: 0, moveId: 1, force: false }, { actor: 0, moveId: 1, vt: 2, force: true }, { actor: 0, moveId: 1, force: true }] } as never)!;
    expect(d.script.map((c) => c.force)).toEqual([undefined, undefined, undefined, true]);
  });
  it("送引擎: 只送 true (vt 照舊不送)", () => {
    const doc = { ...emptyDoc("lab-8100-26", 0), team, script: [{ actor: 0, moveId: 1, vt: 5 }, { actor: 1, moveId: 2 }, { actor: 0, moveId: 1, vt: 9, force: false }, { actor: 1, moveId: 2, force: true }] };
    const body = toRunBody(doc, pairs, null)!;
    expect(body.script.map((c) => (c as { force?: boolean }).force)).toEqual([true, undefined, undefined, true]);
    expect(JSON.stringify(body.script)).not.toMatch(/"vt"|"force":false/);
  });
  it("哪些列給開關: 時間到 / 沒有出手 (規則擋掉的 skip 不算); late (時間到之前按、之後才打中) 照樣計分, 不再寫紅字「超時」", () => {
    expect(noShow({ t: null, skip: "時間到" })).toBe(true);
    expect(noShow({ t: null, skip: "沒有出手" })).toBe(true);
    expect(noShow({ t: null, skip: "封印中" })).toBe(false);
    expect(noShow({ t: 100, skip: null })).toBe(false);
    const list = read("src/components/axis/editor/axis-list.tsx");
    expect(list).toContain("if (!cmd || !(noShow(r) || r?.forced)) return [];");
    expect(list).not.toMatch(/r\?\.late \? "超時"/);
    // 沒出手的那一招不寫「傷害 0 的原因」
    expect(list).toContain("const zero = !!r && r.t != null && !bad");
    // 碼錶圖 (遊戲沒有這張, make-effect-icons.mjs 補的)
    expect(read("scripts/make-effect-icons.mjs")).toContain("effect_timer: svg(");
    expect(list).toContain('battleIconSrc("effect_timer")');
  });
});

describe("不可能發生的機率開關不畫 (12/13 使用者「為什麼瞪眼有要害阿」)", () => {
  const pair = { moves: [{ moveId: 43, name: "瞪眼", category: "status", power: 0 }, { moveId: 52, name: "火花", category: "special", power: 40 }] } as unknown as EnginePair;
  const ch = [{ id: "c", what: "crit" }, { id: "h", what: "hit" }] as Chance[];
  it("變化招式沒有要害; 有傷害的照舊", () => {
    expect(possibleChances(ch, { moveId: 43 }, pair).map((c) => c.what)).toEqual(["hit"]);
    expect(possibleChances(ch, { moveId: 52 }, pair).map((c) => c.what)).toEqual(["crit", "hit"]);
  });
});

describe("影片軸複製時帶著迎擊順位 (gym 12/13)", () => {
  it("v.orders → doc.orders", () => {
    const v = {
      id: "x", title: "t", mode: "gvg", modeLabel: "", site: { dcId: "lab-8100-26", stage: 0 }, source: { url: "" }, score: null, status: "ok", notes: "",
      team: ["1", "2", "3"].map((id) => ({ id, name: id, state: { level: 200, bonusLevel: 5, currentRarity: 5, exRoleEnabled: false }, potential: null, grid: null, gear: null })),
      script: [], spans: [], hits: [], orders: [3, 1, 2],
    } as unknown as VideoAxis;
    expect(docFromVideo(v)!.orders).toEqual([3, 1, 2]);
    expect(docFromVideo({ ...v, orders: undefined })!.orders).toEqual([]);
  });
});
