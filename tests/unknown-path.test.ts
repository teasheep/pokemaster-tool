// 訪客打錯網址要看到「找不到頁面」, 不是登入頁 (2026-12-23 L36)。
// proxy.ts 的 GUARDED_SECTIONS 少列一頁 = 那一頁的訪客不會在 middleware 被導去登入 (頁面自己還是會擋, 但會先閃骨架)。
import fs from "node:fs";
import { describe, expect, it } from "vitest";

import { GUARDED_SECTIONS } from "@/lib/supabase/proxy";

const PUBLIC = ["login", "register", "share", "pairs", "welcome", "privacy", "terms", "updates"];

describe("訪客打錯網址", () => {
  it("src/app 的每一個第一層資料夾不是公開就是列在 GUARDED_SECTIONS", () => {
    const dirs = fs
      .readdirSync("src/app", { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
    expect(dirs.filter((d) => !PUBLIC.includes(d) && !GUARDED_SECTIONS.includes(d))).toEqual([]);
  });
});
