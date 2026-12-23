import { describe, expect, it } from "vitest";
import fs from "node:fs";

import { clearDraft, takeDraft, writeDraft } from "@/lib/axis/draft";

const mem = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const meta = { title: "x", visibility: "private" as const, shares: [], note: "", videoUrl: null };
const T = Date.parse("2026-12-23T10:00:00Z");

describe("離開時沒存完的那一份", () => {
  it("比資料庫新的接回來, 而且只接一次", () => {
    const s = mem();
    writeDraft("a", { at: T, doc: null, meta }, s);
    expect(takeDraft("a", "2026-12-23T09:59:00Z", s)?.meta.title).toBe("x");
    expect(takeDraft("a", "2026-12-23T09:59:00Z", s)).toBeNull();
  });
  it("之後別台裝置存過 = 以資料庫為準", () => {
    const s = mem();
    writeDraft("a", { at: T, doc: null, meta }, s);
    expect(takeDraft("a", "2026-12-23T10:01:00Z", s)).toBeNull();
    expect(s.m.size).toBe(0);
  });
  it("壞掉的內容不會讓頁面掛掉; 存成功就清掉", () => {
    const s = mem();
    s.setItem("pm-gym:axis-draft:v1:a", "{");
    expect(takeDraft("a", "2026-12-23T09:00:00Z", s)).toBeNull();
    writeDraft("a", { at: T, doc: null, meta }, s);
    clearDraft("a", s);
    expect(s.m.size).toBe(0);
  });
});

it("圖卡的開場狀態跟排軸頁同一份 (carryItems), 不是引擎開場之後的", () => {
  const src = fs.readFileSync("src/components/axis/editor/axis-card-image.ts", "utf8");
  expect(src).toContain("items: fainted ? [] : carryItems(c)");
});
