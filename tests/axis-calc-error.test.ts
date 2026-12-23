import { expect, it, vi } from "vitest";

import { CALC_FAIL, calcErrorText, DOC_UNREADABLE } from "@/lib/axis/calc-error";

it("算不出來時畫面只有固定的句子, 技術細節留在 console", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(calcErrorText(502, "ENGINE binding 沒有設定")).toBe(CALC_FAIL);
  expect(calcErrorText(400, "軸的格式不對")).toBe(DOC_UNREADABLE);
  expect(calcErrorText(401)).toBe("請先登入");
  expect(log.mock.calls.flat().join(" ")).toContain("ENGINE binding");
  log.mockRestore();
});
