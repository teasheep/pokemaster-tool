import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { versionTime } from "@/components/axis/home/filter";
import { videoTitle } from "@/lib/axis/rows";

const v = (title: string, author: string | null = "ClaireXP", date: string | null = "2026-12-09") => ({ title, source: { url: "https://www.youtube.com/watch?v=x", author, date } });

describe("影片軸的標題", () => {
  it("作者 + 日期; 引擎的標題寫什麼都不影響", () => {
    expect(videoTitle(v("ClaireXP 2026/12/9"))).toBe("ClaireXP 2026/12/9");
    expect(videoTitle(v("第二場 青綠 Ex12 (影片逐發對照)"))).toBe("ClaireXP 2026/12/9");
    expect(videoTitle(v("ClaireXP（第二場）精華"))).toBe("ClaireXP 2026/12/9");
    expect(videoTitle(v("ClaireXP（道館對戰）"))).toBe("ClaireXP 2026/12/9");
    expect(videoTitle(v("沒有日期", "ClaireXP", null))).toBe("ClaireXP");
  });
  it("一支影片好幾場: 標題結尾是「（第N場）」才接在日期後面", () => {
    expect(videoTitle(v("ClaireXP 2026/12/9（第二場）"))).toBe("ClaireXP 2026/12/9（第二場）");
    expect(videoTitle(v("ポケマス研究所 2026/12/14（第三場）", "Pokémas Lab", "2026-12-14"))).toBe("Pokémas Lab 2026/12/14（第三場）");
  });
});

describe("其他版本那幾列的時間 (2026-12-25: 影片軸寫成 2026/12/09 08:00, 08:00 是時區換算出來的)", () => {
  it("影片軸不寫; 我的軸 / 道館分享照舊", () => {
    expect(versionTime({ kind: "video", date: "2026-12-09" })).toBeNull();
    expect(versionTime({ kind: "mine", date: "2026-12-09T03:05:00Z" })).toBe("2026/12/09 11:05");
    expect(versionTime({ kind: "shared", date: "2026-12-09T03:05:00Z" })).toBe("2026/12/09 11:05");
  });
  it("清單那一列只走 versionTime", () => {
    const src = fs.readFileSync("src/components/axis/home/axis-card.tsx", "utf8");
    expect(src).toContain("versionTime(card)");
    expect(src).not.toContain("formatTaipeiDateTime");
  });
});
