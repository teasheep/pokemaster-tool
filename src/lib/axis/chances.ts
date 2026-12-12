// 排軸: 機率事件「過半預設 + 逐項開關」(sim c42a7589, run 的 chance: "majority")
//   2026-12-12 使用者:「命中率不是這樣用的= = 不要幫使用者判斷機率的東西 超過50%就預設中 低於50%就預設不中 但都要有開關讓使用者開」
//   引擎回每一招 / 敵方每一格的事件 (Chance), 這邊只管: 畫什麼圖、點一下送什麼回去 (改回預設 = 把那一鍵拿掉)
//   這個檔不可以標 "use client" (測試與 server 端都會 import)
import type { AxisDoc } from "./doc";
import type { Chance, ChanceSet, Cmd } from "./engine-types";

/** 開關上的圖用哪個名字 (axis-list 的 iconItem 找圖; 找不到就寫短字)
 *  追加效果: 招式的寫成「對手畏縮」→ 拿掉「對手 / 自己」找圖; 被動的 label = 效果名、source = 被動名 (sim d718e6fe)
 *  更舊的引擎被動只給「追加效果」, 才退回從 id 的第三段 (「被動名：效果」) 拿名字 —— 只拿來顯示, 送回去照舊用整個 id */
export function chanceName(c: Chance): string {
  if (c.what === "crit") return "要害";
  if (c.what === "hit") return "命中";
  if (c.what === "para") return "麻痺";
  if (c.what === "confuse") return "混亂";
  if (c.what === "pick") return c.options[c.pick] ?? c.label ?? "隨機";
  const label = c.label.replace(/^(對手|自己|我方|敵方)/, "");
  if (label && label !== "追加效果") return label;
  const seg = c.id.split("|")[2] ?? "";
  return seg.split("：").pop() || "追加效果";
}
/** 同一個效果連抽好幾次的多選一 (娜姿「隨機降 10 次能力」: id = `rank|2|<能力>|-1|<第幾隻>#<第幾次>`, sim fyxi):
 *  同一隻的那幾次收成一組 —— key = id 去掉「#第幾次」; foe = 第幾隻 (id 倒數第二段; 有 target 以 target 為準)
 *  只有一次的不算 (照舊一顆) */
export type PickChance = Extract<Chance, { what: "pick" }>;
const PICK_RUN = /^(.*)\|(\d+)#(\d+)$/;
export function pickRuns(list: Chance[]): Map<string, { foe: number; picks: PickChance[] }> {
  const all = new Map<string, { foe: number; picks: PickChance[] }>();
  for (const c of list) {
    if (c.what !== "pick") continue;
    const m = PICK_RUN.exec(c.id);
    if (!m) continue;
    const key = `${m[1]}|${m[2]}`;
    const g = all.get(key) ?? { foe: c.target ?? Number(m[2]), picks: [] };
    g.picks.push(c);
    all.set(key, g);
  }
  for (const [k, g] of all) if (g.picks.length < 2) all.delete(k);
  return all;
}
export const pickRunKey = (c: Chance): string | null => {
  if (c.what !== "pick") return null;
  const m = PICK_RUN.exec(c.id);
  return m ? `${m[1]}|${m[2]}` : null;
};
/** 這一組抽到了什麼: 照選項的順序, 每一種幾次 (0 次的不列) */
export function pickCounts(picks: PickChance[]): { option: string; n: number }[] {
  const options = picks[0]?.options ?? [];
  const n = options.map(() => 0);
  for (const c of picks) if (c.pick >= 0 && c.pick < n.length) n[c.pick]!++;
  return options.map((option, k) => ({ option, n: n[k]! })).filter((x) => x.n > 0);
}

/** 被動的名字 (title 用): id 第三段「被動名：效果」的前半; 招式本身的追加效果沒有 */
export function chanceSource(c: Chance): string | null {
  if (c.what !== "effect") return null;
  if (c.source) return c.source;
  const seg = c.id.split("|")[2] ?? "";
  return seg.includes("：") ? seg.split("：")[0] || null : null;
}

/** 發生 / 沒發生 各叫什麼 (title 用) */
export function chanceWords(c: Chance): [on: string, off: string] {
  switch (c.what) {
    case "hit": return ["命中", "沒打中"];
    case "crit": return ["要害", "不要害"];
    case "para": return ["麻痺不能動", "照常出招"];
    case "confuse": return ["混亂自傷", "沒自傷"];
    default: return ["發生", "沒發生"];
  }
}

/** 要不要畫成開關: 真的會擲骰的 (0 < p < 1), 或使用者改過的 (改過的一定要留著, 才改得回來) */
export function chanceShown(c: Chance): boolean {
  if (c.set) return true;
  if (c.what === "pick") return c.options.length > 1;
  return c.p > 0 && c.p < 1;
}

/** 點一下之後的開關: 是 / 否 對調 (多選一 = 下一個); 跟預設一樣 = 把那一鍵拿掉 (引擎就照預設) */
export function toggleChance(set: ChanceSet | undefined, c: Chance): ChanceSet | undefined {
  const next: ChanceSet = { ...(set ?? {}) };
  const v: boolean | number = c.what === "pick" ? (c.pick + 1) % Math.max(1, c.options.length) : !c.on;
  if (v === c.def) delete next[c.id];
  else next[c.id] = v;
  return Object.keys(next).length ? next : undefined;
}

/** 這一招還帶著舊的「強制」旗標 (影片軸 / 機率開關之前存的軸): 引擎照舊尊重, 那一招的那些事件不會出現在 chances —— 畫面上給一顆「改回照機率」 */
export function legacyForced(cmd: Cmd): { crit: boolean; procs: boolean; para: boolean } {
  return { crit: cmd.crit !== undefined, procs: !!(cmd.procs || cmd.passiveProcs), para: !!cmd.paraSkip };
}

/** 敵方那一格 ("第幾隻:第幾次") 的開關寫回 doc (沒有改過的鍵 = 整格拿掉) */
export function setFoeChances(doc: AxisDoc, key: string, set: ChanceSet | undefined): AxisDoc {
  const all = { ...(doc.foeChances ?? {}) };
  if (set) all[key] = set;
  else delete all[key];
  const out: AxisDoc = { ...doc, foeChances: all };
  if (!Object.keys(all).length) delete out.foeChances;
  return out;
}
/** 開場 (第一招之前) 的開關寫回 doc */
export function setOpenChances(doc: AxisDoc, set: ChanceSet | undefined): AxisDoc {
  const out: AxisDoc = { ...doc, openChances: set };
  if (!set) delete out.openChances;
  return out;
}
/** 我方那一招的開關寫回 doc —— 跟 patchCmd 不一樣: 不拿掉影片的敵方出招 (改的是「這次算不算中」, 不是出招順序) */
export function setCmdChances(doc: AxisDoc, i: number, set: ChanceSet | undefined): AxisDoc {
  if (i < 0 || i >= doc.script.length) return doc;
  return {
    ...doc,
    script: doc.script.map((c, k) => {
      if (k !== i) return c;
      const { chances: _drop, ...rest } = c; // eslint-disable-line @typescript-eslint/no-unused-vars
      return set ? { ...rest, chances: set } : rest;
    }),
  };
}
