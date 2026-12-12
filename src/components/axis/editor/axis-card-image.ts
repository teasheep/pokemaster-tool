// 排軸圖卡 —— 把一份軸畫成一張分享長圖 (2026-12-12 gym 派工; 使用者:「你去看pomatools 的組隊 排軸圖卡製作 要像那樣 比較合理」)
//   目標: 貼到賴群一張圖就看得懂怎麼打 —— 關卡 + 分數 / 開場 (道館戰接力留下的) / 三對的練度 / 整隊裝備 / 出招順序 / 影片 · 網址
//   跟 pomatools #/rotation-card 刻意不一樣的地方:
//     - 狀態 / 場地 / 領域 / 鬥陣一律畫遊戲的圖 (lib/axis/status-icons.ts, 排軸頁同一份), 不寫「抗降 DEF0」那種字
//     - 沒有「每一對一個顏色」(排軸頁的規則: 卡面就認得出是誰); 顏色只留拍招金 / 敵方磚紅 / 弱點屬性
//     - 出招照時間排 (排軸頁同一套: 我方 + 敵方照時間插; 連續的敵方行動收成「對手 N 動」一條), 不硬切 Round —— 引擎是照時間算的
//     - 傷害一律寫區間「低–高」(排軸頁同一套, format.ts 的 wanRange): 每一招 / 總分 / 每一對打了多少; 兩頭一樣才是單值
//     - 照手機的寬度設計 (432 × 2.5 = 1080px): 大家是在手機上點開圖看的, 字的大小跟排軸頁的手機版差不多
//   畫法: canvas 自己畫 (同 compare-image / 排刀表), 共用 components/gym/export-image.ts (字型 / 斷行 / 抓圖 / 畫布 / 頭像);
//     圖的路徑一律走既有的函式 (拍組 = cardImageUrl 整組的官方卡面 / 館主 = faceUrl / typeIconUrl / 一般裝備 = typeGearIcon / statusIconOf / 潛能的餅乾 / GEAR_ICON),
//     隊伍的練度疊在卡面上 = 排軸頁的 PairCard (卡牆的 SyncPairCard) 的座標與官方圖, 不另訂一套 (drawPairCard)
//     版面的程式只有一份: 先在 1×1 的畫布上跑一次量出總高度, 再開真的畫布跑第二次; 卡片 / 標題的底色最後用 destination-over 墊到下面
//   這個檔沒有 React, 只在按下去的時候 dynamic import (axis-card-button.tsx)
import { cardImageUrl } from "@/components/sync-pair-card";
import { memberLabel, type MemberCardData } from "@/components/gym/member-card";
import { FONT, INK, TYPE_HEX, drawAvatar, ellipsis, loadImages, makeCanvas, roundRect, tint, wrap } from "@/components/gym/export-image";
import { TYPE_LABELS, typeIconUrl } from "@/data/sync-pairs";
import { chanceName, chanceShown, legacyForced } from "@/lib/axis/chances";
import type { AxisDoc } from "@/lib/axis/doc";
import type { Chance, Cmd, EffectWindow, EnginePair, EngineResult, EngineStageInfo, GearPiece, PairState, PotentialGroup, Row, RowFx, Span } from "@/lib/axis/engine-types";
import { effectiveGearSet, SET_SLOTS } from "@/lib/axis/gear-set";
import { paraHint, procsOf, usesEffect } from "@/lib/axis/row-hints";
import { colId, columnsOf, covers, effectiveSpans, isPinned, type SpanCol } from "@/lib/axis/spans";
import type { AxisVisibility } from "@/lib/axis/rows";
import { GEAR_ICON, GEAR_STAT_ZH, loadSkillGear, typeGearIcon, type SkillGearData } from "@/lib/axis/skill-gear";
import { battleIconSrc, effectIconFile, iconFileOf, statusIconOf, type StatusIcon } from "@/lib/axis/status-icons";
import { aimable, SCREEN_ORDER } from "@/lib/axis/target";
import type { ClientPairRecord } from "@/lib/pairs/types";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { faceUrl } from "../face";
import { potentialIndex } from "../team/potential-select";
import { effPotential, effState, gridOf, typeOfId } from "../team/team-state";
import { zeroRules } from "./axis-list";
import { HEX_POINTS, pairShortName } from "./battle-pad";
import { clockS, rowRange, scaleRange, wanRange } from "./format";
import { liveStateAt, type StatusItem } from "./live-state";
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

/** 邏輯寬度 = 手機的寬; 匯出 ×2.5 = 1080px */
const W = 432;
export const CARD_SCALE = 2.5;
const M = 10; // 卡片外面
const P = 16; // 卡片裡面的左右
const X0 = M + P;
const CW = W - 2 * X0;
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
  /** 練度還是引擎預設 (這一對沒設過 state = 最高練度) —— 排軸頁 PairCard 的 dashed: 卡的外圈一圈虛線 */
  dflt: boolean;
  grid: number;
  exRole: string | null;
  pot: { name: string; icon: string } | null;
  /** 打了總分的幾成 (0..1) 與打了多少 (區間) —— 排軸頁的 TeamShare */
  share: number;
  range: [number, number];
};
type MeItem = { kind: "me"; i: number; cmd: Cmd; r: Row | null; meta: Chip[] };
/** 敵方的一動 (排軸頁的 FoeLine): pos = 第幾隻 (只有一隻 = ""); skip = 麻痺 / 畏縮沒動的那個狀態名 (畫成 狀態圖 + 沒動);
 *  edited = 使用者改過的那一動 (引擎照做了 = 已改, 那一刻不可能 = 沒生效); cancel = 舊引擎的「沒動」那一列 (name = 原因, 淡色, 不併進一條);
 *  chances = 那一格的機率開關 (新引擎; 單獨一列才畫, 收成一條的只剩琥珀點); chanceSet = 裡面有改過的 */
type FoeItem = {
  kind: "foe"; t: number; pos: string; name: string; sync: boolean; skip: string | null; edited: "已改" | "沒生效" | null; cancel: boolean;
  chances: Toggle[]; chanceSet: boolean;
};
/** 我方兩招之間連續的敵方行動 = 一條「對手 N 動」(排軸頁的 FoeGroup) */
type FoeGroupItem = { kind: "foes"; t: number; items: FoeItem[] };
type Item = MeItem | FoeItem | FoeGroupItem;
type GearLine = { icon: string; kind: "type" | "skill" | "none"; head: string; side: string; lines: { text: string; faint: boolean }[] };
type FoeOpen = { pos: string; name: string; pct: number | null; fainted: boolean; items: StatusItem[] };

type Model = {
  input: AxisCardInput;
  pairs: PairView[];
  items: Item[];
  maxDmg: number;
  limit: number;
  gear: GearLine[];
  opening: { foes: FoeOpen[]; field: StatusItem[]; cheer: boolean } | null;
  /** 第一招之前的機率開關 (新引擎的 openChances; 出招最上面「開場」那一列) */
  open: Toggle[];
  rules: string[];
  urls: string[];
};

function buildModel(input: AxisCardInput, gearData: SkillGearData | null): Model {
  const { doc, pairs, result, info, general, catalogById, hero } = input;
  const ok = pairs.length === doc.team.length && pairs.every((p, k) => p.id === doc.team[k]!.id);
  const eng = (k: number) => (ok ? pairs[k] : undefined);
  const score = result?.score ?? 0;
  const pv: PairView[] = doc.team.map((p, k) => {
    const rec = catalogById.get(p.id);
    const e = eng(k);
    const st = effState(p, e);
    const pot = effPotential(p, e);
    // 名字 / 餅乾跟隊伍那一條同一份 (這一對的專屬餅乾優先; team-builder 的 PairSpecs)
    const hit = pot != null ? potentialIndex(info?.potentials ?? [], e?.special, general).get(pot) : undefined;
    return {
      rec,
      short: pairShortName(rec, e?.name, k),
      mon: rec?.pokemonNameZh ?? e?.name.split(/\s*&\s*/)[1] ?? "",
      card: rec ? cardImageUrl(rec, st?.currentRarity) : null,
      st,
      dflt: !p.state,
      grid: st ? gridOf(st) : 0,
      // SyncPairCard 的 6c: 解鎖了 (exRoleEnabled) 而且這一組真的有 EX 體系才畫
      exRole: st?.exRoleEnabled && rec?.hasExRole && rec.exRole ? rec.exRole : null,
      pot: hit ? { name: hit.o.name, icon: hit.icon } : null,
      // 排軸頁的 TeamShare 同一套: 幾成 = 佔總分, 打了多少 = 那幾招的區間等比例放 (被動的追加傷害也跟著帶區間)
      share: score > 0 ? (result?.perActor[k] ?? 0) / score : 0,
      range: scaleRange(result?.perActor[k] ?? 0, (result?.rows ?? []).filter((r) => r.actor === k)),
    };
  });

  // 出招: 我方照 script 的順序, 敵方插在「時間比它早的那一招」前面 (axis-list.tsx 同一套)
  const rowsByI = new Map((result?.rows ?? []).map((r) => [r.i, r]));
  // 幾隻 / 叫什麼: axis-editor.tsx 的 foes 同一個順序 (道館戰的資料 → 引擎結果 → 關卡資訊 → 標題那張卡)
  const gymFoes = info?.gym?.foes ?? [];
  const nFoes = gymFoes.length || result?.gym?.hpMax.length || info?.nFoes || hero.foes?.length || 1;
  const foeName = (i: number) =>
    (gymFoes[i] ? gymFoes[i].pokemon || gymFoes[i].trainer : "") || hero.foes?.[i] || (nFoes === 1 ? hero.boss.replace(/^VS\s*/, "") : "") || `第 ${i + 1} 隻`;
  const foes: FoeItem[] = [];
  const pos = (i: number) => (nFoes > 1 ? FOE_POS[i] ?? String(i) : "");
  // 機率開關的對象 (同一種事件打好幾個才標, 也是圖; 排軸頁的 tagOf): 我方的招 = 敵人的位置三個點 (只有一隻不標), 敵方的招 = 我方那一對的小卡面
  const foeTag = (t: number | undefined): Tag | null => (nFoes > 1 && t != null ? { foe: t } : null);
  const allyTag = (t: number | undefined): Tag | null => (t != null && pv[t] ? { card: pv[t].card } : null);
  if (result?.enemyRows?.length) {
    const edits = doc.enemyEdit ?? [];
    for (const e of result.enemyRows) {
      // 改過的那一動 (排軸頁 FoeLine 的「已改 / 沒生效」; 引擎沒給 avail 的那一動本來就改不了, 不算)
      const mine = !!e.avail && edits.some((x) => x.foe === e.foe && x.n === e.n);
      foes.push({
        kind: "foe", t: e.t, pos: pos(e.foe), name: e.name, sync: !!e.sync, skip: e.skipped ?? null, edited: mine ? (e.edited ? "已改" : "沒生效") : null, cancel: false,
        chances: chanceChips(e.chances ?? [], allyTag, FOE_TOG_ICON),
        chanceSet: !!e.chances?.some((c) => c.set),
      });
    }
  } else {
    const none = { edited: null, chances: [], chanceSet: false };
    for (const f of result?.foes ?? []) foes.push({ kind: "foe", t: f.t, pos: pos(f.foe), name: f.move, sync: f.sync, skip: null, cancel: false, ...none });
    for (const c of result?.cancels ?? []) foes.push({ kind: "foe", t: c.t, pos: nFoes > 1 ? c.pos : "", name: c.why, sync: false, skip: null, cancel: true, ...none });
  }
  foes.sort((a, b) => a.t - b.t);
  const flat: (MeItem | FoeItem)[] = [];
  let f = 0;
  let last = -Infinity;
  const ec = effCtxOf(doc, result);
  const zeroWhy = zeroRules(info?.gym?.rules);
  const mc: MetaCtx = { nFoes, foeTag, faceOf: (k) => (pv[k] ? { src: pv[k].card } : null) };
  doc.script.forEach((cmd, i) => {
    const r = rowsByI.get(i) ?? null;
    const t = r?.t ?? null;
    if (t != null) last = Math.max(last, t);
    while (f < foes.length && foes[f]!.t < (t ?? last)) flat.push(foes[f++]!);
    flat.push({ kind: "me", i, cmd, r, meta: metaOf(cmd, r, i, input, ec, zeroWhy, mc) });
  });
  while (f < foes.length) flat.push(foes[f++]!);
  // 我方兩招之間連續的敵方行動收成一條「對手 N 動」(排軸頁的 FoeGroup, 2026-12-12 使用者:「為什麼敵人那麼多動」);
  //   只有一動的照舊一列; 舊引擎的「沒動」那一列不併 (排軸頁同一條)
  const items: Item[] = [];
  let run: FoeItem[] = [];
  const flush = () => {
    if (run.length > 1) items.push({ kind: "foes", t: run[0]!.t, items: run });
    else items.push(...run);
    run = [];
  };
  for (const it of flat) {
    if (it.kind === "foe" && !it.cancel) run.push(it);
    else {
      flush();
      items.push(it);
    }
  }
  flush();

  // 裝備 (整隊一套三件)
  const weak = info?.weak ?? hero.weakId ?? null;
  const set = effectiveGearSet(doc.gearSet, weak);
  const gear: GearLine[] = set ? SET_SLOTS.map((s) => gearLine(s, set[s], gearData)) : [];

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
            const hp = live?.foeHp?.[fi] ?? null;
            const c = carry[fi];
            const pct = hp ? hp.pct : c?.hpPct != null ? c.hpPct / 100 : null;
            const fainted = hp ? hp.fainted : c?.hpPct != null && c.hpPct <= 0;
            return { pos: nFoes === 3 ? FOE_POS[fi]! : "", name: foeName(fi), pct, fainted, items: fainted ? [] : live?.foes[fi] ?? [] };
          })
        : [],
    };
  }

  const urls = new Set<string>();
  const add = (u: string | null | undefined) => u && urls.add(u);
  if (hero.art) add(faceUrl({ trainerId: hero.art }));
  const ty = typeOfId(hero.weakId);
  if (ty) add(typeIconUrl(ty));
  for (const p of pv) {
    add(p.card);
    add(p.pot?.icon);
    if (p.grid > 0) add(gridUrl(p.grid));
    if (p.exRole) add(`/reference/ui/${p.exRole}.webp`);
    const c = countOf(p);
    if (c) add(c.icon);
    if (c && p.rec?.pairKind && p.rec.pairKind !== "none") add(`/reference/ui/${p.rec.pairKind}.webp`);
  }
  for (const g of gear) add(g.icon);
  // 開場的機率開關 (新引擎; 沒有 = 空的)
  const open = chanceChips(result?.openChances ?? [], () => null);
  const chipIcons = (cs: Chip[]) => cs.flatMap((c) => (Array.isArray(c) ? c.map((s) => s.icon) : c.marks.map((m) => m.icon)));
  for (const it of items) {
    const icons =
      it.kind === "me"
        ? chipIcons(it.meta)
        : it.kind === "foes"
          ? it.items.map((x) => (x.skip ? namedIcon(x.skip) : null))
          : [it.skip ? namedIcon(it.skip) : null, ...chipIcons(it.chances)];
    for (const ic of icons) if (ic?.kind === "img") add(ic.src);
  }
  for (const ic of chipIcons(open)) if (ic?.kind === "img") add(ic.src);
  if (opening) for (const x of [...opening.field, ...opening.foes.flatMap((o) => o.items)]) if (x.icon.kind === "img") add(x.icon.src);
  if (input.author?.avatarUrl) add(input.author.avatarUrl);

  return {
    input,
    pairs: pv,
    items,
    maxDmg: Math.max(0, ...(result?.rows ?? []).map((r) => r.dmg || 0)),
    limit: result?.limit ?? 180000,
    gear,
    opening,
    open,
    rules: info?.gym?.rules ?? [],
    urls: [...urls],
  };
}

const gridUrl = (g: number) => `/reference/ui/grid_${60 + g * 2}.webp`;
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

/** 一件裝備的一列: 一般 = 屬性 ★3; 技能 = 主題 / 白值 / 詞條 (同一個詞條兩次寫 ×2; 減傷的淡掉 —— 引擎不算)
 *  一般裝備的圖 = 遊戲裡那個屬性的那一件 (typeGearIcon; 2026-12-12 使用者:「屬性裝備有對應的圖示 不要混用」) —— 不是技能裝備的圖 + 角落屬性圖示 */
function gearLine(slot: (typeof SET_SLOTS)[number], piece: GearPiece | null, data: SkillGearData | null): GearLine {
  if (!piece) return { icon: GEAR_ICON[slot], kind: "none", head: "沒穿", side: "", lines: [] };
  if (piece.kind === "type") {
    const t = typeOfId(piece.type);
    return { icon: t ? typeGearIcon(t, slot) : GEAR_ICON[slot], kind: "type", head: t ? TYPE_LABELS[t] : "", side: `★${piece.rarity ?? 3}`, lines: [] };
  }
  const tags = (piece.tags ?? []).map((id) => data?.tags.find((t) => t.id === id)?.name).filter(Boolean) as string[];
  const stats = Object.entries(piece.stats ?? {})
    .filter(([, v]) => Number(v) > 0)
    .map(([k, v]) => `${GEAR_STAT_ZH[k] ?? k}${v}`);
  const counts = new Map<number, number>();
  for (const id of piece.skills ?? []) counts.set(id, (counts.get(id) ?? 0) + 1);
  const lines = [...counts].map(([id, n]) => {
    const sk = data?.skills.find((s) => s.id === id);
    return { text: `${sk?.name ?? `詞條 ${id}`}${n > 1 ? ` ×${n}` : ""}`, faint: sk?.on === "guard" };
  });
  return { icon: GEAR_ICON[slot], kind: "skill", head: tags.join("・") || "技能裝備", side: stats.join(" "), lines };
}

// 一招旁邊那一行 —— axis-list.tsx 的 MoveLine 逐項同一套 (lamb 改那一段會通知 mango):
//   moveTexts = 打誰 (單體招式 = 三個點) / 給誰 (箭頭 + 那一對的卡面) —— 這兩個排最前面 (排軸頁 7e7ceec; 「打中」「給山葵」這種字不寫) /
//     失敗 / 打不出傷害的原因 (🚫 + 那一輪的規則) / 延後 / 場地 (圖 + 一個動詞) / 指令 (等對面出招 · 照影片晚按);
//   後面接一排開關 = 不確定的東西 + 跟引擎不一樣的效果 (收著那一列的 effectToggles)。
//   不確定的東西: 新引擎 (rows[i].chances, chance: "majority") = 一個機率事件一顆 (chanceToggles; 預設 = 機率大的那一邊, 舊的強制旗標 = 琥珀點的 legacyToggles);
//     舊引擎 = randomToggles (要害 / 機率效果 / 麻痺)
//   開關 = 圖 + 機率, **沒有任何字的退路** (排軸頁 665bcf3 的 toggleItem: 遊戲的圖 → effectIconFile 的關鍵字分類 → 補的 effect_*):
//   亮 = 有 (這次算發生), 灰 = 沒有, 斜線 = 指定沒有 (不要害), 右上角琥珀點 = 自己改過的
//   —— 「要害 N% / 發生 / 沒動 / 手動 / 晚一點才開始」這些字一律不寫, 這一行也沒有骰子 (2026-12-12 使用者:「通通拿掉 你加一個icon … 旁邊寫個機率」)
/** glyph = 自己畫的小圖 (ban = lucide 的 Ban, 打不出傷害那一段; arrow = lucide 的 ArrowRight, 給誰)
 *  aim = 單體招式打誰 (排軸頁的 TargetDots: order = 畫面由左到右是哪一隻, 實心的是 foe); face = 那一對的小卡面 (給誰) */
type Seg = {
  icon?: StatusIcon; glyph?: "ban" | "arrow"; aim?: { foe: number; order: readonly number[] }; face?: { src: string | null };
  dim?: boolean; text?: string; color?: string; weight?: number;
};
/** 同一種事件打好幾個對象時, 圖前面標是哪一個 —— 也是圖 (排軸頁的 Tag): 對手 = 三個點 (左 中 右, 實心的是牠), 我方 = 那一對的小卡面 */
type Tag = { foe: number } | { card: string | null };
type Mark = { icon: StatusIcon; p: number | null; tag?: Tag | null };
/** size = 圖的大小 (預設 TOG_ICON; 敵方那一列小一號, 排軸頁的 size 15) */
type Toggle = { marks: Mark[]; on: boolean; struck?: boolean; changed?: boolean; size?: number };
type Chip = Seg[] | Toggle;
/** 效果吃不吃得到要的東西 (AxisList 算的同一套; known = [] —— 打開頁面那一刻看到的欄) */
type EffCtx = { cols: SpanCol[]; eff: Span[]; engine: Span[]; user: Span[]; windowsOf: Map<string, EffectWindow[]> };
function effCtxOf(doc: AxisDoc, result: EngineResult | null): EffCtx {
  const engine = result?.spans ?? [];
  const windowsOf = new Map<string, EffectWindow[]>();
  for (const w of result?.windows ?? []) {
    const id = colId(w.key, w.value, w.ex);
    windowsOf.set(id, [...(windowsOf.get(id) ?? []), w]);
  }
  return { cols: columnsOf(engine, doc.spans), eff: effectiveSpans(doc.spans, engine), engine, user: doc.spans, windowsOf };
}
const FX_VERB: Record<RowFx["op"], string> = { open: "開", refresh: "重新計時", keep: "沒重算", exExtend: "延長", extend: "延長", replace: "換成", fail: "沒開成" };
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
const markOf = (name: string, p: number | null, tag: Tag | null = null): Mark => ({ icon: toggleIcon(name), p, tag });
const pct = (p: number) => `${Math.round(p * 100)}%`;
/** 敵方那一列的開關小一號 (排軸頁 FoeLine 的 size 15) */
const FOE_TOG_ICON = 15;

/** 機率事件 (新引擎) → 一顆一顆的開關 —— axis-list 的 chanceToggles 同一套 (lib/axis/chances.ts):
 *  只畫真的會擲骰的或改過的 (chanceShown); 圖 = chanceName (要害 / 命中 / 麻痺 / 混亂 / 效果名); 亮 = 這次算發生, 灰 = 沒發生, 改過的琥珀點;
 *  同一種事件打好幾個對象 (全體招式) 才在圖前面寫是哪一隻 / 哪一對; 多選一 = 選中的那一個 (亮) + 它的機率 */
function chanceChips(list: Chance[], tagOf: (t: number | undefined) => Tag | null, size?: number): Toggle[] {
  const shown = list.filter(chanceShown);
  const key = (c: Chance) => `${c.what}|${chanceName(c)}`;
  const count = new Map<string, number>();
  for (const c of shown) count.set(key(c), (count.get(key(c)) ?? 0) + 1);
  return shown.map((c) => {
    const name = chanceName(c);
    const tag = (count.get(key(c)) ?? 0) > 1 ? tagOf(c.target) : null;
    return c.what === "pick"
      ? { marks: [markOf(name, c.probs[c.pick] ?? null, tag)], on: true, changed: c.set, size }
      : { marks: [markOf(name, c.p, tag)], on: c.on, changed: c.set, size };
  });
}
/** 差一點: 效果在這一招之後 3 秒內才開始, 或之前 3 秒內才結束 (被別的蓋掉的不算) —— axis-list 的 nearMiss 同一條 */
const NEAR_MS = 3000;
const nearMiss = (ws: EffectWindow[] | undefined, hit: number) =>
  (ws ?? []).some((w) => (hit < w.from && w.from - hit <= NEAR_MS) || (hit > w.to && hit - w.to <= NEAR_MS && w.end !== "replaced"));

/** 出招那一行要的: 幾隻對手 / 機率開關的對象 / 每一對的卡面 (給誰) */
type MetaCtx = { nFoes: number; foeTag: (t: number | undefined) => Tag | null; faceOf: (k: number) => { src: string | null } | null };
function metaOf(cmd: Cmd, r: Row | null, i: number, input: AxisCardInput, ec: EffCtx, zeroWhy: string | null, mc: MetaCtx): Chip[] {
  const out: Chip[] = [];
  const pair = input.pairs[cmd.actor];
  const move = cmd.sync ? null : pair?.moves.find((m) => m.moveId === cmd.moveId);
  // 打誰 / 給誰排最前面 (排軸頁 7e7ceec: 接在場地的「換成 X」後面會讀成換給誰; 0 傷害的原因會被截斷, 放前面才一定看得到)
  //   打誰 = 單體招式 (target.ts 的 aimable) 一律三個點, 照畫面左 中 右, 實心 = cmd.target ?? 0; 只有一隻不畫
  if (mc.nFoes > 1 && aimable(cmd, pair))
    out.push([{ aim: { foe: cmd.target ?? 0, order: mc.nFoes === 3 ? SCREEN_ORDER : Array.from({ length: mc.nFoes }, (_, f) => f) } }]);
  //   給誰 = 箭頭 + 那一對的卡面 (星數照那一對的練度)
  const ally = cmd.allyTarget != null ? mc.faceOf(cmd.allyTarget) : null;
  if (ally) out.push([{ glyph: "arrow", color: C.sub }, { face: ally }]);
  // 「麻痺不能動」的那一招引擎記成沒打中 —— 不寫, 後面那顆亮著的麻痺圖已經講了原因
  const bad = r?.skip ?? (r?.miss && !cmd.paraSkip ? "沒打中" : r?.late ? "超時" : null);
  if (bad) out.push([{ text: bad, color: C.bad, weight: 500 }]);
  // 有威力、打中了、還是 0 → 寫擋掉它的那一輪規則 (axis-list 的 zeroRules; 不是道館戰 / 找不到那一條 = 「打不出傷害」)
  if (r && !bad && !cmd.paraSkip && !cmd.sync && (move?.power ?? 0) > 0 && !(r.dmg > 0))
    out.push([{ glyph: "ban", color: C.bad }, { text: zeroWhy ?? "打不出傷害", color: C.bad, weight: 500 }]);
  if (r?.defer) out.push([{ text: r.defer, color: C.warn }]);
  // 場地 / 領域 / 鬥陣 / 天氣: 圖 + 動詞 (只有「換成」是動詞在前); 沒開成 = 圖變灰 + 紅字
  for (const f of r?.fx ?? []) {
    const verb = FX_VERB[f.op] ?? f.op;
    const color = f.op === "fail" ? C.bad : f.op === "refresh" || f.op === "keep" ? C.sub : C.text;
    const weight = f.op === "fail" || f.op === "refresh" || f.op === "keep" ? 400 : 500;
    const ic = namedIcon(f.name);
    const icon: Seg = ic ? { icon: ic, dim: f.op === "fail" } : { text: f.name, color, weight };
    const word: Seg = { text: verb, color, weight };
    out.push(f.op === "replace" ? [word, icon] : [icon, word]);
  }
  if (cmd.waitFoe) out.push([{ text: "等對面出招" }]);
  if (cmd.waitUntil != null) out.push([{ text: "照影片晚按" }]);
  const procs = procsOf(r, cmd.sync ? pair?.sync.desc : move?.desc);
  const once = <T extends { name: string }>(xs: T[]) => {
    const seen = new Set<string>();
    return xs.filter((x) => (seen.has(x.name) ? false : (seen.add(x.name), true)));
  };
  if (r?.chances) {
    // 新引擎 (chance: "majority"): 舊的強制旗標 (影片軸 / 之前存的軸) = 一顆琥珀點的開關 (legacyToggles) —— 那些事件不會出現在 chances;
    //   其他每一個機率事件一顆 (chanceToggles), 預設 = 機率大的那一邊 (2026-12-12 使用者:「超過50%就預設中 低於50%就預設不中」)
    const forced = legacyForced(cmd);
    if (forced.crit) out.push({ marks: [markOf("要害", null)], on: cmd.crit === true, struck: cmd.crit === false, changed: true });
    if (forced.procs) {
      const marks = once(procs).map((x) => markOf(x.name, null));
      out.push({ marks: marks.length ? marks : [markOf("機率效果", null)], on: true, changed: true });
    }
    if (forced.para) out.push({ marks: [markOf("麻痺", null)], on: true, changed: true });
    out.push(...chanceChips(r.chances, mc.foeTag));
  } else {
    // 舊引擎 (randomToggles): 只給這一招真的可能的 —— 要害 (有威力的招) / 機率效果 / 麻痺 (訓練家招式不會)
    const odds = r && r.dmg > 0 && r.crit != null && r.crit > 0 && r.crit < 1 ? r.crit : null;
    if (!cmd.sync && (move?.power ?? 0) > 0 && (odds != null || cmd.crit != null))
      out.push({ marks: [markOf("要害", odds)], on: cmd.crit === true, struck: cmd.crit === false });
    const procsOn = !!(cmd.passiveProcs || cmd.procs);
    if (procs.length || procsOn) {
      const marks = once(procs).map((x) => markOf(x.name, x.p));
      out.push({ marks: marks.length ? marks : [markOf("機率效果", null)], on: procsOn });
    }
    const para = cmd.sync ? null : paraHint(r);
    if ((para && !move?.trainer) || cmd.paraSkip) out.push({ marks: [markOf("麻痺", para && para.p < 1 ? para.p : null)], on: !!cmd.paraSkip });
  }
  // 跟引擎不一樣的效果 (收著那一列的 effectToggles): 改成有吃到 = 亮 + 琥珀點 / 改成沒吃到 = 灰 + 琥珀點 / 差一點 (前後 3 秒) = 灰
  const hit = r?.hitAt ?? r?.t ?? null;
  const onEffects = new Set(ec.cols.filter((c) => covers(ec.eff, c, i)).map((c) => c.effect));
  for (const c of ec.cols) {
    if (!usesEffect(r?.uses, c.effect)) continue;
    const on = covers(ec.eff, c, i);
    // 「本來會不會吃到」: 動過的效果 (整條釘下來了) 看引擎算的時間區間, 沒動過的照引擎的 spans
    const engOn = isPinned(ec.user, c.effect) ? hit != null && (ec.windowsOf.get(c.id) ?? []).some((w) => w.from <= hit && hit <= w.to) : covers(ec.engine, c, i);
    if (on !== engOn) out.push({ marks: [markOf(c.label, null)], on, changed: true });
    else if (!on && hit != null && !onEffects.has(c.effect) && nearMiss(ec.windowsOf.get(c.id), hit)) out.push({ marks: [markOf(c.label, null)], on: false });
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
/** 圖照原本的比例, 高度固定; 回傳畫了多寬 (沒抓到 = 0) */
function drawImgH(ctx: CanvasRenderingContext2D, img: Img, src: string, x: number, cy: number, h: number) {
  const im = img.get(src);
  if (!im) return 0;
  const w = (im.naturalWidth / Math.max(1, im.naturalHeight)) * h;
  ctx.drawImage(im, x, cy - h / 2, w, h);
  return w;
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
function imgW(img: Img, src: string, h: number) {
  const im = img.get(src);
  return im ? (im.naturalWidth / Math.max(1, im.naturalHeight)) * h : 0;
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
function wrapF(ctx: CanvasRenderingContext2D, s: string, w: number, f: string) {
  ctx.font = f;
  return wrap(ctx, s, w);
}
function hairline(ctx: CanvasRenderingContext2D, y: number) {
  ctx.fillStyle = C.line;
  ctx.fillRect(M, Math.round(y) - 0.5, W - 2 * M, 1);
}
function label(ctx: CanvasRenderingContext2D, s: string, y: number) {
  text(ctx, s, X0, y, font(11, 700), C.sub);
}

/** 拍招的金色六角 (axis-list.tsx 的 SyncMark, 同一個 HEX_POINTS) */
const HEX = HEX_POINTS.split(" ").map((p) => p.split(",").map(Number) as [number, number]);
function drawHex(ctx: CanvasRenderingContext2D, x: number, cy: number, s: number) {
  const h = s * 0.9;
  ctx.beginPath();
  HEX.forEach(([px, py], i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, x + (px / 100) * s, cy - h / 2 + (py / 90) * h));
  ctx.closePath();
  ctx.fillStyle = C.sync;
  ctx.fill();
  ctx.lineWidth = s * 0.07;
  ctx.lineJoin = "round";
  ctx.strokeStyle = C.syncInk;
  ctx.stroke();
}
/** 🚫 (= 排軸頁的 lucide Ban: 一個圈 + 一條斜線, 24 的格子畫成 s) —— 打不出傷害的那一招 */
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
function drawBan(ctx: CanvasRenderingContext2D, x: number, cy: number, s: number, color: string) {
  const k = s / 24;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2 * k;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(x + 12 * k, cy, 10 * k, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 4.9 * k, cy - 7.1 * k);
  ctx.lineTo(x + 19.1 * k, cy + 7.1 * k);
  ctx.stroke();
  ctx.restore();
}
/** 一對拍組 + 練度疊在卡面上 = 排軸頁的 PairCard (= 卡牆的 SyncPairCard), 座標是它的 viewBox 128 照比例縮 —— 不另訂一套
 *  (2026-12-12 使用者:「寶數 超覺數 這種數字一定要用官方的圖」「星6 LV200 蛋糕也都是 放在拍組的圖片上」):
 *  星數 = 那一張官方卡面 / 右上 Lv 描邊字 (第 5 段) / 左緣 EX 體系 (6c) / 下緣中央的類別徽章 (6d: 官方烤在左下角那顆被計數蓋掉, 有計數才重畫) /
 *  左下寶數六角或超覺醒旋風 + 數字 (第 7 段); 練度還是引擎預設 = 卡外一圈虛線 (dashed: rounded-[20%] outline-1 outline-offset-1 outline-dashed foreground/35) */
function drawPairCard(ctx: CanvasRenderingContext2D, img: Img, p: PairView, x: number, y: number, s: number) {
  if (!p.rec) {
    roundRect(ctx, x, y, s, s, s * 0.18);
    ctx.fillStyle = C.fill2;
    ctx.fill();
    return;
  }
  if (p.dflt) {
    ctx.save();
    roundRect(ctx, x - 1.5, y - 1.5, s + 3, s + 3, s * 0.2 + 1.5);
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgb(31 41 55 / 0.35)";
    ctx.stroke();
    ctx.restore();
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

/** 一顆狀態圖 (照遊戲, live-state.tsx 的 StatusBadge): 圖 + 右下角 (「>」那一類在右上方) 的數字 + EX 版的「EX」 */
function drawStatus(ctx: CanvasRenderingContext2D, img: Img, it: { icon: StatusIcon; n?: number; cap?: number; numTop?: boolean }, x: number, y: number, s: number) {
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
  if (it.n != null && it.n !== 0) {
    const v = Math.abs(it.n);
    const maxed = it.cap != null && v >= it.cap;
    const top = !!it.numTop;
    const fs = Math.max(8, s * (top ? 0.47 : 0.52));
    ctx.font = font(fs, 900);
    ctx.textAlign = "right";
    const nx = x + s + s * (top ? 0.06 : 0.16);
    const ny = top ? y - s * 0.26 + fs / 2 : y + s + s * 0.12 - fs / 2;
    ctx.lineWidth = Math.max(2.5, s * (top ? 0.15 : 0.17));
    ctx.strokeStyle = top ? "#2f3b57" : it.n < 0 ? "#2f55a4" : "#bb5d1b";
    ctx.strokeText(String(v), nx, ny);
    ctx.fillStyle = maxed ? (it.n < 0 ? "#a5f0ff" : "#ffd53d") : "#fff";
    ctx.fillText(String(v), nx, ny);
  }
}

/** 一招旁邊那一行的小段落 (場地 / 指令 / 開關), 放不下就換行; 回傳用了幾行 (draw = false 只量) —— 尺寸照排軸頁收著那一列 */
const SEG_ICON = 15; // 場地那一顆 (FxMark)
const TOG_ICON = 17; // 開關的圖 (IconToggle)
const SEG_FONT = 11;
const TOG_FONT = 10.5;
const SEG_LINE = 20;
const SEG_GAP = 10; // 段落之間 (gap-x-2.5)
const BAN = 12; // 🚫 (size-3), 跟後面的字只隔 2 (gap-0.5)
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
  s.glyph === "ban" ? BAN
  : s.glyph === "arrow" ? ARROW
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
    if (m.p != null) w += 3 + width(ctx, pct(m.p), font(TOG_FONT, 500));
  });
  return w;
}
function flow(ctx: CanvasRenderingContext2D, img: Img, chips: Chip[], x: number, y: number, w: number, draw: boolean): number {
  if (!chips.length) return 0;
  let cx = x;
  let line = 0;
  for (const chip of chips) {
    const cw = Math.min(w, chipWidth(ctx, chip));
    if (cx > x && cx + cw > x + w) {
      cx = x;
      line++;
    }
    if (draw) {
      const cy = y + line * SEG_LINE + SEG_LINE / 2;
      if (Array.isArray(chip)) drawSegs(ctx, img, chip, cx, cy, x + w);
      else drawToggle(ctx, img, chip, cx, cy);
    }
    cx += cw + SEG_GAP;
  }
  return line + 1;
}
function drawSegs(ctx: CanvasRenderingContext2D, img: Img, segs: Seg[], x: number, cy: number, right: number) {
  let sx = x;
  segs.forEach((s, k) => {
    if (k) sx += segGap(segs[k - 1]!);
    if (s.glyph === "ban") {
      drawBan(ctx, sx, cy, BAN, s.color ?? C.bad);
      sx += BAN;
    } else if (s.glyph === "arrow") {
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
/** 一顆開關 (axis-list 的 IconToggle): (打誰) 圖 (灰 = 40% + 去色; 一定是圖, 沒有字的退路) + 機率 (不跟著變灰); 斜線在圖上; 琥珀點在右上角外面一點 */
function drawToggle(ctx: CanvasRenderingContext2D, img: Img, t: Toggle, x: number, cy: number) {
  const tf = font(TOG_FONT, 500);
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
    drawStatus(ctx, img, { icon: m.icon }, sx, cy - S / 2, S);
    if (t.struck) {
      ctx.translate(sx + gw / 2, cy);
      ctx.rotate(-Math.PI / 4);
      roundRect(ctx, -gw * 0.65, -0.75, gw * 1.3, 1.5, 0.75);
      ctx.fillStyle = C.strike;
      ctx.fill();
    }
    ctx.restore();
    sx += gw;
    if (m.p != null) {
      sx += 3;
      const s = pct(m.p);
      text(ctx, s, sx, cy + 0.5, tf, t.on ? C.text : C.sub);
      sx += width(ctx, s, tf);
    }
  });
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
  // 頭目立繪 + 弱點屬性 (stage-hero 同一個長相)
  const artSrc = hero.art ? faceUrl({ trainerId: hero.art }) : null;
  ctx.save();
  roundRect(ctx, X0, top, ART, ART, 16);
  ctx.fillStyle = "rgb(255 255 255 / 0.55)";
  ctx.fill();
  ctx.clip();
  drawImg(ctx, img, artSrc, X0, top, ART, ART);
  ctx.restore();
  const ty = typeOfId(hero.weakId);
  if (ty) {
    const s = hero.art ? 24 : 34;
    const tx = hero.art ? X0 + ART - s + 5 : X0 + (ART - s) / 2;
    const tyy = hero.art ? top + ART - s + 5 : top + (ART - s) / 2;
    ctx.beginPath();
    ctx.arc(tx + s / 2, tyy + s / 2, s / 2 + 2, 0, Math.PI * 2);
    ctx.fillStyle = C.card;
    ctx.fill();
    drawImg(ctx, img, typeIconUrl(ty), tx, tyy, s, s);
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
      const verdict = g.cleared ? "打倒" : "沒打倒";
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
    }
  }

  // 中間: 哪一回 / 第幾關 / 輪次 / 張數 (輪次 / 張數加粗, stage-hero 同一條規則) · VS 誰 · 自己取的名字
  const tx = X0 + ART + 12;
  const tw = right - scoreW - 12 - tx;
  const parts = hero.sub.split(" · ");
  let px = tx;
  const subY = top + 8;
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
  text(ctx, fit(ctx, hero.boss, tw, font(20, 700)), tx, top + 31, font(20, 700), C.text);
  if (title) text(ctx, fit(ctx, title, tw, font(12, 500)), tx, top + 52, font(12, 500), C.sub);

  let y = top + ART + 14;
  // 道館戰這一輪的規則 (詞條): 一條一顆, 放不下換行
  if (m.rules.length) {
    const f = font(11, 500);
    let cx = X0;
    let line = 0;
    for (const r of m.rules) {
      const w = Math.min(CW, width(ctx, r, f) + 14);
      if (cx > X0 && cx + w > X0 + CW) {
        cx = X0;
        line++;
      }
      const cy = y + line * 26 + 11;
      roundRect(ctx, cx, cy - 11, w, 22, 7);
      ctx.fillStyle = "rgb(255 255 255 / 0.62)";
      ctx.fill();
      text(ctx, fit(ctx, r, w - 14, f), cx + 7, cy + 0.5, f, C.text);
      cx += w + 6;
    }
    y += (line + 1) * 26 + 6;
  }
  if (result?.gridIssues?.length) {
    text(ctx, "⚠ 石盤不合目前練度，分數偏高", X0, y + 8, font(11, 600), C.warn);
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
  let x = X0 + width(ctx, "開場", font(11, 700)) + 12;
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
    if (x > x0 && x + S > X0 + CW) {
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
  const colW = (CW - gap * (n - 1)) / n;
  const per = Math.max(1, Math.floor((colW + S * 0.3) / (S * 1.3)));
  let maxH = 0;
  o.foes.forEach((fo, i) => {
    const cx = X0 + i * (colW + gap);
    ctx.save();
    if (fo.fainted) ctx.globalAlpha = 0.45;
    const nameF = font(12, 600);
    const hpTxt = fo.fainted ? "倒下" : fo.pct != null ? `${Math.max(1, Math.round(fo.pct * 100))}%` : "";
    const hpW = width(ctx, hpTxt, font(12, 700));
    const posW = fo.pos ? width(ctx, fo.pos, font(11, 500)) + 4 : 0;
    if (fo.pos) text(ctx, fo.pos, cx, y + 8, font(11, 500), C.sub);
    text(ctx, fit(ctx, fo.name, colW - posW - hpW - 6, nameF), cx + posW, y + 8, nameF, C.text);
    text(ctx, hpTxt, cx + colW, y + 8, font(12, 700), fo.fainted ? C.sub : C.text, "right");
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

/** 隊伍: 三對並排 (遊戲的編制) —— 卡 (練度疊在卡面上 = 排軸頁的 PairCard, drawPairCard) / 名字 / 石盤力量 (卡外, 官方的圖; 60 不畫) / 潛能 / 打了幾成
 *  2026-12-12 使用者:「拍組可以長得大一點沒關係」—— 卡旁邊不再排寶數 chip / 「Lv200」字, 卡放大 */
function drawTeam(ctx: CanvasRenderingContext2D, m: Model, img: Img, y0: number): number {
  const ps = m.pairs;
  if (!ps.length) return y0;
  let y = y0 + 16;
  label(ctx, "隊伍", y);
  y += 12;
  const n = 3;
  const gap = 10;
  const colW = (CW - gap * (n - 1)) / n;
  const ART = 96;
  const GRID_H = 16; // GridPower 的 h-4
  const POT_F = font(11, 500);
  const POT_ICON = 16;
  // 潛能的名字先斷好行: 三欄裡最多幾行 = 下面「打了幾成」那一條對齊的位置
  const pots = ps.map((p) => (p.pot ? balanced(ctx, p.pot.name, colW - POT_ICON - 3, POT_F) : []));
  // 石盤力量那一行: 三對有一對升過就三欄都留 (下面的潛能才在同一條線上)
  const anyGrid = ps.some((p) => p.grid > 0);
  let bottom = y;
  ps.forEach((p, k) => {
    const cx = X0 + k * (colW + gap);
    const mid = cx + colW / 2;
    let yy = y;
    drawPairCard(ctx, img, p, mid - ART / 2, yy, ART);
    yy += ART + 12;
    text(ctx, fit(ctx, p.short, colW, font(13.5, 700)), mid, yy, font(13.5, 700), C.text, "center");
    yy += 16;
    if (p.mon) text(ctx, fit(ctx, p.mon, colW, font(11, 400)), mid, yy, font(11, 400), C.sub, "center");
    yy += 19;
    if (anyGrid) {
      if (p.grid > 0) {
        const g = gridUrl(p.grid);
        drawImgH(ctx, img, g, mid - imgW(img, g, GRID_H) / 2, yy, GRID_H);
      }
      yy += 21;
    }
    // 潛能: 餅乾 + 名字 (斷成差不多長的兩行, 不會剩一個字掛在第二行)
    const lines = pots[k]!;
    lines.forEach((ln, li) => {
      const lw = width(ctx, ln, POT_F) + (li ? 0 : POT_ICON + 3);
      const lx = mid - lw / 2;
      if (!li) drawImg(ctx, img, p.pot!.icon, lx, yy - POT_ICON / 2, POT_ICON, POT_ICON);
      text(ctx, ln, lx + (li ? 0 : POT_ICON + 3), yy + 0.5, POT_F, C.text);
      yy += 15;
    });
    bottom = Math.max(bottom, yy);
  });
  // 打了總分的幾成: 三欄同一條線上 (細條 + 百分比; 沒打傷害 = 空的條 + 「—」), 底下一行打了多少 ——
  //   排軸頁的 TeamShare 同一套: 數字寫區間, 條照中間值
  const by = bottom + 4;
  const rangeF = font(10.5, 500);
  ps.forEach((p, k) => {
    const cx = X0 + k * (colW + gap);
    const bw = colW - 8 - 36;
    roundRect(ctx, cx + 4, by, bw, 4, 2);
    ctx.fillStyle = C.fill2;
    ctx.fill();
    if (p.share > 0) {
      roundRect(ctx, cx + 4, by, Math.max(4, bw * Math.min(1, p.share)), 4, 2);
      ctx.fillStyle = C.bar;
      ctx.fill();
    }
    text(ctx, p.share > 0 ? `${Math.round(p.share * 100)}%` : "—", cx + colW - 4, by + 2, font(11, 700), p.share > 0 ? C.text : C.faint, "right");
    if (p.share > 0) text(ctx, fit(ctx, wanRange(p.range[0], p.range[1]), colW - 8, rangeF), cx + colW - 4, by + 17, rangeF, C.sub, "right");
  });
  return by + 4 + 16 + (ps.some((p) => p.share > 0) ? 14 : 0);
}

/** 斷成最多兩行、兩行差不多長 (中文隨處可斷; 英數字連在一起的不拆) —— 一行放得下就一行 */
function balanced(ctx: CanvasRenderingContext2D, s: string, w: number, f: string): string[] {
  if (width(ctx, s, f) <= w) return [s];
  const chars = [...s];
  const cands: { a: string; b: string; w: number; nice: boolean }[] = [];
  for (let i = 1; i < chars.length; i++) {
    if (/[0-9A-Za-z.%+↑↓]/.test(chars[i - 1]!) && /[0-9A-Za-z.%+↑↓]/.test(chars[i]!)) continue;
    const a = chars.slice(0, i).join("");
    const b = chars.slice(i).join("");
    // 「…時 / 拍組招式提升」這種在子句結尾斷的, 讀起來比較順: 寬度差不多 (放得下) 就優先
    cands.push({ a, b, w: Math.max(width(ctx, a, f), width(ctx, b, f)), nice: /[時後的，、,]$/.test(a) });
  }
  if (!cands.length) return [fit(ctx, s, w, f)];
  const min = Math.min(...cands.map((c) => c.w));
  const best = cands.filter((c) => c.nice && c.w <= w && c.w <= min * 1.25).sort((x, y) => x.w - y.w)[0] ?? cands.find((c) => c.w === min)!;
  return [fit(ctx, best.a, w, f), fit(ctx, best.b, w, f)];
}

/** 整隊的裝備 (一套三件): 一件一列 —— 一般 = 屬性 ★3; 技能 = 主題 · 白值 / 詞條 */
function drawGear(ctx: CanvasRenderingContext2D, m: Model, img: Img, y0: number): number {
  if (!m.gear.length) return y0;
  let y = y0 + 16;
  label(ctx, "裝備", y);
  y += 12;
  const allType = m.gear.every((g) => g.kind === "type");
  if (allType) {
    // 三件都是一般裝備: 一行三件並排
    const colW = (CW - 20) / 3;
    m.gear.forEach((g, k) => {
      const x = X0 + k * (colW + 10);
      drawGearIcon(ctx, img, g, x, y, 30);
      text(ctx, g.head, x + 38, y + 15, font(12.5, 600), C.text);
      text(ctx, g.side, x + 38 + width(ctx, g.head, font(12.5, 600)) + 5, y + 15.5, font(11, 600), C.sub);
    });
    return y + 30 + 14;
  }
  for (const g of m.gear) {
    const top = y;
    drawGearIcon(ctx, img, g, X0, top, 32);
    const tx = X0 + 42;
    const tw = CW - 42;
    const sideW = g.side ? width(ctx, g.side, font(11, 500)) : 0;
    text(ctx, fit(ctx, g.head, tw - sideW - 10, font(12.5, 700)), tx, top + 9, font(12.5, 700), g.kind === "none" ? C.sub : C.text);
    if (g.side) text(ctx, g.side, X0 + CW, top + 9.5, font(11, 500), C.sub, "right");
    let yy = top + 27;
    for (const ln of g.lines) {
      for (const part of wrapF(ctx, ln.text, tw, font(11.5, 400))) {
        text(ctx, part, tx, yy, font(11.5, 400), ln.faint ? C.faint : C.text);
        yy += 16;
      }
    }
    y = Math.max(top + 36, yy - 4) + 8;
  }
  return y + 4;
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

/** 出招: 時間 (遊戲的倒數) | 卡面 | 招式 + 旁邊那一行 | 傷害區間 + 比例條; 敵方 = 磚紅的細行, 連續的收成「對手 N 動」一條 (axis-list.tsx 同一套) */
const TIME_W = 30;
const FACE_X = X0 + 37;
/** 只認人的小卡面 (排軸頁 c1d4222 的 MoveLine: size-6 —— 「底下出招的拍組就可以是小小的」, 練度不疊) */
const FACE = 24;
const NAME_X = FACE_X + FACE + 10;
/** 傷害那一欄: 至少這麼寬, 區間太長就加寬 (最多 DMG_MAX), 招式那一欄跟著窄 */
const DMG_MIN = 66;
const DMG_MAX = 116;
const DMG_FONT = 13.5;
const FOE_H = 24;
const FOE_LINE = 20;

/** 敵方那幾列開頭: 時間 + 磚紅的小菱形 (排軸頁的 FoeTick) */
function foeHead(ctx: CanvasRenderingContext2D, m: Model, t: number, cy: number) {
  text(ctx, clockS(m.limit, t), X0 + TIME_W, cy + 0.5, font(10.5, 500), C.faint, "right");
  ctx.save();
  ctx.translate(FACE_X + FACE / 2, cy);
  ctx.rotate(Math.PI / 4);
  roundRect(ctx, -3.6, -3.6, 7.2, 7.2, 1.5);
  ctx.fillStyle = C.foe;
  ctx.fill();
  ctx.restore();
}
/** 敵方那幾列最後面那條細線 (排軸頁的 h-px flex-1) */
function foeTail(ctx: CanvasRenderingContext2D, x: number, cy: number) {
  if (x >= X0 + CW) return;
  ctx.fillStyle = C.line;
  ctx.fillRect(x, Math.round(cy) - 0.5, X0 + CW - x, 1);
}

/** 敵方的一動 (排軸頁的 FoeLine): (第幾隻) 招式名 / 麻痺 · 畏縮沒動 = 狀態圖 + 沒動 (不寫狀態名, 也沒有骰子) / 改過的「已改 · 沒生效」
 *  / 那一格的機率開關 (新引擎: 命中 / 麻痺沒動 / 追加效果…, 打好幾對才寫是哪一對; 名字放不下先截名字, 開關不截) */
function drawFoeLine(ctx: CanvasRenderingContext2D, m: Model, img: Img, it: FoeItem, y: number): number {
  const cy = y + FOE_H / 2;
  foeHead(ctx, m, it.t, cy);
  let x = NAME_X;
  if (it.pos) {
    text(ctx, it.pos, x, cy + 0.5, font(11.5, 500), C.sub);
    x += width(ctx, it.pos, font(11.5, 500)) + 6;
  }
  const ef = font(10, 500);
  // 名字後面要留的寬: 已改 / 沒生效 + 機率開關 (排軸頁: 開關 shrink-0, 名字 truncate)
  const tailW = (it.edited ? width(ctx, it.edited, ef) + 8 : 0) + it.chances.reduce((s, c) => s + chipWidth(ctx, c) + 8, 0);
  if (it.skip) {
    const sf = font(11.5, 400);
    const ic = namedIcon(it.skip);
    if (ic) drawStatus(ctx, img, { icon: ic }, x, cy - SEG_ICON / 2, SEG_ICON);
    else text(ctx, it.skip, x, cy + 0.5, sf, C.sub);
    x += (ic ? SEG_ICON : width(ctx, it.skip, sf)) + 4;
    text(ctx, "沒動", x, cy + 0.5, sf, C.sub);
    x += width(ctx, "沒動", sf) + 8;
  } else {
    const f = font(11.5, it.sync ? 700 : 500);
    const t = fit(ctx, it.cancel || !it.sync ? it.name : `拍招・${it.name}`, X0 + CW - x - 24 - tailW, f);
    text(ctx, t, x, cy + 0.5, f, it.cancel ? C.sub : C.foe);
    x += width(ctx, t, f) + 8;
  }
  if (it.edited) {
    text(ctx, it.edited, x, cy + 0.5, ef, C.text);
    x += width(ctx, it.edited, ef) + 8;
  }
  for (const c of it.chances) {
    drawToggle(ctx, img, c, x, cy);
    x += chipWidth(ctx, c) + 8;
  }
  foeTail(ctx, x, cy);
  return FOE_H;
}

/** 連續的敵方行動 = 一條 (排軸頁的 FoeGroup): 「對手 N 動」+ 每一動 ((第幾隻) 名字, 拍招粗體; 沒動 = 狀態圖) + 改過的琥珀點
 *  排軸頁那一條點得開; 圖上點不開, 所以名字不截尾 —— 放不下就換行 */
function drawFoeGroup(ctx: CanvasRenderingContext2D, m: Model, img: Img, g: FoeGroupItem, y: number): number {
  const hf = font(11.5, 500);
  const posF = font(10, 400);
  const nameF = (sync: boolean) => font(11.5, sync ? 700 : 400);
  const ICON = 14;
  const head = `對手 ${g.items.length} 動`;
  const x0 = NAME_X + width(ctx, head, hf) + 8;
  const right = X0 + CW - 14;
  const parts = g.items.map((x) => {
    const posW = x.pos ? width(ctx, x.pos, posF) + 2 : 0;
    const ic = x.skip ? namedIcon(x.skip) : null;
    const w = posW + (x.skip ? (ic ? ICON : width(ctx, x.skip, nameF(false))) : width(ctx, x.name, nameF(x.sync)));
    return { x, ic, posW, w };
  });
  let line = 0;
  let cx = x0;
  const at = parts.map((p) => {
    if (cx > x0 && cx + p.w > right) {
      line++;
      cx = x0;
    }
    const here = { line, x: cx };
    cx += p.w + 6;
    return here;
  });
  const cy0 = y + FOE_H / 2;
  foeHead(ctx, m, g.t, cy0);
  text(ctx, head, NAME_X, cy0 + 0.5, hf, C.sub);
  parts.forEach((p, k) => {
    const cy = cy0 + at[k]!.line * FOE_LINE;
    let px = at[k]!.x;
    if (p.x.pos) {
      text(ctx, p.x.pos, px, cy + 0.5, posF, C.faint);
      px += p.posW;
    }
    if (p.x.skip) {
      if (p.ic) drawStatus(ctx, img, { icon: p.ic }, px, cy - ICON / 2, ICON);
      else text(ctx, p.x.skip, px, cy + 0.5, nameF(false), C.sub);
    } else {
      ctx.save();
      if (!p.x.sync) ctx.globalAlpha *= 0.8;
      text(ctx, p.x.name, px, cy + 0.5, nameF(p.x.sync), C.foe);
      ctx.restore();
    }
  });
  const cy = cy0 + line * FOE_LINE;
  let x = cx - 6 + 8;
  // 琥珀點 = 這幾動裡有改過的 (改了出招, 或改了機率開關; 排軸頁的 FoeGroup —— 開關本身要點開才看得到, 圖上就只留這個點)
  if (g.items.some((x) => x.edited || x.chanceSet)) {
    ctx.beginPath();
    ctx.arc(x + 3, cy, 3, 0, Math.PI * 2);
    ctx.fillStyle = C.amber;
    ctx.fill();
    x += 6 + 8;
  }
  foeTail(ctx, x, cy);
  return FOE_H + line * FOE_LINE;
}

function drawMoves(ctx: CanvasRenderingContext2D, m: Model, img: Img, y0: number): number {
  let y = y0 + 16;
  label(ctx, "出招", y);
  y += 10;
  const { input } = m;
  // 傷害一律寫區間 (排軸頁的 Dmg: 「577–640萬」, 兩頭一樣才是單值; 平均不寫) —— 那一欄的寬照最長的那一個
  const df = font(DMG_FONT, 700);
  const dmgText = (r: Row) => wanRange(...rowRange(r));
  const dmgW = Math.min(DMG_MAX, Math.max(DMG_MIN, ...m.items.flatMap((it) => (it.kind === "me" && it.r && it.r.dmg > 0 ? [width(ctx, dmgText(it.r), df)] : []))));
  const dmgNameW = X0 + CW - dmgW - 8 - NAME_X;
  // 開場的機率開關 (新引擎的 openChances, 通常沒有): 最上面一列, 時間那一欄寫「開場」(排軸頁同一列)
  if (m.open.length) {
    const ow = X0 + CW - NAME_X;
    const h = 4 + flow(ctx, img, m.open, NAME_X, 0, ow, false) * SEG_LINE + 4;
    text(ctx, "開場", X0 + TIME_W, y + h / 2 + 0.5, font(11), C.faint, "right");
    flow(ctx, img, m.open, NAME_X, y + 4, ow, true);
    y += h;
  }
  for (const it of m.items) {
    if (it.kind === "foe") {
      y += drawFoeLine(ctx, m, img, it, y);
      continue;
    }
    if (it.kind === "foes") {
      y += drawFoeGroup(ctx, m, img, it, y);
      continue;
    }
    const { cmd, r } = it;
    const pv = m.pairs[cmd.actor];
    const pair = input.pairs[cmd.actor];
    const name = cmd.sync ? pair?.sync.name || "拍招" : pair?.moves.find((mv) => mv.moveId === cmd.moveId)?.name ?? `招式 ${cmd.moveId ?? "?"}`;
    const { meta } = it;
    // 沒有傷害的那一招, 傷害那一欄空著 —— 名字與旁邊那一行用到最右邊 (排軸頁一列一個 grid, 空的那一欄是 0 寬; 「打不出傷害」的原因才寫得完)
    const nameW = r && r.dmg > 0 ? dmgNameW : X0 + CW - NAME_X;
    const metaLines = flow(ctx, img, meta, NAME_X, 0, nameW, false);
    const h = 8 + 19 + (metaLines ? 1 + metaLines * SEG_LINE : 0) + 8;
    const cy = y + h / 2;
    // 劃掉 = 引擎說這一招沒出 (排軸頁同一條); 麻痺沒動照常寫名字, 旁邊那顆亮著的麻痺圖已經講了
    const skipped = !!r?.skip;
    if (cmd.sync) {
      roundRect(ctx, X0 - 8, y + 1, CW + 16, h - 2, 12);
      ctx.fillStyle = C.syncWash;
      ctx.fill();
    }
    ctx.save();
    if (r?.skip) ctx.globalAlpha = 0.55;
    text(ctx, clockS(m.limit, r?.t ?? null), X0 + TIME_W, cy + 0.5, font(10.5, 500), C.faint, "right");
    drawPairFace(ctx, img, pv?.card ?? null, FACE_X, cy, FACE, cmd.sync ? C.sync : null);
    // 招式名 (拍招 = 金色六角 + 粗一點)
    let nx = NAME_X;
    const ny = y + 8 + 9.5;
    if (cmd.sync) {
      drawHex(ctx, nx, ny, 14);
      nx += 19;
    }
    const nf = font(14, cmd.sync ? 700 : 600);
    const nt = fit(ctx, name, NAME_X + nameW - nx, nf);
    text(ctx, nt, nx, ny + 0.5, nf, skipped ? C.sub : C.text);
    if (skipped) {
      ctx.fillStyle = C.sub;
      ctx.fillRect(nx, Math.round(ny) + 0.5, width(ctx, nt, nf), 1);
    }
    if (metaLines) flow(ctx, img, meta, NAME_X, y + 8 + 19 + 1, nameW, true);
    // 傷害區間 + 比例條 (條照中間值 = 佔這份軸最痛那一招的幾成; 拍招金色)
    if (r && r.dmg > 0) {
      const right = X0 + CW;
      text(ctx, fit(ctx, dmgText(r), dmgW, df), right, cy - 3, df, C.text, "right");
      const k = m.maxDmg > 0 ? Math.max(0.05, Math.min(1, r.dmg / m.maxDmg)) : 0;
      const bw = (dmgW - 6) * k;
      roundRect(ctx, right - bw, cy + 8, bw, 3, 1.5);
      ctx.fillStyle = cmd.sync ? C.sync : C.bar;
      ctx.fill();
    }
    ctx.restore();
    y += h;
  }
  return y + 8;
}

/** 最下面: 作者 / 影片 / 網址 / 站名 */
function drawFooter(ctx: CanvasRenderingContext2D, m: Model, img: Img, y0: number): number {
  const { author, videoUrl, visibility, axisId } = m.input;
  let y = y0 + 14;
  const host = SITE_URL.replace(/^https?:\/\//, "");
  const lines: { kind: "video" | "link"; s: string }[] = [];
  if (videoUrl) lines.push({ kind: "video", s: videoUrl.replace(/^https?:\/\/(www\.)?/, "") });
  if (visibility !== "private") lines.push({ kind: "link", s: `${host}/axes/${axisId}` });
  for (const ln of lines) {
    const cy = y + 8;
    if (ln.kind === "video") {
      roundRect(ctx, X0, cy - 6.5, 18, 13, 3.5);
      ctx.fillStyle = C.text;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(X0 + 7, cy - 3.6);
      ctx.lineTo(X0 + 12.6, cy);
      ctx.lineTo(X0 + 7, cy + 3.6);
      ctx.closePath();
      ctx.fillStyle = C.card;
      ctx.fill();
    } else {
      // 連結 (兩個扣在一起的圈)
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = C.text;
      roundRect(ctx, X0 + 1, cy - 3.5, 9, 7, 3.5);
      ctx.stroke();
      roundRect(ctx, X0 + 8, cy - 3.5, 9, 7, 3.5);
      ctx.stroke();
    }
    // 網址不截尾 (截掉的網址打不回去): 放不下就在最後一個放得下的「/ ? & =」後面換行
    const f = font(11.5, 500);
    const maxW = CW - 26;
    let head = ln.s;
    let tail = "";
    if (width(ctx, ln.s, f) > maxW) {
      let cut = 0;
      for (let i = 1; i < ln.s.length; i++) if (/[/?&=]/.test(ln.s[i - 1]!) && width(ctx, ln.s.slice(0, i), f) <= maxW) cut = i;
      if (!cut) while (cut < ln.s.length && width(ctx, ln.s.slice(0, cut + 1), f) <= maxW) cut++;
      head = ln.s.slice(0, cut);
      tail = ln.s.slice(cut);
    }
    text(ctx, head, X0 + 26, cy + 0.5, f, C.text);
    if (tail) {
      text(ctx, fit(ctx, tail, maxW, f), X0 + 26, cy + 17.5, f, C.text);
      y += 17;
    }
    y += 22;
  }
  // 作者 (別人的軸) 在左, 站名在右
  const cy = y + 10;
  if (author) {
    const who: MemberCardData = { id: axisId, displayName: author.displayName, lineName: author.lineName, avatarUrl: author.avatarUrl };
    const lb = memberLabel(who);
    drawAvatar(ctx, { m: who, label: lb }, img, X0, cy, 20);
    text(ctx, fit(ctx, lb, CW / 2, font(11.5, 500)), X0 + 26, cy + 0.5, font(11.5, 500), C.text);
  }
  // 站名: 上面已經印了這份軸的網址就不再重複網域
  text(ctx, lines.some((l) => l.kind === "link") ? SITE_NAME : `${SITE_NAME} · ${host}`, X0 + CW, cy + 0.5, font(10.5, 500), C.faint, "right");
  return cy + 18;
}

// ───────────────────────── 組起來 ─────────────────────────

function layout(ctx: CanvasRenderingContext2D, m: Model, img: Img, total: number | null): number {
  let y = M;
  const headTop = y;
  y = drawHeader(ctx, m, img, y);
  const headBottom = y;
  hairline(ctx, y);
  if (m.opening) {
    y = drawOpening(ctx, m, img, y);
    hairline(ctx, y);
  }
  y = drawTeam(ctx, m, img, y);
  if (m.gear.length) {
    hairline(ctx, y);
    y = drawGear(ctx, m, img, y);
  }
  hairline(ctx, y);
  y = drawMoves(ctx, m, img, y);
  hairline(ctx, y);
  y = drawFooter(ctx, m, img, y);
  y += 8; // 卡片下緣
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

/** 畫出整張圖卡 (邏輯寬 432, ×2.5 = 1080px) */
export async function renderAxisCard(input: AxisCardInput): Promise<HTMLCanvasElement> {
  FAM = fontStack();
  const fonts = document.fonts;
  if (fonts) await Promise.all([fonts.ready, ...[400, 500, 600, 700, 900].map((w) => fonts.load(font(14, w)).catch(() => null))]);
  const set = effectiveGearSet(input.doc.gearSet, input.info?.weak ?? input.hero.weakId ?? null);
  const gearData = set && SET_SLOTS.some((s) => set[s]?.kind === "skill") ? await loadSkillGear().catch(() => null) : null;
  const model = buildModel(input, gearData);
  const img = await loadImages(model.urls);
  const probe = makeCanvas(1, 1, 1).ctx;
  const h = layout(probe, model, img, null);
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
