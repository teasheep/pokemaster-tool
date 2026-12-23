import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import { errText } from "@/lib/error-text";

describe("錯誤原文不上畫面 (L69)", () => {
  it("英文拿掉, 斷線換成一句, 自己丟的繁中照舊", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(errText(new TypeError("Failed to fetch"))).toBe("網路連線中斷");
    expect(errText({ message: "TypeError: Failed to fetch" })).toBe("網路連線中斷");
    expect(errText({ message: 'new row violates check constraint "x"' })).toBeUndefined();
    expect(errText(new Error("道館已經滿 20 人"))).toBe("道館已經滿 20 人");
    expect(errText(null)).toBeUndefined();
  });
});

describe("點拍組卡正中央不可以變成寶數 +1 (L68)", () => {
  it("可點的範圍不在會放大的那一組裡, 離正中央 (64,64) 有距離", () => {
    const src = readFileSync("src/components/sync-pair-card.tsx", "utf8").replace(/\r\n/g, "\n");
    const hit = src.indexOf('{...(onCountClick ? { "data-count-hit"');
    const rect = src.slice(hit).match(/<rect x="(-?\d+)" y="(\d+)" width="(\d+)" height="(\d+)" fill="transparent"/)!;
    expect(Number(rect[1]) + Number(rect[3])).toBeLessThanOrEqual(50);
    expect(Number(rect[2])).toBeGreaterThanOrEqual(76);
    const before = src.slice(hit, hit + src.slice(hit).indexOf("<rect"));
    expect(before).not.toMatch(/className=\{?cn|scale-\[/);
    expect(src).toContain('pointerEvents={onCountClick ? "none" : undefined}');
  });
});
