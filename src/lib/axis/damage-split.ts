// 排軸清單展開的傷害明細 (2026-12-19 使用者:「在軸的UI上 分出哪些是物理傷害 哪些是特殊傷害 然後分別對三隻造成了多少傷害」
//   「還有我方的三隻分別出了多少傷害跟比例」「把軸展開 然後跟點進去 有一點分別」「讓物理特殊也變成可以篩選的狀態」)
//   一份軸算一次存進 axes.stats (0094): 清單直接畫, 篩選 (物理 / 特殊 / 混合) 與排序也吃它 —— 不用每一列叫一次引擎
//   每一列是物理還是特殊 = 引擎的 rows[i].cat (poma-sim 12/19; 蓄力放出 / 極巨招看實際那一招, 拍招看那一對的拍招)
//   ⚠ 這個檔不可以標 "use client", 也不可以有 runtime import —— 補資料的腳本 / publish.mjs 用 node 直接 import 這個 .ts
import type { EngineResult, Row } from "./engine-types";

/** [低, 高, 期望]: 低 / 高 = 每一列 perLo / perHi 的加總 (跟總分區間同一個算法), 期望 = per 的加總 (比例照它算) */
export type Dmg3 = [number, number, number];
/** p = 物理, s = 特殊 */
export type Split = { p: Dmg3; s: Dmg3 };
export type AxisStats = {
  v: 1;
  /** 全部 */
  all: Split;
  /** 打到第 k 隻 (引擎的 foe index: 0 = 中, 1 = 右, 2 = 左; 單體關只有一隻) */
  foes: Split[];
  /** 我方第 k 對 (doc.team 的順序) */
  pairs: Split[];
  /** 我方第 k 對打第 i 隻: pf[k][i] (單體關 = 每一對只有一格) */
  pf: Split[][];
  /** 道館戰的分 (打倒分數 / 照打掉的血量; 12/23 首頁跟排軸頁一樣寫分) */
  pts?: number;
  /** 打出來的是什麼屬性: [屬性編號, 期望傷害], 多的在前 (12/27 使用者:「主要還是看他打的是什麼屬性傷害」); 舊的那一份沒有 = 要重算 */
  ty?: [number, number][];
};
export type DamageClass = "physical" | "special" | "mixed";
export const DAMAGE_CLASSES: readonly DamageClass[] = ["physical", "special", "mixed"];

/** 少的那一邊 < 這個比例 = 算多的那一邊 (物理 / 特殊); 兩邊差不多才是混合
 *  12/19 使用者:「要兩邊差不多才能算混合 如果只有一點點就沒關係」(第一版是 10%: 草 15.5% 特殊 / 幽靈 16.4% 物理 都被算成混合)。
 *  線畫在 1/3: 現有的軸少的那一邊不是 0–16% 就是 37–44% (飛行 44%), 中間本來就空著 */
export const MINOR_SHARE = 1 / 3;

const zero = (): Dmg3 => [0, 0, 0];
const split0 = (): Split => ({ p: zero(), s: zero() });
const add = (a: Dmg3, lo: number, hi: number, mid: number) => {
  a[0] += lo;
  a[1] += hi;
  a[2] += mid;
};
const round = (s: Split): Split => ({ p: s.p.map(Math.round) as Dmg3, s: s.s.map(Math.round) as Dmg3 });

/** 一列打到每一隻的 [低, 高, 期望] (perLo / perHi 沒有 = 有限 HP 被封頂的那幾列: 照整列的 lo / hi 比例分) */
function perFoe(r: Row): [number, number, number][] {
  const per = r.per?.length ? r.per : [r.dmg];
  const ratio = (x: number | null | undefined) => (x != null && r.dmg > 0 ? x / r.dmg : 1);
  return per.map((d, k) => [r.perLo?.[k] ?? d * ratio(r.lo), r.perHi?.[k] ?? d * ratio(r.hi), d]);
}

/** 引擎的結果 → 傷害明細; 沒有傷害 / 舊引擎 (每一列都沒有 cat) = null */
export function damageSplit(result: (Pick<EngineResult, "rows"> & { gym?: { points?: number } | null }) | null | undefined, nPairs = 3): AxisStats | null {
  if (!result?.rows?.length) return null;
  const hit = result.rows.filter((r) => r.dmg > 0 || r.per?.some((d) => d > 0));
  if (!hit.length || !hit.some((r) => r.cat)) return null;
  const all = split0();
  const foes: Split[] = [];
  const pairs: Split[] = Array.from({ length: nPairs }, split0);
  const pf: Split[][] = Array.from({ length: nPairs }, () => []);
  for (const r of hit) {
    if (!r.cat) continue;
    const key = r.cat === "physical" ? "p" : "s";
    const per = perFoe(r);
    while (foes.length < per.length) foes.push(split0()); // 多體關: per 的長度 = 對手幾隻 (沒被打到的那隻也留一格 0)
    per.forEach(([lo, hi, mid], k) => {
      if (!(mid > 0 || hi > 0)) return;
      add(all[key], lo, hi, mid);
      add(foes[k][key], lo, hi, mid);
      if (pairs[r.actor]) {
        add(pairs[r.actor][key], lo, hi, mid);
        const row = pf[r.actor];
        while (row.length <= k) row.push(split0());
        add(row[k][key], lo, hi, mid);
      }
    });
  }
  // 屬性 = 引擎的 rows[i].ty (被動換屬性 / 太晶 / 變成對手弱點都算在裡面); 星晶算一般 —— 規則「僅限一般屬性」也收它
  const by = new Map<number, number>();
  for (const r of hit) if (r.ty) by.set(r.ty === 99 ? 1 : r.ty, (by.get(r.ty === 99 ? 1 : r.ty) ?? 0) + perFoe(r).reduce((a, x) => a + x[2], 0));
  const ty = [...by].map(([k, n]): [number, number] => [k, Math.round(n)]).sort((a, b) => b[1] - a[1]);
  const pts = result.gym?.points;
  return { v: 1, all: round(all), foes: foes.map(round), pairs: pairs.map(round), pf: pf.map((xs) => xs.map(round)), ...(pts != null ? { pts: Math.round(pts) } : {}), ...(ty.length ? { ty } : {}) };
}

/** 讀回來的 jsonb 不保證形狀 (手改 / 舊版): 讀不懂 = null */
export function readStats(x: unknown): AxisStats | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Partial<AxisStats>;
  const d3 = (a: unknown): a is Dmg3 => Array.isArray(a) && a.length === 3 && a.every((n) => typeof n === "number" && Number.isFinite(n));
  const sp = (s: unknown): s is Split => !!s && typeof s === "object" && d3((s as Split).p) && d3((s as Split).s);
  if (o.v !== 1 || !sp(o.all) || !Array.isArray(o.foes) || !o.foes.every(sp) || !Array.isArray(o.pairs) || !o.pairs.every(sp)) return null;
  const pf = Array.isArray(o.pf) && o.pf.every((xs) => Array.isArray(xs) && xs.every(sp)) ? o.pf.slice(0, 3).map((xs) => xs.slice(0, 3)) : [];
  const ty = Array.isArray(o.ty) ? o.ty.filter((x) => Array.isArray(x) && x.length === 2 && x.every((n) => typeof n === "number" && n >= 0) && x[0] <= 18) : [];
  return { v: 1, all: o.all, foes: o.foes.slice(0, 3), pairs: o.pairs.slice(0, 3), pf, ...(typeof o.pts === "number" && Number.isFinite(o.pts) ? { pts: o.pts } : {}), ...(ty.length ? { ty } : {}) };
}

/** 一格的合計 (物理 + 特殊) */
export const sum = (s: Split): Dmg3 => [s.p[0] + s.s[0], s.p[1] + s.s[1], s.p[2] + s.s[2]];

/** 物理 / 特殊 / 混合 (照期望值; 沒有傷害 = null) */
export function damageClass(st: AxisStats | null | undefined): DamageClass | null {
  if (!st) return null;
  const p = st.all.p[2], s = st.all.s[2], t = p + s;
  if (!(t > 0)) return null;
  if (s / t < MINOR_SHARE) return "physical";
  if (p / t < MINOR_SHARE) return "special";
  return "mixed";
}

/** 這份軸是什麼屬性 (編號): 打最多的那一個; 第二多的也有 1/3 = 兩個都算 */
export function damageTypeIds(st: AxisStats | null | undefined): number[] {
  const t = st?.ty ?? [], all = t.reduce((a, x) => a + x[1], 0);
  return t.slice(0, 2).filter((x, k) => !k || x[1] / all >= MINOR_SHARE).map((x) => x[0]);
}

export const DAMAGE_CLASS_LABELS: Record<DamageClass, string> = { physical: "物理", special: "特殊", mixed: "混合" };
