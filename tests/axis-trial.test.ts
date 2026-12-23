import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { leavingHref } from "@/components/axis/editor/leave-guard";

const read = (f: string) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const ed = read("src/components/axis/editor/axis-editor.tsx");
const here = new URL("http://x.test/axes/v-abc") as unknown as Location;
const link = (href: string, p: { target?: string; download?: boolean } = {}) => ({ href, target: p.target ?? "", hasAttribute: (k: string) => k === "download" && !!p.download }) as unknown as HTMLAnchorElement;

// 2026-12-23 使用者選「打開就能直接改」;「反正不幫他存 或要存 要離開的時候提示他 那他就應該要可以隨便改」
describe("試排: 別人的軸 / 影片軸打開就能改, 不會存", () => {
  it("自動存檔 / 補明細 / 接回沒存完的 = 只有自己的軸", () => {
    expect(ed).toContain("if (!row.mine || !touched.current) return;");
    expect(ed).toContain("if (!row.mine || isDraft || touched.current");
    expect(ed).toContain("if (!row.mine || isDraft) return;");
  });
  it("標「試排中 · 未儲存」+ 還原; 改回原本那一份就不標", () => {
    expect(ed).toContain("const trial = !row.mine && doc !== row.doc;");
    expect(ed).toContain("edit(() => row.doc);");
    expect(read("src/components/axis/editor/battle-pad.tsx")).toContain('title="試排中 · 未儲存"');
  });
  it("存的是畫面上這一份; 試排過不問「已有一份」(開啟舊的會把剛改的丟掉)", () => {
    expect(ed).toContain("createAxis(sb, docRef.current,");
    expect(ed).toContain("!again && !trial && row.id.startsWith(\"v:\")");
  });
  it("離開才提示, 只有一句; 沒改過什麼都不掛", () => {
    const g = read("src/components/axis/editor/leave-guard.tsx");
    expect(g).toContain("試排尚未儲存。");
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
