import { expect, it } from "vitest";

import { askSaveAfterLogin, takeSaveAfterLogin } from "@/lib/axis/save-after-login";

it("登入後接著存: 同一份 / 15 分鐘內 / 只有一次", () => {
  const m = new Map<string, string>();
  const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  askSaveAfterLogin("a", 0, s);
  expect([takeSaveAfterLogin("a", 1000, s), takeSaveAfterLogin("a", 1000, s)]).toEqual([true, false]);
  askSaveAfterLogin("a", 0, s);
  expect(takeSaveAfterLogin("b", 1000, s)).toBe(false); // 打開的是別份: 也清掉
  askSaveAfterLogin("a", 0, s);
  expect(takeSaveAfterLogin("a", 16 * 60_000, s)).toBe(false);
});
