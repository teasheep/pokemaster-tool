// 潛能 id 一律是數字 + 舊一期的傷害挑戰也找得到對手 (2026-12-15)
//   使用者:「然後潛能不見了」—— 幾份軸的潛能存成字串 ("13016403"), 引擎照算, 但排軸頁與圖卡用數字查名字, 查不到就整個不畫
//   使用者:「傷害挑戰應該還是有一個主要敵人 可以放那個主要敵人的頭像拍組在左上角 一個傷字 很醜欸」—— 關卡清單拿掉的舊一期, 影片軸那份檔自己帶著
import { describe, expect, it } from "vitest";
import { normalizeDoc } from "@/lib/axis/doc";
import { withExtraDcs } from "@/components/axis/home/stage-text";
import type { EngineStages } from "@/lib/axis/engine-types";

const base = { v: 1, dcId: "cyc-1", stage: 0, script: [], spans: [] };
const team = (potential: unknown) => normalizeDoc({ ...base, team: [{ id: "10001", state: null, grid: null, potential }] })!.team[0]!;

describe("潛能 id 一律是數字", () => {
  it("字串 → 數字", () => {
    expect(team("13016403").potential).toBe(13016403);
    expect(team(13016403).potential).toBe(13016403);
  });
  it("null = 不裝潛能; 沒給 / 讀不懂 = 照預設 (沒有這一鍵)", () => {
    expect(team(null).potential).toBeNull();
    expect("potential" in team(undefined)).toBe(false);
    expect("potential" in team("")).toBe(false);
    expect("potential" in team("abc")).toBe(false);
    expect("potential" in team(-3)).toBe(false);
  });
});

describe("舊一期的傷害挑戰: 關卡清單 + 影片軸那份檔帶的期別", () => {
  const dc = (id: string) => ({ id, title: "", start: "2026/12/04", end: "2026/12/08", stages: [] }) as EngineStages["dcs"][number];
  it("清單裡沒有的才補, 有的不重複", () => {
    const sf: EngineStages = { dcs: [dc("cyc-a")] };
    expect(withExtraDcs(sf, [dc("cyc-a"), dc("cyc-b")])!.dcs.map((d) => d.id)).toEqual(["cyc-a", "cyc-b"]);
    expect(withExtraDcs(sf, [])).toBe(sf);
    expect(withExtraDcs(null, [dc("cyc-b")])!.dcs.map((d) => d.id)).toEqual(["cyc-b"]);
  });
  it("排軸頁: 關卡清單找不到這一期時才去拿影片軸那份 (首頁 load-home 同一份)", async () => {
    const fs = await import("node:fs");
    const page = fs.readFileSync("src/app/axes/[id]/page.tsx", "utf8");
    expect(page).toMatch(/const sf = withExtraDcs\(stages, extra\);/);
    expect(page).toMatch(/const hero = await heroOf\(row\.dcId, row\.stage, sf\);/);
  });
});
