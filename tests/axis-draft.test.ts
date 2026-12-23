import { describe, expect, it } from "vitest";
import fs from "node:fs";

import { emptyDoc, type AxisDoc } from "@/lib/axis/doc";
import { clearDraft, readDraft, writeDraft } from "@/lib/axis/draft";

const mem = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const doc: AxisDoc = { ...emptyDoc("8110", 0), team: [{ id: "10000000000", state: null, grid: null }], script: [{ actor: 0, moveId: 1 }] };

// 2026-12-23 內容不再自己存之後的保險: 分頁被收掉 / 當機, 再打開還在
describe("沒按儲存的那一份留在這台瀏覽器", () => {
  it("讀了不會不見 (再關一次還在), 儲存 / 不儲存才清掉", () => {
    const s = mem();
    writeDraft("a", doc, s);
    expect(readDraft("a", s)?.script).toHaveLength(1);
    expect(readDraft("a", s)).not.toBeNull();
    expect(readDraft("b", s)).toBeNull();
    clearDraft("a", s);
    expect(s.m.size).toBe(0);
  });
  it("壞掉的內容不會讓頁面掛掉", () => {
    const s = mem();
    writeDraft("a", doc, s);
    s.setItem([...s.m.keys()][0]!, "{");
    expect(readDraft("a", s)).toBeNull();
  });
});

it("圖卡的開場狀態跟排軸頁同一份 (carryItems), 不是引擎開場之後的", () => {
  const src = fs.readFileSync("src/components/axis/editor/axis-card-image.ts", "utf8");
  expect(src).toContain("items: fainted ? [] : carryItems(c)");
});
