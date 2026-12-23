// 共用視窗 (ui/dialog.tsx) 不高過畫面: 標題 / × / 按鈕列固定, 中間自己捲 (2026-12-23)。
// 壞掉沒有徵兆 —— 電腦上都放得下, 只有矮的手機會按不到「儲存」。
import fs from "node:fs";
import path from "node:path";

import { createElement as h } from "react";
import { describe, expect, it } from "vitest";

const read = (f: string) => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const walk = (d: string): string[] =>
  fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx$/.test(e.name) ? [path.join(d, e.name)] : []));

describe("共用視窗的高度", () => {
  const src = read("src/components/ui/dialog.tsx");

  it("預設不高過畫面, 中間那一塊自己捲", () => {
    expect(src).toContain('!ownLayout && "flex max-h-[calc(100dvh-2rem)] flex-col"');
    expect(src).toMatch(/data-slot="dialog-body" className="scroll-fade [^"]*min-h-0[^"]*overflow-y-auto/);
  });

  it("標題與按鈕列排在捲動區外面 (照順序: 標題 → 中間 → 按鈕列)", () => {
    const at = ["{head}", 'data-slot="dialog-body"', "{foot}"].map((x) => src.indexOf(x));
    expect(at.every((x) => x > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("傳 ownLayout 的都要自己限制高度 —— 傳了卻沒寫 = 又會切掉", () => {
    const own = walk("src").flatMap((f) => [...read(f).matchAll(/<DialogContent\s[^>]*?ownLayout[\s\S]*?>\n/g)].map((m) => [f, m[0]] as const));
    expect(own.length).toBeGreaterThanOrEqual(3);
    for (const [f, tag] of own) expect(tag, f).toMatch(/(max-)?h-\[[^\]]*dvh/);
  });

  it("DialogHeader / DialogFooter 直接放在 DialogContent 底下 (包一層就認不出來, 會跟著捲走)", async () => {
    const { DialogHeader } = await import("@/components/ui/dialog");
    expect(h(DialogHeader).type).toBe(DialogHeader);
    for (const f of walk("src")) {
      const s = read(f);
      if (!s.includes("<DialogContent") || f.endsWith("dialog.tsx")) continue;
      for (const m of s.matchAll(/^( *)<DialogContent(?! ownLayout)[^>]*>\n([\s\S]*?)^\1<\/DialogContent>/gm))
        for (const x of m[2]!.matchAll(/^( *)<Dialog(Header|Footer)[ >]/gm)) expect(x[1]!.length, `${f} ${x[0].trim()}`).toBe(m[1]!.length + 2);
    }
  });
});
