// 排軸頁不畫「每一對打了全隊幾成」(12/13 使用者:「不需要顯示傷害占比吧 沒什麼意義」)
//   原本有四個地方: 桌機右邊中間 (TeamShare) / 手機隊伍 modal 每一對底下 (PairBar) / 匯出圖卡的隊伍那一塊 / 骨架 —— 全部拿掉, 不要再長回來
//   例外 (12/19 使用者:「還有我方的三隻分別出了多少傷害跟比例」「把軸展開 然後跟點進去 有一點分別」):
//     排軸首頁清單展開那一列的傷害明細 (home/axis-breakdown.tsx) 有每一對的比例 —— 出招鍵 / 隊伍 / 圖卡照舊沒有
//     12/29 使用者:「點進去以後 找不到分數細節的地方」→ 排軸頁分數旁邊的「明細」視窗 (editor/axis-details.tsx) 開同一份, 只有那一個檔
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : /\.(tsx?|css)$/.test(n) ? [p] : [];
  });
const files = [...walk("src/components/axis"), ...walk("src/app/axes")];
const src = files.map((f) => [f, readFileSync(f, "utf8")] as const);

describe("排軸頁沒有傷害占比", () => {
  it("沒有 TeamShare、沒有人讀 perActor (每一對打了多少)", () => {
    for (const [f, s] of src) {
      expect(s, f).not.toMatch(/TeamShare/);
      expect(s, f).not.toMatch(/perActor/);
    }
  });
  it("PairBar / TeamPanel 沒有 share 這個 prop", () => {
    const bar = readFileSync("src/components/axis/editor/pair-bar.tsx", "utf8");
    const panel = readFileSync("src/components/axis/editor/team-panel.tsx", "utf8");
    expect(bar).not.toMatch(/\bshare\??:/);
    expect(panel).not.toMatch(/\bshare\??:|share=\{/);
  });
  it("每一對的比例只在清單展開與排軸頁的「明細」視窗, 其他地方沒有人用它", () => {
    for (const [f, s] of src) {
      if (/home[\\/]|editor[\\/]axis-details\.tsx$/.test(f)) continue;
      // 排軸頁可以 import damage-split (存檔時算明細), 但不畫它
      expect(s, f).not.toMatch(/axis-breakdown|AxisBreakdown/);
    }
  });
  it("畫面上不寫「打了全隊 / 佔總分」", () => {
    for (const [f, s] of src) {
      const code = s.replace(/^\s*(\/\/|\*|\/\*).*$/gm, ""); // 註解不算
      expect(code, f).not.toMatch(/打了全隊|佔總分|打了總分/);
    }
  });
});
