import { expect, it } from "vitest";

import type { EnginePair, Row } from "@/lib/axis/engine-types";
import { slotsOf } from "@/lib/axis/pad-slots";
import { moveIn, playedMove } from "@/lib/axis/pair-move";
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

it("起始之打雷用過之後那一格原地換成榮耀之打雷, 不多一顆鍵 (L74)", async () => {
  const pair = (await gamePair({ id: "10365000000" }, [])) as EnginePair;
  const ids = (av: Parameters<typeof slotsOf>[1]) => { const s = slotsOf(pair, av); return [s.slots.map((m) => m?.moveId), s.rest.length]; };
  const base = { 6178: { ok: true }, 13650: { ok: true }, 13659: { ok: true } };
  expect(ids({ ...base, 6179: { ok: true }, 6180: { ok: false, why: "使出「起始之打雷」、這一格換成別的招式之後才有" } })).toEqual([[6178, 13650, 6179, 13659], 0]);
  expect(ids({ ...base, 6179: { ok: false, why: "使出過之後這一格換成別的招式了" }, 6180: { ok: true } })).toEqual([[6178, 13650, 6180, 13659], 0]);
  // 換過去但還不能按 (特攻沒提高 / 次數用完) 也是榮耀之打雷
  expect(ids({ ...base, 6179: { ok: false, why: "使出過之後這一格換成別的招式了" }, 6180: { ok: false, why: "沒有次數" } })).toEqual([[6178, 13650, 6180, 13659], 0]);
  // 舊引擎沒列 6180: 照舊
  expect(ids({ ...base, 6179: { ok: false, why: "沒有次數" } })).toEqual([[6178, 13650, 6179, 13659], 0]);
});

it("用過一次會變的招: 名字照引擎那一列實際放出的 (release), 不照軸裡存的編號 (L73)", async () => {
  const pair = (await gamePair({ id: "10365000000" }, [])) as EnginePair;
  const cmd = { actor: 0, moveId: 6179 };
  const row = (x: object) => ({ i: 0, actor: 0, sync: false, moveId: 6179, ...x }) as Row;
  expect(playedMove(pair, cmd, null)?.name).toBe("起始之打雷");
  expect(playedMove(pair, cmd, row({}))?.name).toBe("起始之打雷");
  expect(playedMove(pair, cmd, row({ release: 6180 }))?.name).toBe("榮耀之打雷");
  expect(playedMove(pair, cmd, row({ release: 999999999 }))?.name).toBe("起始之打雷"); // 查不到 = 退回存的, 不寫編號
  expect(playedMove(pair, cmd, row({ moveId: 13650, release: 6180 }))?.name).toBe("起始之打雷"); // 剛換招, 還是舊的結果
});
