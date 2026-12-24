// 排軸頁第三輪 (2026-12-12 使用者): 招式照遊戲上色 / 拍招在中間 / 屬性裝備各自的圖 / 整組拍組的卡面 / 捲軸改淡出 / 傷害一律區間 / 敵方收成一條 / 0 要有原因
//   這幾條都是「壞掉沒有徵兆」的: 畫面照樣畫得出來, 只是又長回使用者否決過的樣子
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { rowRange, scaleRange, sumRange, wanRange } from "@/components/axis/editor/format";
import { zeroRules } from "@/components/axis/editor/axis-list";
import { ALL_TYPES } from "@/data/sync-pairs";
import { GEAR_SLOTS, typeGearIcon } from "@/lib/axis/skill-gear";
import { iconFileOf } from "@/lib/axis/status-icons";

const read = (p: string) => readFileSync(p, "utf8");

describe("傷害一律區間 (「我說傷害要是區間 區間 怎麼又不見了呢」)", () => {
  it("低–高, 單位只寫一次; 沒有亂數才是單值", () => {
    expect(wanRange(5_770_000, 6_400_000)).toBe("577–640萬");
    expect(wanRange(5_770_000, 5_770_000)).toBe("577萬");
    expect(wanRange(16_090_000, 17_230_000)).toBe("1,609–1,723萬");
    expect(wanRange(8000, 12_000)).toBe("8000–1.2萬");
    expect(rowRange({ dmg: 10, lo: null, hi: null })).toEqual([10, 10]);
    expect(sumRange([{ dmg: 10, lo: 9, hi: 11 }, { dmg: 5, lo: null, hi: null }])).toEqual([14, 16]);
    expect(scaleRange(30, [{ dmg: 10, lo: 9, hi: 11 }, { dmg: 5, lo: 5, hi: 5 }])).toEqual([28, 32]);
  });
  it("收著那一列 / 總分 / 對手 HP 都走 wanRange", () => {
    const list = read("src/components/axis/editor/axis-list.tsx");
    expect(list).toMatch(/function Dmg[\s\S]*?wanRange\(lo, hi\)/);
    expect(read("src/components/axis/editor/stage-hero.tsx")).toMatch(/scaleRange\(result\.score/);
    // 對手 HP 底下的「−X萬」12/15 拿掉 (使用者:「有點看不太懂 反正右邊有傷害了」); 打掉多少只留在條的 title
    const live = read("src/components/axis/editor/live-state.tsx");
    expect(live).not.toMatch(/−\{wanRange\(hp\.hitLo, hp\.hitHi\)\}/);
    expect(live).toMatch(/上一招傷害 \$\{wanRange\(hp\.hitLo, hp\.hitHi\)\}/);
  });
});

describe("出招鍵照遊戲", () => {
  const pad = read("src/components/axis/editor/battle-pad.tsx");
  // 12/13 使用者:「瞪眼應該是灰色的 你再看看遊戲影片那些的好不好」→ 色票照遊戲截格 (lib/axis/move-colors.ts), 不是站上的 TYPE_HEX
  it("招式的顏色 = 招式屬性的遊戲色 (MOVE_TYPE_HEX), 訓練家招式 = 藍綠", () => {
    expect(pad).toMatch(/import \{ MOVE_TYPE_HEX, TRAINER_MOVE_HEX, typeGlyphUrl \} from "@\/lib\/axis\/move-colors"/);
    expect(pad).not.toMatch(/import \{ TYPE_HEX \}/);
    expect(pad).toMatch(/export function moveHex/);
    expect(pad).toMatch(/if \(m\.trainer\) return TRAINER_MOVE_HEX/);
    expect(pad).toMatch(/return t \? MOVE_TYPE_HEX\[t\] : TRAINER_MOVE_HEX/);
    expect(pad).not.toMatch(/rounded-\[9px\] bg-\(--ax-fill-2\)/);
  });
  it("拍招六角在四招正中間 (不在名字旁邊)", () => {
    expect(pad).toMatch(/sync=\{e && <SyncHex/);
  });
  // 被動換屬性 (「一般屬性的招式會變成超能力屬性」…): 遊戲的鍵是換過的顏色; 引擎 avail 的 type / syncType (sim 5d4035c7), 沒有才用招式原本的
  it("招式 / 拍招的顏色照那一刻的有效屬性", () => {
    expect(pad).toMatch(/type: a\.type \?\? m\.typeId/);
    expect(pad).toMatch(/moveHex\(m, s\.type\)/);
    expect(pad).not.toMatch(/"--mv": moveHex\(m\) \}/);
    expect(pad).toMatch(/typeOfId\(state\.avail\?\.syncType\?\.\[k\] \?\? e\.sync\.typeId\)/);
  });
  // 第四輪 (12/12 使用者:「拍招擺在中間一定要那麼寬那麼醜嗎? 能不能是有個六角的外框 然後其他四招是切一個斜角跟他切齊的樣式」)
  it("拍招不再佔一欄: 四招 2×2, 六角疊在正中間, 每一格靠六角的那一角切掉 (切口在 globals.css)", () => {
    expect(pad).not.toMatch(/grid-cols-\[minmax\(0,1fr\)_auto_minmax\(0,1fr\)\]/);
    expect(pad).toMatch(/className="ax-keys"/);
    expect(pad).toMatch(/const CORNERS = \["tl", "tr", "bl", "br"\] as const/);
    expect(pad).toMatch(/ax-hex absolute left-1\/2 top-1\/2/);
    const css = read("src/app/globals.css");
    for (const c of ["tl", "tr", "bl", "br"]) expect(css).toContain(`.ax-key[data-c="${c}"] { clip-path: polygon(`);
  });
  it("招式的上色 = 色票本色 (不再把亮度壓到同一階, 也不把淺色壓到 L .74); 用完 = 同色相壓暗去彩 (12/14 「disable 的招式 顏色也不會都是同一個」); 槽不夠 = 暗一階", () => {
    const css = read("src/app/globals.css");
    expect(css).toMatch(/\.ax-key-fill \{[^}]*oklch\(from var\(--mv\) min\(calc\(l \+ 0\.035\), 0\.93\) c h\)/);
    // 第四輪的「壓到 L .47–.57 / .36–.44」與 12/13 上午的「淺色壓到 .74」不要長回來 (電變土褐、遊戲的電 / 一般本來就淺)
    expect(css).not.toMatch(/clamp\(0\.47, calc\(l \* 0\.64\)/);
    expect(css).not.toMatch(/min\(calc\(l \+ 0\.02\), 0\.74\)/);
    expect(css).toMatch(/\.ax-key-fill\.ax-key-off \{[^}]*background: linear-gradient\(to bottom, oklch\(from var\(--mv\)/);
    expect(css).not.toContain("#4d6d73");
    expect(css).toMatch(/\.ax-key-fill\.ax-key-wait \{[^}]*brightness\(0\.74\)/);
    expect(css).toMatch(/\.ax-pip \{/);
    expect(pad).toMatch(/!s\.ok \? "ax-key-off" : s\.wait && "ax-key-wait"/);
  });
  it("色票照遊戲: 一般 = 灰 (不是卡其), 格鬥 = 橘 (不是紅), 龍 = 藍綠 (不是紫); 不可以標 use client", () => {
    const src = read("src/lib/axis/move-colors.ts");
    expect(src).not.toMatch(/^["']use client["']/m);
    const hex = (k: string) => {
      const m = src.match(new RegExp(`${k}: "#([0-9a-f]{6})"`));
      expect(m, k).toBeTruthy();
      const n = parseInt(m![1]!, 16);
      return [n >> 16, (n >> 8) & 255, n & 255] as const;
    };
    const [nr, ng, nb] = hex("normal");
    expect(Math.max(nr, ng, nb) - Math.min(nr, ng, nb)).toBeLessThan(8); // 灰
    const [fr, fg] = hex("fighting");
    expect(fg / fr).toBeGreaterThan(0.4); // 橘, 不是 #c03028 那種紅
    const [dr, , db] = hex("dragon");
    expect(db).toBeGreaterThan(dr * 2); // 藍綠, 不是 #7038f8 那種紫 (紫的紅也高)
    expect(dr).toBeLessThan(80);
  });
  it("拍招六角照遊戲: 還沒好 = 金屬六角 + 倒數掛在下緣 (ax-cd); 好了 = 彩虹 + 亮黃外圈", () => {
    expect(pad).toMatch(/function SyncFace/);
    expect(pad).toMatch(/fill=\{`url\(#\$\{id\}\$\{ok \? "r" : "m"\}\)`\}/);
    expect(pad).toMatch(/counting && <span className="ax-cd absolute left-1\/2 top-\[64%\]/);
    // 六角裡是「只有圖形」的屬性圖 (遊戲那樣), 不是圓形徽章; 18 張都要在
    expect(pad).toMatch(/<img src=\{typeGlyphUrl\(type\)\}/);
    for (let i = 1; i <= 18; i++) expect(existsSync(`public/reference/ui/type-glyph/TYPE_${String(i).padStart(3, "0")}.webp`)).toBe(true);
    // 舊的「空心外框 + 數字取代圖示」不要長回來
    expect(pad).not.toMatch(/fill-background stroke-foreground\/25/);
    expect(read("src/app/globals.css")).toMatch(/\.ax-cd \{/);
  });
});

describe("拍組一律整組拍組的卡面 (「不要只放訓練家頭像」)", () => {
  it("PairFace 畫 cardImageUrl, 不是訓練家胸像", () => {
    const face = read("src/components/axis/face.tsx");
    expect(face).toMatch(/src=\{cardImageUrl\(rec, rarity\)\}/);
    expect(face).not.toMatch(/src=\{faceUrl\(rec\)\}/);
  });
  it("每一個 PairFace 都帶星數 (同一對在出招列表 / 隊伍 / 出招鍵是同一張卡; mango 12/12 抓到列表沒帶)", () => {
    for (const f of ["editor/axis-list.tsx", "editor/battle-pad.tsx"]) {
      const calls = read(`src/components/axis/${f}`).match(/<PairFace [^>]*>/g) ?? [];
      expect(calls.length, f).toBeGreaterThan(0);
      for (const c of calls) expect(c, f).toMatch(/rarity=/);
    }
  });
  it("排軸頁與首頁都不把它裁成圓", () => {
    for (const f of ["editor/axis-list.tsx", "editor/battle-pad.tsx", "editor/team-panel.tsx", "editor/axis-editor.tsx", "home/axis-card.tsx"]) {
      expect(read(`src/components/axis/${f}`)).not.toMatch(/<Pair(Face|Card)[^>]*rounded-full/);
    }
  });
});

describe("練度一律官方圖、疊在卡面上 (「寶數 超覺數 這種數字一定要用官方的圖」「星6 LV200 蛋糕也都是 放在拍組的圖片上」)", () => {
  it("PairCard 就是卡牆那一張 SyncPairCard (寶數六角 / 超覺醒旋風 / Lv / EX 體系), 不另畫一份", () => {
    const face = read("src/components/axis/face.tsx");
    expect(face).toMatch(/<SyncPairCard\s/);
    for (const p of ["potential=", "superAwakening=", "level=", "exRoleUnlocked=", "promotion="]) expect(face, p).toContain(p);
  });
  it("首頁 / 隊伍那一條 / 手機的隊伍 / 一對的設定 都用 PairCard", () => {
    for (const f of ["home/axis-card.tsx", "editor/team-panel.tsx", "team/pair-settings.tsx"]) {
      expect(read(`src/components/axis/${f}`), f).toMatch(/<PairCard /);
    }
    expect((read("src/components/axis/editor/team-panel.tsx").match(/<PairCard /g) ?? []).length).toBe(2);
  });
  it("卡旁邊不再排一串練度圖 / 圓形數字 / 寶數 chip", () => {
    expect(existsSync("src/components/axis/team/state-icons.tsx")).toBe(false);
    for (const f of ["home/axis-card.tsx", "editor/team-panel.tsx", "team/pair-settings.tsx", "editor/battle-pad.tsx", "editor/axis-list.tsx"]) {
      const s = read(`src/components/axis/${f}`);
      expect(s, f).not.toMatch(/StateIcons|GradeBadge/);
      expect(s, f).not.toMatch(/g > 5 \? g - 5 : g/);
    }
  });
  it("出招鍵 / 出招列表的卡面是小的 (只認人), 不疊練度", () => {
    const pad = read("src/components/axis/editor/battle-pad.tsx");
    const list = read("src/components/axis/editor/axis-list.tsx");
    expect(pad).not.toMatch(/<PairCard /);
    expect(list).not.toMatch(/<PairCard /);
    expect(pad).toMatch(/<PairFace [^>]*className="size-6 @\[11rem\]:size-7"/);
    expect(list).toMatch(/<PairFace [^>]*"size-6 lg:size-7"/);
  });
});

describe("一般裝備 = 遊戲裡那個屬性的那一件 (「屬性裝備有對應的圖示 不要混用」)", () => {
  it("18 屬性 × 3 部位的圖都在", () => {
    for (const t of ALL_TYPES) for (const s of GEAR_SLOTS) expect(existsSync(`public${typeGearIcon(t, s)}`), typeGearIcon(t, s)).toBe(true);
  });
  it("不再是技能裝備的圖 + 角落屬性圖示", () => {
    const g = read("src/components/axis/team/gear-set.tsx");
    expect(g).toMatch(/typeGearIcon\(ty, slot\)/);
    expect(g).not.toMatch(/TypeIcon/);
  });
});

describe("捲動 = 細捲軸 + 上下緣淡出 (「盡量不要用這種粗粗的條 可以靠陰影引導」)", () => {
  it("globals.css 有 scroll-fade, 排軸頁自己捲的區塊都掛上", () => {
    expect(read("src/app/globals.css")).toMatch(/@utility scroll-fade \{/);
    // axis-list.tsx 沒有自己捲的區塊了 (12/13 那一招的細節不再畫在右邊中間那個會捲的框; 手機的抽屜是 dialog.tsx)
    for (const f of ["dialog.tsx", "editor/axis-editor.tsx", "team/potential-select.tsx", "team/skill-gear.tsx"]) {
      expect(read(`src/components/axis/${f}`), f).toMatch(/scroll-fade/);
    }
    for (const f of ["team/pick-pair.tsx"]) expect(read(`src/components/axis/${f}`)).not.toMatch(/\[scrollbar-width:none\]/);
  });
});

describe("引擎的輸出不要原封不動攤出來", () => {
  it("連續的敵方行動收成一條", () => {
    expect(read("src/components/axis/editor/axis-list.tsx")).toMatch(/function FoeGroup/);
  });
  it("0 傷害寫原因: 道館戰那一輪擋傷害的規則", () => {
    expect(zeroRules(["我方招式計量槽上限-2", "僅限一般屬性或效果絕佳", "我方效果絕佳時威力提升5"])).toBe("僅限一般屬性或效果絕佳");
    expect(zeroRules(["特殊傷害0"])).toBe("特殊傷害0");
    expect(zeroRules([])).toBeNull();
  });
  it("「帶入我的練度」不等引擎 (前科: 引擎還在算時按了靜靜 return)", () => {
    const b = read("src/components/axis/team/team-builder.tsx");
    expect(b).not.toMatch(/if \(!enginePairs \|\| !team\.length\) return/);
    expect(read("src/components/axis/editor/team-panel.tsx")).not.toMatch(/disabled=\{!enginePairs/);
  });
  it("敵方沒動不再掛骰子", () => {
    expect(read("src/components/axis/editor/axis-list.tsx")).not.toMatch(/沒動 \(隨機\)/);
  });
  it("「中物理爆傷爆擊狀態」拿掉位置後找得到圖", () => {
    expect(iconFileOf("物理爆傷爆擊狀態")).toBe("break_physical");
  });
});
