// 全站動效 (app/motion.css + components/motion.tsx): 壞了沒有徵兆 —— 畫面照樣能用, 只是又變回硬切
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(p, "utf8");
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const css = read("src/app/motion.css");
const tsx = walk("src").filter((p) => p.endsWith(".tsx")).map((p) => [p, read(p)] as const);

describe("動效", () => {
  it("globals.css 有接上 motion.css", () => expect(read("src/app/globals.css")).toContain('@import "./motion.css";'));

  it("畫面上用到的 t-* 都有樣式", () => {
    const used = new Set(tsx.flatMap(([, s]) => [...s.matchAll(/["' ](t-(?:overlay|modal|modal-sheet|pop|panel|sheet-right|glide|collapse|collapse-mobile|icons|text|num|page|row|chip|check))["' ]/g)].map((m) => m[1]!)));
    expect(used.size).toBeGreaterThan(10);
    for (const c of used) expect(css, c).toMatch(new RegExp(`\\.${c}[^a-z-]`));
  });

  it("共用的視窗 / 下拉 / 側板不再用 tw-animate 的 animate-in", () => {
    for (const f of ["dialog", "alert-dialog", "dropdown-menu", "select", "sheet", "side-panel"]) expect(read(`src/components/ui/${f}.tsx`), f).not.toMatch(/animate-in|slide-in-from/);
  });

  it("每一排白滑塊都有 Glide (少了就是一格一格硬切)", () => {
    for (const [p, s] of tsx) {
      const tracks = [...s.matchAll(/className=\{(?:cn\()?segTrack/g)].length;
      if (tracks) expect([...s.matchAll(/<Glide className=\{segGlide\} \/>/g)].length, p).toBe(tracks);
    }
  });

  it("減少動態時不是整個拿掉", () => {
    const reduce = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduce).toContain("t-fade-in");
    expect(reduce).not.toContain("animation: none");
  });
});
