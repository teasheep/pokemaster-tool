// 排軸工具: 效果區間 (spans) 與出招 (script) 的純函式 —— 排軸頁的逐招微調全部經過這裡 (tests/axis-spans.test.ts)
//
// 引擎的規則 (sim lab/axis-spans.mjs, 12/09):
//   * 引擎每一招算傷害時看到的效果 → 連續的區間 (from / to = 第幾招, 頭尾都含) = 預設
//   * 使用者動過的效果「同一個 key 全部照使用者的」(pin); 沒動過的 key 照引擎 —— 所以動一格就要把那個 key 整條釘下來
//   * value false = 這個 key 整個拿掉 (使用者把它每一格都關掉)
//   * 同一個 key 同一招只會有一個值 (領域只能有一種、天氣只能有一種…)
// 這個檔不可以標 "use client"
import type { AxisDoc } from "./doc";
import type { Cmd, Span } from "./engine-types";
import { keepEnemy, shiftFoeAfter } from "./foe-order";

/** 一欄 = 一個效果的一種值 (例: 領域 = 龍之領域 / EX 大地領域 是兩欄) */
export type SpanCol = { id: string; effect: string; value: Span["value"]; ex: boolean; label: string; lane: "field" | "circle" | "foe" | "ally" | "other" };

// ⚠ 不要用 \u0000 之類的控制字元當分隔: 這個 id 會寫進 DOM 屬性, SSR 出來的屬性會被 HTML parser 換掉, 跟 JS 裡的對不上
export const colId = (effect: string, value: Span["value"], ex?: boolean) => `${effect}|${JSON.stringify(value)}|${ex ? 1 : 0}`;
const spanCol = (s: Span) => colId(s.effect, s.value, s.ex);

export function laneOf(effect: string): SpanCol["lane"] {
  const k = effect.split(":")[0];
  if (k === "weather" || k === "terrain" || k === "zone") return "field";
  if (k === "circle") return "circle";
  if (k === "abnormal" || k === "hind" || k === "crit" || k === "special" || k === "reduce") return "foe";
  if (k === "gaugeAccel" || k === "damageField") return "ally";
  return "other";
}

/** 這個 key 有沒有被使用者釘過 */
export const isPinned = (user: Span[], effect: string) => user.some((s) => s.effect === effect);

/** 實際生效的區間: 釘過的 key 照使用者, 其他照引擎 (引擎回來的 spans 其實已經套過 pin, 這裡是給「還沒重算」的那一下用) */
export function effectiveSpans(user: Span[], engine: Span[]): Span[] {
  const pinned = new Set(user.map((s) => s.effect));
  return [...engine.filter((s) => !pinned.has(s.effect)), ...user].filter((s) => s.value !== false);
}

/** 畫面上的欄: 引擎算過的 + 使用者釘過的全部值 (關掉的那一欄也要留著, 才點得回來), 依第一次出現排 */
export function columnsOf(engine: Span[], user: Span[], known: SpanCol[] = []): SpanCol[] {
  const out = new Map<string, SpanCol & { first: number }>();
  const add = (s: Span, first: number) => {
    if (s.value === false) return;
    const id = spanCol(s);
    const cur = out.get(id);
    if (cur) cur.first = Math.min(cur.first, first);
    else out.set(id, { id, effect: s.effect, value: s.value, ex: !!s.ex, label: s.label ?? s.effect, lane: laneOf(s.effect), first });
  };
  for (const s of engine) add(s, s.from);
  for (const s of user) add(s, s.from);
  for (const c of known) if (!out.has(c.id)) out.set(c.id, { ...c, first: Number.MAX_SAFE_INTEGER });
  const order = { field: 0, circle: 1, ally: 2, foe: 3, other: 4 };
  return [...out.values()].sort((a, b) => order[a.lane] - order[b.lane] || a.first - b.first || a.label.localeCompare(b.label)).map((c) => ({ id: c.id, effect: c.effect, value: c.value, ex: c.ex, label: c.label, lane: c.lane }));
}

/** 第 i 招有沒有吃到這一欄 */
export function covers(spans: Span[], col: SpanCol, i: number): boolean {
  return spans.some((s) => s.from <= i && i <= s.to && s.effect === col.effect && spanCol(s) === col.id);
}

/** 把一欄的第 a..b 招設成吃到 (on) / 吃不到 —— 回傳新的使用者 spans (整個 key 釘下來) */
export function paint(user: Span[], engine: Span[], col: SpanCol, a: number, b: number, on: boolean, n: number): Span[] {
  if (n <= 0) return user;
  const [lo, hi] = [Math.max(0, Math.min(a, b)), Math.min(n - 1, Math.max(a, b))];
  const base = isPinned(user, col.effect) ? user.filter((s) => s.effect === col.effect) : engine.filter((s) => s.effect === col.effect);
  const arr: (Span | null)[] = Array.from({ length: n }, () => null);
  for (const s of base) {
    if (s.value === false) continue;
    for (let i = Math.max(0, s.from); i <= Math.min(n - 1, s.to); i++) arr[i] = s;
  }
  const mine: Span = { effect: col.effect, value: col.value, ...(col.ex ? { ex: true } : {}), label: col.label, from: 0, to: 0 };
  for (let i = lo; i <= hi; i++) {
    if (on) arr[i] = mine;
    else if (arr[i] && spanCol(arr[i]!) === col.id) arr[i] = null;
  }
  const rebuilt: Span[] = [];
  for (let i = 0; i < n; i++) {
    const s = arr[i];
    if (!s) continue;
    const last = rebuilt[rebuilt.length - 1];
    if (last && last.to === i - 1 && spanCol(last) === spanCol(s)) last.to = i;
    else rebuilt.push({ effect: s.effect, value: s.value, ...(s.ex ? { ex: true } : {}), ...(s.label ? { label: s.label } : {}), from: i, to: i });
  }
  const rest = user.filter((s) => s.effect !== col.effect);
  return [...rest, ...(rebuilt.length ? rebuilt : [{ effect: col.effect, value: false, label: col.label, from: 0, to: n - 1 }])];
}

/** 這個 key 回到引擎的判斷 */
export const resetEffect = (user: Span[], effect: string) => user.filter((s) => s.effect !== effect);

// ── 出招 ──
/** 影片上的敵方出招拿掉 (敵方改照 AI) —— 換掉 / 拿掉一對拍組才會: 那已經不是影片那一隊了 */
function dropEnemy(doc: AxisDoc): AxisDoc {
  const rest: AxisDoc = { ...doc };
  delete rest.enemy;
  delete rest.enemyEdited;
  return { ...rest, script: dropPt(rest.script, 0) };
}
/** 第 from 招 (含) 之後的「影片上幾秒按下去」拿掉: 前面的出招改了, 後面就不是影片上那個時間了 (前面的照留; 影片對照用的 vt 不送引擎, 照舊跟著那一招) */
function dropPt(script: Cmd[], from: number): Cmd[] {
  if (!script.some((c, i) => i >= from && c.pt != null)) return script;
  return script.map((c, i) => {
    if (i < from || c.pt == null) return c;
    const { pt: _pt, ...rest } = c; // eslint-disable-line @typescript-eslint/no-unused-vars
    return rest;
  });
}
/** 加 / 刪 / 移 / 改一招: 影片上的敵方出招留著 (12/23 使用者:「有影片就照影片」; 以前整串丟掉改照 AI, 改一招時間就比影片快 7–11 秒) */
const keep = (doc: AxisDoc): AxisDoc => (doc.enemy ? (keepEnemy(doc) ?? dropEnemy(doc)) : doc);
//   出招一改: 區間與敵方的位置跟著挪 (效果是看時間的, 位置 ≈ 時間)

/** 在第 k 招前面插一招 (k = 長度 = 加在最後); 加在最後時, 一路蓋到最後一招的效果會延伸到新的這一招 */
export function insertCmd(doc: AxisDoc, k: number, cmd: Cmd): AxisDoc {
  const n = doc.script.length, at = Math.max(0, Math.min(n, k));
  doc = shiftFoeAfter(keep(doc), { insert: at }); // 對手的招移過的位置跟著挪 (foe-order.ts)
  const spans = doc.spans.map((s) =>
    at === n ? (s.to === n - 1 ? { ...s, to: n } : s) : { ...s, from: s.from >= at ? s.from + 1 : s.from, to: s.to >= at ? s.to + 1 : s.to },
  );
  return { ...doc, script: dropPt([...doc.script.slice(0, at), cmd, ...doc.script.slice(at)], at), spans };
}

export function removeCmd(doc: AxisDoc, k: number): AxisDoc {
  if (k < 0 || k >= doc.script.length) return doc;
  doc = shiftFoeAfter(keep(doc), { remove: k });
  const n = doc.script.length - 1;
  const spans = doc.spans
    .map((s) => ({ ...s, from: s.from > k ? s.from - 1 : s.from, to: s.to >= k ? s.to - 1 : s.to }))
    .filter((s) => s.to >= s.from && n > 0)
    .map((s) => ({ ...s, to: Math.min(s.to, n - 1) }));
  return { ...doc, script: dropPt(doc.script.filter((_, i) => i !== k), k), spans };
}

/** 換位置 (a → b); 區間照位置不動 */
export function moveCmd(doc: AxisDoc, a: number, b: number): AxisDoc {
  const n = doc.script.length;
  if (a === b || a < 0 || b < 0 || a >= n || b >= n) return doc;
  const s = [...doc.script];
  const [c] = s.splice(a, 1);
  s.splice(b, 0, c);
  return { ...keep(doc), script: dropPt(s, Math.min(a, b)) };
}

/** 改一招的旗標 (undefined = 拿掉那個旗標) */
export function patchCmd(doc: AxisDoc, k: number, patch: Partial<Record<keyof Cmd, unknown>>): AxisDoc {
  if (k < 0 || k >= doc.script.length) return doc;
  const c: Record<string, unknown> = { ...doc.script[k] };
  for (const [key, v] of Object.entries(patch)) {
    if (v === undefined || v === null || (v === false && key !== "crit")) delete c[key];
    else c[key] = v;
  }
  return { ...keep(doc), script: doc.script.map((x, i) => (i === k ? (c as Cmd) : x)) };
}

/** 換掉一對: 招式不一樣了, 那一對原本的出招拿掉 (位置與其他人的出招不動) */
export function replacePair(doc: AxisDoc, k: number, id: string): AxisDoc {
  let d: AxisDoc = dropEnemy(doc);
  for (let i = d.script.length - 1; i >= 0; i--) if (d.script[i].actor === k) d = removeCmd(d, i);
  return { ...d, team: d.team.map((p, i) => (i === k ? { id, state: null, grid: null, gear: null } : p)) };
}

/** 拿掉一對: 那一對的出招一起拿掉 (拿掉 = 後面的人往前補, actor 跟著改) */
export function removePair(doc: AxisDoc, k: number): AxisDoc {
  let d: AxisDoc = dropEnemy(doc);
  for (let i = d.script.length - 1; i >= 0; i--) if (d.script[i].actor === k) d = removeCmd(d, i);
  return {
    ...d,
    team: d.team.filter((_, i) => i !== k),
    orders: [],
    script: d.script.map((c) => (c.actor > k ? { ...c, actor: c.actor - 1 } : c)),
  };
}
