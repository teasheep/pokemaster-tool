// 影片軸: 每一招影片上的秒數 (script[i].vt) + 影片分數 (videoScore) —— 畫面對照用, 不送引擎, 也不給使用者輸入
//   2026-12-12 sim / gym: 引擎比影片慢時最後幾招會靜靜變成「時間到」, 看不出為什麼; 標題寫 87.8M、分數寫 4,359–4,843萬, 看不出差多少
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { videoOff, VIDEO_GAP_S } from "@/components/axis/editor/format";
import { docFromVideo, emptyDoc, normalizeDoc, withVideoTimes } from "@/lib/axis/doc";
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
