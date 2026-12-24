// 道館戰的「開場狀態」(上一位接力留下來的 + 聲援) —— 排軸頁的開場狀態 modal 用
//   2026-12-11 使用者:「道館戰可以預先輸入敵人的狀態之類的」
//   引擎那一邊是 poma-sim src/modes/gym-battle.js 的 cleanCarry: 每一隻 (順序 = 中 / 右 / 左) 的
//   HP% / 能力階段 (±6) / 屬性抵抗 (−1..−3, key 是屬性繁中名) / 狀態 (異常只會有一種; 妨害 / 爆擊可以同時)
//   這裡的值域跟它逐字對齊 (tests/axis-carry.test.ts 釘住); 引擎會再洗一次, 這裡洗是為了「沒設定 = null」不留空物件
//   這個檔不可以標 "use client" (測試與 server 都會 import)
import type { CarryStat, GymCarry } from "./engine-types";
import { hpPctShown } from "./hp";

/** 畫面上給調的能力 (遊戲能力變化的順序); 要害階段 (ct) 引擎收, 但那是敵方打我方的要害, 不影響這邊的分數 → 不給調 */
export const CARRY_STATS: readonly (readonly [CarryStat, string])[] = [
  ["atk", "攻擊"], ["def", "防禦"], ["spa", "特攻"], ["spd", "特防"], ["spe", "速度"], ["acc", "命中"], ["eva", "閃避"],
];
/** 異常 (同時只會有一種) */
export const CARRY_AILMENTS = ["灼傷", "麻痺", "冰凍", "劇毒", "中毒", "睡眠"] as const;
/** 妨害 (可以同時) */
export const CARRY_HINDRANCES = ["混亂", "束縛", "畏縮"] as const;
/** 爆擊狀態 (可以同時): 引擎的名字 → 畫面上的名字 (遊戲:「物理招式爆擊狀態」) */
export const CARRY_CRIT: readonly (readonly [string, string])[] = [["物理爆傷", "物理爆擊"], ["特殊爆傷", "特殊爆擊"], ["拍招爆傷", "拍招爆擊"]];
export const ALL_CARRY_STATUSES: readonly string[] = [...CARRY_AILMENTS, ...CARRY_HINDRANCES, ...CARRY_CRIT.map(([k]) => k)];
/** 引擎的屬性名 (rebuffs 的 key), 索引 = 引擎的屬性編號 */
export const CARRY_TYPE_ZH = ["", "一般", "火", "水", "電", "草", "冰", "格鬥", "毒", "地面", "飛行", "超能力", "蟲", "岩石", "幽靈", "龍", "惡", "鋼", "妖精"] as const;

/** 星晶 (太樂巴戈斯): 不是 18 屬性之一, 只有招式與抵抗會用到; 引擎編號 99 */
export const STELLAR = { id: 99, zh: "星晶" } as const;
/** 屬性抵抗的 key ↔ 引擎編號 (18 屬性 + 星晶); 不認得 = null */
export const rebuffZh = (id: number): string | null => (id === STELLAR.id ? STELLAR.zh : CARRY_TYPE_ZH[id] || null);
export const rebuffId = (zh: string): number | null => {
  if (zh === STELLAR.zh) return STELLAR.id;
  const i = CARRY_TYPE_ZH.indexOf(zh as never);
  return i > 0 ? i : null;
};

const clampInt = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(v))));

/** 一隻洗乾淨: 滿血 / 0 階 / 沒有的狀態都拿掉 */
export function cleanFoeCarry(c: GymCarry | null | undefined): GymCarry {
  if (!c || typeof c !== "object") return {};
  const o: GymCarry = {};
  if (c.hpPct != null && Number.isFinite(Number(c.hpPct))) {
    const hp = Math.max(0, Math.min(100, Number(c.hpPct)));
    if (hp < 100) o.hpPct = hp;
  }
  const stats = new Set<string>([...CARRY_STATS.map(([k]) => k), "ct"]);
  const ranks = Object.fromEntries(
    Object.entries(c.ranks ?? {}).filter(([k, v]) => stats.has(k) && Number.isFinite(Number(v)) && Math.round(Number(v)) !== 0).map(([k, v]) => [k, clampInt(v, -6, 6)]),
  );
  if (Object.keys(ranks).length) o.ranks = ranks;
  const rebuffs = Object.fromEntries(
    Object.entries(c.rebuffs ?? {}).filter(([k, v]) => rebuffId(k) != null && Number.isFinite(Number(v)) && Number(v) < 0).map(([k, v]) => [k, clampInt(v, -3, -1)]),
  );
  if (Object.keys(rebuffs).length) o.rebuffs = rebuffs;
  // 異常只留最後一個 (引擎也是後面的蓋掉前面的)
  const st = [...new Set((c.statuses ?? []).map(String).filter((x) => ALL_CARRY_STATUSES.includes(x)))];
  const ail = st.filter((x) => (CARRY_AILMENTS as readonly string[]).includes(x));
  const kept = st.filter((x) => !(CARRY_AILMENTS as readonly string[]).includes(x));
  if (ail.length) kept.unshift(ail[ail.length - 1]!);
  if (kept.length) o.statuses = kept;
  return o;
}

/** 整份洗乾淨: 每一隻都沒設定 = null (doc 裡就不留這一欄的內容) */
export function cleanCarry(carry: (GymCarry | null | undefined)[] | null | undefined, n: number): GymCarry[] | null {
  if (!Array.isArray(carry)) return null;
  const out = Array.from({ length: Math.max(0, Math.min(3, n)) }, (_, i) => cleanFoeCarry(carry[i]));
  return out.some((o) => Object.keys(o).length) ? out : null;
}

/** 換掉某一隻 (其他隻不動) */
export function setFoeCarry(carry: GymCarry[] | null | undefined, n: number, foe: number, next: GymCarry): GymCarry[] | null {
  const arr = Array.from({ length: Math.max(n, foe + 1) }, (_, i) => (i === foe ? next : carry?.[i] ?? {}));
  return cleanCarry(arr, n);
}

/** 異常是單選: 點同一個 = 拿掉, 點別的 = 換掉; 妨害 / 爆擊是多選 */
export function toggleStatus(cur: string[] | undefined, s: string): string[] {
  const list = cur ?? [];
  if (list.includes(s)) return list.filter((x) => x !== s);
  if ((CARRY_AILMENTS as readonly string[]).includes(s)) return [s, ...list.filter((x) => !(CARRY_AILMENTS as readonly string[]).includes(x))];
  return [...list, s];
}

/** HP: 0 = 已經倒下 (接力時上一位打倒的那隻) */
const hpText = (hp: number) => (hp <= 0 ? "倒下" : `${hpPctShown(hp)}%`);

const statusLabel = (s: string) => CARRY_CRIT.find(([k]) => k === s)?.[1] ?? s;

/** 排軸頁最上面那一行用的短版: 只寫 HP 與狀態, 能力 / 抵抗有改的話後面一個「等」(完整的在 title) */
export function foeCarryShort(c: GymCarry | null | undefined): string[] {
  const o = cleanFoeCarry(c);
  const parts: string[] = [];
  if (o.hpPct != null) parts.push(hpText(o.hpPct));
  for (const s of o.statuses ?? []) parts.push(statusLabel(s));
  if (o.ranks || o.rebuffs) parts.push(parts.length ? "等" : "能力變化");
  return parts;
}

/** 一隻的摘要 (「60% 麻痺 防禦−2 電抵抗−3」), 沒設定 = 空陣列 */
export function foeCarryParts(c: GymCarry | null | undefined): string[] {
  const o = cleanFoeCarry(c);
  const parts: string[] = [];
  if (o.hpPct != null) parts.push(hpText(o.hpPct));
  for (const s of o.statuses ?? []) parts.push(statusLabel(s));
  for (const [k, label] of CARRY_STATS) {
    const v = o.ranks?.[k];
    if (v) parts.push(`${label}${v > 0 ? "+" : "−"}${Math.abs(v)}`);
  }
  for (const [t, v] of Object.entries(o.rebuffs ?? {})) parts.push(`${t}抵抗−${Math.abs(v)}`);
  return parts;
}
