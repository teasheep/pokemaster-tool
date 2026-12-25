import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { twoMoveCols } from "@/components/axis/editor/card-cols";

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
  it("沒出手 / 沒打中 / 有威力打中了還是 0 = 傷害那一欄寫 0, 不寫原因 (12/15 使用者:「禁止符號其實有點莫名其妙 是不是寫0就好了」)", () => {
    // 跟排軸頁同一條 (row-hints 的 zeroHit): 有出手、有威力、還是 0
    expect(src).toMatch(/failed: zeroHit\(cmd, r, input\.pairs\[cmd\.actor\]\)/);
    expect(src).toMatch(/else if \(it\.failed\) text\(ctx, "0", right/);
    expect(src).not.toMatch(/function drawBan|glyph\?: "ban"/);
    expect(src).not.toMatch(/glyph: "ban"/);
    expect(src).not.toMatch(/zeroRules|打不出傷害"/);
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
  it("敵方的行動畫回來 (12/15 使用者:「對手出招直接不見了? 那個還是蠻重要的」): 我方兩招之間連續的幾動一列, 淺磚紅底, 每一動 = 那一隻的寶可夢 + 招式名", () => {
    expect(src).toMatch(/function drawFoeRun\(/);
    expect(src).toMatch(/result\.enemyRows\.filter\(\(e\) => !e\.removed\)/);
    expect(src).toMatch(/kind: "foes"/);
    expect(src).toMatch(/ctx\.fillStyle = C\.foeWash/);
  });
});

// 排軸頁的機率開關換成引擎的新格式 (b83c661, sim c42a7589 的 chance: "majority"):
// 2026-12-12 使用者:「不要幫使用者判斷機率的東西 超過50%就預設中 低於50%就預設不中 但都要有開關讓使用者開」
describe("匯出圖卡: 機率事件一個一顆 (新引擎)", () => {
  it("名字 / 畫不畫 / 舊的強制旗標都用 lib/axis/chances.ts 那一份 (排軸頁的 chanceToggles / legacyToggles)", () => {
    expect(src).toMatch(/import \{ amountOf, chanceName, chanceShown, [^}]*legacyForced \} from "@\/lib\/axis\/chances"/); // 12/18 多了 critRunKey / critRuns (連續攻擊逐段要害收成一顆)
    expect(src).toMatch(/if \(r\?\.chances\) \{/);
    expect(src).toMatch(/= list\.filter\(chanceShown\)/);
    // 命中有自己的圖 (stat_acc), 不是一小塊字
    expect(src).toMatch(/name === "命中" \? HIT_ICON/);
  });
  it("只畫這次算發生的 (亮的圖), 不寫機率 (12/15 使用者:「有打中就亮 icon 不需要再寫機率了吧」); 開場的也畫", () => {
    expect(src).toMatch(/c\.what === "pick" \|\| c\.on/);
    expect(src).toMatch(/chanceChips\(result\?\.openChances \?\? \[\]/);
    expect(src).not.toMatch(/\bpct\(|Math\.round\(p \* 100\)/);
  });
  // 排軸頁 665bcf3:「開關上看得到的只能是圖 + %, 沒有任何字的退路」(gym 12/12 轉述「加一個icon 讓我點 … 不需要那麼多文字」)
  it("開關一律是圖: 沒有遊戲圖的效果照 effectIconFile 分類 (effect_*), 不退回一小塊字", () => {
    expect(src).toMatch(/battleIconSrc\(effectIconFile\(name\.replace\(\/\^\[中右左\]\(\?=\\S\)\/, ""\)\)\)/);
    expect(src).not.toMatch(/pillW|m\.label/);
  });
  it("同一種事件只有其中幾隻發生才標是哪一隻: 對手 = 三個點 (實心的是牠)", () => {
    expect(src).toMatch(/\[2, 0, 1\]\.indexOf\(tag\.foe\)/);
  });
});

// 排軸頁 7e7ceec (gym 轉使用者 12/12:「攻擊招式要可以選打對面哪一隻欸」「給山葵能不能是箭頭 然後給那個拍組的圖示」)
// 12/15 使用者:「是不是只需要 時間 BC 打誰 傷害數 這樣就好」「圖片上放網址是什麼想法 又不能點」「加一個 @教練休息室 的浮水印就好」
describe("匯出圖卡: 一招一行 = 時間 / 招式 / BC / 打誰 / 傷害", () => {
  it("打誰 = 單體招式 (target.ts 的 aimable) 三個點照畫面左 中 右 / 全體 = 全亮 / 給誰 = 箭頭 + 那一對的卡面; 不寫「打中」「給山葵」", () => {
    expect(src).toMatch(/import \{ aimable, SCREEN_ORDER \} from "@\/lib\/axis\/target"/);
    expect(src).toMatch(/if \(aimable\(cmd, input\.pairs\[cmd\.actor\], r\)\) return \{ foe: cmd\.target \?\? 0 \}/);
    expect(src).toMatch(/function drawAim\(/);
    expect(src).not.toMatch(/`打\$\{|`給\$\{/);
  });
  it("BC = 按下去那一刻的拍招倒數 (引擎的 avail.cd); 欄名一行", () => {
    expect(src).toMatch(/bc: r\?\.avail\?\.cd \?\? null/);
    expect(src).toMatch(/text\(ctx, "BC", bcC/);
    // 12/15 使用者:「右邊有點太擠 … 間距大一點」: 一列 26 → 36
    expect(src).toMatch(/const ROW_H = 36;/);
  });
  it("沒有影片 / 網址 / 作者 / 備註: 網址只進 QR code (詳細版, 「都有QRcode了 備註就不要寫」), 右下角「@教練休息室」", () => {
    expect(src).toMatch(/encodeQr\(`\$\{SITE_URL\}\/axes\/\$\{input\.axisId\}`/);
    expect(src).not.toMatch(/text\(ctx, [^;]*SITE_URL/);
    expect(src).toMatch(/input\.visibility !== "private"/);
    expect(src).toMatch(/`@\$\{SITE_NAME\}`/);
    expect(src).not.toMatch(/m\.note|input\.note|drawNote|label\(ctx, "備註"/);
  });
  it("拍招 = 遊戲的拍招圖示 (sync_icon.webp), 不畫自己的六角", () => {
    expect(src).toMatch(/SYNC_ICON_SRC = "\/reference\/ui\/sync_icon\.webp"/);
    expect(src).not.toMatch(/function drawHex|HEX_POINTS/);
  });
  it("名字寫完整 (「名稱要寫完整 潛能要寫完整」): 招式名 / 拍組名 / 潛能 / 標題放不下就換行, 不截斷", () => {
    expect(src).toMatch(/wrapF\(ctx, name, room, nf\)/);
    expect(src).toMatch(/wrapF\(ctx, p\.short, tw, NAME_F\)/);
    expect(src).toMatch(/wrapF\(ctx, p\.pot\.name, /);
    expect(src).toMatch(/wrapF\(ctx, title, tw/);
    expect(src).not.toMatch(/fit\(ctx, (name|p\.short|p\.pot\.name|title),/);
  });
  it("裝備加起來寫一行 (「裝備至少總結一下白值跟+%數」): 攻擊 / 特攻 / 招式 % / 拍招 %; 石盤 = 每一對一個小盤, 顏色跟石盤 modal 同一組", () => {
    expect(src).toMatch(/function sumGear\(/);
    expect(src).toMatch(/\[GEAR_VALUES\.atk\.name, `\+\$\{g\.atk\}`/);
    expect(src).toMatch(/function drawMiniGrid\(/);
    expect(src).toMatch(/GRID_KIND\[c\.kind\]/);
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
    const team = src.slice(src.indexOf("function drawTeam("), src.indexOf("function drawGear("));
    expect(team).toMatch(/drawPairCard\(ctx, img, p, /);
    expect(src).not.toMatch(/dflt/);
  });
  it("出招那一列的卡面是小的 (排軸頁 MoveLine 的 size-6: 只認人, 不疊練度)", () => {
    expect(src).toMatch(/const FACE = 24;/);
    expect(src).toMatch(/drawPairFace\(ctx, img, pv\?\.card \?\? null, faceX, cy, FACE, null\)/);
  });
});

describe("兩欄 (12/15 使用者:「出招固定在右邊 資訊固定在左邊」「我也沒有一定要正方形 該容易閱讀的地方 還是幫我容易閱讀一點」)", () => {
  it("左 = 隊伍 · 裝備 · 開場 · QR, 右 = 出招 (右邊比左邊寬)", () => {
    expect(src).toMatch(/let CW = LCOL \+ GAP \+ RCOL;/);
    expect(src).toMatch(/if \(twoMoveCols\(input\.doc\.script\.length, h, W\)\) \{/); // 招數很多才分兩欄 (W44), 照舊在右邊
    const n = (k: string) => Number(src.match(new RegExp(`const ${k} = (\\d+);`))?.[1]);
    expect(n("RCOL")).toBeGreaterThan(n("LCOL"));
    expect(src).toMatch(/const yl = inCol\(LEFT, /);
    expect(src).toMatch(/parts\.push\(\(y\) => drawTeam\(ctx, m, img, y\)\)/);
    expect(src).toMatch(/parts\.push\(\(y\) => drawQr\(ctx, m, y\)\)/);
    expect(src).toMatch(/const yr = inCol\(RIGHT, \(\) => drawMoves\(ctx, m, img, bodyTop, 0, cut\)\)/);
  });
  it("平常的軸 (我方 28 招以內) 一定是一欄; 一欄排下來高度超過寬的 2 倍才分兩欄 (W44)", () => {
    for (let n = 0; n <= 28; n++) expect(twoMoveCols(n, 99_999, 1032)).toBe(false);
    expect([twoMoveCols(34, 1772, 1032), twoMoveCols(68, 2958, 1032)]).toEqual([false, true]);
  });
  it("左上角 = 主要的對手 (訓練家 + 右下角牠的寶可夢); 都沒有 = 大的弱點屬性, 不寫名字第一個字 (「一個傷字 很醜欸」)", () => {
    expect(src).toMatch(/const trainer = trainerArts\(hero\)\.find\(\(u\) => img\.has\(u\)\)/);
    expect(src).toMatch(/const mon = monArts\(hero\)\.find\(\(u\) => img\.has\(u\)\)/);
    expect(src).toMatch(/hero\.weakId \?\? m\.input\.info\?\.weak/);
    expect(src).not.toMatch(/hero\.boss\.replace\(\/\^VS\\s\*\/, ""\)\]\[0\]/);
  });
  it("隊伍: 三對直的排, 卡 + 名字 / 潛能在左, 小石盤 + 能量「用了/上限」在右 (「石盤70 那個 icon 就不用了 或者你要寫 69/70」)", () => {
    const team = src.slice(src.indexOf("function drawTeam("), src.indexOf("function drawGear("));
    expect(team).toMatch(/drawMiniGrid\(ctx, mg, BX \+ BW - GRID_W \/ 2/);
    expect(team).toMatch(/能量 \$\{mg\.used\}\/\$\{mg\.cap\}/);
    expect(team).toMatch(/!mg\.academy/);
    expect(src).not.toMatch(/grid_\$\{60/);
  });
  it("字太長先縮字, 不截斷 (12/15 使用者:「字太長的招式可以考慮縮小字體 但不要裁切掉文字內容」): 招式名縮到 NAME_MIN 才換行; 裝備名 / VS 誰 / 傷害 / 開場對手名一樣", () => {
    expect(src).toMatch(/function fitSize\(/);
    expect(src).toMatch(/const alone = fitSize\(ctx, name, room, NAME_F, wt\)/);
    expect(src).toMatch(/const NAME_MIN = 11;/);
    expect(src).not.toMatch(/fit\(ctx, (g\.head|hero\.boss|fo\.name|wanRange)/);
  });
  it("裝備的詞條照條件併成一條 (「麻痺+招式20% 這樣就好 不用5*2 4*3」): 不寫 ×N", () => {
    expect(src).toMatch(/function skillLabel\(/);
    expect(src).not.toMatch(/×\$\{n\}/);
  });
});

describe("別人的軸右上角那一顆 (12/15 使用者:「複製一份的按鈕會被右邊裁切到」「複製一份 這四個字也不太直觀」)", () => {
  const editor = readFileSync("src/components/axis/editor/axis-editor.tsx", "utf8").replace(/\r\n/g, "\n");
  const hero = readFileSync("src/components/axis/editor/stage-hero.tsx", "utf8");
  it("叫「存到我的軸」; 最右邊一律是有框的鈕 (儲存 / 存到我的軸), 不往外推 (推出去會被切掉右邊框)", () => {
    expect(editor).toMatch(/存到我的軸\n\s*<\/Button>/);
    expect(editor).not.toMatch(/>\s*複製一份\s*</);
    expect(editor).not.toContain("-mr-1.5\")");
    expect(hero).toMatch(/\{action && <div className="shrink-0 max-sm:order-2">\{action\}<\/div>\}/);
  });
});
