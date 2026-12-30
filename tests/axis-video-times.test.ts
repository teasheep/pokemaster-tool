// 影片軸: 每一招影片上的秒數 (script[i].vt) + 影片分數 (videoScore) —— 畫面對照用, 不送引擎, 也不給使用者輸入
//   2026-12-12 sim / gym: 引擎比影片慢時最後幾招會靜靜變成「時間到」, 看不出為什麼; 標題寫 87.8M、分數寫 4,359–4,843萬, 看不出差多少
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { videoOff, VIDEO_GAP_S } from "@/components/axis/editor/format";
import { docFromVideo, emptyDoc, enemyForRun, normalizeDoc, withVideoTimes } from "@/lib/axis/doc";
import { toRunBody } from "@/lib/axis/engine";
import type { EnginePair, VideoAxis } from "@/lib/axis/engine-types";

const video = {
  id: "dc_water_test", title: "t", mode: "dc", modeLabel: "傷害挑戰", site: { dcId: "lab-8100-26", stage: 0 },
  source: { url: "https://example.com" }, score: 87_818_318, status: "ok", notes: "",
  team: ["1", "2", "3"].map((id) => ({ id, name: id, state: { level: 200, bonusLevel: 5, currentRarity: 6, exRoleEnabled: false }, potential: null, grid: null, gear: null })),
  script: [
    { actor: 0, moveId: 249, t: 14.4 },
    { actor: 1, moveId: 7056, t: 20.1 },
    { actor: 0, sync: true, wait: true, t: 40.4 },
    { actor: 2, moveId: 6186 },
  ],
  spans: [], hits: [],
} as unknown as VideoAxis;

describe("複製影片軸時留著影片的秒數與分數", () => {
  it("t → vt, score → videoScore; 沒有 t 的那一招就沒有", () => {
    const doc = docFromVideo(video)!;
    expect(doc.script.map((c) => c.vt)).toEqual([14.4, 20.1, 40.4, undefined]);
    expect(doc.script.some((c) => "t" in c)).toBe(false);
    expect(doc.videoScore).toBe(87_818_318);
  });
  it("讀回來時清掉不像秒數的 vt, 分數要是正數", () => {
    const doc = normalizeDoc({
      ...emptyDoc("lab-8100-26", 0),
      team: [{ id: "1", state: null, grid: null }],
      script: [{ actor: 0, moveId: 1, vt: 12.5 }, { actor: 0, moveId: 1, vt: -3 }, { actor: 0, moveId: 1, vt: "9" }, { actor: 0, moveId: 1, vt: Number.NaN }],
      videoScore: -1,
    } as never)!;
    expect(doc.script.map((c) => c.vt)).toEqual([12.5, undefined, undefined, undefined]);
    expect("videoScore" in doc).toBe(false);
    expect(normalizeDoc({ ...emptyDoc("lab-8100-26", 0), videoScore: 123.4 } as never)!.videoScore).toBe(123);
  });
  it("vt 不送引擎", () => {
    const pairs = ["1", "2", "3"].map((id) => ({ id, state: { level: 200, bonusLevel: 5, currentRarity: 5, exRoleEnabled: false }, potential: null, grid: [] })) as unknown as EnginePair[];
    const doc = docFromVideo(video)!;
    const body = toRunBody(doc, pairs, null)!;
    expect(JSON.stringify(body.script)).not.toMatch(/"vt"/);
    expect(JSON.stringify(body)).not.toMatch(/videoScore/);
  });
});

describe("軸庫那一條帶著整份軸 (doc) = 照用整份 (2026-12-23)", () => {
  const gearSet = { flat: { stat: 85, move: 3, sync: 0, when: [{ on: "move", when: "灼傷", pct: 34 }] } };
  const whole = {
    ...emptyDoc("lab-8100-26", 0),
    team: ["1", "2", "3"].map((id) => ({ id, state: { level: 199, bonusLevel: 5, currentRarity: 6, exRoleEnabled: false }, potential: 7, grid: ["11", "12"] })),
    script: [{ actor: 0, moveId: 249, vt: 14.4, vd: { C: 123 } }, { actor: 1, moveId: 7056, vt: 20.1 }],
    enemy: [{ foe: 0, t: 18, after: 1, moveId: 5, pinned: true }],
    foeChances: { "0:0": { "crit|x": true } },
    gearSet,
  };
  it("直接填數值的裝備 / 對手移過的順序 / 機率開關都在 (走舊的那幾欄會靜靜變回預設裝備)", () => {
    const doc = docFromVideo({ ...video, doc: whole } as unknown as VideoAxis)!;
    expect(doc.gearSet?.flat).toEqual(gearSet.flat);
    expect(doc.team[0]).toMatchObject({ state: { level: 199 }, potential: 7, grid: ["11", "12"] });
    expect(doc.enemy).toEqual(whole.enemy.map((e, seq) => ({ ...e, home: { after: e.after, seq, pin: true } }))); // home = 原本的位置 (「照影片」)
    expect(enemyForRun(doc)!.map((e) => e.after)).toEqual([1]);
    expect(doc.foeChances).toEqual(whole.foeChances);
    expect(doc.script[0]).toMatchObject({ vt: 14.4, vd: { C: 123 } });
    expect(doc.videoScore).toBe(87_818_318); // 整份裡沒寫 = 拿那一條的影片分數
    expect(docFromVideo({ ...video, doc: { ...whole, videoScore: 5 } } as unknown as VideoAxis)!.videoScore).toBe(5);
  });
  it("整份的招式沒有影片秒數 = 照 script 的 t 補 (不然時鐘底下的影片時間會消失)", () => {
    const script = [{ actor: 0, moveId: 249 }, { actor: 1, moveId: 7056 }, { actor: 0, sync: true, wait: true }];
    expect(docFromVideo({ ...video, doc: { ...whole, script } } as unknown as VideoAxis)!.script.map((c) => c.vt)).toEqual([14.4, 20.1, 40.4]);
  });
  it("整份讀不懂 = 打不開, 不退回舊的那幾欄 (那樣裝備會靜靜變回預設); 沒有關卡的也打不開", () => {
    expect(docFromVideo({ ...video, doc: { dcId: 1 } } as unknown as VideoAxis)).toBeNull();
    expect(docFromVideo({ ...video, site: null, doc: whole } as unknown as VideoAxis)).toBeNull();
  });
  it("沒有整份的舊條目照舊: 每一對自己的裝備轉成整隊那一套", () => {
    const gear = { kind: "type", type: 11, rarity: 3, level: 15 };
    const old = docFromVideo({ ...video, team: video.team.map((p) => ({ ...p, gear })) } as unknown as VideoAxis)!;
    expect(old.gearSet).toEqual({ Bracelet: { kind: "type", type: 11 }, Bandana: { kind: "type", type: 11 }, Pin: { kind: "type", type: 11 } });
    expect(docFromVideo(video)!.gearSet).toBeUndefined();
  });
});

describe("12/12 以前複製的影片軸: 照同一對的同一招對齊補回秒數", () => {
  const base = { ...emptyDoc("lab-8100-26", 0) };
  it("中間插了一招 / 刪了一招, 其他招照樣對得上", () => {
    const doc = withVideoTimes({
      ...base,
      script: [
        { actor: 0, moveId: 249 },
        { actor: 2, moveId: 999 }, // 自己加的
        { actor: 0, sync: true, wait: true }, // 影片的第 2 招 (7056) 被刪掉
        { actor: 2, moveId: 6186 },
      ],
    }, video);
    expect(doc.script.map((c) => c.vt)).toEqual([14.4, undefined, 40.4, undefined]);
    expect(doc.videoScore).toBe(87_818_318);
  });
  it("已經有秒數的不動", () => {
    const doc = { ...base, script: [{ actor: 0, moveId: 249, vt: 1 }] };
    expect(withVideoTimes(doc, video)).toBe(doc);
  });
});

describe("影片軸的敵方照順序插 (enemy.after, sim kwp2 / 引擎 2ed35677)", () => {
  const base = { ...emptyDoc("gvg-8110-4-4-2", 0), enemy: [{ t: 10, foe: 0, moveId: 1, after: 99 }, { t: 30, foe: 1, moveId: 2, target: 1 }, { t: 50, foe: 0, sync: true }] };
  it("每一招都有 vt: after = vt 比牠早的招數 − 1 (−1 = 我方還沒動); target 照帶; 存著的 after 一律照 vt 重算", () => {
    const doc = { ...base, script: [{ actor: 0, moveId: 1, vt: 14 }, { actor: 1, moveId: 2, vt: 20 }, { actor: 0, moveId: 1, vt: 40 }] };
    expect(enemyForRun(doc)).toEqual([
      { t: 10, foe: 0, moveId: 1, after: -1 },
      { t: 30, foe: 1, moveId: 2, target: 1, after: 1 },
      { t: 50, foe: 0, sync: true, after: 2 },
    ]);
    const pairs = ["1", "2"].map((id) => ({ id, state: { level: 200, bonusLevel: 5, currentRarity: 5, exRoleEnabled: false }, potential: null, grid: [] })) as unknown as EnginePair[];
    expect(toRunBody({ ...doc, team: pairs.map((p) => ({ id: p.id, state: null, grid: null })) }, pairs, null)!.enemy?.map((e) => e.after)).toEqual([-1, 1, 2]);
  });
  it("有一招沒有 vt (自己插的 / 舊軸): 全部不帶 after (連存著的也拿掉), 引擎照時間插", () => {
    const doc = { ...base, script: [{ actor: 0, moveId: 1, vt: 14 }, { actor: 1, moveId: 2 }] };
    expect(enemyForRun(doc)!.some((e) => "after" in e)).toBe(false);
    expect(enemyForRun({ ...base, enemy: undefined, script: [] })).toBeUndefined();
  });
});

describe("跟影片對不上 = 差超過 2 秒, 或引擎裡沒出手", () => {
  it("門檻", () => {
    expect(VIDEO_GAP_S).toBe(2);
    expect(videoOff(30, 31_900)).toBe(false);
    expect(videoOff(30, 32_100)).toBe(true);
    expect(videoOff(30, 27_900)).toBe(true);
    expect(videoOff(30, null)).toBe(true);
  });
  it("只是看的, 不長回秒數輸入框; 總分旁邊寫影片分數", () => {
    const list = readFileSync("src/components/axis/editor/axis-list.tsx", "utf8");
    expect(list).toMatch(/<VideoClock vt=\{cmd\.vt\}/);
    expect(list).not.toMatch(/inputMode="decimal"/);
    expect(readFileSync("src/components/axis/editor/stage-hero.tsx", "utf8")).toMatch(/影片 <span[^>]*>\{wan\(doc\.videoScore\)\}/);
  });
});

// 2026-12-23 engine 2e705ff7: 61 份影片軸的 vt 是「按下去」的時間, 拿去跟出手時間比 = 假的差距 (平均 9.2 秒, 跟按鍵時間比只差 3.2)
describe("vtKind: 影片秒數是出手還是按下去", () => {
  const base = { v: 1 as const, dcId: "8110", stage: 0, team: [], orders: [], spans: [], script: [{ actor: 0, moveId: 1, vt: 5 }], enemy: [{ t: 6, foe: 0, moveId: 2 }] };
  it("留著; 看不懂的丟掉", () => {
    expect(normalizeDoc({ ...base, vtKind: "press" })?.vtKind).toBe("press");
    expect(normalizeDoc({ ...base, vtKind: "x" as never })).not.toHaveProperty("vtKind");
  });
  it("按下去的不拿來推對手排在哪, 畫面也不比", () => {
    expect(enemyForRun({ ...base, vtKind: "act" })?.[0]).toHaveProperty("after", 0);
    expect(enemyForRun({ ...base, vtKind: "press" })?.[0]).not.toHaveProperty("after");
    expect(readFileSync("src/components/axis/editor/axis-list.tsx", "utf8")).toContain('vtOk={doc.vtKind !== "press"}');
  });
});
