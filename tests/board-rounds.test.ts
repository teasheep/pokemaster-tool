// 看板每一關列哪幾輪 (lib/gym/board-rounds.ts)。
//
// 為什麼值得寫測試: 壞掉沒有任何錯誤 —— 少的那幾輪就是**整列不見**, 連登記鈕一起消失,
// 點開「已完成的輪次」也找不到。2026-12-06 TWR 第五次道館戰補登記時有人先記了 Ex6,
// 心靈那關只剩 R1–R3 / Ex1 / Ex3 / Ex6 / Ex7 幾列, Ex2 / Ex4 / Ex5 補不進去。

import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { MAX_BOARD_ROUND, boardRounds, roundListLabel } from "@/lib/gym/board-rounds";

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

describe("看板的輪次", () => {
  it("目前輪以前每一輪都列, 沒有紀錄的也要 (8 關全過才進下一輪, 每一輪都打過)", () => {
    // TWR 心靈那關: 只有 Ex1 (4) 與 Ex3 (6) 有紀錄, 別關已經記到 Ex7 (10)
    expect(boardRounds(10, [1, 2, 3, 4, 6])).toEqual(range(1, 11));
  });

  it("沒有跳號的時候跟以前一樣: R1–R3 + 目前輪 + 下一輪", () => {
    expect(boardRounds(1)).toEqual([1, 2, 3]);
    expect(boardRounds(2, [1, 2])).toEqual([1, 2, 3]);
    expect(boardRounds(3, [1, 2, 3])).toEqual([1, 2, 3, 4]);
    expect(boardRounds(5, [1, 2, 3, 4, 5])).toEqual(range(1, 6));
  });

  it("下一輪之後有東西的輪次照樣列 (開了規則的模板輪、寫了敘述的輪)", () => {
    expect(boardRounds(4, [15])).toEqual([...range(1, 5), 15]);
  });

  it(`最多到第 ${MAX_BOARD_ROUND} 輪, 不合理的輪次不列`, () => {
    expect(boardRounds(40)).toEqual(range(1, MAX_BOARD_ROUND));
    expect(boardRounds(1, [0, -1, MAX_BOARD_ROUND + 1])).toEqual([1, 2, 3]);
  });

  it("沒有紀錄的輪次怎麼點名: 連續 3 輪以上縮成一段", () => {
    expect(roundListLabel([5, 7, 8, 9])).toBe("Ex2、Ex4–Ex6");
    expect(roundListLabel([6, 7, 8, 9])).toBe("Ex3–Ex6");
    expect(roundListLabel([4, 5])).toBe("Ex1、Ex2");
    expect(roundListLabel([9, 5, 5])).toBe("Ex2、Ex6");
    expect(roundListLabel([])).toBe("");
  });

  it("看板真的用 boardRounds 算輪次 (不要再自己拼一份「只列有紀錄的輪」)", () => {
    const src = fs.readFileSync(
      path.join(process.cwd(), "src/app/gyms/[id]/battles/[battleId]/stage-board.tsx"),
      "utf8"
    );
    expect(src).toContain("boardRounds(round");
    expect(src).not.toMatch(/new Set<number>\(\[1, 2, 3, round, round \+ 1\]\)/);
  });
});
