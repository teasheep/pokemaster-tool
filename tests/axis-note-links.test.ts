// 備註裡的連結 → 連結卡片 (2026-12-29 使用者:「有連結自動變成會開新視窗的連結卡片就好 不需要單獨一個 call of action」)
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { noteLink, noteLinks, noteParts } from "@/lib/axis/note-links";

const YT = "https://www.youtube.com/watch?v=enkY2HsxCNk";

describe("備註拆成字與連結", () => {
  it("前後的字照留, 句尾標點與中文不算網址", () => {
    expect(noteParts(`開場靠鬥陣 ${YT}。再接拍招`).map((p) => ("link" in p ? p.link.url : p.text))).toEqual(["開場靠鬥陣", YT, "。再接拍招"]);
    expect(noteLinks("看 https://x.com/a/status/1, 還有(https://b23.tv/abc)").map((l) => [l.site, l.short])).toEqual([
      ["X", "x.com/a/status/1"],
      ["bilibili", "b23.tv/abc"],
    ]);
  });
  it("軸的影片連結接在最後, 備註裡已經有就不重複", () => {
    expect(noteLinks("只有字", YT).map((l) => l.site)).toEqual(["YouTube"]);
    expect(noteLinks(`${YT} ${YT}`, YT)).toHaveLength(1);
    expect(noteParts("", null)).toEqual([]);
  });
  it("只收 http / https", () => {
    for (const s of ["javascript:alert(1)", "data:text/html,x", "youtube.com/x", "https://", "", null]) expect(noteLink(s), String(s)).toBeNull();
    expect(noteLinks("javascript:alert(1) file:///c:/x")).toEqual([]);
  });
});

it("畫面不叫人看影片; 連結卡片開新視窗", () => {
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
  for (const f of walk("src/components/axis").filter((x) => x.endsWith(".tsx"))) {
    const code = readFileSync(f, "utf8").replace(/^\s*(\/\/|\*|\/\*|\{\/\*).*$/gm, ""); // 註解不算
    expect(code, f).not.toMatch(/看影片/);
  }
  expect(readFileSync("src/components/axis/note.tsx", "utf8")).toContain('target="_blank" rel="noopener noreferrer"');
});
