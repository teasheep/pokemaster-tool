// 排軸工具首頁: 本機看版面用的假資料 (只有 next dev 的 /axes?demo=1 會用到; 線上 page.tsx 不認 demo)
//   拍組用圖鑑裡查得到的 (才畫得出臉); 練度有的給、有的不給 (= 引擎預設, 卡上不標寶數)
//   ⚠ 這些列不在資料庫裡: demo 的改名 / 刪除只改畫面 (axes-home.tsx)
import type { AxisStats } from "@/lib/axis/damage-split";
import { NO_STORED_ODDS } from "@/lib/axis/odds";
import { emptyDoc, type AxisPair } from "@/lib/axis/doc";
import type { AxisRow, AxisVisibility } from "@/lib/axis/rows";

const built = (id: string, bonusLevel = 5): AxisPair => ({ id, state: { level: 200, bonusLevel, currentRarity: 6, exRoleEnabled: true }, grid: null, gear: null });
const plain = (id: string): AxisPair => ({ id, state: null, grid: null, gear: null });

/** 假的傷害明細: 每一對 [物理, 特殊] (期望值; 區間 = ±6%), 單體關一隻 */
function demoStats(pairs: [number, number][]): AxisStats {
  const d = (n: number): [number, number, number] => [Math.round(n * 0.94), Math.round(n * 1.06), n];
  const sp = (p: number, x: number) => ({ p: d(p), s: d(x) });
  const P = pairs.reduce((a, [p]) => a + p, 0), S = pairs.reduce((a, [, x]) => a + x, 0);
  return { v: 1, all: sp(P, S), foes: [sp(P, S)], pairs: pairs.map(([p, x]) => sp(p, x)), pf: pairs.map(([p, x]) => [sp(p, x)]) };
}

function row(o: {
  id: string; title: string; dcId: string; stage?: number; visibility: AxisVisibility; gymId: string | null;
  score: number | null; hours: number; team: AxisPair[]; mine: boolean; author?: AxisRow["author"]; videoUrl?: string; stats?: AxisStats;
}): AxisRow {
  const at = new Date(Date.now() - o.hours * 3600_000).toISOString();
  const stage = o.stage ?? 0;
  return {
    id: o.id, title: o.title, dcId: o.dcId, stage, doc: { ...emptyDoc(o.dcId, stage), team: o.team },
    visibility: o.visibility, shares: o.gymId ? [{ gymId: o.gymId, advisors: true }] : [], note: "", videoUrl: o.videoUrl ?? null, forkedFrom: null,
    score: o.score, engine: null, stats: o.stats ?? null, odds: NO_STORED_ODDS, createdAt: at, updatedAt: at, mine: o.mine, author: o.author ?? null,
  };
}

export function demoRows(gymId: string): AxisRow[] {
  return [
    row({
      id: "demo-1", title: "Ex12 兩張收尾", dcId: "gvg-8110-3-15-2", visibility: "gym", gymId, score: 224855, hours: 2, mine: true,
      team: [built("10116900000"), built("10315000000", 10), built("10302000002")],
    }),
    row({
      id: "demo-2", title: "黑連 多體 先降抗", dcId: "cyc-1030460600610010", visibility: "private", gymId: null, score: null, hours: 30, mine: true,
      team: [plain("10110900000"), plain("10126900000")],
    }),
    row({ id: "demo-3", title: "", dcId: "8110", stage: 1, visibility: "link", gymId: null, score: null, hours: 80, mine: true, team: [] }),
    row({
      id: "demo-4", title: "第 5 關 Ex1 三張", dcId: "gvg-8110-5-4-3", visibility: "gym", gymId, score: 180320, hours: 5, mine: false,
      team: [built("10133910000"), built("10112910000", 3), built("10002900000")],
      author: { displayName: "測試成員", lineName: "小明", avatarUrl: null },
    }),
    row({
      id: "demo-5", title: "莎娜 單體 2,400 萬", dcId: "cyc-1030460600406010", visibility: "link", gymId, score: 24012345, hours: 26, mine: false,
      stats: demoStats([[9_800_000, 0], [2_100_000, 11_400_000], [0, 700_000]]),
      team: [built("10110900000"), built("10243410000", 4), built("10126900000")],
      author: { displayName: "阿綿", lineName: null, avatarUrl: null }, videoUrl: "https://example.com/video",
    }),
  ];
}
