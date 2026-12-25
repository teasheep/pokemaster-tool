// 排軸: 機率事件「過半預設 + 逐項開關」(sim c42a7589, run 的 chance: "majority")
//   2026-12-12 使用者:「命中率不是這樣用的= = 不要幫使用者判斷機率的東西 超過50%就預設中 低於50%就預設不中 但都要有開關讓使用者開」
//   引擎回每一招 / 敵方每一格的事件 (Chance), 這邊只管: 畫什麼圖、點一下送什麼回去 (改回預設 = 把那一鍵拿掉)
//   這個檔不可以標 "use client" (測試與 server 端都會 import)
import type { AxisDoc } from "./doc";
import type { Chance, ChanceSet, Cmd, EnginePair, Row } from "./engine-types";
import { playedMove } from "./pair-move";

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
/** 「抽到幾階」的多選一 (id `amount|…`, 引擎 19038712 #56): 每個選項圖一樣只差層數 (「下次特殊招式威力增強 +5」), 二選一則是兩張不同的圖 + 同一個 +N
 *  → 找圖用去掉 +N 的名字, N 畫在圖的右下角 (場上狀態那一套); 其他事件 = null (「攻擊 -1」那種照舊不畫數字) */
export function amountOf(id: string, option: string): { base: string; n: number } | null {
  const m = id.startsWith("amount|") ? /^(.+?)\s*\+(\d+)$/.exec(option) : null;
  return m ? { base: m[1]!, n: Number(m[2]) } : null;
}

/** 同一個效果連抽好幾次的多選一 (娜姿「隨機降 10 次能力」: id = `rank|2|<能力>|-1|<第幾隻>#<第幾次>`, sim fyxi):
 *  同一隻的那幾次收成一組 —— key = id 去掉「#第幾次」; foe = 第幾隻 (id 倒數第二段; 有 target 以 target 為準)
 *  抽我方的 (side "ally", 那一段是 a<第幾對>) 一樣收, ally = true —— foe 那時是隊伍第幾對
 *  只有一次的不算 (照舊一格) */
//  單體招式連抽的 id 沒有「第幾隻」那一段 (`rank|2|<能力>|-1#<第幾次>`, 影片庫 yt_RB2xJTgQ2L8 第 3 招: 原本 10 次各自一格) 一樣收, foe = target (沒有 = undefined)
export type PickChance = Extract<Chance, { what: "pick" }>;
const PICK_RUN = /^(.*?)(?:\|(a?)(\d+))?#(\d+)$/;
const runKey = (m: RegExpExecArray) => (m[3] != null ? `${m[1]}|${m[2]}${m[3]}` : m[1]!);
export function pickRuns(list: Chance[]): Map<string, { foe: number | undefined; ally: boolean; picks: PickChance[] }> {
  const all = new Map<string, { foe: number | undefined; ally: boolean; picks: PickChance[] }>();
  for (const c of list) {
    if (c.what !== "pick") continue;
    const m = PICK_RUN.exec(c.id);
    if (!m) continue;
    const key = runKey(m);
    const g = all.get(key) ?? { foe: c.target ?? (m[3] != null ? Number(m[3]) : undefined), ally: c.side === "ally" || m[2] === "a", picks: [] };
    g.picks.push(c);
    all.set(key, g);
  }
  for (const [k, g] of all) if (g.picks.length < 2) all.delete(k);
  return all;
}
export const pickRunKey = (c: Chance): string | null => {
  if (c.what !== "pick") return null;
  const m = PICK_RUN.exec(c.id);
  return m ? runKey(m) : null;
};

/** 連續攻擊的要害每一段一個事件 (sim 2026-12-18, #353 飛水手裡劍 5 段只有第 1 段要害): id = `crit|<actor>|<招>|<敵人>|hit#<第幾段>`
 *  同一招打同一隻的那幾段收成一格 —— key = id 去掉「#第幾段」; foe = 敵人 (target); hits 照第幾段排
 *  只有一段的不算 (照舊一顆開關); 舊引擎 (整招一個要害事件, 沒有 hit) 不會進來 */
const CRIT_RUN = /^(crit\|.+\|hit)#(\d+)$/;
export function critRunKey(c: Chance): string | null {
  if (c.what !== "crit" || c.hit == null) return null;
  const m = CRIT_RUN.exec(c.id);
  return m ? m[1]! : null;
}
export type CritChance = Exclude<Chance, { what: "pick" }>;
export function critRuns(list: Chance[]): Map<string, { foe: number | undefined; hits: CritChance[] }> {
  const all = new Map<string, { foe: number | undefined; hits: CritChance[] }>();
  for (const c of list) {
    const key = critRunKey(c);
    if (!key || c.what === "pick") continue;
    const g = all.get(key) ?? { foe: c.target, hits: [] };
    g.hits.push(c);
    all.set(key, g);
  }
  for (const [k, g] of all) {
    if (g.hits.length < 2) all.delete(k);
    else g.hits.sort((a, b) => (a.hit ?? 0) - (b.hit ?? 0));
  }
  return all;
}
/** 逐段要害的舊開關: 2026-12-18 以前整招一個 (`crit|<actor>|<招>|<敵人>#0`), 引擎在沒有逐段覆寫時照它套到每一段 —— 寫逐段的值時要一起拿掉 (不然改回預設改不回來) */
export const legacyCritId = (id: string): string | null => {
  const m = CRIT_RUN.exec(id);
  return m ? `${m[1]!.slice(0, -"|hit".length)}#0` : null;
};

/** 一隻一個的事件 (`status|…|<第幾隻>#<第幾次>`; proc / rank 一樣) → 以前三隻共用的那個開關 (少「|<第幾隻>」那一段)。
 *  引擎在那一隻沒有自己的值時照共用的 —— 所以動到其中一隻之前要先把共用的攤成一隻一個, 不然那一隻改回預設改不回來 */
const PER_FOE = /^((?:status|proc|rank)\|.+)\|[012]#(\d+)$/;
export function sharedFoeKeys(id: string): { old: string; each: string[] } | null {
  const m = PER_FOE.exec(id);
  return m ? { old: `${m[1]}#${m[2]}`, each: [0, 1, 2].map((f) => `${m[1]}|${f}#${m[2]}`) } : null;
}

/** 這個事件落在誰身上: 對手第幾隻 (0 中 / 1 右 / 2 左) 或我方第幾對 (ally); 不知道 = null
 *  有 target 以 target 為準; 多選一沒給 target 的照 id 最後那一段 (<第幾隻> / a<第幾對>, 可以帶 #第幾次) */
export function chanceTarget(c: Chance): { at: number; ally: boolean } | null {
  const ally = c.kind === "foe" || (c.what === "pick" && c.side === "ally");
  if (c.target != null) return { at: c.target, ally };
  if (c.what !== "pick") return null;
  const m = /\|(a?)(\d+)(?:#\d+)?$/.exec(c.id);
  return m ? { at: Number(m[2]), ally: ally || m[1] === "a" } : null;
}

/** 同一種事件落在好幾隻身上 (全體招式) 時照畫面 左 中 右 排 (引擎是 中 右 左); 我方的照隊伍順序; 不同種的照引擎給的先後
 *  12/13 使用者:「這個隨機要手動選到需要的也太難選 這種細節都幫我改好」—— 一排圖的順序跟對手那一排一樣, 才認得出是哪一隻 */
const SCREEN = [2, 0, 1];
export function screenOrder<C extends Chance>(list: C[]): C[] {
  const kindOf = (c: Chance) => (c.what === "pick" ? `pick|${c.label ?? ""}|${c.options.join("/")}` : `${c.what}|${chanceName(c)}|${c.kind ?? ""}`);
  const first = new Map<string, number>();
  list.forEach((c, k) => first.has(kindOf(c)) || first.set(kindOf(c), k));
  const pos = (c: Chance) => {
    const t = chanceTarget(c);
    if (!t) return 0;
    if (t.ally) return t.at;
    const s = SCREEN.indexOf(t.at);
    return s < 0 ? t.at : s;
  };
  return list
    .map((c, k) => ({ c, k }))
    .sort((a, b) => first.get(kindOf(a.c))! - first.get(kindOf(b.c))! || pos(a.c) - pos(b.c) || a.k - b.k)
    .map((x) => x.c);
}
/** 全體招式的同一個事件收成一顆 (2026-12-14 使用者:「如果是全體的狀態或全體的效果 UI 可以再改善一下 不然三個都寫 看起來很冗」):
 *  同一種事件 (種類 + 名字 + 對手 / 我方) 落在好幾隻身上, 而且 機率 / 開不開 / 改過沒 都一樣 → 一組 (點一下 = 一起切);
 *  有一隻不一樣 (改過其中一隻、機率不同) 那隻自己一組, 一樣的照舊收在一起 —— 不會因為一隻不同就整排攤回三顆
 *  多選一 (pick) 不收 (每一隻抽到什麼才是重點); 不知道落在誰身上的也不收
 *  照 list 的順序 (一組排在第一個成員的位置); targets 照成員順序 */
export type ChanceGroup<C extends Chance = Chance> = { members: C[]; targets: number[]; ally: boolean };
export function groupAllTargets<C extends Chance>(list: C[]): ChanceGroup<C>[] {
  const out: ChanceGroup<C>[] = [];
  const open = new Map<string, ChanceGroup<C>>();
  for (const c of list) {
    const t = chanceTarget(c);
    if (c.what === "pick" || !t) {
      out.push({ members: [c], targets: t ? [t.at] : [], ally: !!t?.ally });
      continue;
    }
    const key = `${c.what}|${chanceName(c)}|${c.kind ?? ""}|${t.ally ? "a" : "f"}|${c.p}|${c.on}|${c.set}`;
    const g = open.get(key);
    if (g && !g.targets.includes(t.at)) {
      g.members.push(c);
      g.targets.push(t.at);
      continue;
    }
    const ng: ChanceGroup<C> = { members: [c], targets: [t.at], ally: t.ally };
    open.set(key, ng);
    out.push(ng);
  }
  return out;
}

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
    case "hit": return ["命中", "未命中"];
    case "crit": return ["要害", "非要害"];
    case "para": return ["麻痺：無法行動", "正常行動"];
    case "confuse": return ["混亂自傷", "未自傷"];
    default: return ["發生", "未發生"];
  }
}

/** 不可能發生的機率事件不給開關: 變化招式 (威力 0) 沒有要害 (12/13 使用者「為什麼瞪眼有要害阿」; 引擎 sim 也在修, 這裡再擋一層) */
export function possibleChances(list: Chance[], cmd: Pick<Cmd, "sync" | "moveId">, pair: EnginePair | undefined, r?: Row | null): Chance[] {
  if (cmd.sync) return list;
  const move = playedMove(pair, cmd, r);
  const noDmg = !!move && (move.category === "status" || !(move.power > 0));
  return noDmg ? list.filter((c) => c.what !== "crit") : list;
}

/** 要不要畫成開關: 真的會擲骰的 (0 < p < 1), 或使用者改過的 (改過的一定要留著, 才改得回來) */
export function chanceShown(c: Chance): boolean {
  if (c.set) return true;
  if (c.what === "pick") return c.options.length > 1;
  return c.p > 0 && c.p < 1;
}

/** 指定這幾個事件這次算什麼 (是 / 否; 多選一 = 第幾個選項), 一次寫 (整組改回預設也是一次 = 復原一步);
 *  跟預設一樣 = 把那一鍵拿掉 (引擎就照預設) */
export function setChances(set: ChanceSet | undefined, picks: [Chance, boolean | number][]): ChanceSet | undefined {
  const next: ChanceSet = { ...(set ?? {}) };
  for (const [c, v] of picks) {
    const shared = sharedFoeKeys(c.id);
    if (shared && shared.old in next) {
      for (const k of shared.each) next[k] ??= next[shared.old]!;
      delete next[shared.old];
    }
    if (v === c.def) delete next[c.id];
    else next[c.id] = v;
    // 逐段要害: 舊的整招開關一起拿掉 (呼叫端一次送那一格的每一段, 沒動的那幾段照現在的值寫)
    const old = c.what === "crit" && c.hit != null ? legacyCritId(c.id) : null;
    if (old) delete next[old];
  }
  return Object.keys(next).length ? next : undefined;
}
/** 點一下之後的開關: 是 / 否 對調 (多選一 = 下一個) */
export function toggleChance(set: ChanceSet | undefined, c: Chance): ChanceSet | undefined {
  return setChances(set, [[c, c.what === "pick" ? (c.pick + 1) % Math.max(1, c.options.length) : !c.on]]);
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
/** 我方那一招的開關寫回 doc —— 跟 patchCmd 不一樣: 不標成「改過出招」(改的是「這次算不算中」, 不是出招順序) */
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
