// 排軸頁 + modal: 說明小字 / 括號補充 / title 裡的長說明 不要長回來
//   2026-12-12 使用者:「三對共用一套 (隊裡沒有這個屬性:...) 這種費話拜託都拿掉」—— 留下來的只能是名稱、數字、要按的東西;
//   規則 / 道理用圖或狀態表現 (例如裝備對誰有效 = EffectFaces 的頭像, 改過 = 分頁上的琥珀點)。
//   壞掉沒有徵兆: 畫面照樣畫得出來, 只是又多一行字。
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = "src/components/axis";
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith(".tsx") ? [p] : [];
  });

/** 拿掉註解, 只留會變成畫面 / title 的程式碼 */
function code(p: string): { line: number; text: string }[] {
  return readFileSync(p, "utf8")
    .split(/\r?\n/)
    .map((text, i) => ({ line: i + 1, text: text.replace(/\{\/\*.*?\*\/\}/g, "").replace(/\s\/\/ .*$/, "") }))
    .filter(({ text }) => !/^\s*(\/\/|\*|\/\*)/.test(text));
}

const all = files(ROOT).map((p) => ({ p, lines: code(p) }));
const hits = (re: RegExp, also: RegExp = /(?:)/) =>
  all.flatMap(({ p, lines }) => lines.filter((l) => re.test(l.text) && also.test(l.text)).map((l) => `${p}:${l.line}  ${l.text.trim().slice(0, 120)}`));

describe("排軸頁沒有說明小字", () => {
  it("不教使用者「點一下會怎樣」(圖亮 / 灰 / 琥珀點 已經講了)", () => {
    expect(hits(/點一下/)).toEqual([]);
  });
  it("title / label 裡沒有括號補充 (「收起出招鍵 (只看軸)」「 (隊裡沒有這個屬性: …)」那種)", () => {
    expect(hits(/(title|label)=/, /["`][^"`]*?[（(][一-鿿]/)).toEqual([]);
  });
  it("dialog 的 description 只給螢幕閱讀器 (sr-only), 不畫一行說明", () => {
    expect(hits(/<DialogDescription>/)).toEqual([]);
  });
  it("使用者點名過的那幾句", () => {
    for (const s of ["三對共用", "隊裡沒有這個屬性", "引擎給的練度", "隨機其一", "一招一招排出來", "例如「", "PanelHead"]) expect(hits(new RegExp(s)), s).toEqual([]);
  });
});
