// 全站用字 (2026-12-24 使用者:「這種AI文字請都更換成專業的用語以及正確的遊戲用語」「在所有地方」)
//   畫面上的字不寫口語, 遊戲的東西照官方繁中 (道館對戰 / 對 / 學習潛能 / 突破界限 …)。對照表在 AGENTS.md「全站用字」。
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const SKIP = /app\/(dev|upload|inventory)\/|gear-preview|\.node\.|\.test\.|data\/(game|gvg|pomatools)|lib\/(game\/(data|detail)|axis\/(mcp|engine|doc)\.ts|server)|app\/guides|guides\//;
const walk = (d: string): string[] =>
  fs.readdirSync(d, { withFileTypes: true }).flatMap((n) => {
    const p = `${d}/${n.name}`;
    return SKIP.test(p) ? [] : n.isDirectory() ? walk(p) : /\.tsx?$/.test(n.name) ? [p] : [];
  });

/** 畫面上的字 (字串 / JSX 文字), 不含註解 */
function texts(file: string): string[] {
  const src = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: string[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isJsxText(n) || ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddleOrTemplateTail(n)) {
      if (/[一-鿿]/.test(n.text)) out.push(n.text.replace(/\s+/g, " ").trim());
    }
    ts.forEachChild(n, visit);
  };
  visit(src);
  return out;
}

const all = walk("src").flatMap((f) => texts(f).map((t) => ({ f: path.basename(f), t })));

describe("全站用字", () => {
  it("掃得到畫面上的字", () => expect(all.length).toBeGreaterThan(1000));

  it("官方名稱: 道館對戰, 不寫道館戰 / 道館賽", () => {
    expect(all.filter(({ t }) => /道館[戰賽]/.test(t))).toEqual([]);
  });

  it("不寫口語", () => {
    const talk = /改了就|點一下|一套|先不要|不用了|知道了|看完了|換你試試|放行|打誰|還沒|試太多次|好像|東西|別人|弄|就好|吃幾顆|出刀(?!紀錄)|看得出來|藏在|隨時能/;
    expect(all.filter(({ t }) => talk.test(t) && !/^\[|\.env/.test(t))).toEqual([]);
  });

  it("中文句子用全形逗號", () => {
    expect(all.filter(({ t }) => /[一-鿿], ?[一-鿿]/.test(t) && !/^\[|Supabase/.test(t))).toEqual([]);
  });
});
