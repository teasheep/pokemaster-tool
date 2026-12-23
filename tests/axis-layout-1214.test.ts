// 排軸頁 12/14 使用者 (截圖圈起來那幾處):
//   「上面的空間應該不需要 置頂吧」「敵人也給個臉+寶可夢的組合」「文字部分一律是拍組的完整名稱」「狀態 icon 可以小一點點 但所有東西的間距大一點」
//   「上下一步是這個系統的東西 應該要放到最上面」「鬥陣不然跟場地領域那些放一起好了 放在左上多一層」「帶入我的練度 … 先不要這個按鈕」
//   「很多地方拍組的寶數也就是左下角會被切到 都要修」
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { foeFullName } from "@/lib/axis/foe-name";

import { gameOrder, type StatusItem } from "@/components/axis/editor/live-state";

const read = (p: string) => readFileSync(p, "utf8");
const editor = read("src/components/axis/editor/axis-editor.tsx");
const loading = read("src/app/axes/[id]/loading.tsx");
const live = read("src/components/axis/editor/live-state.tsx");
const pad = read("src/components/axis/editor/battle-pad.tsx");

describe("排軸頁 12/14", () => {
  it("右邊不再上下各留一塊彈性空白 (對手接在最上面那一條底下); 骨架同構", () => {
    for (const s of [editor, loading]) {
      expect(s).toContain("lg:grid-rows-[auto_auto_minmax(0,max-content)_minmax(0,1fr)]");
      expect(s).not.toContain("lg:grid-rows-[auto_minmax(0,1fr)_auto");
    }
  });
  it("對手: 臉 (訓練家 + 寶可夢) + 完整名字; 左上角天氣場地領域 | 我方全體 (鬥陣) 一橫排", () => {
    expect(live).toMatch(/function FoeFace\(/);
    expect(live).toContain("{live.side.length > 0 && <FieldPills items={live.side} />}");
    expect(live).toContain('className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 max-lg:hidden"');
    expect(editor).toContain("foeFullName(tr, mon)");
    expect([foeFullName("小剛", "大岩蛇"), foeFullName("", "大岩蛇"), foeFullName("小剛", null), foeFullName("大岩蛇", "大岩蛇")]).toEqual(["小剛 & 大岩蛇", "大岩蛇", "小剛", "大岩蛇"]);
  });
  it("拍組名字一律 pairName (人名 & 寶可夢名), 不再切成只剩訓練家", () => {
    expect(pad).toMatch(/export function pairFullName[\s\S]{0,200}pairName\(rec\)/);
    expect(pad).not.toContain("pairShortName");
  });
  it("復原 / 重做 / 存檔: 桌機在最上面那一條, 出招鍵上面那一條只剩手機", () => {
    expect(editor).toMatch(/max-lg:hidden">\s*<button type="button" className=\{iconBtn\} title="復原 Ctrl\+Z"/);
    expect(pad).toContain('className={cn(iconBtn, "-ml-1 lg:hidden")} title="復原 Ctrl+Z"');
  });
  it("「帶入我的練度」先拿掉 (按鈕), hook 留著", () => {
    expect(read("src/components/axis/editor/team-panel.tsx")).not.toContain("帶入我的練度\"");
    expect(editor).not.toContain("useImportMine");
    expect(read("src/components/axis/team/team-builder.tsx")).toContain("export function useImportMine");
  });
  it("寶數六角不被裁: 排軸頁的卡一律 bleed (唯讀卡也開 overflow-visible, 外框與 svg 兩層)", () => {
    expect(read("src/components/axis/face.tsx")).toMatch(/<SyncPairCard[\s\S]{0,400}\n\s*bleed\n/);
    expect(read("src/components/axis/team/pick-pair.tsx")).toContain("awakenable={c.hasAwakening} bleed ");
    const card = read("src/components/sync-pair-card.tsx");
    expect(card).toContain('bleed ? "overflow-visible" : "overflow-hidden"');
    expect(card).toContain('(onCountClick || bleed) && "overflow-visible"');
  });
  // 第二輪 (同一天): 「左右對調更好看一點欸」「左邊剩1/3呢」「招式改成圓形 像遊戲那樣」「icon上的數字可以再小一點」「定好 一排就是四個狀態 icon」「敵人跟我們都一樣」
  //   「順序也要參考遊戲中的 應該是異常妨礙會再前面 然後是能力上升下降 然後是其他」「點拍組 … 把它弄成一整個點了都會跳 modal」
  it("桌機: 左 2/5 = 對手 + 出招鍵, 右 3/5 = 出招列表 (1/3 太擠); 骨架同構", () => {
    for (const s of [editor, loading]) {
      expect(s).toContain("lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]");
      expect(s).toContain("contents lg:col-start-2 lg:row-span-3");
      expect(s).not.toContain("xl:grid-cols-[30rem");
    }
    expect(editor).toContain('className="lg:col-start-1 lg:row-start-2');
  });
  it("桌機的招式 = 有圓角的長方形, 兩邊對齊 HP 條 (12/14 圓鍵 →「改成長方形的 有圓角的然後對齊血量兩邊」), 骨架也是", () => {
    const css = read("src/app/globals.css");
    expect(css).toContain(".ax-keys { margin-inline: 0.125rem; }");
    expect(css).toContain(".ax-keys > .ax-key { height: var(--ax-key); border-radius: 10px; padding: 7px 10px; }");
    expect(css).not.toMatch(/border-radius: 9999px; flex-direction: column|clip-path: none|repeat\(2, var\(--d\)\)/);
    expect(read("src/components/axis/editor/live-state.tsx")).toContain('<HpMeter pct={hp / 100} text={hp <= 0 ? "倒下" : `${Math.max(1, Math.round(hp))}%`} faint={hp <= 0} className="mx-0.5 h-3.5 lg:h-4"');
    expect(loading).toContain("lg:h-(--ax-key) lg:rounded-[10px]");
    expect(loading).not.toContain("lg:rounded-full");
  });
  it("HP: 我方在那一對的最上面 + % (12/14「血量移動到拍組上方加個%數」); 對手每個模式都有, 傷害挑戰寫 ∞ (「傷害戰這種就寫個無限大記號」)", () => {
    const pad = read("src/components/axis/editor/battle-pad.tsx");
    expect(pad.indexOf("      {hp}\n")).toBeGreaterThan(0);
    expect(pad.indexOf("      {hp}\n")).toBeLessThan(pad.indexOf("{head && <div className=\"min-w-0 flex-1 self-stretch pb-1 max-lg:hidden\">{head}</div>}"));
    const st = live.slice(live.indexOf("export function AllyStatus("), live.indexOf("\n}\n", live.indexOf("export function AllyStatus(")));
    expect(st).not.toContain("allyHp");
    expect(live).toContain('const hpText = (hp: FoeHp) => (hp.inf ? "∞" :');
    expect(live).toContain('const inf = !g && (mode === "strong" || mode === "dc");');
    expect(live).toContain("const realHp = result.allyHpAbs === true;");
    // 沒有真血量的模式一律記 100% (12/14 使用者「你至少把血量條亮出來然後記為100%」)
    expect(live).toContain("(realHp && st ? Math.max(0, Math.min(100, st.allies[k]?.hp ?? 100)) : 100)");
    expect(read("src/components/axis/editor/axis-editor.tsx")).toContain("hp={(k) => <AllyHp live={live} k={k} />}");
  });
  it("狀態圖: 桌機一排固定 4 個 (對手與我方同一個元件), 數字 0.4 ×", () => {
    expect(live).toContain("lg:grid-cols-[repeat(4,var(--s))] lg:justify-center lg:gap-x-[calc(var(--s)*0.95)]");
    expect(live).not.toContain("lg:justify-between");
    expect(live).not.toContain("lg:grid-cols-[repeat(auto-fill");
    expect(live).toContain("text-[max(7px,calc(var(--s)*0.4))]");
  });
  it("狀態照遊戲的順序: 異常 / 妨害 → 能力 → 屬性抵抗 → 其他 (同一類照原本順序)", () => {
    const img = (key: string, file: string): StatusItem => ({ key, name: key, icon: { kind: "img", src: `/reference/ui/battle/${file}.webp` } });
    const out = gameOrder([img("other", "boost_physical"), img("rebuff", "rebuff_down_05"), img("atk", "stat_atk_down"), img("para", "abnormal_paralysis"), img("trap", "hindrance_trap"), img("def", "stat_def")]);
    expect(out.map((it) => it.key)).toEqual(["para", "trap", "atk", "def", "rebuff", "other"]);
    expect(live.match(/return gameOrder\(out\)/g)?.length).toBe(3);
  });
  it("桌機出招鍵上的那一對: 卡 + 名字一顆鈕 (開練度 / 石盤 / 潛能的 modal); 名字下面那一排小圖拿掉, 改放迎擊順序", () => {
    const team = read("src/components/axis/editor/team-panel.tsx");
    const head = team.slice(team.indexOf("export function PairHead"), team.indexOf("export function TeamTools"));
    expect(head).not.toContain("PairSpecs");
    expect(head).not.toContain("GridPower");
    expect(head).not.toContain("onOpenPair(k, ");
    expect(head).toContain("迎擊 {order}");
  });
  it("桌機: 出招鍵上面那一條不佔一列 (截圖打 X 的空白), 裝備搬到最上面那一條", () => {
    expect(pad).toContain('"flex h-10 items-center gap-0.5 text-xs text-(--ax-sub) lg:h-0"');
    expect(editor).not.toContain('onGear={gearProps.onGear} className="max-lg:hidden"');
    expect(editor).toContain("<TeamTools team={doc.team} gearSet={gearProps.gearSet} onGear={gearProps.onGear} gearPairs={gearPairs} />");
  });
});

describe("HP 條的數字在正中間 / 對手 HP 在頭上 / 一隻也只佔 1/3 / 給誰 = 卡面 (12/14)", () => {
  const live = read("src/components/axis/editor/live-state.tsx");
  const list = read("src/components/axis/editor/axis-list.tsx");
  it("HP 條 = HpMeter (數字寫在條裡, .ax-hp-num); 對手與我方同一條", () => {
    expect(live).toMatch(/function HpMeter\([\s\S]{0,900}ax-hp-num/);
    expect(live).toMatch(/function HpBar\([\s\S]{0,200}<HpMeter/);
    expect(read("src/app/globals.css")).toContain(".ax-hp-num {");
  });
  it("名字旁邊不寫 左 / 中 / 右; 桌機 HP 條排在臉 + 名字前面; 敵我之間 (桌機) 不畫線", () => {
    expect(live).not.toMatch(/\{pos && <span/);
    const desk = live.slice(live.indexOf("{/* 桌機 */}"), live.indexOf("{/* 桌機: 倒下的不畫狀態"));
    expect(desk.indexOf("<HpBar")).toBeGreaterThan(-1);
    expect(desk.indexOf("<HpBar")).toBeLessThan(desk.indexOf("<FoeFace"));
    expect(live).toContain("lg:border-b-0 lg:px-5");
  });
  it("桌機一律三欄、照位置擺 (一隻 = 中間那 1/3)", () => {
    expect(live).toContain('<div className="grid gap-y-1 lg:grid-cols-3 lg:gap-x-6 lg:gap-y-3">');
    expect(live).toContain('f === 2 ? "lg:col-start-1" : f === 0 ? "lg:col-start-2" : "lg:col-start-3"');
  });
  it("給誰 = 三對的卡面, 不是名字", () => {
    const give = list.slice(list.indexOf('<Section label="對象">'), list.indexOf('<Section label="停用">'));
    expect(give).toContain("{faces[k]}");
    expect(give).not.toMatch(/>\s*\{t\}\s*</);
  });
});
