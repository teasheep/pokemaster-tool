// 軸庫 (引擎那個 repo 的 data/axes/video) 每一條整份軸都讀得成功, 而且一欄都沒掉 (2026-12-23)
//   docFromVideo 只認整份 (直接填數值的裝備 / 對手移過的順序 / 機率開關, 舊的那幾欄裝不下): 哪天格式改了讀不懂, 首頁那一條會打不開 —— 在這裡先變紅
//   引擎不在這個 repo → 只有旁邊放著引擎的那台電腦會真的跑, 其他地方整組跳過 (同 game-data-engine.test.ts)
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { docFromVideo, type AxisDoc } from "@/lib/axis/doc";
import type { VideoAxis } from "@/lib/axis/engine-types";

const DIR = path.join(path.resolve(process.env.ENGINE_ROOT ?? "../poma-sim"), "data/axes/video");
const files = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => f.endsWith(".json")) : [];

describe.skipIf(!files.length)("軸庫每一條都讀得成功", () => {
  it.each(files)("%s", (f) => {
    const { id, doc } = JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")) as { id: string; doc: AxisDoc };
    // 引擎送出來的那一條: 舊的那幾欄 + 整份; 舊的欄位這裡給空的, 有退回去用的話隊伍就是空的
    const got = docFromVideo({ id, site: { dcId: doc.dcId, stage: doc.stage }, score: doc.videoScore ?? null, team: [], script: [], spans: [], doc } as unknown as VideoAxis);
    const slots = { Bracelet: null, Bandana: null, Pin: null }; // 直接填數值的: 三件補成沒穿
    // 對手原本的位置 (home) 是讀進來時記的: 每一筆都有, 就是現在的位置
    expect(got!.enemy?.every((e, k) => e.home?.seq === k && (!e.pinned || e.home.after === e.after)) ?? true).toBe(true);
    if (got!.enemy) got!.enemy = got!.enemy.map(({ home: _h, ...e }) => e); // eslint-disable-line @typescript-eslint/no-unused-vars
    expect(got).toEqual({ ...doc, ...(doc.gearSet ? { gearSet: { ...slots, ...doc.gearSet } } : {}) });
  });
});
