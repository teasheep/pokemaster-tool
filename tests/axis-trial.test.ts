import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { leavingHref } from "@/components/axis/editor/leave-guard";

const read = (f: string) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const ed = read("src/components/axis/editor/axis-editor.tsx");
const here = new URL("http://x.test/axes/v-abc") as unknown as Location;
const link = (href: string, p: { target?: string; download?: boolean } = {}) => ({ href, target: p.target ?? "", hasAttribute: (k: string) => k === "download" && !!p.download }) as unknown as HTMLAnchorElement;

// 2026-12-23 使用者:「反正不幫他存 或要存 要離開的時候提示他 那他就應該要可以隨便改」「一起改 該推翻的東西就要推翻」
describe("有沒存的: 標出來 / 還原 / 離開時問一次", () => {
  it("自己的「未儲存」, 別人的 / 影片軸「試排中 · 未儲存」; 改回一樣就不標", () => {
    expect(ed).toContain("JSON.stringify(doc) !== JSON.stringify(base)");
    expect(ed).toContain('!dirty ? "saved" : row.mine ? "dirty" : "trial"');
    expect(read("src/components/axis/editor/battle-pad.tsx")).toContain('save === "trial" ? "試排中 · 未儲存" : "未儲存"');
    expect(ed).toContain("edit(() => base);");
  });
  it("存的是畫面上這一份; 改過的不問「已有一份」(開啟舊的會把剛改的丟掉)", () => {
    expect(ed).toContain("const d = docRef.current;\n      const id = await copyAxis(sb, { id: axisId ?? row.id, title: meta.title, doc: d,");
    expect(ed).toContain('!again && !dirty && row.id.startsWith("v:")');
  });
  it("離開才提示, 只有一句; 沒改過什麼都不掛", () => {
    const g = read("src/components/axis/editor/leave-guard.tsx");
    expect(g).toContain('mine ? "變更尚未儲存。" : "試排尚未儲存。"');
    expect(g.match(/<p /g)).toHaveLength(1);
    expect(g.indexOf("if (!dirty) return;")).toBeLessThan(g.indexOf('addEventListener("beforeunload"'));
  });
  it("哪些連結算離開", () => {
    expect(leavingHref(link("http://x.test/pairs?tab=all"), here)).toBe("/pairs?tab=all");
    expect(leavingHref(link("http://x.test/axes/v-abc#a"), here)).toBeNull();
    expect(leavingHref(link("https://youtube.com/watch"), here)).toBeNull();
    expect(leavingHref(link("http://x.test/pairs", { target: "_blank" }), here)).toBeNull();
    expect(leavingHref(link("http://x.test/a.png", { download: true }), here)).toBeNull();
  });
});

it("影片軸讀取失敗不寫「找不到此排軸」: 丟給 error.tsx 重試 (L70)", () => {
  const page = read("src/app/axes/[id]/page.tsx");
  expect(page).toContain("const libraryAxis = libraryId && user ? await engine().then((e) => e.video(libraryId)) : null;");
});
