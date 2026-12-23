import { expect, it } from "vitest";

import type { EnginePair, Row } from "@/lib/axis/engine-types";
import { moveIn } from "@/lib/axis/pair-move";
import { zeroHit } from "@/lib/axis/row-hints";
import { aimable } from "@/lib/axis/target";
import { loadGamePairs } from "@/lib/game/data";
import { gamePair } from "@/lib/game/pairs";

it("每一對換形態後的招式都查得到名字, 不會寫成「招式 6180」", async () => {
  const miss: string[] = [];
  for (const [id, p] of Object.entries(await loadGamePairs())) {
    const ids = [...new Set((p.forms ?? []).flatMap((f) => f.moves ?? []))];
    if (!ids.length) continue;
    const pair = (await gamePair({ id }, [])) as EnginePair;
    for (const m of ids) if (!moveIn(pair, m)?.name) miss.push(`${p.name} ${m}`);
  }
  expect(miss).toEqual([]);
});

it("赤紅（1996）的榮耀之打雷: 名字 / 打單體 / 有威力; 不多一顆出招鍵", async () => {
  const pair = (await gamePair({ id: "10365000000" }, [])) as EnginePair;
  const cmd = { actor: 0, moveId: 6180 };
  expect(moveIn(pair, 6180)?.name).toBe("榮耀之打雷");
  expect(aimable(cmd, pair)).toBe(true);
  expect(zeroHit(cmd, { t: 1, dmg: 0 } as Row, pair)).toBe(true);
  expect(pair.moves.some((m) => m.moveId === 6180)).toBe(false);
});
