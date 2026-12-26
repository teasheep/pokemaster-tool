// 排軸圖卡 —— 把一份軸畫成一張分享長圖 (2026-12-12 gym 派工; 使用者:「你去看pomatools 的組隊 排軸圖卡製作 要像那樣 比較合理」)
//   目標: 貼到賴群一張圖就看得懂怎麼打 —— 關卡 + 分數 / 三對的練度 + 小石盤 / 整隊裝備 (加起來) / 開場 (道館戰接力留下的) / 出招 (時間 · BC · 打誰 · 傷害) / QR code (詳細版)
//   跟 pomatools #/rotation-card 刻意不一樣的地方:
//     - 狀態 / 場地 / 領域 / 鬥陣一律畫遊戲的圖 (lib/axis/status-icons.ts, 排軸頁同一份), 不寫「抗降 DEF0」那種字
//     - 沒有「每一對一個顏色」(排軸頁的規則: 卡面就認得出是誰); 顏色只留拍招金 / 敵方磚紅 / 弱點屬性
//     - 出招照時間排, 不硬切 Round —— 引擎是照時間算的; 12/15 起只列我方的招 (敵方出招 / 機率 / 備註 / 影片 / 網址都不放: 「簡明扼要」「都有QRcode了」)
//     - 傷害一律寫區間「低–高」(排軸頁同一套, format.ts 的 wanRange): 每一招 / 總分; 兩頭一樣才是單值
//     - 兩欄、接近方形 (12/15「弄成方形一點 現在還是太長不易閱讀」): 一欄 = 原本手機那一張的寬, 字的大小不變
//   畫法: canvas 自己畫 (同 compare-image / 排刀表), 共用 components/gym/export-image.ts (字型 / 斷行 / 抓圖 / 畫布 / 頭像);
//     圖的路徑一律走既有的函式 (拍組 = cardImageUrl 整組的官方卡面 / 館主 = faceUrl / typeIconUrl / 一般裝備 = typeGearIcon / statusIconOf / 潛能的餅乾 / GEAR_ICON),
//     隊伍的練度疊在卡面上 = 排軸頁的 PairCard (卡牆的 SyncPairCard) 的座標與官方圖, 不另訂一套 (drawPairCard)
//     版面的程式只有一份: 先在 1×1 的畫布上跑一次量出總高度, 再開真的畫布跑第二次; 卡片 / 標題的底色最後用 destination-over 墊到下面
//   這個檔沒有 React, 只在按下去的時候 dynamic import (axis-card-button.tsx)
import { cardImageUrl } from "@/components/sync-pair-card";
import { FONT, INK, TYPE_HEX, ellipsis, loadImages, makeCanvas, roundRect, tint, wrap } from "@/components/gym/export-image";
import { TYPE_LABELS, typeIconUrl } from "@/data/sync-pairs";
import { foeFullName } from "@/lib/axis/foe-name";
import { amountOf, chanceName, chanceShown, critRunKey, critRuns, legacyForced } from "@/lib/axis/chances";
import type { AxisDoc } from "@/lib/axis/doc";
import type { Chance, Cmd, EnginePair, EngineResult, EngineStageInfo, FlatGear, GearPiece, PairState, PotentialGroup, Row } from "@/lib/axis/engine-types";
import { effectiveGearSet, flatCells, GEAR_VALUES, SET_SLOTS, TYPE_GEAR_STATS } from "@/lib/axis/gear-set";
import { hpPctShown } from "@/lib/axis/hp";
import { playedMove } from "@/lib/axis/pair-move";
import { procsOf, zeroHit } from "@/lib/axis/row-hints";
import type { AxisVisibility } from "@/lib/axis/rows";
import { GEAR_ICON, GEAR_STAT_ZH, loadSkillGear, typeGearIcon, type SkillGearData } from "@/lib/axis/skill-gear";
import { battleIconSrc, effectIconFile, iconFileOf, statusIconOf, type StatusIcon } from "@/lib/axis/status-icons";
import { aimable, SCREEN_ORDER } from "@/lib/axis/target";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { twoMoveCols } from "./card-cols";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { encode as encodeQr, type QrCodeGenerateResult } from "uqr";
import { faceUrl } from "../face";
import { potentialIndex } from "../team/potential-select";
import { GRID_KIND, gridCap, hexPos, litOf, usedEnergy, type GridBoard } from "../team/grid-state";
import { effPotential, effState, gridOf, typeOfId } from "../team/team-state";
import { pairFullName } from "./battle-pad";
import { clockS, rowRange, scaleRange, wanRange } from "./format";
import { carryItems, liveStateAt, type StatusItem } from "./live-state";
import type { StageHeroData } from "./stage-hero";

export type AxisCardInput = {
  doc: AxisDoc;
  /** 跟 doc.team 對得上的引擎資料 (還在讀 / 對不上 = []) */
  pairs: EnginePair[];
  result: EngineResult | null;
  hero: StageHeroData;
  /** 關卡資訊 (沒登入 = null: 規則與潛能的常用清單就沒有) */
  info: EngineStageInfo | null;
  /** 一般潛能 (useGeneralPotentials; 還沒到 = null —— 只是有的潛能查不到名字) */
  general: PotentialGroup[] | null;
  /** 使用者取的名字 (沒取 = "") */
  title: string;
  axisId: string;
  visibility: AxisVisibility;
  videoUrl?: string | null;
  /** 別人的軸才有 (自己的 = null, 貼圖的人就是作者) */
  author?: { displayName: string; lineName: string | null; avatarUrl: string | null } | null;
  catalogById: Map<string, ClientPairRecord>;
};

/** 兩欄 (12/15 使用者:「看能不能弄成方形一點 現在還是太長不易閱讀」→「出招固定在右邊 資訊固定在左邊好了」): 一欄 = 原本手機那一張的寬 (COL)
 *  標題整條; 下面 左 = 隊伍 (三對直的排, 卡 + 石盤一左一右) · 裝備 · 開場 · QR code, 右 = 出招 (比左邊寬, 一列比較高: 12/15「右邊有點太擠 … 間距大一點」) —— 匯出 ×2 */
const LCOL = 400;
const RCOL = 540;
const GAP = 40;
const M = 10; // 卡片外面
const P = 16; // 卡片裡面的左右
const X0 = M + P;
let CW = LCOL + GAP + RCOL;
let W = CW + 2 * X0;
/** 招數很多 = 出招分兩欄 (12/23 W44, 什麼時候分 = card-cols.ts); 每一欄的寬與字的大小都不變 */
function setMoveCols(n: 1 | 2) {
  CW = LCOL + n * (GAP + RCOL);
  W = CW + 2 * X0;
}
export const CARD_SCALE = 2;
/** 現在畫的是哪一欄 (隊伍 / 裝備 / 開場 / 出招 都畫在一欄裡; 標題整條用 X0 / CW) */
let BX = X0;
let BW = LCOL;
const LEFT = X0;
const RIGHT = X0 + LCOL + GAP;
const RIGHT2 = RIGHT + RCOL + GAP;
function inCol<T>(x: number, fn: () => T): T {
  const [ox, ow] = [BX, BW];
  BX = x;
  BW = x === LEFT ? LCOL : RCOL;
  try {
    return fn();
  } finally {
    BX = ox;
    BW = ow;
  }
}
const R = 18; // 卡片圓角

// 顏色: 紙 / 線 / 字 = 匯出圖共用的 INK; 「有意思的」兩個 = 排軸頁的 --ax-sync / --ax-foe (globals.css :root, 圖一律淺色 —— 貼到聊天室的圖不跟著誰的深色模式走)
const C = {
  page: INK.bg,
  card: INK.card,
  line: INK.line,
  border: INK.border,
  text: INK.text,
  sub: INK.muted,
  faint: "rgb(138 129 116 / 0.72)",
  fill: "rgb(31 41 55 / 0.045)",
  fill2: "rgb(31 41 55 / 0.08)",
  fill3: "rgb(31 41 55 / 0.12)",
  /** 「指定沒有」的斜線 (foreground/70) */
  strike: "rgb(31 41 55 / 0.7)",
  /** 「自己改過的」那個點 (排軸頁的 bg-amber-500) */
  amber: "oklch(0.769 0.188 70.08)",
  bar: "rgb(31 41 55 / 0.42)",
  sync: "oklch(0.8 0.15 78)",
  syncInk: "oklch(0.52 0.12 62)",
  syncWash: "oklch(0.8 0.15 78 / 0.15)",
  foe: "oklch(0.56 0.14 28)",
  /** 對手出招那一列的底 (排軸頁的 FOE_ROW: bg-(--ax-foe)/6) */
  foeWash: "oklch(0.56 0.14 28 / 0.07)",
  ok: "oklch(0.5 0.12 155)",
  bad: "#dc2626",
  warn: "#92400e",
} as const;
/** 對手 HP 條: 綠 / 黃 / 紅 (live-state.tsx 的 hpColor 同一組) */
const hpColor = (pct: number) => (pct > 0.5 ? "oklch(0.72 0.17 142)" : pct > 0.2 ? "oklch(0.8 0.15 85)" : "oklch(0.64 0.2 22)");

const FOE_POS = ["中", "右", "左"];

// 英數字用站上的 Geist (next/font 的變數), 中文退到 FONT 那一串 —— 跟頁面上看到的一樣
let FAM = FONT;
const font = (size: number, weight = 400, italic = false) => `${italic ? "italic " : ""}${weight} ${size}px ${FAM}`;
function fontStack(): string {
  const g = getComputedStyle(document.documentElement).getPropertyValue("--font-geist-sans").trim();
  return g ? `${g}, ${FONT}` : FONT;
}

// ───────────────────────── 資料 → 要畫的東西 ─────────────────────────

type PairView = {
  rec: ClientPairRecord | undefined;
  short: string;
  mon: string;
  /** 整組拍組的官方卡面 (星數照這一對的練度) —— 隊伍那一塊與出招那一列同一張 (排軸頁的 PairFace; 不用訓練家胸像) */
  card: string | null;
  st: PairState | null;
  grid: number;
  exRole: string | null;
  pot: { name: string; icon: string } | null;
};
/** 打誰 (12/15 自己一欄): 單體 = 第幾隻 (三個點, 實心的是牠) / 全體有打到好幾隻 = 三個點全亮 / 給隊友 = 那一對的小卡面 */
type Aim = { foe: number } | { all: true } | { ally: string | null };
/** 出招一列 (12/15 使用者:「是不是只需要 時間 BC 打誰 傷害數 這樣就好」): bc = 按下去那一刻的拍招倒數 (引擎的 avail.cd) */
type MeItem = { i: number; cmd: Cmd; r: Row | null; meta: Chip[]; aim: Aim | null; bc: number | null; failed: boolean };
/** 對手的一動: foe = 引擎的第幾隻 (中 / 右 / 左), face = 那一隻寶可夢的圖, skip = 無法行動的原因 (麻痺 / 畏縮 → 狀態圖) */
type FoeAct = { foe: number; name: string; sync: boolean; skip: string | null; face: string | null };
/** 出招列表的一列: 我方一招 / 我方兩招之間對手連續的幾動 (一列寫完, 放不下換行; 排軸頁的 FoeGroup) */
type ListRow = { kind: "me"; it: MeItem } | { kind: "foes"; t: number; acts: FoeAct[] };
/** 小石盤: 每一格 x / y = 盤上的位置 (hexPos 的單位 1), fill = 遊戲裡那一種格子的顏色, lit = 點亮了; used / cap = 用了多少能量 / 上限 (石盤 modal 的「69/70」) */
type MiniGrid = { cells: { x: number; y: number; fill: string; lit: boolean }[]; used: number; cap: number; academy: boolean };
type GearLine = { icon: string; kind: "type" | "skill" | "none"; head: string; side: string };
type FoeOpen = { pos: string; name: string; pct: number | null; fainted: boolean; items: StatusItem[] };

type Model = {
  input: AxisCardInput;
  pairs: PairView[];
  items: MeItem[];
  /** 出招列表 = 我方的招 + 中間對手的幾動 (照 enemyRows 的 after 擺) */
  rows: ListRow[];
  nFoes: number;
  limit: number;
  gear: GearLine[];
  /** 裝備直接填數值 (gear-set.ts 的 flat): 有的話不畫三件, 畫 白值 / 招式 / 拍招 一行 */
  gearFlat: FlatGear | null;
  /** 三件加起來 (12/15 使用者:「裝備至少總結一下白值跟+%數」「直接整合好 麻痺+招式20% 這樣就好 不用5*2 4*3 這種」):
   *  攻擊 / 特攻白值 + 詞條照條件併成一條 (「對手麻痺時招式 +20%」); 減傷的詞條不算傷害, 不列 */
  gearSum: { atk: number; spa: number; effects: { label: string; pct: number; sync: boolean }[] } | null;
  opening: { foes: FoeOpen[]; field: StatusItem[]; cheer: boolean } | null;
  /** 第一招之前的機率事件 (新引擎的 openChances; 有發生的才有) —— 出招最上面「開場」那一列 */
  open: Toggle[];
  /** 每一對的小石盤 (12/15 使用者:「圖卡也想要有很簡單的石盤」): 按下去那一刻跟網站要整張盤 (訪客要不到 = null, 不畫) */
  grids: (MiniGrid | null)[];
  /** 網站上這份軸的 QR code (自己看得到的軸 = null) */
  qr: QrCodeGenerateResult | null;
  /** 出招分兩欄: 第二欄從第幾列開始 (null = 一欄) */
  split: number | null;
  urls: string[];
};

function buildModel(input: AxisCardInput, gearData: SkillGearData | null): Model {
  const { doc, pairs, result, info, general, catalogById, hero } = input;
  const ok = pairs.length === doc.team.length && pairs.every((p, k) => p.id === doc.team[k]!.id);
  const eng = (k: number) => (ok ? pairs[k] : undefined);
  const pv: PairView[] = doc.team.map((p, k) => {
    const rec = catalogById.get(p.id);
    const e = eng(k);
    const st = effState(p, e);
    const pot = effPotential(p, e);
    // 名字 / 餅乾跟隊伍那一條同一份 (這一對的專屬餅乾優先; team-builder 的 PairSpecs)
    const hit = pot != null ? potentialIndex(info?.potentials ?? [], e?.special, general).get(pot) : undefined;
    return {
      rec,
      short: pairFullName(rec, e?.name, k),
      mon: rec?.pokemonNameZh ?? e?.name.split(/\s*&\s*/)[1] ?? "",
      card: rec ? cardImageUrl(rec, st?.currentRarity) : null,
      st,
      grid: st ? gridOf(st) : 0,
      // SyncPairCard 的 6c: 解鎖了 (exRoleEnabled) 而且這一組真的有 EX 體系才畫
      exRole: st?.exRoleEnabled && rec?.hasExRole && rec.exRole ? rec.exRole : null,
      pot: hit ? { name: hit.o.name, icon: hit.icon } : null,
    };
  });

  // 出招: 我方照 script 的順序 —— 敵方的行動不畫 (12/15 使用者:「圖卡重點還是簡明扼要 不重要的資訊就不要放」; 照著打的人管不到對手)
  const rowsByI = new Map((result?.rows ?? []).map((r) => [r.i, r]));
  // 幾隻 / 叫什麼: axis-editor.tsx 的 foes 同一個順序 (道館戰的資料 → 引擎結果 → 關卡資訊 → 標題那張卡)
  const gymFoes = info?.gym?.foes ?? [];
  const nFoes = gymFoes.length || result?.gym?.hpMax.length || info?.nFoes || hero.foes?.length || 1;
  const foeName = (i: number) =>
    foeFullName(gymFoes[i]?.trainer || hero.foeFaces?.[i]?.trainerName, gymFoes[i]?.pokemon || hero.foes?.[i]) || (nFoes === 1 ? hero.boss.replace(/^VS\s*/, "") : "") || `第 ${i + 1} 隻`;
  // 機率事件打好幾個對象、只有其中幾個發生時, 圖前面標是哪一隻 (三個點, 也是圖; 排軸頁的 tagOf)
  const foeTag = (t: number | undefined): Tag | null => (nFoes > 1 && t != null ? { foe: t } : null);
  // 打誰: 給隊友 = 那一對的卡面 / 單體 (target.ts 的 aimable) = 第幾隻 / 全體而且真的打到兩隻以上 = 全亮; 只有一隻對手就整欄不畫
  const aimOf = (cmd: Cmd, r: Row | null): Aim | null => {
    if (cmd.allyTarget != null && pv[cmd.allyTarget]) return { ally: pv[cmd.allyTarget]!.card };
    if (nFoes < 2) return null;
    if (aimable(cmd, input.pairs[cmd.actor], r)) return { foe: cmd.target ?? 0 };
    return r && r.dmg > 0 && (r.per ?? []).filter((x) => x > 0).length > 1 ? { all: true } : null;
  };
  const items: MeItem[] = doc.script.map((cmd, i) => {
    const r = rowsByI.get(i) ?? null;
    return { i, cmd, r, meta: metaOf(cmd, r, input, { foeTag }), aim: aimOf(cmd, r), bc: r?.avail?.cd ?? null, failed: zeroHit(cmd, r, input.pairs[cmd.actor]) };
  });

  // 對手的出招: 新引擎每一動都有 after (落在我方第幾招後面, −1 = 開場); 舊引擎只有時間 → 照時間插
  const foeFace = (f: number) => (hero.foeFaces?.[f]?.monster ? `/reference/pokemon/${hero.foeFaces[f]!.monster}_128.webp` : null);
  const acts: (FoeAct & { t: number; after: number | null })[] = result?.enemyRows?.length
    ? result.enemyRows.filter((e) => !e.removed).map((e) => ({ foe: e.foe, name: e.name, sync: !!e.sync, skip: e.skipped ?? null, face: foeFace(e.foe), t: e.t, after: e.after ?? null }))
    : (result?.foes ?? []).map((f) => ({ foe: f.foe, name: f.move, sync: f.sync, skip: null, face: foeFace(f.foe), t: f.t, after: null }));
  acts.sort((a, b) => a.t - b.t);
  const lastT = (i: number) => {
    for (let k = i; k >= 0; k--) {
      const t = items[k]?.r?.t;
      if (t != null) return t;
    }
    return -Infinity;
  };
  // 每一動落在第幾招後面: 有 after 照 after; 沒有 = 時間在那一招之後、下一招之前
  const slotOf = (a: (typeof acts)[number]) => {
    if (a.after != null) return Math.min(a.after, items.length - 1);
    let k = -1;
    items.forEach((it, i) => {
      if (it.r?.t != null && it.r.t <= a.t) k = i;
    });
    return k;
  };
  const bySlot = new Map<number, typeof acts>();
  for (const a of acts) {
    const k = slotOf(a);
    bySlot.set(k, [...(bySlot.get(k) ?? []), a]);
  }
  const rows: ListRow[] = [];
  const pushFoes = (k: number) => {
    const list = bySlot.get(k);
    if (list?.length) rows.push({ kind: "foes", t: list[0]!.t ?? lastT(k), acts: list });
  };
  pushFoes(-1);
  items.forEach((it, i) => {
    rows.push({ kind: "me", it });
    pushFoes(i);
  });

  // 裝備 (整隊一套三件)
  const weak = info?.weak ?? hero.weakId ?? null;
  const set = effectiveGearSet(doc.gearSet, weak);
  const gear: GearLine[] = set && !set.flat ? SET_SLOTS.map((s) => gearLine(s, set[s], gearData)) : [];
  const gearFlat = set?.flat ?? null;
  const gearSum = set && !set.flat ? sumGear(set, gearData) : null;

  // 開場 (道館戰的接力 / 聲援): 只有真的有東西才畫
  const carry = doc.carry ?? [];
  const hasCarry = carry.some((c) => c && ((c.hpPct != null && c.hpPct < 100) || Object.keys(c.ranks ?? {}).length || Object.keys(c.rebuffs ?? {}).length || (c.statuses ?? []).length));
  let opening: Model["opening"] = null;
  if (result && (hasCarry || doc.cheer)) {
    const live = liveStateAt(result, result.start ?? null, 0, 0, nFoes, doc.team.length);
    const order = nFoes === 3 ? [2, 0, 1] : Array.from({ length: nFoes }, (_, i) => i);
    opening = {
      cheer: !!doc.cheer,
      field: live ? [...live.field, ...live.side] : [],
      foes: hasCarry
        ? order.map((fi) => {
            // 跟排軸頁「開場」那一條同一份 = 接手的當下 (上場就發動的效果還沒算進來); 12/23 前畫的是引擎開場之後的, 兩邊數字不一樣
            const c = carry[fi];
            const pct = c?.hpPct != null ? c.hpPct / 100 : 1;
            const fainted = pct <= 0;
            return { pos: nFoes === 3 ? FOE_POS[fi]! : "", name: foeName(fi), pct, fainted, items: fainted ? [] : carryItems(c) };
          })
        : [],
    };
  }

  const urls = new Set<string>();
  const add = (u: string | null | undefined) => u && urls.add(u);
  for (const u of artOf(hero)) add(u);
  const ty = typeOfId(hero.weakId ?? info?.weak ?? null);
  if (ty) add(typeIconUrl(ty));
  add(SYNC_ICON_SRC);
  for (const a of acts) {
    add(a.face);
    const ic = a.skip ? namedIcon(a.skip) : null;
    if (ic?.kind === "img") add(ic.src);
  }
  for (const p of pv) {
    add(p.card);
    add(p.pot?.icon);
    if (p.exRole) add(`/reference/ui/${p.exRole}.webp`);
    const c = countOf(p);
    if (c) add(c.icon);
    if (c && p.rec?.pairKind && p.rec.pairKind !== "none") add(`/reference/ui/${p.rec.pairKind}.webp`);
  }
  for (const g of gear) add(g.icon);
  if (gearFlat) for (const c of flatCells(gearFlat)) for (const src of c.icons) add(src);
  for (const w of gearFlat?.when ?? []) {
    if (!w.when) continue;
    const ic = statusIconOf(w.when);
    if (ic.kind === "img") add(ic.src);
  }
  // 開場的機率開關 (新引擎; 沒有 = 空的)
  const open = chanceChips(result?.openChances ?? [], () => null);
  const chipIcons = (cs: Chip[]) => cs.flatMap((c) => (Array.isArray(c) ? c.map((s) => s.icon) : c.marks.map((m) => m.icon)));
  for (const it of items) for (const ic of chipIcons(it.meta)) if (ic?.kind === "img") add(ic.src);
  for (const ic of chipIcons(open)) if (ic?.kind === "img") add(ic.src);
  if (opening) for (const x of [...opening.field, ...opening.foes.flatMap((o) => o.items)]) if (x.icon.kind === "img") add(x.icon.src);

  return {
    input,
    pairs: pv,
    items,
    rows,
    nFoes,
    limit: result?.limit ?? 180000,
    gear,
    gearFlat,
    gearSum,
    opening,
    open,
    grids: [],
    split: null,
    qr: input.visibility !== "private" && input.axisId ? encodeQr(`${SITE_URL}/axes/${input.axisId}`, { ecc: "M", border: 0 }) : null,
    urls: [...urls],
  };
}

/** 卡面左下角的計數 = SyncPairCard 第 7 段, 吃排軸頁 PairCard 傳進去的那兩個值 (potential = min(寶數, 5) / superAwakening = 寶數 − 5):
 *  寶數 = sync_icon 六角、超覺醒 = awakening_level_on 旋風; 到頂 (可超覺醒的覺5 / 不可超覺醒的寶5) = 紅描邊; 寶0 = 不畫 */
function countOf(p: PairView): { icon: string; n: number; sa: boolean; maxed: boolean } | null {
  const g = p.st?.bonusLevel ?? 0;
  if (!p.rec || g <= 0) return null;
  const pot = Math.min(g, 5);
  const sa = g > 5 ? g - 5 : 0;
  return {
    icon: sa > 0 ? "/reference/ui/awakening_level_on.webp" : "/reference/ui/sync_icon.webp",
    n: sa > 0 ? sa : pot,
    sa: sa > 0,
    maxed: p.rec.hasAwakening ? sa >= 5 : pot >= 5,
  };
}

/** 詞條名字 → 條件 + 對象 (拿掉「威力提升N%」, 拍組招式寫拍招): 「對手麻痺時招式威力提升5%」→「對手麻痺時招式傷害」, 「拍組招式擊中要害時威力↑3%」→「擊中要害時拍招傷害」 */
function skillLabel(name: string): string {
  let b = name.replace(/\d+(\.\d+)?%$/, "").replace(/威力(提升|↑)$/, "").replace(/拍組招式/g, "拍招");
  const m = b.match(/^拍招(.+時)$/);
  if (m) b = `${m[1]}拍招`;
  return b.replace(/(招式|拍招)$/, "$1傷害");
}
/** 三件的白值與詞條加起來 (一般裝備 = ★3 Lv15 的白值, 屬性不同的那一對實際只吃一半; 技能裝備 = 填的白值 + 詞條照條件加總) */
function sumGear(set: NonNullable<ReturnType<typeof effectiveGearSet>>, data: SkillGearData | null): Model["gearSum"] {
  let atk = 0, spa = 0;
  const eff = new Map<string, { label: string; pct: number; sync: boolean }>();
  for (const slot of SET_SLOTS) {
    const p = set[slot];
    if (!p) continue;
    const stats = p.kind === "type" ? TYPE_GEAR_STATS[slot] : Object.entries(p.stats ?? {});
    for (const [k, v] of stats) {
      if (k === "atk") atk += Number(v) || 0;
      else if (k === "spa") spa += Number(v) || 0;
    }
    if (p.kind !== "skill") continue;
    for (const id of p.skills ?? []) {
      const sk = data?.skills.find((x) => x.id === id);
      if (!sk || sk.on === "guard") continue;
      const label = skillLabel(sk.name);
      const e = eff.get(label) ?? { label, pct: 0, sync: sk.on === "sync" };
      e.pct += sk.pct;
      eff.set(label, e);
    }
  }
  return { atk, spa, effects: [...eff.values()] };
}
/** 一件裝備: 一般 = 屬性 ★3; 技能 = 主題 / 白值 (詞條不一件一件列, 加起來寫在 sumGear)
 *  一般裝備的圖 = 遊戲裡那個屬性的那一件 (typeGearIcon; 2026-12-12 使用者:「屬性裝備有對應的圖示 不要混用」) —— 不是技能裝備的圖 + 角落屬性圖示 */
function gearLine(slot: (typeof SET_SLOTS)[number], piece: GearPiece | null, data: SkillGearData | null): GearLine {
  if (!piece) return { icon: GEAR_ICON[slot], kind: "none", head: "未裝備", side: "" };
  if (piece.kind === "type") {
    const t = typeOfId(piece.type);
    return { icon: t ? typeGearIcon(t, slot) : GEAR_ICON[slot], kind: "type", head: t ? TYPE_LABELS[t] : "", side: `★${piece.rarity ?? 3}` };
  }
  const tags = (piece.tags ?? []).map((id) => data?.tags.find((t) => t.id === id)?.name).filter(Boolean) as string[];
  const stats = Object.entries(piece.stats ?? {})
    .filter(([, v]) => Number(v) > 0)
    .map(([k, v]) => `${GEAR_STAT_ZH[k] ?? k}${v}`);
  return { icon: GEAR_ICON[slot], kind: "skill", head: tags.join("・"), side: stats.join(" ") };
}

// 一招後面那幾顆小圖 (12/15 起只畫發生了的, 不寫機率): 場地 / 領域 / 鬥陣 / 天氣 + 這次算發生的機率事件 (要害 / 麻痺 / 追加效果…)
//   一定是遊戲的圖 (toggleIcon: 狀態圖 → effectIconFile 的關鍵字分類 → 補的 effect_*), 沒有字的退路; 改過的右上角琥珀點
/** glyph = 自己畫的小圖 (arrow = lucide 的 ArrowRight, 給誰)
 *  aim = 單體招式打誰 (排軸頁的 TargetDots: order = 畫面由左到右是哪一隻, 實心的是 foe); face = 那一對的小卡面 (給誰) */
type Seg = {
  icon?: StatusIcon; glyph?: "arrow"; aim?: { foe: number; order: readonly number[] }; face?: { src: string | null };
  dim?: boolean; text?: string; color?: string; weight?: number;
};
/** 同一種事件打好幾個對象時, 圖前面標是哪一個 —— 也是圖 (排軸頁的 Tag): 對手 = 三個點 (左 中 右, 實心的是牠), 我方 = 那一對的小卡面 */
type Tag = { foe: number } | { card: string | null };
/** n = 圖右下角的層數 (「抽到幾階」的多選一, amountOf; 0 也畫) */
type Mark = { icon: StatusIcon; tag?: Tag | null; n?: number };
/** size = 圖的大小 (預設 TOG_ICON; 敵方那一列小一號, 排軸頁的 size 15) */
type Toggle = { marks: Mark[]; on: boolean; struck?: boolean; changed?: boolean; size?: number; /** 圖後面的一小段字: 連續攻擊的要害 = 幾段有要害 (1/5; 排軸頁 CritCell 同一個寫法) */ count?: string };
type Chip = Seg[] | Toggle;
/** 能力的名字 → 圖檔的 key (「特防↓」這種機率效果畫能力圖) */
const STAT_KEY: Record<string, string> = { 攻擊: "atk", 防禦: "def", 特攻: "spa", 特防: "spd", 速度: "spe", 命中: "acc", 閃避: "eva", 要害: "crit" };
/** 效果名字 → 遊戲的圖 (axis-list 的 iconItem 同一條規則: 對手身上的效果引擎會帶位置 (「中束縛」), 拿掉位置再找圖); 沒有圖 = null */
function namedIcon(name: string): StatusIcon | null {
  const pos = name.match(/^([中右左])(\S.*)$/);
  if (pos && !iconFileOf(name)) {
    const ic = namedIcon(pos[2]!);
    if (ic) return ic;
  }
  if (iconFileOf(name)) return statusIconOf(name);
  const m = name.match(/^(攻擊|防禦|特攻|特防|速度|命中|閃避|要害)\s*(↓|↑)$/);
  return m ? { kind: "img", src: battleIconSrc(`stat_${STAT_KEY[m[1]!]}${m[2] === "↓" ? "_down" : ""}`) } : null;
}
const CRIT_ICON: StatusIcon = { kind: "img", src: battleIconSrc("stat_crit") };
const HIT_ICON: StatusIcon = { kind: "img", src: battleIconSrc("stat_acc") };
/** 開關上的圖: 一定是圖 (axis-list 的 toggleItem) —— 要害 / 命中 → 遊戲的狀態圖 (拿掉位置再找) → effectIconFile (關鍵字分類, 都分不到 = effect_other) */
const toggleIcon = (name: string): StatusIcon =>
  name === "要害" ? CRIT_ICON
  : name === "命中" ? HIT_ICON
  : namedIcon(name) ?? { kind: "img", src: battleIconSrc(effectIconFile(name.replace(/^[中右左](?=\S)/, ""))) };
const markOf = (name: string, tag: Tag | null = null): Mark => ({ icon: toggleIcon(name), tag });

/** 機率事件 (新引擎) → 只留「這次算發生」的那幾個, 一個一顆亮著的圖, 不寫機率 (12/15 使用者:「有打中就亮 icon 不需要再寫機率了吧」)
 *  圖 = chanceName (要害 / 命中 / 麻痺 / 混亂 / 效果名); 命中本身不畫 (打中是常態, 沒打中才是要講的 —— 那一列傷害欄是 🚫);
 *  同一種事件打好幾個對象 (全體招式) 只有其中幾個發生時, 圖前面標是哪一隻 / 哪一對; 多選一 = 選中的那一個 */
function chanceChips(list: Chance[], tagOf: (t: number | undefined) => Tag | null): Toggle[] {
  const all0 = list.filter(chanceShown);
  // 連續攻擊的要害 (每一段一個事件, sim 2026-12-18): 同一招同一隻收成一顆 —— 每一段都有 = 一顆圖 (跟整招要害一樣); 只有幾段 = 圖 + 1/5; 一段都沒有 = 不畫
  const runs = critRuns(all0);
  const runOut: Toggle[] = [];
  const runFoes = new Set([...runs.values()].map((g) => g.foe));
  for (const g of runs.values()) {
    const n = g.hits.filter((c) => c.on).length;
    if (!n) continue;
    runOut.push({ marks: [markOf("要害", runFoes.size > 1 ? tagOf(g.foe) : null)], on: true, changed: g.hits.some((c) => c.set), ...(n < g.hits.length ? { count: `${n}/${g.hits.length}` } : {}) });
  }
  const shown = all0.filter((c) => { const k = critRunKey(c); return !(k && runs.has(k)); });
  const key = (c: Chance) => `${c.what}|${chanceName(c)}`;
  const all = new Map<string, number>();
  for (const c of shown) all.set(key(c), (all.get(key(c)) ?? 0) + 1);
  const hit = shown.filter((c) => c.what === "pick" || c.on).filter((c) => chanceName(c) !== "命中");
  const on = new Map<string, number>();
  for (const c of hit) on.set(key(c), (on.get(key(c)) ?? 0) + 1);
  const out: Toggle[] = [];
  const seen = new Set<string>();
  for (const c of hit) {
    const k = key(c);
    // 全部對象都發生 = 一顆就好 (不標是誰); 只有幾個發生 = 一個一顆, 前面標是誰
    const every = (on.get(k) ?? 0) === (all.get(k) ?? 0);
    if (every) {
      if (seen.has(k)) continue;
      seen.add(k);
    }
    const tag = !every && (all.get(k) ?? 0) > 1 ? tagOf(c.target) : null;
    const a = amountOf(c.id, chanceName(c));
    out.push({ marks: [a ? { ...markOf(a.base, tag), n: a.n } : markOf(chanceName(c), tag)], on: true, changed: c.set });
  }
  return [...runOut, ...out];
}

/** 出招那一行要的: 機率事件的對象 (對手第幾隻) */
type MetaCtx = { foeTag: (t: number | undefined) => Tag | null };
/** 一招後面那一串小圖 (12/15 使用者:「是不是只需要 時間 BC 打誰 傷害數 這樣就好 … 有打中就亮 icon」):
 *  場地 / 領域 / 鬥陣 / 天氣 (圖; 無效 = 灰圖 🚫) + 這次算發生的機率事件 (亮的圖, 不寫機率)
 *  打誰 / 給誰是自己一欄 (Aim), 沒打中 / 0 傷害是傷害那一欄的 🚫, 效果吃不吃得到的手動開關不畫 (細節在排軸頁) */
function metaOf(cmd: Cmd, r: Row | null, input: AxisCardInput, mc: MetaCtx): Chip[] {
  const out: Chip[] = [];
  const pair = input.pairs[cmd.actor];
  const move = cmd.sync ? null : playedMove(pair, cmd, r);
  for (const f of r?.fx ?? []) {
    if (f.op === "keep") continue; // 原本剩得比較久 = 這一招沒改到場地, 不畫
    const ic = namedIcon(f.name);
    if (!ic) continue;
    out.push([{ icon: ic, dim: f.op === "fail" }]); // 無效 = 灰掉的圖 (不畫 🚫; 12/15 使用者:「禁止符號其實有點莫名其妙」)
  }
  if (r?.chances) {
    // 舊的強制旗標 (影片軸 / 之前存的軸): 那些事件不會出現在 chances —— 指定發生的才畫
    const forced = legacyForced(cmd);
    if (forced.crit && cmd.crit === true) out.push({ marks: [markOf("要害")], on: true, changed: true });
    if (forced.para) out.push({ marks: [markOf("麻痺")], on: true, changed: true });
    if (forced.procs) {
      const names = [...new Set(procsOf(r, cmd.sync ? pair?.sync.desc : move?.desc).map((x) => x.name))];
      out.push({ marks: (names.length ? names : ["機率效果"]).map((n) => markOf(n)), on: true, changed: true });
    }
    out.push(...chanceChips(r.chances, mc.foeTag));
  } else {
    // 舊引擎: 指定了要害 / 機率效果 / 麻痺才畫
    if (cmd.crit === true) out.push({ marks: [markOf("要害")], on: true });
    if (cmd.passiveProcs || cmd.procs) {
      const names = [...new Set(procsOf(r, cmd.sync ? pair?.sync.desc : move?.desc).map((x) => x.name))];
      out.push({ marks: (names.length ? names : ["機率效果"]).map((n) => markOf(n)), on: true });
    }
    if (cmd.paraSkip) out.push({ marks: [markOf("麻痺")], on: true });
  }
  return out;
}

// ───────────────────────── 小零件 ─────────────────────────

type Img = Map<string, HTMLImageElement>;

function drawImg(ctx: CanvasRenderingContext2D, img: Img, src: string | null | undefined, x: number, y: number, w: number, h: number) {
  const im = src ? img.get(src) : undefined;
  if (im) ctx.drawImage(im, x, y, w, h);
  return !!im;
}
/** SVG 的 <image preserveAspectRatio="x(Min|Mid)YMid meet">: 照原比例塞進框裡, 直向置中, 橫向靠左 (ax = 0) 或置中 (0.5) */
function drawMeet(ctx: CanvasRenderingContext2D, img: Img, src: string, x: number, y: number, w: number, h: number, ax = 0.5) {
  const im = img.get(src);
  if (!im) return false;
  const r = im.naturalWidth / Math.max(1, im.naturalHeight);
  const dw = Math.min(w, h * r);
  const dh = dw / r;
  ctx.drawImage(im, x + (w - dw) * ax, y + (h - dh) / 2, dw, dh);
  return true;
}

function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, f: string, color: string, align: CanvasTextAlign = "left") {
  ctx.font = f;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(s, x, y);
}
function width(ctx: CanvasRenderingContext2D, s: string, f: string) {
  ctx.font = f;
  return ctx.measureText(s).width;
}
/** 一行放不下就截尾 (先設字型再量 —— ellipsis 量的是 ctx 現在的字型) */
function fit(ctx: CanvasRenderingContext2D, s: string, w: number, f: string) {
  ctx.font = f;
  return ellipsis(ctx, s, Math.max(0, w));
}
/** 放不下就縮小字 (12/15 使用者:「字太長的招式可以考慮縮小字體 但不要裁切掉文字內容」): 回傳放得下的最大字級 (≤ size; 字寬跟字級成正比, 量一次就夠) */
function fitSize(ctx: CanvasRenderingContext2D, s: string, w: number, size: number, weight = 400): number {
  const at = width(ctx, s, font(size, weight));
  return at <= w || at <= 0 ? size : Math.floor(((size * Math.max(0, w)) / at) * 4) / 4;
}
function wrapF(ctx: CanvasRenderingContext2D, s: string, w: number, f: string) {
  ctx.font = f;
  return wrap(ctx, s, w);
}
function hairline(ctx: CanvasRenderingContext2D, y: number) {
  ctx.fillStyle = C.line;
  ctx.fillRect(M, Math.round(y) - 0.5, W - 2 * M, 1);
}
function label(ctx: CanvasRenderingContext2D, s: string, y: number) {
  text(ctx, s, BX, y, font(11, 700), C.sub);
}
/** 一欄裡的細線 (整條的用 hairline) */
function colLine(ctx: CanvasRenderingContext2D, y: number) {
  ctx.fillStyle = C.line;
  ctx.fillRect(BX, Math.round(y) - 0.5, BW, 1);
}
/** 左右兩欄中間的直線 */
function midLine(ctx: CanvasRenderingContext2D, y0: number, y1: number, right = RIGHT) {
  ctx.fillStyle = C.line;
  ctx.fillRect(Math.round(right - GAP / 2) - 0.5, y0 + 14, 1, Math.max(0, y1 - y0 - 28));
}

/** lucide 的 ArrowRight (viewBox 24: M5 12h14 / m12 5 7 7-7 7, 線寬 2 照比例縮) —— 給誰的箭頭 */
function drawArrowRight(ctx: CanvasRenderingContext2D, x: number, cy: number, s: number, color: string) {
  const k = s / 24;
  const y = cy - 12 * k;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2 * k;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x + 5 * k, y + 12 * k);
  ctx.lineTo(x + 19 * k, y + 12 * k);
  ctx.moveTo(x + 12 * k, y + 5 * k);
  ctx.lineTo(x + 19 * k, y + 12 * k);
  ctx.lineTo(x + 12 * k, y + 19 * k);
  ctx.stroke();
  ctx.restore();
}
/** 一對拍組 + 練度疊在卡面上 = 排軸頁的 PairCard (= 卡牆的 SyncPairCard), 座標是它的 viewBox 128 照比例縮 —— 不另訂一套
 *  (2026-12-12 使用者:「寶數 超覺數 這種數字一定要用官方的圖」「星6 LV200 蛋糕也都是 放在拍組的圖片上」):
 *  星數 = 那一張官方卡面 / 右上 Lv 描邊字 (第 5 段) / 左緣 EX 體系 (6c) / 下緣中央的類別徽章 (6d: 官方烤在左下角那顆被計數蓋掉, 有計數才重畫) /
 *  左下寶數六角或超覺醒旋風 + 數字 (第 7 段) */
function drawPairCard(ctx: CanvasRenderingContext2D, img: Img, p: PairView, x: number, y: number, s: number) {
  if (!p.rec) {
    roundRect(ctx, x, y, s, s, s * 0.18);
    ctx.fillStyle = C.fill2;
    ctx.fill();
    return;
  }
  if (!drawImg(ctx, img, p.card, x, y, s, s)) {
    roundRect(ctx, x, y, s, s, s * 0.18);
    ctx.fillStyle = C.fill2;
    ctx.fill();
  }
  if (!p.st) return;
  const k = s / 128;
  const f = (size: number, weight: number) => `${weight} ${size * k}px NewRodinPro, Roboto, sans-serif`;
  ctx.save();
  // 最外層的 svg 會裁 (計數的六角 x = −2 那一點點超出去的不畫)
  ctx.beginPath();
  ctx.rect(x, y, s, s);
  ctx.clip();
  ctx.textBaseline = "alphabetic";
  ctx.lineJoin = "round";
  // 5. Lv (右上): 白字 + #225d6b 描邊 (先描邊再填)
  const lv = `Lv.${p.st.level}`;
  ctx.font = f(15, 700);
  ctx.textAlign = "right";
  ctx.lineCap = "round";
  ctx.lineWidth = 5 * k;
  ctx.strokeStyle = "#225d6b";
  ctx.strokeText(lv, x + 124 * k, y + 22 * k);
  ctx.fillStyle = "#fff";
  ctx.fillText(lv, x + 124 * k, y + 22 * k);
  // 6c. EX 體系 (左緣, 烤在卡面上那顆原本的體系正下方)
  if (p.exRole) drawMeet(ctx, img, `/reference/ui/${p.exRole}.webp`, x + 5 * k, y + 61 * k, 26 * k, 16 * k, 0);
  const c = countOf(p);
  if (c) {
    // 6d. 類別徽章 (master / exmaster / arc / academy) 移到下緣中央
    const kind = p.rec.pairKind;
    if (kind && kind !== "none") drawMeet(ctx, img, `/reference/ui/${kind}.webp`, x + 53 * k, y + 103 * k, 22 * k, 22 * k);
    // 7. 左下角計數: 六角 / 旋風 + 數字
    if (c.sa) drawMeet(ctx, img, c.icon, x, y + 90 * k, 38 * k, 38 * k);
    else drawMeet(ctx, img, c.icon, x - 2 * k, y + 92 * k, 42 * k, 36 * k);
    const n = String(c.n);
    const ny = y + (c.sa ? 114 : 116) * k;
    ctx.font = f(16, 800);
    ctx.textAlign = "center";
    ctx.lineCap = "butt";
    ctx.lineWidth = 3.5 * k;
    ctx.strokeStyle = c.maxed ? "#b91c1c" : "#225d6b";
    ctx.strokeText(n, x + 19 * k, ny);
    ctx.fillStyle = c.maxed ? "#fecaca" : "#fff";
    ctx.fillText(n, x + 19 * k, ny);
  }
  ctx.restore();
}

/** 一顆狀態圖 (照遊戲, live-state.tsx 的 StatusBadge): 圖 + 右下角的數字 (「>」那一類也是, 12/13 統一) + EX 版的「EX」 */
function drawStatus(ctx: CanvasRenderingContext2D, img: Img, it: { icon: StatusIcon; n?: number; cap?: number }, x: number, y: number, s: number, zero = false) {
  if (it.icon.kind === "img") {
    if (!drawImg(ctx, img, it.icon.src, x, y, s, s)) {
      roundRect(ctx, x, y, s, s, s * 0.28);
      ctx.fillStyle = C.fill2;
      ctx.fill();
    }
  } else {
    roundRect(ctx, x, y, s, s, s * 0.28);
    ctx.fillStyle = "#64748b";
    ctx.fill();
    text(ctx, it.icon.short, x + s / 2, y + s / 2 + 0.5, font(Math.max(8, s * 0.55), 700), "#fff", "center");
  }
  ctx.lineJoin = "round";
  if (it.icon.ex) {
    const fs = Math.max(7, s * 0.42);
    ctx.font = font(fs, 900, true);
    ctx.textAlign = "right";
    const ex = x + s + s * 0.24;
    const ey = y - s * 0.22 + fs / 2;
    ctx.lineWidth = Math.max(2, s * 0.14);
    ctx.strokeStyle = "#fff";
    ctx.strokeText("EX", ex, ey);
    ctx.fillStyle = "#5646e0";
    ctx.fillText("EX", ex, ey);
  }
  if (it.n != null && (zero || it.n !== 0)) {
    const v = Math.abs(it.n);
    const maxed = it.cap != null && v >= it.cap;
    const fs = Math.max(8, s * 0.52);
    ctx.font = font(fs, 900);
    ctx.textAlign = "right";
    const nx = x + s + s * 0.16;
    const ny = y + s + s * 0.12 - fs / 2;
    ctx.lineWidth = Math.max(2.5, s * 0.17);
    ctx.strokeStyle = it.n < 0 ? "#2f55a4" : "#bb5d1b";
    ctx.strokeText(String(v), nx, ny);
    ctx.fillStyle = maxed ? (it.n < 0 ? "#a5f0ff" : "#ffd53d") : "#fff";
    ctx.fillText(String(v), nx, ny);
  }
}

/** 一招旁邊那一行的小段落 (場地 / 指令 / 開關), 放不下就換行; 回傳用了幾行 (draw = false 只量) —— 尺寸照排軸頁收著那一列 */
const SEG_ICON = 15; // 場地那一顆 (FxMark)
const TOG_ICON = 17; // 開關的圖 (IconToggle)
const SEG_FONT = 11;
/** 開關的圖前面「打誰」: 對手 = 三個 4px 的點隔 2px (FoePosDots), 我方 = 15px 的卡面; 跟圖隔 3 (gap-[3px]) */
const DOT = 4;
const DOT_GAP = 2;
const TAG_FACE = 15;
const tagW = (tag: Tag) => ("foe" in tag ? 3 * DOT + 2 * DOT_GAP : TAG_FACE);
/** 單體招式打誰 (TargetDots): 5px 的點隔 3px; 給誰 = 箭頭 (ArrowRight size-3) + 2 + 卡面 (PairFace size-4) */
const AIM_DOT = 5;
const AIM_GAP = 3;
const ARROW = 12;
const ALLY_FACE = 16;
/** 一段裡兩個小段落之間: 🚫 / 箭頭後面 2 (gap-0.5), 其他 4 */
const segGap = (prev: Seg) => (prev.glyph ? 2 : 4);
/** 字以外的小段落多寬 (字要量, 回 null) */
const segFixedW = (s: Seg): number | null =>
  s.glyph === "arrow" ? ARROW
  : s.aim ? s.aim.order.length * AIM_DOT + (s.aim.order.length - 1) * AIM_GAP
  : s.face ? ALLY_FACE
  : s.icon ? SEG_ICON
  : null;
function chipWidth(ctx: CanvasRenderingContext2D, chip: Chip) {
  let w = 0;
  if (Array.isArray(chip)) {
    chip.forEach((s, k) => {
      if (k) w += segGap(chip[k - 1]!);
      w += segFixedW(s) ?? width(ctx, s.text ?? "", font(SEG_FONT, s.weight ?? 400));
    });
    return w;
  }
  chip.marks.forEach((m, k) => {
    if (k) w += 4;
    if (m.tag) w += tagW(m.tag) + 3;
    w += chip.size ?? TOG_ICON;
  });
  if (chip.count) w += 3 + width(ctx, chip.count, font(SEG_FONT, 500));
  return w;
}
function drawSegs(ctx: CanvasRenderingContext2D, img: Img, segs: Seg[], x: number, cy: number, right: number) {
  let sx = x;
  segs.forEach((s, k) => {
    if (k) sx += segGap(segs[k - 1]!);
    if (s.glyph === "arrow") {
      drawArrowRight(ctx, sx, cy, ARROW, s.color ?? C.sub);
      sx += ARROW;
    } else if (s.aim) {
      // 照畫面由左到右, 實心 (--ax-foe) 的是牠, 其他 --ax-line
      const { foe, order } = s.aim;
      order.forEach((f, k2) => {
        ctx.beginPath();
        ctx.arc(sx + AIM_DOT / 2 + k2 * (AIM_DOT + AIM_GAP), cy, AIM_DOT / 2, 0, Math.PI * 2);
        ctx.fillStyle = f === foe ? C.foe : C.line;
        ctx.fill();
      });
      sx += segFixedW(s)!;
    } else if (s.face) {
      drawPairFace(ctx, img, s.face.src, sx, cy, ALLY_FACE, null);
      sx += ALLY_FACE;
    } else if (s.icon) {
      ctx.save();
      if (s.dim) {
        // 沒開成: 圖變灰變淡 (排軸頁同一個樣子; 不支援 filter 的瀏覽器只會變淡)
        ctx.globalAlpha *= 0.5;
        ctx.filter = "grayscale(1)";
      }
      drawStatus(ctx, img, { icon: s.icon }, sx, cy - SEG_ICON / 2, SEG_ICON);
      ctx.restore();
      sx += SEG_ICON;
    } else {
      const f = font(SEG_FONT, s.weight ?? 400);
      const t = fit(ctx, s.text ?? "", right - sx, f);
      text(ctx, t, sx, cy + 0.5, f, s.color ?? C.sub);
      sx += width(ctx, t, f);
    }
  });
}
/** 開關前面「打誰」(排軸頁的 Tag, 不跟著開關變灰): 對手 = 三個點 (左 中 右照遊戲站位, 實心的是牠; FOE_POS 的序號是 中 / 右 / 左), 我方 = 那一對的小卡面 */
function drawTag(ctx: CanvasRenderingContext2D, img: Img, tag: Tag, x: number, cy: number) {
  if ("foe" in tag) {
    const at = [2, 0, 1].indexOf(tag.foe);
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.arc(x + DOT / 2 + k * (DOT + DOT_GAP), cy, DOT / 2, 0, Math.PI * 2);
      ctx.fillStyle = k === at ? C.foe : C.line;
      ctx.fill();
    }
    return;
  }
  drawPairFace(ctx, img, tag.card, x, cy, TAG_FACE, null);
}
/** 一顆發生了的事件 (axis-list 的 IconToggle 的長相): (打誰) 圖 —— 一定是圖, 沒有字的退路, 不寫機率; 琥珀點 = 改過的, 在右上角外面一點 */
function drawToggle(ctx: CanvasRenderingContext2D, img: Img, t: Toggle, x: number, cy: number) {
  const S = t.size ?? TOG_ICON;
  let sx = x;
  t.marks.forEach((m, k) => {
    if (k) sx += 4;
    if (m.tag) {
      drawTag(ctx, img, m.tag, sx, cy);
      sx += tagW(m.tag) + 3;
    }
    const gw = S;
    ctx.save();
    if (!t.on) {
      ctx.globalAlpha *= 0.4;
      ctx.filter = "grayscale(1)";
    }
    drawStatus(ctx, img, { icon: m.icon, n: m.n }, sx, cy - S / 2, S, true);
    if (t.struck) {
      ctx.translate(sx + gw / 2, cy);
      ctx.rotate(-Math.PI / 4);
      roundRect(ctx, -gw * 0.65, -0.75, gw * 1.3, 1.5, 0.75);
      ctx.fillStyle = C.strike;
      ctx.fill();
    }
    ctx.restore();
    sx += gw;
  });
  if (t.count) {
    const f = font(SEG_FONT, 500);
    sx += 3;
    text(ctx, t.count, sx, cy + 0.5, f, C.text);
    sx += width(ctx, t.count, f);
  }
  if (t.changed) {
    const top = cy - S / 2;
    for (const [r, c] of [[4, C.card], [2.5, C.amber]] as const) {
      ctx.beginPath();
      ctx.arc(sx + 1.5, top - 1.5, r, 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
    }
  }
}

/** 拍組 = 整組拍組的官方卡面 (排軸頁的 PairFace: 方的, 四角本來就透明 —— 不裁圓, 右下角的寶可夢圈會被切掉);
 *  拍招 = 外面一圈金框 (ring-2 + ring-offset-1, 圓角 18% 跟著卡面) */
function drawPairFace(ctx: CanvasRenderingContext2D, img: Img, src: string | null, x: number, cy: number, s: number, ring: string | null) {
  const y = cy - s / 2;
  const r = s * 0.18;
  if (ring) {
    roundRect(ctx, x - 3, y - 3, s + 6, s + 6, r + 3);
    ctx.fillStyle = ring;
    ctx.fill();
    roundRect(ctx, x - 1, y - 1, s + 2, s + 2, r + 1);
    ctx.fillStyle = C.card;
    ctx.fill();
  }
  if (!drawImg(ctx, img, src, x, y, s, s)) {
    roundRect(ctx, x, y, s, s, r);
    ctx.fillStyle = C.fill2;
    ctx.fill();
  }
}

// ───────────────────────── 每一塊 ─────────────────────────

/** 關卡 + 分數 (+ 道館戰的規則) —— 標題那一塊的底色最後才墊 (destination-over), 這裡回傳那一塊的高度 */
function drawHeader(ctx: CanvasRenderingContext2D, m: Model, img: Img, y0: number): number {
  const { hero, result, title } = m.input;
  const ART = 60;
  const top = y0 + 18;
  // 左上角 = 主要的對手 (12/15 使用者:「傷害挑戰應該還是有一個主要敵人 可以放那個主要敵人的頭像拍組在左上角 一個傷字 很醜欸」):
  //   訓練家立繪 + 右下角一圈牠的寶可夢 (排軸頁對手那一排的 FoeFace); 沒有訓練家 = 寶可夢本身; 都載不到 = 大的弱點屬性
  //   弱點屬性改放在第一行字的前面 (右下角讓給寶可夢)
  const trainer = trainerArts(hero).find((u) => img.has(u)) ?? null;
  const mon = monArts(hero).find((u) => img.has(u)) ?? null;
  const main = trainer ?? mon;
  // 關卡清單裡找不到這一期 (hero 只剩種類) = 用引擎關卡資訊的弱點
  const ty = typeOfId(hero.weakId ?? m.input.info?.weak ?? null);
  ctx.save();
  roundRect(ctx, X0, top, ART, ART, 16);
  ctx.fillStyle = "rgb(255 255 255 / 0.55)";
  ctx.fill();
  ctx.clip();
  drawImg(ctx, img, main, X0, top, ART, ART);
  if (!main && ty) drawImg(ctx, img, typeIconUrl(ty), X0 + (ART - 36) / 2, top + (ART - 36) / 2, 36, 36);
  ctx.restore();
  if (trainer && mon) {
    const s = 28;
    const mx = X0 + ART - s + 6, my = top + ART - s + 6;
    ctx.save();
    ctx.beginPath();
    ctx.arc(mx + s / 2, my + s / 2, s / 2 + 2, 0, Math.PI * 2);
    ctx.fillStyle = C.card;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(mx + s / 2, my + s / 2, s / 2, 0, Math.PI * 2);
    ctx.clip();
    drawImg(ctx, img, mon, mx, my, s, s);
    ctx.restore();
  }

  // 右邊: 分數 —— 道館戰大字 = 分數 (大家比的是分數), 下面打倒 / 傷害; 其他 = 傷害
  //   傷害一律寫區間 (排軸頁 stage-hero 同一條: 引擎給的 lo / hi = 照目前的機率開關; 舊引擎沒有才把那幾招的低 / 高等比例放到總數上;
  //   兩頭一樣才是單值) —— p10–p90 那個骰子 12/12 拿掉了
  const g = result?.gym;
  const right = X0 + CW;
  let scoreW = 0;
  // 分數對齊第二行 (VS 誰); 第一行 (哪一回 / 第幾關 / 輪次 / 張數) 用整個寬 —— 手機的寬放不下兩邊並排
  const sy = top + 33;
  if (result && m.input.doc.script.length) {
    const dmg = wanRange(...(result.lo != null && result.hi != null ? [result.lo, result.hi] as const : scaleRange(result.score, result.rows)));
    if (g?.points != null) {
      const unit = " 分";
      const uw = width(ctx, unit, font(13, 600));
      text(ctx, unit, right, sy + 4, font(13, 600), C.sub, "right");
      const num = g.points.toLocaleString("en-US");
      text(ctx, num, right - uw, sy, font(28, 700), C.text, "right");
      scoreW = width(ctx, num, font(28, 700)) + uw;
      const verdict = g.cleared ? "打倒" : "未打倒";
      const ds = `傷害 ${dmg}`;
      const dw = width(ctx, ds, font(11.5, 500));
      text(ctx, ds, right, sy + 23, font(11.5, 500), C.sub, "right");
      text(ctx, verdict, right - dw - 8, sy + 23, font(11.5, 700), g.cleared ? C.ok : C.foe, "right");
      scoreW = Math.max(scoreW, dw + 8 + width(ctx, verdict, font(11.5, 700)));
    } else {
      // 區間比單值長 (「1,609–1,723萬」): 放不下就把字縮小一點, 不擠掉左邊的關卡名
      let fs = 28;
      while (fs > 20 && width(ctx, dmg, font(fs, 700)) > 156) fs -= 2;
      text(ctx, dmg, right, sy, font(fs, 700), C.text, "right");
      scoreW = width(ctx, dmg, font(fs, 700));
      // 引擎沒有給「分」(算不出基本分數) 的時候: 大字是傷害, 影片的分數寫在下面 (單位不同, 不比)
      const vs = m.input.doc.videoScore;
      if (g && vs) {
        const line = `影片 ${vs.toLocaleString("en-US")} 分`;
        text(ctx, line, right, sy + 23, font(11.5, 500), C.sub, "right");
        scoreW = Math.max(scoreW, width(ctx, line, font(11.5, 500)));
      }
    }
  }

  // 中間: 哪一回 / 第幾關 / 輪次 / 張數 (輪次 / 張數加粗, stage-hero 同一條規則) · VS 誰 · 自己取的名字
  const tx = X0 + ART + 12;
  const tw = right - scoreW - 12 - tx;
  const parts = hero.sub.split(" · ");
  let px = tx;
  const subY = top + 8;
  // 弱點屬性 (左上角那張圖畫的是對手, 屬性放這一行最前面; 左上角已經是屬性的就不重複)
  if (ty && main) {
    drawImg(ctx, img, typeIconUrl(ty), px, subY - 8, 16, 16);
    px += 20;
  }
  parts.forEach((part, i) => {
    if (px >= right - 8) return;
    if (i) {
      text(ctx, " · ", px, subY, font(11, 400), C.faint);
      px += width(ctx, " · ", font(11, 400));
    }
    const strong = /^(R\d|Ex\d|\d+ 張)/.test(part);
    const f = font(11, strong ? 700 : 400);
    const t = fit(ctx, part, right - px, f);
    text(ctx, t, px, subY, f, strong ? C.text : C.sub);
    px += width(ctx, t, f);
  });
  text(ctx, hero.boss, tx, top + 31, font(fitSize(ctx, hero.boss, tw, 20, 700), 700), C.text);
  // 自己取的名字寫完整 (放不下換行, 標題那一塊跟著長高)
  const titleLines = title ? wrapF(ctx, title, tw, font(12, 500)) : [];
  titleLines.forEach((ln, i) => text(ctx, ln, tx, top + 52 + i * 15, font(12, 500), C.sub));

  // 道館戰這一輪的規則 (詞條) 12/15 拿掉: 關卡本身的規則, 看關卡就知道 (使用者:「不重要的資訊就不要放」)
  let y = Math.max(top + ART, top + 52 + (titleLines.length - 1) * 15 + 8) + 14;
  if (result?.gridIssues?.length) {
    text(ctx, "⚠ 石盤超出練度，分數偏高", X0, y + 8, font(11, 600), C.warn);
    y += 22;
  }
  return y + 4;
}

/** 開場 (道館戰接力): 每一隻的 HP + 頭上的狀態 (遊戲的位置 左 / 中 / 右), 場上的場地 / 鬥陣, 聲援 */
function drawOpening(ctx: CanvasRenderingContext2D, m: Model, img: Img, y0: number): number {
  const o = m.opening!;
  let y = y0 + 16;
  label(ctx, "開場", y);
  // 同一行: 聲援 (遊戲裡沒有圖 = 一顆金色的字) + 場上的效果 (圖, 跟對手頭上那一排同一個畫法; 不寫字)
  const S = 20;
  let x = BX + width(ctx, "開場", font(11, 700)) + 12;
  if (o.cheer) {
    const f = font(11, 600);
    const w = width(ctx, "聲援", f) + 14;
    roundRect(ctx, x, y - 10, w, 20, 10);
    ctx.fillStyle = C.syncWash;
    ctx.fill();
    text(ctx, "聲援", x + w / 2, y + 0.5, f, C.syncInk, "center");
    x += w + 10;
  }
  const x0 = x;
  let row = 0;
  for (const it of o.field) {
    if (x > x0 && x + S > BX + BW) {
      x = x0;
      row++;
    }
    drawStatus(ctx, img, it, x, y - S / 2 + row * (S + 9), S);
    x += S * 1.3;
  }
  y += row * (S + 9) + S / 2 + 12;
  if (!o.foes.length) return y + 4;

  const n = o.foes.length;
  const gap = 12;
  const colW = (BW - gap * (n - 1)) / n;
  const per = Math.max(1, Math.floor((colW + S * 0.3) / (S * 1.3)));
  let maxH = 0;
  // 名字 (訓練家 & 寶可夢) 一行放不下就分兩行; 有一隻兩行, 三隻的 HP 條一起往下 (對齊)
  const heads = o.foes.map((fo) => {
    const hpTxt = fo.fainted ? "倒下" : fo.pct != null ? `${hpPctShown(fo.pct * 100)}%` : "";
    const hpW = width(ctx, hpTxt, font(12, 700));
    const posW = fo.pos ? width(ctx, fo.pos, font(11, 500)) + 4 : 0;
    const room = colW - posW - hpW - 6;
    const two = fitSize(ctx, fo.name, room, 12, 600) < 10.5 && fo.name.includes(" & ");
    return { hpTxt, posW, room, lines: two ? fo.name.replace(" & ", " &\n").split("\n") : [fo.name] };
  });
  const top = y;
  y += (Math.max(...heads.map((h) => h.lines.length)) - 1) * 14;
  o.foes.forEach((fo, i) => {
    const cx = BX + i * (colW + gap);
    const { hpTxt, posW, room, lines } = heads[i]!;
    ctx.save();
    if (fo.fainted) ctx.globalAlpha = 0.45;
    if (fo.pos) text(ctx, fo.pos, cx, top + 8, font(11, 500), C.sub);
    lines.forEach((ln, k) => text(ctx, ln, cx + posW, top + 8 + k * 14, font(fitSize(ctx, ln, room, 12, 600), 600), C.text));
    text(ctx, hpTxt, cx + colW, top + 8, font(12, 700), fo.fainted ? C.sub : C.text, "right");
    // HP 條
    roundRect(ctx, cx, y + 19, colW, 5, 2.5);
    ctx.fillStyle = C.fill2;
    ctx.fill();
    if (fo.pct != null && fo.pct > 0) {
      roundRect(ctx, cx, y + 19, Math.max(5, colW * Math.min(1, fo.pct)), 5, 2.5);
      ctx.fillStyle = hpColor(fo.pct);
      ctx.fill();
    }
    ctx.restore();
    // 狀態: 一排放得下幾顆就放幾顆, 多的換行 (全部攤開, 排軸頁同一條規則)
    let h = 28;
    fo.items.forEach((it, k) => {
      const row = Math.floor(k / per);
      const col = k % per;
      drawStatus(ctx, img, it, cx + col * S * 1.3, y + 32 + row * (S + 9), S);
      h = 32 + (row + 1) * (S + 9);
    });
    maxH = Math.max(maxH, h);
  });
  return y + maxH + 8;
}

/** 隊伍: 三對並排 (遊戲的編制) —— 卡 (練度疊在卡面上 = 排軸頁的 PairCard, drawPairCard) / 名字 / 石盤力量 (卡外, 官方的圖; 60 不畫) / 潛能
 *  (「打了幾成」12/13 拿掉: 使用者「不需要顯示傷害占比吧 沒什麼意義」)
 *  2026-12-12 使用者:「拍組可以長得大一點沒關係」—— 卡旁邊不再排寶數 chip / 「Lv200」字, 卡放大 */
function drawTeam(ctx: CanvasRenderingContext2D, m: Model, img: Img, y0: number): number {
  const ps = m.pairs;
  if (!ps.length) return y0;
  let y = y0 + 16;
  label(ctx, "隊伍", y);
  y += 14;
  // 12/15 使用者:「拍組 + 石盤 一左一右 然後直向的放 三個拍組」「石盤70 那個 icon 就不用了 或者你要寫 69/70 這樣子才有意義」
  //   「左邊空間這麼大的話 把大一點多一點的空間分給石盤」: 左 = 卡 + 下面名字 / 潛能 (LW 寬), 右 = 剩下的寬全部給石盤
  const ART = 76;
  const LW = 150;
  const GRID_W = BW - LW - 18;
  const GRID_H = 180;
  const tx = BX;
  const tw = LW;
  const NAME_F = font(13.5, 700);
  const POT_F = font(11.5, 500);
  const POT_ICON = 15;
  ps.forEach((p, k) => {
    const top = y;
    drawPairCard(ctx, img, p, BX, top, ART);
    // 名字寫完整 (「名稱要寫完整」) + 潛能寫完整 (「潛能要寫完整」): 放不下就換行
    let yy = top + ART + 14;
    for (const ln of wrapF(ctx, p.short, tw, NAME_F)) {
      text(ctx, ln, tx, yy, NAME_F, C.text);
      yy += 18;
    }
    if (p.pot) {
      yy += 2;
      wrapF(ctx, p.pot.name, tw - POT_ICON - 4, POT_F).forEach((ln, li) => {
        if (!li) drawImg(ctx, img, p.pot!.icon, tx, yy - POT_ICON / 2, POT_ICON, POT_ICON);
        text(ctx, ln, tx + POT_ICON + 4, yy + 0.5, POT_F, C.sub);
        yy += 16;
      });
    }
    // 右邊: 小石盤 (盡量大) + 能量 用了 / 上限
    const mg = m.grids[k];
    let gh = 0;
    if (mg) {
      gh = drawMiniGrid(ctx, mg, BX + BW - GRID_W / 2, top, GRID_W, GRID_H);
      // 能量 用了 / 上限 (石盤 modal 同一行); 學院拍組整盤 0 能量 (花寶珠), 不寫
      if (!mg.academy) {
        text(ctx, `能量 ${mg.used}/${mg.cap}`, BX + BW - GRID_W / 2, top + gh + 12, font(12, 600), mg.used > mg.cap ? C.warn : C.sub, "center");
        gh += 22;
      }
    }
    y = Math.max(yy - 6, top + gh) + 18;
    if (k < ps.length - 1) colLine(ctx, y - 8);
  });
  return y;
}
/** 整隊的裝備 (一套三件): 一行三件 (圖 + 屬性 ★3 / 主題); 技能裝備的白值與詞條不畫 (12/15「不重要的資訊就不要放」) —— 直接填數值 = 白值 / 招式 / 拍招 一行 */
function drawGear(ctx: CanvasRenderingContext2D, m: Model, img: Img, y0: number): number {
  if (!m.gear.length && !m.gearFlat) return y0;
  const y = y0 + 12;
  const cy = y + 13;
  const lf = font(10.5, 600);
  text(ctx, "裝備", BX, cy + 0.5, lf, C.sub);
  const x0 = BX + width(ctx, "裝備", lf) + 12;
  const w = BX + BW - x0;
  if (m.gearFlat) {
    // 直接填數值: 圖 + 數字 (排軸頁的 GearSetButton 同一套 flatCells; 拍招金色; 條件詞條 = 後面接對手的狀態圖, 只有那一對吃得到的 = 牠的卡面) —— 一行最多四格
    const cells = flatCells(m.gearFlat);
    const cols = Math.min(4, Math.max(3, cells.length));
    const colW = w / cols;
    const S = 15;
    cells.forEach((c, k) => {
      let x = x0 + (k % cols) * colW;
      const yy = cy + Math.floor(k / cols) * 22;
      for (const src of c.icons) {
        drawImg(ctx, img, src, x, yy - S / 2, S, S);
        x += S + 2;
      }
      x += 3;
      if (c.who) {
        const D = 18;
        const card = m.pairs.find((p) => p.rec?.pairId === c.who)?.card;
        if (!drawImg(ctx, img, card, x - 3, yy - D / 2, D, D)) {
          roundRect(ctx, x - 3, yy - D / 2, D, D, D * 0.18);
          ctx.fillStyle = C.fill2;
          ctx.fill();
        }
        x += D;
      }
      if (c.when) {
        drawStatus(ctx, img, { icon: statusIconOf(c.when) }, x - 3, yy - S / 2, S);
        x += S;
      }
      text(ctx, `+${c.value}${c.unit}`, x, yy + 0.5, font(12.5, 700), c.sync ? C.syncInk : C.text);
    });
    return y + 26 + 8 + (Math.ceil(cells.length / cols) - 1) * 22;
  }
  const colW = w / 3;
  const S = 26;
  m.gear.forEach((g, k) => {
    const x = x0 + k * colW;
    drawGearIcon(ctx, img, g, x, cy - S / 2, S);
    const side = g.kind === "type" ? g.side : "";
    const sw = side ? width(ctx, side, font(10.5, 600)) + 4 : 0;
    // 名字放不下先縮字, 縮到 9.5 還放不下就兩行 (不截斷)
    const room = colW - S - 6 - sw - 4;
    const z = fitSize(ctx, g.head, room, 11.5, 600);
    const hf = font(Math.max(9.5, z), 600);
    const lines = z >= 9.5 ? [g.head] : wrapF(ctx, g.head, room, hf);
    lines.forEach((ln, li) => text(ctx, ln, x + S + 6, cy + 0.5 + (li - (lines.length - 1) / 2) * 11, hf, g.kind === "none" ? C.sub : C.text));
    if (side) text(ctx, side, x + S + 6 + Math.max(...lines.map((ln) => width(ctx, ln, hf))) + 4, cy + 0.5, font(10.5, 600), C.sub);
  });
  let yy = y + 26 + 6;
  // 加起來: 攻擊 / 特攻白值, 後面接詞條 (照條件併好: 「對手麻痺時招式 +20%」; 拍招金色) —— 放不下就換行
  const g = m.gearSum;
  if (g) {
    const parts: [string, string, string][] = [
      [GEAR_VALUES.atk.name, `+${g.atk}`, C.text],
      [GEAR_VALUES.spa.name, `+${g.spa}`, C.text],
      ...g.effects.map((e) => [e.label, `+${e.pct}%`, e.sync ? C.syncInk : C.text] as [string, string, string]),
    ];
    const nf = font(11, 500);
    const vf = font(12, 700);
    let px = x0;
    let ly = yy + 8;
    for (const [name, v, col] of parts) {
      const pw = width(ctx, name, nf) + 3 + width(ctx, v, vf);
      if (px > x0 && px + pw > x0 + w) {
        px = x0;
        ly += 17;
      }
      text(ctx, name, px, ly + 0.5, nf, C.sub);
      text(ctx, v, px + width(ctx, name, nf) + 3, ly + 0.5, vf, col);
      px += pw + 12;
    }
    yy = ly + 10;
  }
  return yy + 4;
}
/** 一件裝備的圖 (排軸頁的 PieceArt): 一般 = 那個屬性的那一件 / 技能 = 技能裝備的圖, 都是原本的顏色; 沒穿 = 虛線框 + 淡掉去色的那個部位 */
function drawGearIcon(ctx: CanvasRenderingContext2D, img: Img, g: GearLine, x: number, y: number, s: number) {
  roundRect(ctx, x + 0.5, y + 0.5, s - 1, s - 1, s * 0.3);
  ctx.save();
  if (g.kind === "none") {
    ctx.setLineDash([3, 2.5]);
    ctx.lineWidth = 1;
    ctx.strokeStyle = C.border;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.25;
    ctx.filter = "grayscale(1)";
  } else {
    ctx.fillStyle = C.fill2;
    ctx.fill();
  }
  drawImg(ctx, img, g.icon, x + s * 0.12, y + s * 0.12, s * 0.76, s * 0.76);
  ctx.restore();
}

/** 出招 = 一招一行的表 (12/15 使用者:「不要這麼長一張 … 是不是只需要 時間 BC 打誰 傷害數 這樣就好」):
 *  時間 | 卡面 + 招式 + 發生的小圖 | BC (按下去那一刻的拍招倒數) | 打誰 | 傷害區間; 敵方的行動不畫 */
const TIME_W = 32;
/** 只認人的小卡面 (排軸頁 MoveLine: 只認人, 練度不疊); 位置 = 那一欄的左邊 + 40 */
const FACE = 24;
const FACE_DX = 40;
const NAME_DX = FACE_DX + FACE + 9;
const ROW_H = 36;
/** 招式名換行時一行多高 */
const NAME_LINE = 19;
const NAME_F = 14;
/** 招式名縮字的下限: 再小就換行 */
const NAME_MIN = 11;
const SYNC_ICON = 18;
const SYNC_ICON_SRC = "/reference/ui/sync_icon.webp";
/** 傷害那一欄: 至少這麼寬, 區間太長就加寬 (最多 DMG_MAX), 招式那一欄跟著窄 */
const DMG_MIN = 64;
const DMG_MAX = 132;
const DMG_FONT = 14;
const BC_W = 22;
const AIM_W = 3 * AIM_DOT + 2 * AIM_GAP;
const COL_GAP = 14;

/** 打誰那一格: 單體 = 三個點 (照畫面左 中 右, 實心的是牠) / 全體 = 三個點全亮 / 給隊友 = 箭頭 + 那一對的卡面 */
function drawAim(ctx: CanvasRenderingContext2D, img: Img, aim: Aim, nFoes: number, cx: number, cy: number) {
  if ("ally" in aim) {
    const w = ARROW + 2 + ALLY_FACE;
    drawArrowRight(ctx, cx - w / 2, cy, ARROW, C.sub);
    drawPairFace(ctx, img, aim.ally, cx - w / 2 + ARROW + 2, cy, ALLY_FACE, null);
    return;
  }
  const order = nFoes === 3 ? SCREEN_ORDER : Array.from({ length: nFoes }, (_, f) => f);
  const w = order.length * AIM_DOT + (order.length - 1) * AIM_GAP;
  order.forEach((f, k) => {
    ctx.beginPath();
    ctx.arc(cx - w / 2 + AIM_DOT / 2 + k * (AIM_DOT + AIM_GAP), cy, AIM_DOT / 2, 0, Math.PI * 2);
    ctx.fillStyle = "all" in aim || f === aim.foe ? C.foe : C.line;
    ctx.fill();
  });
}

/** 出招列表的欄位 (兩欄同一組: 傷害那一欄的寬照全部的招最長的那一個) */
type MoveCols = { dmgW: number; hasAim: boolean; aimW: number; df: string };
function moveCols(ctx: CanvasRenderingContext2D, m: Model): MoveCols {
  const df = font(DMG_FONT, 700);
  const dmgW = Math.min(DMG_MAX, Math.max(DMG_MIN, ...m.items.flatMap((it) => (it.r && it.r.dmg > 0 ? [width(ctx, wanRange(...rowRange(it.r)), df)] : []))));
  // 打誰那一欄: 一招都沒有目標可講 (只有一隻對手、也沒有給隊友的招) 就整欄不留
  const hasAim = m.items.some((it) => it.aim);
  const aimW = m.items.some((it) => it.aim && "ally" in it.aim) ? ARROW + 2 + ALLY_FACE : AIM_W;
  return { dmgW, hasAim, aimW, df };
}
/** 一欄裡的 x 位置 (BX 起算) */
function moveXs(c: MoveCols) {
  const right = BX + BW;
  const dmgL = right - c.dmgW;
  const aimC = dmgL - COL_GAP - c.aimW / 2;
  const bcC = (c.hasAim ? aimC - c.aimW / 2 : dmgL) - COL_GAP - BC_W / 2;
  return { right, aimC, bcC, nameR: bcC - BC_W / 2 - 6, faceX: BX + FACE_DX, nameX: BX + NAME_DX };
}
const moveName = (m: Model, it: MeItem) => {
  const pair = m.input.pairs[it.cmd.actor];
  return it.cmd.sync ? pair?.sync.name || "拍招" : playedMove(pair, it.cmd, it.r)?.name ?? `招式 ${it.cmd.moveId ?? "?"}`;
};
/** 一招一列的排法: 招式名寫完整 (12/15 使用者:「名稱要寫完整」), 一行放不下就換行, 後面發生的小圖接在最後一行後面 (再放不下就自己一行) */
function moveRow(ctx: CanvasRenderingContext2D, m: Model, c: MoveCols, it: MeItem) {
  const { nameR, nameX } = moveXs(c);
  const name = moveName(m, it);
  const nx = nameX + (it.cmd.sync ? SYNC_ICON + 4 : 0);
  const wt = it.cmd.sync ? 700 : 600;
  const metaW = it.meta.reduce((sum, ch) => sum + chipWidth(ctx, ch) + 5, 0) - (it.meta.length ? 5 : 0);
  // 太長先縮字 (12/15 使用者:「字太長的招式可以考慮縮小字體 但不要裁切掉文字內容」): 名字 + 小圖同一行 (最小 12.5) → 名字自己一行、小圖換下一行 (最小 NAME_MIN) → 還是放不下才照原本的字級換行
  const room = nameR - nx;
  const withMeta = fitSize(ctx, name, room - (metaW ? 7 + metaW : 0), NAME_F, wt);
  const alone = fitSize(ctx, name, room, NAME_F, wt);
  const size = withMeta >= 12.5 ? withMeta : alone >= NAME_MIN ? alone : NAME_F;
  const nf = font(size, wt);
  const lines = withMeta >= 12.5 || alone >= NAME_MIN ? [name] : wrapF(ctx, name, room, nf);
  const lastW = width(ctx, lines[lines.length - 1]!, nf);
  const metaOwn = metaW > 0 && nx + lastW + 7 + metaW > nameR; // 小圖自己一行
  const textH = lines.length * NAME_LINE + (metaOwn ? NAME_LINE : 0);
  return { nx, nf, lines, lastW, metaOwn, textH, h: Math.max(ROW_H, textH + 16) };
}
/** 欄名一行 (淡): 這張圖會被轉貼, 數字是哪一欄要看得出來 */
function moveHead(ctx: CanvasRenderingContext2D, c: MoveCols, y: number) {
  const { right, aimC, bcC } = moveXs(c);
  label(ctx, "出招", y);
  const hf = font(10.5, 600);
  text(ctx, "BC", bcC, y, hf, C.faint, "center");
  if (c.hasAim) text(ctx, "目標", aimC, y, hf, C.faint, "center");
  text(ctx, "傷害", right, y, hf, C.faint, "right");
}
/** 出招 (右欄, 從上到下照時間): 欄名一行 → 開場就發生的機率事件 → 一招一列; from..to = 只畫這幾列 (分兩欄時), ends = 每一列畫完的 y (量高度用) */
function drawMoves(ctx: CanvasRenderingContext2D, m: Model, img: Img, y0: number, from = 0, to = m.rows.length, ends?: number[]): number {
  const c = moveCols(ctx, m);
  const top = y0 + 16;
  moveHead(ctx, c, top);
  let y = top + 10;
  if (m.open.length && !from) {
    // 開場就發生的機率事件 (新引擎的 openChances, 通常沒有): 最上面一列, 時間那一欄寫「開場」
    const cy = y + ROW_H / 2;
    text(ctx, "開場", BX + TIME_W, cy + 0.5, font(11.5), C.faint, "right");
    inlineChips(ctx, img, m.open, moveXs(c).nameX, cy, moveXs(c).right);
    y += ROW_H;
  }
  let prevMe = m.open.length > 0 && !from;
  for (const row of m.rows.slice(from, to)) {
    if (row.kind === "foes") {
      y += drawFoeRun(ctx, m, img, c, row, y);
      prevMe = false;
    } else {
      y += drawMoveRow(ctx, m, img, c, row.it, y, prevMe);
      prevMe = true;
    }
    ends?.push(y);
  }
  return y + 6;
}
/** 分兩欄時從第幾列切開: 兩欄一樣高的那一列 */
function splitOf(ctx: CanvasRenderingContext2D, m: Model, img: Img): number {
  const ends: number[] = [];
  inCol(RIGHT, () => drawMoves(ctx, m, img, 0, 0, m.rows.length, ends));
  const half = (ends.at(-1) ?? 0) / 2;
  return Math.max(1, ends.findIndex((y) => y >= half) + 1);
}
/** 對手連續的幾動 = 一列 (12/15 使用者:「對手出招直接不見了? 那個還是蠻重要的」): 淺淺的磚紅底 (排軸頁的 FOE_ROW), 時間 + 每一動 = 那一隻的寶可夢 (第一動在我方卡面那一欄; 沒有圖 = 磚紅小菱形) + 招式名 (磚紅; 拍招粗體),
 *  無法行動 = 狀態圖 (不寫字); 放不下就換行 */
const FOE_LINE = 28;
const FOE_FACE = FACE;
function drawFoeRun(ctx: CanvasRenderingContext2D, m: Model, img: Img, c: MoveCols, row: Extract<ListRow, { kind: "foes" }>, y: number): number {
  const { right, nameX } = moveXs(c);
  const f = (sync: boolean) => font(12.5, sync ? 700 : 500);
  const x0 = BX + FACE_DX;
  const parts = row.acts.map((a) => {
    const ic = a.skip ? namedIcon(a.skip) : null;
    const faceW = nameX - x0;
    const w = faceW + (a.skip ? (ic ? 16 : width(ctx, a.skip, f(false))) : (a.sync ? SYNC_ICON - 2 + 3 : 0) + width(ctx, a.name, f(a.sync)));
    return { a, ic, faceW, w };
  });
  let line = 0;
  let cx = x0;
  const at = parts.map((pt) => {
    if (cx > x0 && cx + pt.w > right) {
      line++;
      cx = x0;
    }
    const here = { line, x: cx };
    cx += pt.w + 16;
    return here;
  });
  const h = (line + 1) * FOE_LINE + 10;
  roundRect(ctx, BX - 8, y + 2, BW + 16, h - 4, 9);
  ctx.fillStyle = C.foeWash;
  ctx.fill();
  const cy0 = y + 5 + FOE_LINE / 2;
  text(ctx, clockS(m.limit, row.t), BX + TIME_W, cy0 + 0.5, font(11.5, 500), C.faint, "right");
  parts.forEach((pt, k) => {
    const cy = cy0 + at[k]!.line * FOE_LINE;
    let px = at[k]!.x;
    if (pt.a.face && img.has(pt.a.face)) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(px + FOE_FACE / 2, cy, FOE_FACE / 2, 0, Math.PI * 2);
      ctx.fillStyle = C.card;
      ctx.fill();
      ctx.clip();
      drawImg(ctx, img, pt.a.face, px, cy - FOE_FACE / 2, FOE_FACE, FOE_FACE);
      ctx.restore();
    } else {
      // 沒有那一隻的圖: 磚紅的小菱形 (排軸頁的 FoeTick)
      ctx.save();
      ctx.translate(px + FOE_FACE / 2, cy);
      ctx.rotate(Math.PI / 4);
      roundRect(ctx, -4, -4, 8, 8, 1.5);
      ctx.fillStyle = C.foe;
      ctx.fill();
      ctx.restore();
    }
    px += pt.faceW;
    if (pt.a.skip) {
      if (pt.ic) drawStatus(ctx, img, { icon: pt.ic }, px, cy - 8, 16);
      else text(ctx, pt.a.skip, px, cy + 0.5, f(false), C.sub);
      return;
    }
    if (pt.a.sync) {
      drawImg(ctx, img, SYNC_ICON_SRC, px, cy - (SYNC_ICON - 2) / 2, SYNC_ICON - 2, SYNC_ICON - 2);
      px += SYNC_ICON - 2 + 3;
    }
    text(ctx, pt.a.name, px, cy + 0.5, f(pt.a.sync), C.foe);
  });
  return h;
}
function drawMoveRow(ctx: CanvasRenderingContext2D, m: Model, img: Img, c: MoveCols, it: MeItem, y: number, line: boolean): number {
  const { cmd, r } = it;
  const pv = m.pairs[cmd.actor];
  const { right, aimC, bcC, nameR, faceX, nameX } = moveXs(c);
  const { nx, nf, lines, lastW, metaOwn, textH, h } = moveRow(ctx, m, c, it);
  const cy = y + h / 2;
  if (cmd.sync) {
    roundRect(ctx, BX - 8, y + 1, BW + 16, h - 2, 9);
    ctx.fillStyle = C.syncWash;
    ctx.fill();
  } else if (line) {
    // 招與招之間一條很淡的線 (拍招那一列有底色, 不畫)
    ctx.fillStyle = C.line;
    ctx.fillRect(nameX, y, right - nameX, 0.5);
  }
  // 劃掉 = 引擎說這一招沒出 (排軸頁同一條)
  const skipped = !!r?.skip;
  ctx.save();
  if (skipped) ctx.globalAlpha = 0.55;
  text(ctx, clockS(m.limit, r?.t ?? null), BX + TIME_W, cy + 0.5, font(11.5, 500), C.faint, "right");
  drawPairFace(ctx, img, pv?.card ?? null, faceX, cy, FACE, null);
  const ty0 = cy - textH / 2 + NAME_LINE / 2;
  // 拍招 = 遊戲的拍招圖示 (排軸頁 axis-list 的 SyncMark 同一張 sync_icon.webp; 不畫自己的六角)
  if (cmd.sync) drawImg(ctx, img, SYNC_ICON_SRC, nameX, ty0 - SYNC_ICON / 2, SYNC_ICON, SYNC_ICON);
  lines.forEach((ln, li) => {
    const ly = ty0 + li * NAME_LINE;
    text(ctx, ln, nx, ly + 0.5, nf, skipped ? C.sub : C.text);
    if (skipped) {
      ctx.fillStyle = C.sub;
      ctx.fillRect(nx, Math.round(ly) + 0.5, width(ctx, ln, nf), 1);
    }
  });
  if (it.meta.length) {
    const my = ty0 + (lines.length - (metaOwn ? 0 : 1)) * NAME_LINE;
    inlineChips(ctx, img, it.meta, metaOwn ? nx : nx + lastW + 7, my, nameR);
  }
  // BC: 按下去那一刻的拍招倒數 (0 = 拍招好了, 金色)
  if (it.bc != null) text(ctx, String(it.bc), bcC, cy + 0.5, font(13, 700), it.bc === 0 ? C.syncInk : C.sub, "center");
  if (it.aim) drawAim(ctx, img, it.aim, m.nFoes, aimC, cy);
  // 傷害: 區間; 有出手、有威力還是 0 (沒打中 / 規則擋掉; row-hints 的 zeroHit, 排軸頁同一條) = 寫 0 (12/15 使用者:「禁止符號其實有點莫名其妙 是不是寫0就好了」)
  if (r && r.dmg > 0) {
    const dmg = wanRange(...rowRange(r));
    text(ctx, dmg, right, cy + 0.5, font(fitSize(ctx, dmg, c.dmgW, DMG_FONT, 700), 700), cmd.sync ? C.syncInk : C.text, "right");
  }
  else if (it.failed) text(ctx, "0", right, cy + 0.5, c.df, C.sub, "right");
  ctx.restore();
  return h;
}
/** 一行排得下多少就畫多少 (不換行; 出招那一列只有一行高) */
function inlineChips(ctx: CanvasRenderingContext2D, img: Img, chips: Chip[], x: number, cy: number, right: number) {
  let cx = x;
  for (const c of chips) {
    const w = chipWidth(ctx, c);
    if (cx + w > right) break;
    if (Array.isArray(c)) drawSegs(ctx, img, c, cx, cy, right);
    else drawToggle(ctx, img, c, cx, cy);
    cx += w + 5;
  }
}

/** QR code = 網站上這份軸 (詳細版; 12/15 使用者:「加一個 QR code 是詳細板可以參考這個連結」), 放在右欄 (裝備 / 開場下面)
 *  網址不印字 (「圖片上放網址是什麼想法 又不能點」); 只有自己看得到的軸 (private) 別人掃了也打不開 → 不畫 QR */
const QR_PX = 84;
function drawQr(ctx: CanvasRenderingContext2D, m: Model, y0: number): number {
  const qr = m.qr;
  if (!qr) return y0;
  const top = y0 + 14;
  const cell = QR_PX / qr.size;
  ctx.fillStyle = C.text;
  qr.data.forEach((row, ry) =>
    row.forEach((on, rx) => {
      // 一格一格畫會在格與格之間留一條細縫 (反鋸齒), 每格多畫 0.3 蓋過去
      if (on) ctx.fillRect(BX + rx * cell, top + ry * cell, cell + 0.3, cell + 0.3);
    }),
  );
  const tx = BX + QR_PX + 14;
  const cy = top + QR_PX / 2;
  text(ctx, "詳細版", tx, cy - 9, font(13, 700), C.text);
  text(ctx, "掃碼開啟排軸工具", tx, cy + 10, font(11, 500), C.sub);
  return top + QR_PX + 12;
}
/** 右下角「@教練休息室」浮水印 (12/15 使用者:「加一個 @教練休息室 的浮水印就好」) */
const MARK_H = 20;
function drawMark(ctx: CanvasRenderingContext2D, y0: number): number {
  text(ctx, `@${SITE_NAME}`, X0 + CW, y0 + MARK_H / 2 - 2, font(10.5, 600), C.faint, "right");
  return y0 + MARK_H;
}

// ───────────────────────── 組起來 ─────────────────────────

function layout(ctx: CanvasRenderingContext2D, m: Model, img: Img, total: number | null): number {
  let y = M;
  const headTop = y;
  y = drawHeader(ctx, m, img, y);
  const headBottom = y;
  hairline(ctx, y);
  // 左 = 資訊 (隊伍 → 裝備 → 開場 (道館戰接力) → QR code), 右 = 出招 (12/15 使用者:「出招固定在右邊 資訊固定在左邊」), 中間細線隔開
  const bodyTop = y;
  const yl = inCol(LEFT, () => {
    let yy = bodyTop;
    const parts: ((y: number) => number)[] = [];
    if (m.pairs.length) parts.push((y) => drawTeam(ctx, m, img, y));
    if (m.gear.length || m.gearFlat) parts.push((y) => drawGear(ctx, m, img, y));
    if (m.opening) parts.push((y) => drawOpening(ctx, m, img, y));
    if (m.qr) parts.push((y) => drawQr(ctx, m, y));
    parts.forEach((draw, k) => {
      if (k) colLine(ctx, yy);
      yy = draw(yy);
    });
    return yy;
  });
  const cut = m.split ?? m.rows.length;
  const yr = inCol(RIGHT, () => drawMoves(ctx, m, img, bodyTop, 0, cut));
  const yr2 = m.split != null ? inCol(RIGHT2, () => drawMoves(ctx, m, img, bodyTop, cut)) : 0;
  y = Math.max(yl, yr, yr2);
  midLine(ctx, bodyTop, y);
  if (m.split != null) midLine(ctx, bodyTop, y, RIGHT2);
  y = drawMark(ctx, y); // 卡片下緣
  const h = y + M;
  if (total != null) {
    // 底色墊到下面: 標題那一塊 (弱點屬性的淡色) → 卡片 → 紙
    ctx.save();
    ctx.globalCompositeOperation = "destination-over";
    const ty = typeOfId(m.input.hero.weakId);
    if (ty) {
      const hex = TYPE_HEX[ty];
      const grad = ctx.createLinearGradient(M, 0, W - M, 0);
      grad.addColorStop(0, tint(hex, 0.26));
      grad.addColorStop(1, tint(hex, 0.06));
      roundRect(ctx, M, headTop, W - 2 * M, headBottom - headTop, [R, R, 0, 0]);
      ctx.fillStyle = grad;
      ctx.fill();
    }
    roundRect(ctx, M, M, W - 2 * M, total - 2 * M, R);
    ctx.fillStyle = C.card;
    ctx.fill();
    ctx.fillStyle = C.page;
    ctx.fillRect(0, 0, W, total);
    ctx.restore();
    // 卡片的框線 (畫在最上面, 細)
    roundRect(ctx, M + 0.5, M + 0.5, W - 2 * M - 1, total - 2 * M - 1, R);
    ctx.lineWidth = 1;
    ctx.strokeStyle = C.border;
    ctx.stroke();
  }
  return h;
}

/** 三對的整張石盤 (排軸頁石盤 modal 同一支 GET /api/axis/grid?id=&b=) + 點亮了哪幾格 (自己改過的 → 引擎預設的; 自動格一律亮)
 *  訪客 (middleware 導去登入) / 抓不到 = null, 那一對就不畫石盤 —— 圖照樣匯得出來 */
async function loadGrids(input: AxisCardInput): Promise<(MiniGrid | null)[]> {
  const { doc, pairs } = input;
  return Promise.all(
    doc.team.map(async (p, k) => {
      const eng = pairs[k]?.id === p.id ? pairs[k] : undefined;
      const st = effState(p, eng);
      if (!st) return null;
      const b = Math.min(5, Math.max(1, st.bonusLevel));
      try {
        const r = await fetch(`/api/axis/grid?id=${encodeURIComponent(p.id)}&b=${b}`, { redirect: "manual" });
        if (!r.ok) return null;
        const board = (await r.json().catch(() => null)) as GridBoard | null;
        if (!board || !Array.isArray(board.cells) || !board.cells.length) return null;
        const lit = litOf(board.cells, p.grid ?? eng?.grid ?? [], p.state?.unlit);
        return {
          cells: board.cells.map((c) => {
            const at = hexPos(c, 1);
            return { x: at.px, y: at.py, fill: (GRID_KIND[c.kind] ?? GRID_KIND.other).fill, lit: lit.has(c.cellId) };
          }),
          used: usedEnergy(board.cells, lit),
          cap: gridCap(gridOf(st)),
          academy: !!board.academy,
        };
      } catch {
        return null;
      }
    }),
  );
}
/** 小石盤 (平頂六角, 跟石盤 modal 同一個擺法): 亮的 = 那一種格子的顏色, 沒亮的 = 淡灰; 中心 = 深色一格; 照欄寬縮放, 最高 maxH */
function drawMiniGrid(ctx: CanvasRenderingContext2D, grid: MiniGrid, mid: number, top: number, maxW: number, maxH: number): number {
  const g = grid.cells;
  const xs = [0, ...g.map((c) => c.x)];
  const ys = [0, ...g.map((c) => c.y)];
  const H = Math.sqrt(3) / 2;
  const x0 = Math.min(...xs) - 1, x1 = Math.max(...xs) + 1;
  const y0 = Math.min(...ys) - H, y1 = Math.max(...ys) + H;
  const k = Math.min(maxW / (x1 - x0), maxH / (y1 - y0));
  const ox = mid - ((x0 + x1) / 2) * k;
  const oy = top - y0 * k;
  const hex = (cx: number, cy: number, r: number) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const px = cx + r * Math.cos(a), py = cy + r * Math.sin(a);
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.closePath();
  };
  for (const c of g) {
    hex(ox + c.x * k, oy + c.y * k, k * 0.9);
    ctx.fillStyle = c.lit ? c.fill : C.fill2;
    ctx.fill();
  }
  hex(ox, oy, k * 0.9);
  ctx.fillStyle = C.text;
  ctx.fill();
  return (y1 - y0) * k;
}

/** 左上角關卡的圖, 照順序試 (12/15 使用者:「有時候左上角的關卡的圖示會不見欸」—— 頭目立繪沒有圖檔 / 4 秒內沒載到就整格空白):
 *  頭目立繪 → 每一隻對手的訓練家 → 每一隻對手的寶可夢; 全部都沒有才畫大的弱點屬性 (再沒有 = 頭目名字的第一個字) */
function artOf(hero: StageHeroData): string[] {
  return [...trainerArts(hero), ...monArts(hero)];
}
function trainerArts(hero: StageHeroData): string[] {
  return [...new Set([hero.art, ...(hero.foeFaces ?? []).map((f) => f.trainer)].filter((x): x is string => !!x).map((id) => faceUrl({ trainerId: id })))];
}
/** 主要對手的寶可夢 (引擎的第 0 隻 = 中間那隻 = 頭目) 排最前面 */
function monArts(hero: StageHeroData): string[] {
  return [...new Set((hero.foeFaces ?? []).map((f) => f.monster).filter((x): x is string => !!x).map((id) => `/reference/pokemon/${id}_128.webp`))];
}

/** 畫出整張圖卡 (邏輯寬 W = 左欄 + 出招一或兩欄, ×2) */
export async function renderAxisCard(input: AxisCardInput): Promise<HTMLCanvasElement> {
  FAM = fontStack();
  const fonts = document.fonts;
  if (fonts) await Promise.all([fonts.ready, ...[400, 500, 600, 700, 900].map((w) => fonts.load(font(14, w)).catch(() => null))]);
  const set = effectiveGearSet(input.doc.gearSet, input.info?.weak ?? input.hero.weakId ?? null);
  const gearData = set && !set.flat && SET_SLOTS.some((s) => set[s]?.kind === "skill") ? await loadSkillGear().catch(() => null) : null;
  const model = buildModel(input, gearData);
  model.grids = await loadGrids(input);
  const img = await loadImages(model.urls);
  const probe = makeCanvas(1, 1, 1).ctx;
  setMoveCols(1);
  let h = layout(probe, model, img, null);
  if (twoMoveCols(input.doc.script.length, h, W)) {
    model.split = splitOf(probe, model, img);
    setMoveCols(2);
    h = layout(probe, model, img, null);
  }
  // 很長的軸: iOS Safari 的畫布超過約 1,670 萬像素就畫不出來 (整張空白) —— 超過就把倍率降下來
  const scale = Math.min(CARD_SCALE, Math.sqrt(16_000_000 / (W * h)));
  const { cv, ctx } = makeCanvas(W, h, scale);
  layout(ctx, model, img, h);
  return cv;
}

/** 下載的檔名: 排軸 VS 馬志士 (自己取的名字).png —— 檔名不能有的字拿掉 */
export function axisCardFilename(input: Pick<AxisCardInput, "hero" | "title">): string {
  const s = ["排軸", input.hero.boss, input.title].filter(Boolean).join(" ").replace(/[\\/:*?"<>|\n\r\t]+/g, " ").replace(/\s+/g, " ").trim();
  return `${s.slice(0, 80)}.png`;
}
