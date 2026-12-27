// 排軸工具: 關卡代號 ⇄ 畫面上的字 —— 首頁的軸卡片與「新增軸」選關卡 (stage-picker.tsx) 共用 (mango, 2026-12-10)
//   ⚠ 這個檔不可以標 "use client": page.tsx (server) 也用它組卡片上的關卡字
//   關卡代號 (SPEC 第 2 節): 道館戰 gvg-<期>-<關 1..8>-<輪>-<券 1..3> (輪 ≤ 3 券一律 3) / 傷害挑戰 cyc-<編號> / 激鬥 數字
//   道館戰與傷害挑戰的 stage 一律 0 (道館戰的關在代號裡; 每週傷害挑戰只有一關), 激鬥是 0..2
import { modeOf, type AxisMode } from "@/lib/axis/doc";
import type { EngineStage, EngineStages } from "@/lib/axis/engine-types";
import { TYPE_LABELS } from "@/data/sync-pairs";
import { roundLabel } from "@/lib/gym/types";

import { typeOfId } from "../team/team-state";

/** 選關卡的三種 (自訂關卡不在排軸工具裡); 順序 = 畫面上的順序 */
export type PickMode = Exclude<AxisMode, "custom">;
export const PICK_MODES: readonly PickMode[] = ["gvg", "dc", "strong"];

export type GvgSel = { edition: string; stage: number; round: number; tickets: number };
export function parseGvgId(dcId: string): GvgSel | null {
  const m = /^gvg-(.+)-(\d)-(\d{1,2})-([123])(?:-r[012])?$/.exec(dcId);
  return m ? { edition: m[1], stage: +m[2], round: +m[3], tickets: +m[4] } : null;
}
/** R1–R3 固定 3 張券 (官方公告), 代號裡也一律寫 3 */
export const gvgId = (s: GvgSel) => `gvg-${s.edition}-${s.stage}-${s.round}-${s.round <= 3 ? 3 : s.tickets}`;

/** 券: 1 張 90 秒 / 2 張 180 秒 (開場氣魄 2) / 3 張 270 秒 (開場氣魄 5) */
export const GVG_TICKETS = [
  { n: 1, sec: 90, volt: 0 },
  { n: 2, sec: 180, volt: 2 },
  { n: 3, sec: 270, volt: 5 },
] as const;

/** 引擎的關卡清單裡, 頭目有帶訓練家 actorId (engine-types 的 EngineStage 沒寫到這一欄) */
type Foe = EngineStage["foes"][number] & { trainer?: string | null };
type GvgEdition = NonNullable<EngineStages["gvg"]>[number];
type Dc = EngineStages["dcs"][number];

/** 一關 (選關卡的一格 / 卡片上的「第幾關」) */
export type PeriodStage = {
  /** 道館戰 = 第幾關 (1..8); 其他 = 引擎的 stage (0..) */
  key: number;
  /** 畫面上的「第幾關」(從 1 開始) */
  no: number;
  weakId: number;
  /** 「VS 誰」: 道館戰 = 館主; 其他 = 頭目的訓練家 (查不到名字就寫寶可夢) */
  boss: string;
  trainer: string | null;
  /** 畫得出立繪的頭目 (圖鑑裡有的訓練家才有圖; NPC 像山男沒有, 不畫就不會多一個 404) —— 沒給名字表時照畫 */
  art: string | null;
  foes: string[];
  /** 每一隻的訓練家 / 寶可夢 (引擎的 actor id; 排軸頁對手那一排的臉 + 寶可夢, 12/14 使用者:「敵人也給個臉+寶可夢的組合」) */
  foeActors: FoeActor[];
  /** 三打 (npcs > 1) */
  trio: boolean;
  /** 道館戰: 這一關有幾輪 / 官方資料到第幾輪 (之後的輪次 HP 與分數是引擎推測的) */
  rounds?: number;
  dataRounds?: number;
};
/** 一期 = 選關卡清單上的一張卡 */
export type Period = {
  mode: PickMode;
  /** 道館戰 = 期別 id (8110); 其他 = 引擎的關卡代號 */
  id: string;
  title: string;
  /** YYYY-MM-DD */
  start: string;
  end: string;
  provisional?: boolean;
  stages: PeriodStage[];
};

const ymd = (s: string) => s.replace(/\//g, "-");
/** 日期 → 「12/12」; 不是今年的加年份「2025/11/19」 */
export function shortDate(d: string, thisYear: string): string {
  const [y, m, day] = ymd(d).split("-");
  const md = `${Number(m)}/${Number(day)}`;
  return y === thisYear ? md : `${y}/${md}`;
}

const ZH_NUM = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
/** 道館戰的期別照站上的叫法: 第五次 (lib/gym/battle-templates.ts「第五次道館戰」) */
export function zhNth(n: number): string {
  if (n <= 10) return ZH_NUM[n] ?? String(n);
  if (n < 20) return `十${ZH_NUM[n - 10]}`;
  if (n < 100) return `${ZH_NUM[Math.floor(n / 10)]}十${n % 10 ? ZH_NUM[n % 10] : ""}`;
  return String(n);
}

/** 「每週傷害挑戰「與黑連一起特訓！」」→「黑連」; 激鬥訓練的特別活動 → 活動名 */
function dcName(d: Dc): string {
  const t = d.title.replace(/\s+/g, " ").trim();
  const m = /「與(.+?)一起特訓！?」/.exec(t);
  if (m) return m[1];
  const q = /「(.+)」/.exec(t);
  if (q) return q[1];
  return t.replace(/\s*傷害排名\s*/g, " ").replace(/\s*激鬥訓練！?\s*$/, "").trim();
}

export type TrainerNames = Record<string, string>;
export type FoeActor = { trainer: string | null; monster: string | null };
const foeActorsOf = (st: { foes: unknown[] }): FoeActor[] => (st.foes as Foe[]).map((f) => ({ trainer: f.trainer ?? null, monster: f.monster ?? null }));
const bossOf = (st: EngineStage, names: TrainerNames) => {
  const f = st.foes[0] as Foe | undefined;
  return (f?.trainer && names[f.trainer]) || f?.name || "";
};
const trainerOf = (st: EngineStage) => (st.foes[0] as Foe | undefined)?.trainer ?? null;
const artOf = (actor: string | null, names: TrainerNames) => (actor && (names[actor] || !Object.keys(names).length) ? actor : null);
const stagesOfDc = (d: Dc, names: TrainerNames): PeriodStage[] =>
  d.stages.map((st) => ({
    key: st.i,
    no: st.i + 1,
    weakId: st.weakId,
    boss: bossOf(st, names),
    trainer: trainerOf(st),
    art: artOf(trainerOf(st), names),
    foes: st.foes.map((f) => f.name),
    foeActors: foeActorsOf(st),
    trio: st.npcs > 1,
  }));

/** 引擎的關卡清單 → 這一類的期別 (還沒排序) */
export function periodsOf(sf: EngineStages, mode: PickMode, names: TrainerNames = {}): Period[] {
  if (mode === "gvg") {
    return (sf.gvg ?? []).map((e: GvgEdition) => ({
      mode,
      id: e.id,
      title: `第${zhNth(e.nth)}次`,
      start: ymd(e.start),
      end: ymd(e.end),
      provisional: e.provisional,
      stages: e.stages.map((st, k) => ({
        key: k + 1,
        no: k + 1,
        weakId: st.weakId,
        boss: st.leader && st.leader !== "未公布" ? st.leader : "",
        trainer: trainerOf(st),
        art: artOf(trainerOf(st), names),
        foes: st.foes.map((f) => f.name),
        foeActors: foeActorsOf(st),
        trio: true,
        rounds: st.rounds,
        dataRounds: st.dataRounds ?? st.rounds,
      })),
    }));
  }
  return sf.dcs
    .filter((d) => (mode === "dc") === d.id.startsWith("cyc-") && d.stages.length)
    .map((d) => {
      const name = dcName(d);
      return { mode, id: d.id, title: mode === "dc" ? `VS ${name}` : name || "激鬥訓練", start: ymd(d.start), end: ymd(d.end), stages: stagesOfDc(d, names) };
    });
}

export type PeriodStatus = "live" | "soon" | "past";
export function periodStatus(p: Pick<Period, "start" | "end">, today: string): PeriodStatus {
  if (p.start <= today && today <= p.end) return "live";
  return p.start > today ? "soon" : "past";
}
/** 進行中 → 即將開始 (越快開始越前面) → 已結束 (越近越前面) */
export function sortPeriods(list: Period[], today: string): Period[] {
  const rank = (p: Period) => ({ live: 0, soon: 1, past: 2 })[periodStatus(p, today)];
  return [...list].sort((a, b) => rank(a) - rank(b) || (rank(a) === 2 ? b.start.localeCompare(a.start) : a.start.localeCompare(b.start)));
}

/** 台北的今天 (YYYY-MM-DD) —— 活動日期是台服的 */
export const taipeiToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Taipei" });

/** 卡片上的關卡字 (每一段分開給, 畫面自己排) */
export type StageText = {
  mode: AxisMode;
  /** 道館戰 / 傷害挑戰 / 激鬥訓練 */
  modeLabel: string;
  /** 第五次 / VS 黑連 / 激鬥訓練 12/12 */
  period: string;
  /** 道館對戰 = 館主 (未公布 = 弱點屬性), 不寫第幾關 (12/27 使用者:「第X關不要 反而會跟倫次搞混」); 激鬥 = 第 2 關 VS N; 每週傷害挑戰只有一關 → null */
  stage: string | null;
  /** 道館戰的輪與券: Ex12 · 2 張 */
  round: string | null;
  weakId: number | null;
  /** 首頁篩選的「期別」: 道館戰 = 期別 id (8110); 其他 = 關卡代號 —— 引擎清單沒有這一期也照代號給, 篩選不會漏掉它 */
  periodKey: string;
  /** 這一期哪天開始 (YYYY-MM-DD; 篩選的期別新的排前面); 引擎清單沒有這一期 = null */
  periodStart: string | null;
  /** 首頁篩選的「第幾關」: 道館戰 1..8; 激鬥 = 引擎的 stage (0..); 傷害挑戰 / 只有一關的激鬥 = null */
  stageKey: number | null;
  /** 道館戰的輪 (1-3 = R1-R3, 4 = Ex1); 其他 = null */
  roundKey: number | null;
  /** 道館戰 Ex 的券 (1-3 張); R1-R3 固定 3 張不算 = null */
  tickets: number | null;
  /** 畫面上的「第幾關」(只有一關的 = null) */
  no: number | null;
  /** VS 誰 (館主 / 頭目的訓練家); 查不到 = 空字串 */
  boss: string;
  /** 畫得出立繪的頭目 (圖鑑裡有的訓練家) / 頭目的寶可夢 */
  art: string | null;
  monster: string | null;
};

export const MODE_LABEL: Record<AxisMode, string> = { gvg: "道館對戰", dc: "傷害挑戰", strong: "激鬥訓練", custom: "自訂關卡" };

/** 關卡清單 + 引擎清單以外另外知道的期別 (影片軸那份檔自己帶的 dcs: 關卡清單已經拿掉的舊一期每週傷害挑戰; 首頁 load-home 同一份) */
export function withExtraDcs(sf: EngineStages | null, extra: EngineStages["dcs"]): EngineStages | null {
  const add = extra.filter((d) => d && Array.isArray(d.stages) && !sf?.dcs.some((x) => x.id === d.id));
  if (!add.length) return sf;
  return sf ? { ...sf, dcs: [...sf.dcs, ...add] } : { dcs: add };
}

/**
 * 一份軸的關卡字。引擎的清單沒有這一期 (太舊被拿掉 / 引擎沒開) 時退回只寫種類, 不要整張卡壞掉
 * @param extraDcs 引擎清單以外、另外知道的期別 (影片軸那份檔自己帶的)
 */
export function stageText(dcId: string, stage: number, sf: EngineStages | null, names: TrainerNames = {}, extraDcs: Dc[] = []): StageText {
  const mode = modeOf(dcId);
  const thisYear = taipeiToday().slice(0, 4);
  const base: StageText = {
    mode,
    modeLabel: MODE_LABEL[mode],
    period: "",
    stage: null,
    round: null,
    weakId: null,
    periodKey: dcId,
    periodStart: null,
    stageKey: mode === "strong" ? stage : null,
    roundKey: null,
    tickets: null,
    no: null,
    boss: "",
    art: null,
    monster: null,
  };
  const head = (st: EngineStage | undefined) => (st ? { boss: bossOf(st, names), art: trainerOf(st) && names[trainerOf(st)!] ? trainerOf(st) : null, monster: (st.foes[0] as Foe | undefined)?.monster ?? null } : {});
  if (mode === "gvg") {
    const g = parseGvgId(dcId);
    if (!g) return base;
    const ed = sf?.gvg?.find((e) => e.id === g.edition);
    const st = ed?.stages[g.stage - 1];
    const weak = typeOfId(st?.weakId);
    const leader = st?.leader && st.leader !== "未公布" ? st.leader : "";
    return {
      ...base,
      ...head(st),
      ...(leader ? { boss: leader } : {}),
      no: g.stage,
      period: ed ? `第${zhNth(ed.nth)}次` : "",
      stage: leader || (weak ? TYPE_LABELS[weak] : null),
      round: `${roundLabel(g.round)}${g.round > 3 ? ` · ${g.tickets} 張` : ""}`,
      weakId: st?.weakId ?? null,
      periodKey: g.edition,
      periodStart: ed ? ymd(ed.start) : null,
      stageKey: g.stage,
      roundKey: g.round,
      tickets: g.round > 3 ? g.tickets : null,
    };
  }
  const d = sf?.dcs.find((x) => x.id === dcId) ?? extraDcs.find((x) => x.id === dcId);
  if (!d) return base;
  const st = d.stages[Math.min(stage, d.stages.length - 1)];
  if (mode === "dc") return { ...base, ...head(st), boss: dcName(d), period: `VS ${dcName(d)}`, weakId: st?.weakId ?? null, periodStart: ymd(d.start), stageKey: null };
  const name = dcName(d);
  const many = d.stages.length > 1;
  return {
    ...base,
    ...head(st),
    no: many && st ? stage + 1 : null,
    period: name ? name : shortDate(d.start, thisYear),
    stage: many && st ? `第 ${stage + 1} 關${bossOf(st, names) ? ` VS ${bossOf(st, names)}` : ""}` : null,
    weakId: st?.weakId ?? null,
    periodStart: ymd(d.start),
    stageKey: many ? stage : null,
  };
}

/** 清單一列的關卡: 哪一場的第幾關 + 誰 + 輪與券 */
export function stageHead(t: StageText): { over: string; main: string; round: string | null } {
  const nth = t.mode !== "gvg" && t.no != null ? `第 ${t.no} 關` : null;
  const start = t.periodStart ? shortDate(t.periodStart, taipeiToday().slice(0, 4)) : null;
  const over =
    t.mode === "gvg" ? [`${t.period}${t.modeLabel}`]
    : t.mode === "dc" ? [t.modeLabel, start]
    : [t.modeLabel, t.period && t.period !== t.modeLabel ? t.period : start, t.boss ? nth : null];
  const main = t.mode === "gvg" ? (t.stage ?? t.modeLabel) : t.boss ? `VS ${t.boss}` : (nth ?? (t.period || t.modeLabel));
  return { over: over.filter((x) => x && x !== main).join(" · "), main, round: t.round };
}

/** 新增軸時的預設標題 (使用者之後可以改; axes.title 上限 60 字):
 *  第五次道館對戰 馬志士 Ex12 · 2 張 / 傷害挑戰 VS 黑連 / 激鬥訓練 12/12 第 2 關 VS 莎娜 */
export function defaultTitle(t: StageText): string {
  const parts = t.mode === "gvg" ? [`${t.period}道館對戰`, t.stage, t.round] : t.mode === "dc" ? ["傷害挑戰", t.period] : ["激鬥訓練", t.period, t.stage];
  return parts.filter(Boolean).join(" ").replace(/\s+/g, " ").trim().slice(0, 60);
}

/** 存著的標題 → 畫面上的: 沒改過名的道館軸, 以前的預設標題帶「第 N 關」, 換成現在的寫法; 自己取的名字不動 */
export function shownTitle(title: string, t: StageText): string {
  if (t.mode !== "gvg") return title;
  const now = defaultTitle(t), old = title.trim().replace(/^(.{2,6}道館)戰/, "$1對戰").replace(new RegExp(`第 ${t.no} 關 ?`), "");
  return old === now || old === defaultTitle({ ...t, stage: null }) ? now : title;
}
