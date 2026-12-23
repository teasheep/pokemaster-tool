import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// 拍組卡左下角的寶數六角不可以被切到 (2026-12-23 使用者:「可以不要再有類似的問題嗎?應該修了很多次了」)。
// 以前是「預設裁, 不裁要自己開」→ 每多一個畫面就再壞一次。真的有沒有切到用 npm run qa:cards 量。
const read = (p: string) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const files = (readdirSync("src", { recursive: true }) as string[]).filter((f) => f.endsWith(".tsx")).map((f) => join("src", f));

describe("拍組卡不裁", () => {
  const card = read("src/components/sync-pair-card.tsx");
  const code = card.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  it("卡片外框與 svg 兩層都寫死 overflow-visible, 沒有條件", () => {
    expect(code).not.toMatch(/overflow-(hidden|clip)/);
    expect(code).toMatch(/\n\s*"overflow-visible",\n/);
    expect(code).toContain('"block h-auto max-w-full overflow-visible ');
  });
  it("沒有「要不要裁」的開關, 呼叫端也不可以把裁切加回去", () => {
    expect(code).not.toContain("bleed");
    for (const f of files) {
      for (const [tag] of read(f).matchAll(/<SyncPairCard\b[\s\S]*?\/>/g)) {
        expect(tag, f).not.toMatch(/\bbleed\b|overflow-(hidden|clip|auto)/);
      }
    }
  });
  it("隊伍那一排會橫捲的框左右留空", () => {
    expect(read("src/components/gym/team-sheet.tsx")).toContain('"-mx-1 overflow-x-auto px-1"');
  });
});
