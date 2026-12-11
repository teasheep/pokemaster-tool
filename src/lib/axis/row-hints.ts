// 排軸頁出招列表: 一招「到底有沒有這種可能」(2026-12-11 使用者:「很多效果如果拍組沒有不需要顯示讓他加」
//   「對面麻痺不能動那要先前面有某一張讓他麻痺才可以」)
//   - 機率效果: 引擎給 rows[i].procs 就照它 (招式本身的 + 被動的, sim ec576aff); 舊版引擎沒有這一欄 → 讀招式說明裡的「有 X% 的機率會…」(遊戲文字固定是這個句型)
//   - 麻痺: 道館戰這類模式引擎只給提示 (rows[i].paraP = 可能麻痺中的機率, paraBy = 誰的哪一招), 開關只在這種時候 (或已經勾了) 出現
//   - 天氣 / 場地 / 領域 / 鬥陣: rows[i].fx 翻成一句話 (不寫秒數) —— 使用者問的「一般的重開就會重算 / EX 的情況下繼續開就會加算」就是 refresh / exExtend
//   這個檔不可以標 "use client" (測試會 import)
import type { Row, RowFx, RowProc } from "./engine-types";

export type Proc = { name: string; p: number; passive?: boolean; source?: string };

/** 「讓對手陷入畏縮狀態」→「畏縮」; 「降低對手的特防1階段」→「特防↓」 */
function shortEffect(s: string): string {
  const t = s.replace(/\s+/g, "");
  let m = t.match(/陷入(.+?)狀態/);
  if (m) return m[1]!;
  m = t.match(/降低(?:對手|自己)?的?(.+?)\d*階段/);
  if (m) return `${m[1]!.replace(/、/g, "")}↓`;
  m = t.match(/提高(?:自己|全體己方|隊友)?的?(.+?)\d*階段/);
  if (m) return `${m[1]!.replace(/、/g, "")}↑`;
  return t.slice(0, 8);
}

/** 招式說明裡的機率效果 (「有30%的機率會讓對手陷入畏縮狀態」) */
export function procsFromDesc(desc: string | null | undefined): Proc[] {
  const out: Proc[] = [];
  for (const m of String(desc ?? "").matchAll(/有\s*(\d+)\s*%\s*的機率(?:會)?([^。]+)/g)) {
    const p = Number(m[1]) / 100;
    if (p > 0 && p < 1) out.push({ name: shortEffect(m[2]!), p });
  }
  return out;
}

/** 引擎的一項 → 畫面上的: 「對手畏縮」→「畏縮」
 *  被動: effect 具體 (「對手畏縮」) 就寫它; effect 只是「追加效果」這種泛稱時, 寫被動本身的名字 (name =「驅勁能量：招式後招式次數回復2」→ 冒號後面那段)
 *  完整的 name 留給 title */
function fromEngine(x: RowProc): Proc {
  const strip = (s: string) => s.replace(/^對手的?/, "").trim();
  let what = strip(x.name);
  if (x.passive) {
    const own = x.name.includes("：") ? x.name.slice(x.name.lastIndexOf("：") + 1) : x.name;
    what = x.effect && !/^追加效果$/.test(x.effect) ? strip(x.effect) : strip(own);
  }
  return { name: what || x.name, p: x.p, ...(x.passive ? { passive: true, source: x.name } : {}) };
}

/** 這一招的機率效果: 引擎有給就照引擎 (含被動), 沒給就讀說明 */
export function procsOf(r: Pick<Row, "procs"> | null | undefined, desc: string | null | undefined): Proc[] {
  return Array.isArray(r?.procs) ? r.procs.filter((x) => x && x.p > 0 && x.p < 1).map(fromEngine) : procsFromDesc(desc);
}

/** 開關上的字: 「畏縮 30%」/「畏縮 30% · 防禦↓ 20%」(同名同機率的併成一個) */
export function procLabel(ps: Proc[]): string {
  return [...new Set(ps.map((x) => `${x.name} ${Math.round(x.p * 100)}%`))].join(" · ");
}

/** 這個效果跟這一招有沒有關係 (rows[i].uses; 沒有這一欄 = 舊引擎, 一律當作有關) —— 沒關係的「差一點」/「吃到的效果」不列 */
export function usesEffect(uses: readonly string[] | null | undefined, effect: string): boolean {
  return !uses || uses.includes(effect);
}

export type ParaHint = { label: string; p: number; foe?: number; move?: string; tMs?: number };

/** 麻痺的提示 (只有引擎給 paraP 的模式): 「可能麻痺 30%」/「麻痺中」; 真的會麻痺的模式 (沒有 paraP) 回 null */
export function paraHint(r: Pick<Row, "para" | "paraP" | "paraBy"> | null | undefined): ParaHint | null {
  if (!r?.para || r.paraP == null || !Number.isFinite(r.paraP) || r.paraP <= 0) return null;
  const p = Math.min(1, r.paraP);
  const pct = Math.min(99, Math.max(1, Math.round(p * 100)));
  const by = r.paraBy;
  return {
    label: p >= 1 ? "麻痺中" : `可能麻痺 ${pct}%`,
    p,
    ...(by ? { foe: by.foe, move: by.move, tMs: Number.isFinite(by.t) ? by.t * 1000 : undefined } : {}),
  };
}

/** 這一招讓天氣 / 場地 / 領域 / 鬥陣怎麼了 (不寫秒數; name 本來就帶「EX」) */
export function fxText(f: RowFx): string {
  switch (f.op) {
    case "open": return `開 ${f.name}`;
    case "refresh": return `${f.name} 重新計時`;
    case "keep": return `${f.name} 沒重算`;
    case "exExtend":
    case "extend": return `${f.name} 延長`;
    case "replace": return `換成 ${f.name}`;
    case "fail": return `${f.name} 沒開成`;
    default: return f.name;
  }
}

/** 滑過去看得到的那一句 (為什麼) */
export function fxWhy(f: RowFx): string {
  switch (f.op) {
    case "open": return "原本沒有, 開了";
    case "refresh": return "同一種再開一次: 重新計時";
    case "keep": return "同一種再開一次, 但原本的剩得比較久: 沒變";
    case "exExtend": return "EX 期間補上同一種的一般版: EX 延長";
    case "extend": return "6★EX 首次拍招: 延長剩下的時間";
    case "replace": return f.from ? `原本是 ${f.from}` : "換掉原本的";
    case "fail": return f.why === "ex" ? "EX 期間放別種的一般版: 開不了" : f.why === "locked" ? "這時候禁止變更" : "沒開成";
    default: return "";
  }
}
