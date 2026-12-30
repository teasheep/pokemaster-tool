// 更新日誌 (/updates, 2026-12-24 使用者:「新功能還是需要有圖片指引…幫我開一下更新日誌」)
import fs from "node:fs";
import { describe, expect, it, vi } from "vitest";

import shots from "@/data/update-shots.json";
import { UPDATES } from "@/data/updates";
import { loadPairsForClient } from "@/lib/pairs/loader";

// loader.ts 第一行 import "server-only" (Next 自己 alias 的套件, node_modules 沒有實體) → 給空模組
vi.mock("server-only", () => ({}));

const read = (p: string) => fs.readFileSync(p, "utf8");

describe("更新日誌", () => {
  it("新的在前面, 網址 id 不重複, 日期寫法一致", () => {
    const dates = UPDATES.map((u) => u.date);
    expect(dates).toEqual([...dates].sort().reverse());
    expect(new Set(UPDATES.map((u) => u.id)).size).toBe(UPDATES.length);
    for (const d of dates) expect(d).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("每張圖都在, 沒有多的檔案; 兩種寬度的圖都有 (只給手機看的那張除外)", () => {
    const files = Object.entries(shots).flatMap(([id, s]) => Object.keys(s).map((k) => `${id}-${k}.webp`)).sort();
    expect(fs.readdirSync("public/updates").sort()).toEqual(files);
    const used = UPDATES.flatMap((u) => u.parts);
    expect([...new Set(used.map((p) => p.shot))].sort()).toEqual(Object.keys(shots).sort());
    for (const p of used) expect(Object.keys(shots[p.shot]).sort()).toEqual(p.on === "m" ? ["m"] : ["m", "pc"]);
  });

  it("列出來的新拍組圖鑑裡都有, 照上線日排; 每一則都有內容", async () => {
    const all = new Map((await loadPairsForClient()).map((p) => [p.pairId, p]));
    for (const u of UPDATES) {
      expect(u.parts.length + (u.pairs?.length ?? 0), u.id).toBeGreaterThan(0);
      const dates = (u.pairs ?? []).map((id) => all.get(id)?.releaseDate ?? `沒有 ${id}`);
      for (const d of dates) expect(d).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(dates).toEqual([...dates].sort());
    }
  });

  it("入口還隱藏著的功能不寫進來", () => {
    expect(JSON.stringify(UPDATES)).not.toMatch(/排軸|影片軸|登記裝備/);
  });

  it("入口在帳號選單, 不進搜尋", () => {
    expect(read("src/components/user-menu.tsx")).toContain('router.push("/updates")');
    expect(read("src/app/updates/page.tsx")).toContain("...NOINDEX");
    expect(read("src/app/robots.ts")).toContain('"/updates"');
  });
});
