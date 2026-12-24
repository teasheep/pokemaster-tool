// 道館改名 (2026-12-13 使用者:「我的道館工具好像沒有可以更變更道館名稱的地方對不對」)。
//
// 三件事, 壞了都沒有徵兆:
// 1. 鉛筆只有這一館的管理員看得到 —— 一般成員 / 顧問看到了也改不了 (RLS gyms_update_admin 擋, 0 列),
//    只會變成「按了沒反應」。
// 2. 名字長度前後端一致: 資料庫 check 是 trim 之後 1–50 字 (0005), 建館與改名的輸入框都要是同一個數字 ——
//    前端比較寬 = 打長了跳 check constraint 的英文錯誤。
// 3. 入口只有一個 (AGENTS「一件事一條路」): 全站只有 gym-switcher 會寫 gyms.name。

import fs from "node:fs";
import path from "node:path";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh() {}, push() {} }) }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

import { GymSwitcher } from "@/app/gyms/[id]/gym-switcher";
import { GYM_NAME_MAX, cleanGymName } from "@/lib/gym/gym-name";

const ROOT = path.resolve(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");

const render = (role: string) =>
  renderToStaticMarkup(
    createElement(GymSwitcher, {
      currentId: "g1",
      gyms: [
        { gymId: "g1", gymName: "館主跑路自救會", role },
        { gymId: "g2", gymName: "別館", role: "admin" },
      ],
    })
  );

describe("道館改名: 鉛筆只給這一館的管理員", () => {
  it("管理員看得到鉛筆", () => {
    expect(render("admin")).toContain('aria-label="變更道館名稱"');
  });

  it("一般成員 / 顧問看不到 (就算他在別館是管理員)", () => {
    expect(render("member")).not.toContain("變更道館名稱");
    expect(render("advisor")).not.toContain("變更道館名稱");
  });

  it("館名照樣畫在切換器上", () => {
    expect(render("member")).toContain("館主跑路自救會");
  });
});

describe("道館名稱長度: 前後端同一個數字", () => {
  it("資料庫 check 的上限 = GYM_NAME_MAX", () => {
    const sql = read("supabase/migrations/0005_gyms.sql");
    const m = sql.match(/name text not null check \(char_length\(trim\(name\)\) between 1 and (\d+)\)/);
    expect(m?.[1]).toBe(String(GYM_NAME_MAX));
  });

  it("建館的輸入框也是這個上限", () => {
    const src = read("src/app/gyms/gyms-client.tsx");
    const block = src.slice(src.indexOf('id="gym-name"'), src.indexOf('id="gym-name"') + 300);
    expect(block).toMatch(new RegExp(`maxLength=\\{${GYM_NAME_MAX}\\}`));
  });

  it("改名的輸入框吃同一個常數", () => {
    expect(read("src/app/gyms/[id]/gym-switcher.tsx")).toContain("maxLength={GYM_NAME_MAX}");
  });

  it("空白 / 超長不送出, 頭尾空白去掉", () => {
    expect(cleanGymName("   ")).toBeNull();
    expect(cleanGymName("")).toBeNull();
    expect(cleanGymName("x".repeat(GYM_NAME_MAX + 1))).toBeNull();
    expect(cleanGymName("  九彩  ")).toBe("九彩");
    expect(cleanGymName("x".repeat(GYM_NAME_MAX))).toBe("x".repeat(GYM_NAME_MAX));
  });
});

describe("改名的入口只有一個", () => {
  it("全站只有 gym-switcher 寫 gyms 表", () => {
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(e.name) && /from\("gyms"\)\s*\.(update|upsert|insert)/.test(fs.readFileSync(p, "utf8")))
          hits.push(path.relative(ROOT, p).replace(/\\/g, "/"));
      }
    };
    walk(path.join(ROOT, "src"));
    expect(hits).toEqual(["src/app/gyms/[id]/gym-switcher.tsx"]);
  });
});
