import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// 匯出圖卡出招那一行 = 排軸頁收著那一列 (axis-list.tsx 的 MoveLine) 逐項同一套 ——
// 2026-12-12 使用者:「那些中束縛 晚一點才開始 差一點就吃到 這類的通通拿掉 你加一個icon … 旁邊寫個機率」
const src = readFileSync("src/components/axis/editor/axis-card-image.ts", "utf8");

describe("匯出圖卡: 不確定的東西 = 遊戲的圖 + 機率, 不寫字", () => {
  it("出招那一行不寫「要害 N% / 不要害 / 發生 / 沒動 / 手動 / 晚一點才開始」", () => {
    expect(src).not.toMatch(/`要害 \$\{/);
    expect(src).not.toMatch(/text: "(要害|不要害|發生|沒動|手動)"/);
    expect(src).not.toMatch(/"晚一點才開始"|"剛結束"/);
    expect(src).toMatch(/function drawToggle/);
  });
  it("整張圖沒有骰子 (排軸頁第三輪: 傷害本身就是區間, 敵方沒動也不掛骰子)", () => {
    expect(src).not.toMatch(/dice: true/);
    expect(src).not.toMatch(/drawDice/);
  });
  it("對手身上的效果 (「中束縛」) 拿掉位置再找圖", () => {
    expect(src).toMatch(/\^\(\[中右左\]\)/);
  });
  it("有威力的招打中還是 0 = 🚫 + 擋掉它的那一輪規則 (排軸頁的 zeroRules, 同一支)", () => {
    expect(src).toMatch(/import \{ zeroRules \} from "\.\/axis-list"/);
    // 找不到那一條規則 = 只有 🚫 (12/15 使用者:「打不出傷害 沒開成 這種 都換掉 我寧願你只用 icon」)
    expect(src).toMatch(/zeroWhy \? \[\{ glyph: "ban", color: C\.bad \}, \{ text: zeroWhy/);
    expect(src).not.toMatch(/打不出傷害"/);
  });
});

// 排軸頁第三輪 (84f682c) 跟著改的: 這幾條壞掉都沒有徵兆 —— 圖照樣畫得出來, 只是又長回使用者否決過的樣子
describe("匯出圖卡: 跟排軸頁第三輪同一套", () => {
  it("傷害一律區間 (「我說傷害要是區間 區間 怎麼又不見了呢」): 每一招 / 總分", () => {
    expect(src).toMatch(/wanRange\(\.\.\.rowRange\(r\)\)/);
    // 總分: 引擎的 lo / hi (照目前的機率開關), 舊引擎沒有才等比例放 (stage-hero 同一條)
    expect(src).toMatch(/wanRange\(\.\.\.\(result\.lo != null && result\.hi != null \? \[result\.lo, result\.hi\] as const : scaleRange\(result\.score, result\.rows\)\)\)/);
    // 平均的那個單值不要長回來
    expect(src).not.toMatch(/\bwan\(r\.dmg\)|\bwan\(result\.score\)/);
  });
  it("拍組一律整組拍組的官方卡面, 不是訓練家胸像 (「不要只放訓練家頭像」)", () => {
    expect(src).toMatch(/drawPairFace\(ctx, img, pv\?\.card/);
    expect(src).not.toMatch(/faceUrl\(rec\)/);
    expect(src).not.toMatch(/function drawFace\b/);
  });
  it("一般裝備 = 那個屬性的那一件 (「屬性裝備有對應的圖示 不要混用」), 不是技能裝備的圖 + 角落屬性圖示", () => {
    expect(src).toMatch(/typeGearIcon\(t, slot\)/);
    expect(src).not.toMatch(/type: t \? typeIconUrl\(t\)/);
  });
  it("連續的敵方行動收成一條「×N」(「為什麼敵人那麼多動」; 12/15 起不寫「對手 N 動」)", () => {
    expect(src).toMatch(/`×\$\{g\.items\.length\}`/);
    expect(src).toMatch(/kind: "foes"/);
  });
});

// 排軸頁的機率開關換成引擎的新格式 (b83c661, sim c42a7589 的 chance: "majority"):
// 2026-12-12 使用者:「不要幫使用者判斷機率的東西 超過50%就預設中 低於50%就預設不中 但都要有開關讓使用者開」
describe("匯出圖卡: 機率事件一個一顆 (新引擎)", () => {
  it("名字 / 畫不畫 / 舊的強制旗標都用 lib/axis/chances.ts 那一份 (排軸頁的 chanceToggles / legacyToggles)", () => {
    expect(src).toMatch(/import \{ chanceName, chanceShown, legacyForced \} from "@\/lib\/axis\/chances"/);
    expect(src).toMatch(/if \(r\?\.chances\) \{/);
    expect(src).toMatch(/const shown = list\.filter\(chanceShown\)/);
    // 命中有自己的圖 (stat_acc), 不是一小塊字
    expect(src).toMatch(/name === "命中" \? HIT_ICON/);
  });
  it("敵方那一格與開場的開關也畫 (收成一條的那幾動只剩琥珀點)", () => {
    expect(src).toMatch(/chances: chanceChips\(e\.chances \?\? \[\], allyTag, FOE_TOG_ICON\)/);
    expect(src).toMatch(/chanceChips\(result\?\.openChances \?\? \[\]/);
    expect(src).toMatch(/x\.edited \|\| x\.chanceSet/);
  });
  // 排軸頁 665bcf3:「開關上看得到的只能是圖 + %, 沒有任何字的退路」(gym 12/12 轉述「加一個icon 讓我點 … 不需要那麼多文字」)
  it("開關一律是圖: 沒有遊戲圖的效果照 effectIconFile 分類 (effect_*), 不退回一小塊字", () => {
    expect(src).toMatch(/battleIconSrc\(effectIconFile\(name\.replace\(\/\^\[中右左\]\(\?=\\S\)\/, ""\)\)\)/);
    expect(src).not.toMatch(/pillW|m\.label/);
  });
  it("全體招式打誰也是圖: 對手 = 三個點 (實心的是牠), 我方 = 那一對的小卡面", () => {
    expect(src).toMatch(/\[2, 0, 1\]\.indexOf\(tag\.foe\)/);
    expect(src).toMatch(/\{ card: pv\[t\]\.card \}/);
  });
});

// 排軸頁 7e7ceec (gym 轉使用者 12/12:「攻擊招式要可以選打對面哪一隻欸」「給山葵能不能是箭頭 然後給那個拍組的圖示」)
describe("匯出圖卡: 打誰 / 給誰是圖, 排在那一行最前面", () => {
  it("打誰 = 單體招式 (target.ts 的 aimable) 一律三個點, 照畫面左 中 右; 給誰 = 箭頭 + 那一對的卡面", () => {
    expect(src).toMatch(/import \{ aimable, SCREEN_ORDER \} from "@\/lib\/axis\/target"/);
    expect(src).toMatch(/if \(mc\.nFoes > 1 && aimable\(cmd, pair\)\)/);
    expect(src).toMatch(/foe: cmd\.target \?\? 0, order: mc\.nFoes === 3 \? SCREEN_ORDER/);
    expect(src).toMatch(/\{ glyph: "arrow", color: C\.sub \}, \{ face: ally \}/);
    // 「打中」「給山葵」這種字不要長回來
    expect(src).not.toMatch(/`打\$\{|`給\$\{/);
  });
  it("打誰 / 給誰排在失敗 / 0 傷害的原因 / 場地前面 (接在「換成 X」後面會讀成換給誰)", () => {
    const body = src.slice(src.indexOf("function metaOf("));
    const at = (s: string) => body.indexOf(s);
    expect(at("aimable(cmd, pair)")).toBeGreaterThan(-1);
    expect(at("aimable(cmd, pair)")).toBeLessThan(at("const bad ="));
    expect(at('glyph: "arrow"')).toBeLessThan(at("const bad ="));
    expect(at("const bad =")).toBeLessThan(at("for (const f of r?.fx"));
  });
});

// 排軸頁 c1d4222 (gym 轉使用者 12/12:「寶數 超覺數 這種數字一定要用官方的圖」「星6 LV200 蛋糕也都是 放在拍組的圖片上 然後整個版面的利用率提高 不要那麼冗」)
describe("匯出圖卡: 練度疊在卡面上 = 排軸頁的 PairCard (卡牆的 SyncPairCard), 不另訂一套", () => {
  const card = readFileSync("src/components/sync-pair-card.tsx", "utf8");
  it("座標照 SyncPairCard 的 viewBox 128: 右上 Lv / 左緣 EX 體系 / 下緣中央類別徽章 / 左下寶數六角 · 超覺醒旋風", () => {
    expect(src).toMatch(/const k = s \/ 128;/);
    // 5. Lv
    expect(card).toMatch(/x="124"\s+y="22"/);
    expect(src).toMatch(/strokeText\(lv, x \+ 124 \* k, y \+ 22 \* k\)/);
    expect(src).toContain("`Lv.${p.st.level}`");
    // 6c. EX 體系
    expect(card).toMatch(/x="5"\s+y="61"\s+width="26"\s+height="16"/);
    expect(src).toMatch(/x \+ 5 \* k, y \+ 61 \* k, 26 \* k, 16 \* k, 0\)/);
    // 6d. 類別徽章
    expect(card).toMatch(/x="53"\s+y="103"\s+width="22"\s+height="22"/);
    expect(src).toMatch(/x \+ 53 \* k, y \+ 103 \* k, 22 \* k, 22 \* k\)/);
    // 7. 計數
    expect(card).toMatch(/x=\{superAwakening > 0 \? 0 : -2\}\s+y=\{superAwakening > 0 \? 90 : 92\}/);
    expect(src).toContain('"/reference/ui/awakening_level_on.webp"');
    expect(src).toContain('"/reference/ui/sync_icon.webp"');
    expect(src).toMatch(/x - 2 \* k, y \+ 92 \* k, 42 \* k, 36 \* k\)/);
    expect(src).toMatch(/p\.rec\.hasAwakening \? sa >= 5 : pot >= 5/);
  });
  it("卡旁邊不再排寶數 chip / 「Lv200」字; 隊伍畫的是 drawPairCard; 虛線拿掉了 (12/14 「拍組選了以後虛線就可以拿掉」)", () => {
    expect(src).not.toMatch(/drawGrade|GRADE_SWATCH|GRADE_LABELS/);
    expect(src).not.toMatch(/`Lv\$\{/);
    const team = src.slice(src.indexOf("function drawTeam("), src.indexOf("function balanced("));
    expect(team).toMatch(/drawPairCard\(ctx, img, p, /);
    expect(src).not.toMatch(/dflt/);
  });
  it("出招那一列的卡面是小的 (排軸頁 MoveLine 的 size-6: 只認人, 不疊練度)", () => {
    expect(src).toMatch(/const FACE = 24;/);
    expect(src).toMatch(/drawPairFace\(ctx, img, pv\?\.card \?\? null, FACE_X, cy, FACE,/);
  });
});
