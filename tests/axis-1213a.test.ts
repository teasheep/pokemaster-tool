// 排軸頁 12/13 (gym 1213a): 道館戰影片分數寫「分」/ 多選一收成每一隻一格 / 對手讓我方中的狀態標那一對的卡面 / 極巨·太晶招置中
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { pickCounts, pickRunKey, pickRuns, type PickChance } from "@/lib/axis/chances";
import type { Chance } from "@/lib/axis/engine-types";

const read = (p: string) => readFileSync(p, "utf8");
const OPTS = ["攻擊 -1", "防禦 -1", "特攻 -1", "特防 -1", "速度 -1", "命中 -1", "閃避 -1"];
const pick = (foe: number, n: number, k: number, set = false): PickChance => ({
  id: `rank|2|atk/def/spa/spd/spe/acc/eva|-1|${foe}#${n}`, what: "pick", kind: "rank", options: OPTS, probs: OPTS.map(() => 1 / 7), def: 0, pick: k, set,
});

describe("多選一收成每一隻一格 (sim fyxi: 娜姿「隨機降 10 次能力」× 三隻 = 30 顆)", () => {
  it("同一隻的那幾次一組; 第幾隻照 id (有 target 以 target 為準); 只有一次的不收", () => {
    const list: Chance[] = [pick(0, 0, 0), pick(1, 0, 2), pick(0, 1, 2), pick(1, 1, 2), pick(2, 0, 1), { id: "crit|x", what: "crit", label: "要害", p: 0.05, def: false, on: false, set: false }];
    const runs = pickRuns(list);
    expect([...runs.keys()]).toEqual(["rank|2|atk/def/spa/spd/spe/acc/eva|-1|0", "rank|2|atk/def/spa/spd/spe/acc/eva|-1|1"]);
    expect(runs.get("rank|2|atk/def/spa/spd/spe/acc/eva|-1|1")!.foe).toBe(1);
    expect(runs.get("rank|2|atk/def/spa/spd/spe/acc/eva|-1|0")!.picks.map((c) => c.id.split("#")[1])).toEqual(["0", "1"]);
    expect(pickRunKey(list[5]!)).toBeNull();
    expect(pickRuns([{ ...pick(0, 0, 0), target: 2 }, { ...pick(0, 1, 0), target: 2 }]).get("rank|2|atk/def/spa/spd/spe/acc/eva|-1|0")!.foe).toBe(2);
  });
  it("一格裡寫的是抽到了什麼 × 幾次 (照選項順序, 0 次不列)", () => {
    expect(pickCounts([pick(0, 0, 2), pick(0, 1, 0), pick(0, 2, 2), pick(0, 3, 6)])).toEqual([
      { option: "攻擊 -1", n: 1 }, { option: "特攻 -1", n: 2 }, { option: "閃避 -1", n: 1 },
    ]);
  });
  it("畫面: 一格 = 對手的點 + 能力圖 × 次數 (改過琥珀點), 點開才一次一次選 (12/13 起: 一個選單, 見 axis-pick-cell.test.ts)", () => {
    const list = read("src/components/axis/editor/axis-list.tsx");
    expect(list).toContain("function PickCell(");
    expect(list).toMatch(/<PickCell key=\{rk\} picks=\{run\.picks\} tag=\{run\.ally \? \(allyTagOf\?\.\(run\.foe\) \?\? null\) : tagOf\(run\.foe\)\}/);
    expect(list).toContain("x.n > 1 && <span");
    expect(read("src/lib/axis/chances.ts")).not.toMatch(/^"use client"/m);
  });
});

describe("對手讓我方中的 (kind foe: 中毒 / 劇毒 / 灼傷, sim 0fa73d26) 標那一對的小卡面", () => {
  it("一律標 (不管有幾顆); 不是對手的三個點", () => {
    const list = read("src/components/axis/editor/axis-list.tsx");
    expect(list).toContain('const tag = c.kind === "foe" && allyTagOf ? allyTagOf(c.target)');
    expect(list).toContain("allyTagOf: allyTag,");
    // 敵方那一列打到我方誰, 跟這裡同一顆卡面
    expect(list).toContain("tagOf={allyTag}");
  });
});

describe("道館戰的影片分數是「分」(sim 7elx), 傷害挑戰 / 激鬥照舊寫傷害", () => {
  it("gvg = 千分位 + 分; 其他 = 萬", () => {
    const hero = read("src/components/axis/editor/stage-hero.tsx");
    expect(hero).toContain('modeOf(doc.dcId) === "gvg" ? (');
    // 12/23 W04 W05: 最大的字 = 算出來的分, 影片那一個不再重複寫「分」
    expect(hero).toContain('{doc.videoScore.toLocaleString("en-US")}</span>');
    expect(hero).toMatch(/points != null \? <><Tween values=\{\[points, points\]\} exact \/><span[^>]*>分<\/span>/);
    expect(hero).toContain("{wan(doc.videoScore)}");
  });
});

describe("手機的排軸頁不畫站名列 (gym 12/13: 站名不帶資訊, 出招列表每多 1.5 招都看得到)", () => {
  it("只在 < sm (底部分頁列還在的寬度), 靠頁面上的標記; 離開那一頁站名列自己回來", () => {
    expect(read("src/components/site-header.tsx")).toContain("<header data-site-header");
    expect(read("src/app/globals.css")).toMatch(/@media \(width < 40rem\) \{\s*body:has\(\[data-hide-site-header\]\) \[data-site-header\]:not\(\[data-guest\]\) \{ display: none; \}/);
  });
  it("標記只給已登入的 (訪客照舊有站名列 = 登入鈕的保底入口); loading 也放, 不然載入完整頁往上跳", () => {
    const ed = read("src/components/axis/editor/axis-editor.tsx");
    expect(ed).toContain("{loggedIn && <span data-hide-site-header hidden />}");
    const loading = read("src/app/axes/[id]/loading.tsx");
    expect(loading).toContain("<span data-hide-site-header hidden />");
    // 少了站名列 (57px) 的高度; 剛好收到底部分頁列上緣 (12/13 使用者「layout為什麼不到底」: 上面 12px + 分頁列 57px)
    expect(ed).toContain('loggedIn ? "h-[calc(100dvh-4.25rem-1px-env(safe-area-inset-bottom))]" : "h-[calc(100dvh-7.75rem-2px-env(safe-area-inset-bottom))]"');
    // loading 不知道是不是訪客、照樣放標記 → 訪客的站名列靠 data-guest 不藏 (少了它, 訪客的骨架沒有站名列, 內容一到整頁往下 57px; mango 12/13)
    expect(read("src/components/site-header.tsx")).toContain('<header data-site-header data-guest={user ? undefined : ""}');
    // 骨架的訪客版跟著真頁面的高度走
    expect(loading).toContain('h: "max-sm:[body:has([data-site-header][data-guest])_&]:h-[calc(100dvh-7.75rem-2px-env(safe-area-inset-bottom))]"');
  });
  it("剛好到底、整頁不能捲 (12/13 使用者:「layout為什麼不到底 看起來很奇怪」): 桌機 = 視窗 − 69px, 不畫頁尾, 下面不留白", () => {
    const ed = read("src/components/axis/editor/axis-editor.tsx");
    const loading = read("src/app/axes/[id]/loading.tsx");
    for (const src of [ed, loading]) {
      expect(src).toContain("sm:h-[calc(100dvh-4.25rem-1px)]");
      expect(src).not.toContain("lg:h-[calc(100dvh");
      expect(src).toContain("<span data-hide-site-footer hidden />");
    }
    expect(read("src/components/site-footer.tsx")).toContain("<footer data-site-footer");
    expect(read("src/app/globals.css")).toContain("body:has([data-hide-site-footer]) [data-site-footer] { display: none; }");
    for (const src of [read("src/app/axes/[id]/page.tsx"), loading]) expect(src).toContain('<PageShell width="wide" className="pb-0 sm:pb-0">');
  });
  it("關卡那一行: 左邊「‹」回排軸工具, 右邊是同一個頭像選單 (compact), 兩個都只在手機", () => {
    const ed = read("src/components/axis/editor/axis-editor.tsx");
    expect(ed).toMatch(/href="\/axes"\s+data-back=""\s+aria-label="返回"/); // 12/23 起桌機也有
    expect(ed).toContain("corner={email != null ? <UserMenu email={email} me={me} compact /> : null}");
    expect(read("src/components/axis/editor/stage-hero.tsx")).toMatch(/\{corner && <span className="[^"]*sm:hidden">\{corner\}<\/span>\}/);
    expect(read("src/components/user-menu.tsx")).toContain("export function UserMenu({ email, me, compact }");
    expect(read("src/app/axes/[id]/page.tsx")).toContain('email={user ? (user.email ?? "") : null}');
  });
});

describe("極巨 / 太晶招 = 四招下面一排, 兩邊跟四招對齊 (12/13「置中 比置左好一點」→ 12/14「想個好看一點的擺法」)", () => {
  it("兩個一排 (flex-[1_1_40%]), 縫跟四招一樣", () => {
    const pad = read("src/components/axis/editor/battle-pad.tsx");
    expect(pad).toContain('<div className="flex flex-wrap gap-[3px] @[11rem]:gap-[5px] @[15rem]:gap-[6px] lg:mx-0.5">');
    expect(pad).toMatch(/function SpecialKey\([\s\S]{0,900}flex-\[1_1_40%\]/);
  });
});

describe("挑拍組的屬性一排 / 搜尋框 = 共用的 filters.tsx (mango 9nys; 跟首頁篩選同一份長相)", () => {
  it("不再自己刻一份", () => {
    const pick = read("src/components/axis/team/pick-pair.tsx");
    expect(pick).toContain('<TypeCountRow className="-mx-4 px-4" value={type} onChange={setType} counts={perType} unit="對" mark={weakType} />');
    expect(pick).toMatch(/<SearchBox\s+className="flex-1"/);
    expect(pick).not.toMatch(/<input|typeIconUrl/);
  });
});

describe("手機: 對手狀態多時出招列表不會被擠掉 (12/13 gym: ea061b12 第 13 招那一刻列表只剩 4px)", () => {
  const editor = read("src/components/axis/editor/axis-editor.tsx");
  const live = read("src/components/axis/editor/live-state.tsx");
  it("列表最少留 3 列高; 放不下就整塊捲 (桌機照舊), 出招鍵黏在底下", () => {
    expect(editor).toContain('scroll-fade min-h-[9rem] flex-1 overflow-y-auto');
    expect(editor).toContain('" flex-col overflow-y-auto sm:-mt-3 lg:overflow-hidden ');
    expect(editor).toContain("max-lg:sticky max-lg:bottom-0 max-lg:z-20 max-lg:bg-background");
  });
  it("放不下時預設停在最底下 (列表不被黏底的出招鍵蓋住); 往上滑過就不再自動往下", () => {
    expect(editor).toMatch(/ref=\{shellRef\}\s+onScroll=\{onShellScroll\}/);
    expect(editor).toContain("pinBottom.current = el.scrollHeight - el.clientHeight - el.scrollTop < 4;");
    expect(editor).toContain('if (!pinBottom.current || getComputedStyle(el).overflowY !== "auto") return;');
  });
  it("對手的狀態照舊全攤開 (不輪播 / 不 +N), 一排放不下時三隻一起縮一階", () => {
    expect(live).toContain("const FOE_S = 17;");
    expect(live).toContain("const FOE_S_DENSE = 14;");
    expect(live).toContain("setDense(w > 0 && maxN > Math.floor(w / (FOE_S * 1.3)));");
    expect(live).toContain("size={dense ? FOE_S_DENSE : FOE_S}");
    expect(live).not.toMatch(/\+\{?\s*items\.length\s*-|slice\(0,\s*4\)/);
  });
  it("多選一那一格在窄的那一欄裡換行, 不壓到右邊的傷害", () => {
    expect(read("src/components/axis/editor/axis-list.tsx")).toContain('"relative inline-flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-1 rounded-md');
  });
});
