// 對手行動的上下順序 (2026-12-13 使用者:「時機 那個詞跟邏輯也很怪 不需要吧 就讓使用者可以手動調整對手的招式上下就好」)
//   after = k: 這個對手行動排在我方第 k 招之後、第 k+1 招之前 (−1 = 開場) —— 是順序不是秒數 (sim API 草案 xlwf, 引擎 7e64b713)
//   影片軸存在 doc.enemy[j].after (使用者移過的那一筆 pinned), AI 軸存在 doc.enemyEdit[].after (只有移過的那幾格)
//   上 / 下 = 跨過我方的一招; 對手之間的先後不給換 (AI 的輪序 中右中左 換不了; 影片照影片)
//   這個檔不可以標 "use client" (doc.ts 的 enemyForRun 用它, server 也 import)
import type { AxisDoc } from "./doc";
import type { EnemyCmd, EnemyEdit, FoeAdd } from "./engine-types";

/** 我方插一招 / 刪一招之後, 錨點跟著挪 (sim 草案 §4):
 *  插在第 i 招 (新的變成第 i 招) = after ≥ i 的 +1; 刪第 i 招 = after ≥ i 的 −1 (== i 的變成接在前一招後面, 最小 −1)
 *  我方的招上下換位置不動錨點 (照位置) */
export type FoeShift = { insert: number } | { remove: number };
const shiftOne = (a: number, op: FoeShift) => ("insert" in op ? (a >= op.insert ? a + 1 : a) : a >= op.remove ? Math.max(-1, a - 1) : a);
export function shiftFoeAfter(doc: AxisDoc, op: FoeShift): AxisDoc {
  const fix = <T extends { after?: number }>(xs: T[] | undefined): T[] | undefined => xs?.map((x) => (x.after == null ? x : { ...x, after: shiftOne(x.after, op) }));
  const out: AxisDoc = { ...doc };
  if (doc.enemy) out.enemy = fix(doc.enemy)!.map((e) => (e.home ? { ...e, home: { ...e.home, after: shiftOne(e.home.after, op) } } : e));
  if (doc.enemyEdit) out.enemyEdit = fix(doc.enemyEdit);
  if (doc.foeAdds) out.foeAdds = fix(doc.foeAdds);
  return out;
}

// ── AI 軸 ──
/** 拿掉第 foe 隻的第 n 次 (引擎 remove: 整格不動; 12/14 使用者「可以自己根據這個關卡的對手技能增加或減少對面的出招」) —— 那一格原本改的招式 / 位置一起丟 */
export function removeAiFoe(doc: AxisDoc, foe: number, n: number): AxisDoc {
  const rest = (doc.enemyEdit ?? []).filter((x) => !(x.foe === foe && x.n === n));
  return { ...doc, enemyEdit: [...rest, { foe, n, remove: true as const }].sort((a, b) => a.foe - b.foe || a.n - b.n) };
}
/** 多加一動: 排在我方第 after 招之後; id 照順序編 (a1, a2…; 刪過的號碼不重用) */
export function addAiFoe(doc: AxisDoc, foe: number, moveId: number, after: number): AxisDoc {
  const list = doc.foeAdds ?? [];
  const next = Math.max(0, ...list.map((a) => Number(/^a(\d+)$/.exec(a.id)?.[1] ?? 0))) + 1;
  return { ...doc, foeAdds: [...list, { foe, moveId, after, id: `a${next}` }] };
}
/** 多加的那一動: 拿掉 / 換位置 (拖曳) */
export function removeAiFoeAdd(doc: AxisDoc, id: string): AxisDoc {
  const foeAdds = (doc.foeAdds ?? []).filter((a) => a.id !== id);
  const out: AxisDoc = { ...doc, foeAdds };
  if (!foeAdds.length) delete out.foeAdds;
  return out;
}
export function moveAiFoeAdd(doc: AxisDoc, id: string, after: number): AxisDoc {
  return { ...doc, foeAdds: (doc.foeAdds ?? []).map((a): FoeAdd => (a.id === id ? { ...a, after } : a)) };
}
/** 第 foe 隻第 n 次排在我方第 after 招之後; null = 改回照 AI 的時間 (那一筆沒有改招式就整筆拿掉) */
export function setFoeAfter(doc: AxisDoc, foe: number, n: number, after: number | null): AxisDoc {
  const list = doc.enemyEdit ?? [];
  const cur = list.find((x) => x.foe === foe && x.n === n);
  const rest = list.filter((x) => x !== cur);
  let next: EnemyEdit | null;
  if (after == null) {
    const { after: _drop, ...r } = cur ?? { foe, n }; // eslint-disable-line @typescript-eslint/no-unused-vars
    next = r.moveId != null || r.skip || r.target != null ? r : null;
  } else next = { ...(cur ?? { foe, n }), after };
  const all = next ? [...rest, next].sort((a, b) => a.foe - b.foe || a.n - b.n) : rest;
  const out: AxisDoc = { ...doc, enemyEdit: all };
  if (!all.length) delete out.enemyEdit;
  return out;
}
/** 這一格改過招式 (麻痺 / 畏縮沒動也算) —— 只移了位置的不算 (「已改 / 沒生效」只講招式) */
export const editsMove = (e: EnemyEdit | undefined): boolean => !!e && (e.moveId != null || !!e.skip);

// ── 影片軸 ──
/** 影片上每一動的 after 照影片秒數推 (我方每一招都有 vt 才推得出來): 影片上牠出手前我方已經按了幾招 − 1 */
export function vtAfters(doc: Pick<AxisDoc, "enemy" | "script" | "vtKind">): number[] | null {
  if (doc.vtKind === "press") return null; // 按下去的時間比出手早, 推出來會差一兩動 (這些軸的 after 都是影片工具存好的)
  const vts = doc.script.map((c) => c.vt);
  if (!doc.enemy?.length || !vts.length || vts.some((t) => t == null)) return null;
  return doc.enemy.map((e) => vts.filter((t) => t! < e.t).length - 1);
}
/** 使用者移過 (有一筆 pinned) 而且每一筆都存了 after = 照存的; 沒移過就不看存的 (sim 直接寫進 doc 的 after 跟 vt 推的有一份不一樣, 不能默默換掉既有的分數) */
export function movedAfters(doc: Pick<AxisDoc, "enemy" | "enemyEdited">): number[] | null {
  const e = doc.enemy;
  if (!e?.length || !(doc.enemyEdited || e.some((x) => x.pinned)) || !e.every((x) => Number.isInteger(x.after) && x.after! >= -1)) return null;
  return e.map((x) => x.after!);
}

/** 把每一動現在的位置記成「原本的位置」(home); 記過的 / 自己加的不動 —— 影片軸讀進來時就記 (doc.ts docFromVideo), 沒記過的在第一次移之前記。
 *  12/30: 「照影片」以前用影片秒數推位置, 但軸庫有 265 份對手的秒數跟我方對不上 (分數只看 after 不看秒數), 按了會放到別的地方。
 *  ⚠ 軸庫的對手幾乎每一筆都標了 pinned (= 照存的 after), pinned 不代表使用者移過 */
const stampHomes = (list: EnemyCmd[], at: readonly number[]): EnemyCmd[] =>
  list.map((e, k) => {
    if (e.home || e.added) return e;
    // 欄位順序跟 doc.ts cleanEnemy 一樣 (排軸頁用 JSON 比「未儲存」: 還原之後要一字不差)
    const { after, pinned, ...rest } = e;
    return { ...rest, home: { after: at[k]!, seq: k, ...(pinned ? { pin: true as const } : {}) }, ...(after != null ? { after } : {}), ...(pinned ? { pinned } : {}) };
  });
/** 影片軸讀進來: 記住每一動的位置 (位置推不出來 = 原樣) */
export function withHomes(doc: AxisDoc): AxisDoc {
  const list = doc.enemy;
  if (!list?.length) return doc;
  const at = movedAfters(doc) ?? vtAfters(doc) ?? (list.every((e) => Number.isInteger(e.after)) ? list.map((e) => e.after!) : null);
  return at ? { ...doc, enemy: stampHomes(list, at) } : doc;
}
/** 需要回影片軸查原本的位置嗎: 12/30 以前存的軸 (標了 pinned 卻沒有 home, 看不出是影片本來就標的還是使用者移過) */
export const needsHomes = (doc: Pick<AxisDoc, "enemy">): boolean => !!doc.enemy?.some((e) => e.pinned && !e.added && !e.home);
/** 舊的已存軸: 照影片軸那一份 (from = docFromVideo) 補上原本的位置。同一動 = 同一隻 / 同一招 / 同一個秒數; 對不到的不補 (canResetFoe 照舊用秒數推)。
 *  影片第 k 招之後 → 現在的第幾招之後: 影片前 k 招還在的有幾招 (照 actor / 招式 / 秒數對), 就接在現在有秒數的第幾招後面 (自己加的沒有秒數, 不算) */
export function homesFromVideo(doc: AxisDoc, from: AxisDoc): AxisDoc {
  if (!doc.enemy || !from.enemy || from.script.some((c) => c.vt == null)) return doc;
  const cmdKey = (c: AxisDoc["script"][number]) => `${c.actor}|${c.sync ? "s" : (c.moveId ?? "")}|${c.vt}`;
  const left = new Map<string, number>();
  for (const c of doc.script) if (c.vt != null) left.set(cmdKey(c), (left.get(cmdKey(c)) ?? 0) + 1);
  let n = 0;
  const upto = from.script.map((c) => {
    const have = left.get(cmdKey(c)) ?? 0;
    if (have) {
      left.set(cmdKey(c), have - 1);
      n++;
    }
    return n;
  });
  const at = doc.script.flatMap((c, i) => (c.vt == null ? [] : [i]));
  const place = (after: number) => {
    const k = after < 0 ? 0 : (upto[Math.min(after, upto.length - 1)] ?? 0);
    return k ? at[k - 1]! : -1;
  };
  const foeKey = (e: EnemyCmd) => `${e.foe}|${e.sync ? "s" : (e.moveId ?? "")}|${e.t}`;
  const pool = new Map<string, EnemyCmd[]>();
  for (const e of from.enemy) if (e.home) pool.set(foeKey(e), [...(pool.get(foeKey(e)) ?? []), e]);
  return {
    ...doc,
    enemy: doc.enemy.map((e) => {
      const home = e.home || e.added ? null : pool.get(foeKey(e))?.shift()?.home;
      if (!home) return e;
      const { after, pinned, ...rest } = e;
      return { ...rest, home: { ...home, after: place(home.after) }, ...(after != null ? { after } : {}), ...(pinned ? { pinned } : {}) };
    }),
  };
}

/** 用秒數推原本的位置 (沒有 home 的才用: 舊軸又對不回影片軸的): 牠出手前影片上我方出了幾招 → 接在現在的第幾招後面。每一招都有秒數時 = vtAfters; 改過出招也推得出來 (自己加的那幾招沒有秒數, 不算)。
 *  秒數是「按下去」的 / 一招秒數都沒有 = null (推不出來) */
export function homeAfter(doc: Pick<AxisDoc, "script" | "vtKind">, t: number): number | null {
  if (doc.vtKind === "press") return null;
  const at = doc.script.flatMap((c, i) => (c.vt == null ? [] : [i]));
  if (!at.length) return null;
  const k = doc.script.filter((c) => c.vt != null && c.vt < t).length;
  return k ? at[k - 1]! : -1;
}

/** 我方加 / 刪 / 移 / 改一招之前: 把每一動的位置存下來 (之後 shiftFoeAfter 才有東西可以挪), 並標成改過 —— 12/23 使用者:「有影片就照影片」。
 *  位置推不出來 (沒有秒數也沒存過) = null, 呼叫端照舊拿掉 */
export function keepEnemy(doc: AxisDoc): AxisDoc | null {
  const list = doc.enemy;
  if (!list?.length) return null;
  const stored = list.every((e) => Number.isInteger(e.after) && e.after! >= -1) ? list.map((e) => e.after!) : null;
  let prev = -1;
  const guess = list.map((e) => homeAfter(doc, e.t));
  const at = movedAfters(doc) ?? vtAfters(doc) ?? stored ?? (guess.some((a) => a == null) ? null : guess.map((a) => (prev = Math.max(prev, a!))));
  if (!at) return null;
  // 照 after 由小到大 (引擎的 enemyFollow 要求; 同一段裡先後不變)
  const enemy = list.map((e, j) => ({ e: { ...e, after: at[j]! }, j })).sort((a, b) => a.e.after - b.e.after || a.j - b.j).map((x) => x.e);
  const out: AxisDoc = { ...doc, enemy, enemyEdited: true };
  if (!doc.enemyEdited) {
    // 第一次改: 以前留下來的「改 AI 的那幾格」一直沒有作用 (有影片以影片為準), 不可以突然生效
    delete out.enemyEdit;
    delete out.foeAdds;
    delete out.foeChances;
  }
  return out;
}

/** 影片照到我方第幾招 (最後一招有影片秒數的; 都沒有 = −1), 之後由引擎接著排 —— 送引擎的 enemyFollow。沒改過出招 / 不是影片軸 = null (不送) */
export function enemyFollowOf(doc: Pick<AxisDoc, "enemy" | "enemyEdited" | "script">): number | null {
  if (!doc.enemyEdited || !doc.enemy?.length) return null;
  return doc.script.reduce((last, c, i) => (c.vt != null ? i : last), -1);
}
/** 引擎回的 v (照影片的第幾筆) → doc.enemy 的第幾筆: 沒寫是哪一招的那幾筆 (影片只看得出「畏縮」) 引擎收不進去, 它數的是剩下的 ——
 *  直接拿 v 當位置的話, 按 × 會刪到前一動 (12/23 eT_1uwfmyHU 實測) */
export const sentFoes = (doc: Pick<AxisDoc, "enemy">): number[] => (doc.enemy ?? []).flatMap((e, j) => (e.sync || (e.moveId ?? 0) > 0 ? [j] : []));
/** 自己加的對手行動裡, 引擎這次沒有演到的 (have = 畫面上已經有的 key: v<第幾筆> / a<id>) */
export function unplayedFoes(doc: Pick<AxisDoc, "enemy" | "enemyEdited" | "foeAdds" | "script">, have: ReadonlySet<string>) {
  const end = doc.script.length - 1;
  return [
    ...(doc.enemy ?? []).flatMap((e, j) => (e.added ? [{ key: `v${j}`, foe: e.foe, moveId: e.moveId, sync: !!e.sync, after: Math.min(e.after ?? end, end), vj: j as number | null, addId: undefined as string | undefined }] : [])),
    // 沒改過出招的影片軸: 以前留下來的 foeAdds 沒有作用, 不列
    ...(hasAiFoes(doc) ? doc.foeAdds ?? [] : []).map((a) => ({ key: `a${a.id}`, foe: a.foe, moveId: a.moveId as number | undefined, sync: false, after: Math.min(a.after, end), vj: null as number | null, addId: a.id as string | undefined })),
  ].filter((x) => !have.has(x.key));
}
/** 這份軸有沒有「引擎排的對手行動」可以改 (AI 軸, 或影片軸改過出招之後接著排的那幾動) */
export const hasAiFoes = (doc: Pick<AxisDoc, "enemy" | "enemyEdited">): boolean => !doc.enemy?.length || !!doc.enemyEdited;
/** 引擎從哪裡開始接著排: 我方第幾招之後 (影片那一串整個走完才接手, 所以也要看最後一動擺在哪); 沒改過出招的影片軸 / AI 軸 = null */
export function takeoverAt(doc: Pick<AxisDoc, "enemy" | "enemyEdited" | "script">): number | null {
  const last = enemyFollowOf(doc);
  return last == null ? null : Math.max(last, ...doc.enemy!.map((e) => e.after ?? -1));
}
/** 加一動對手, 落在我方第 after 招之後: 照影片的那一段放 doc.enemy, 引擎接著排的那一段 (與 AI 軸) 放 foeAdds */
export function addFoe(doc: AxisDoc, e: Omit<EnemyCmd, "after" | "pinned" | "added"> & { moveId: number }, after: number, shown: (number | null)[]): AxisDoc {
  const from = takeoverAt(doc);
  return !doc.enemy?.length || (from != null && after > from) ? addAiFoe(doc, e.foe, e.moveId, after) : addVideoFoe(doc, e, after, shown);
}

/** 引擎回的影片敵方出招 (result.foes, 照時間) 對回 doc.enemy 的第幾筆: 同一隻的第 k 次 = 那一隻在 doc.enemy 裡的第 k 筆 (陣列順序)
 *  —— 被畏縮 / 睡眠取消的那一次引擎會重新預約同一筆 (不在 foes 裡、也不吃掉那一筆); 倒下 / 時間到之後的那幾筆不回, 每一隻都只少在後面 */
export function videoFoeIndex(doc: Pick<AxisDoc, "enemy">, foes: { foe: number }[]): (number | null)[] {
  const per = new Map<number, number[]>();
  for (const j of sentFoes(doc)) per.set(doc.enemy![j]!.foe, [...(per.get(doc.enemy![j]!.foe) ?? []), j]);
  const seen = new Map<number, number>();
  return foes.map((f) => {
    const k = seen.get(f.foe) ?? 0;
    seen.set(f.foe, k + 1);
    return per.get(f.foe)?.[k] ?? null;
  });
}

/** 影片的第 j 動移到我方第 after 招之後。第一次移 = 整份補上 after (照 vt 推; 沒有 vt 照畫面上現在的位置 shown, 對不到的接前一筆),
 *  之後就照存的; 移過的那一筆 pinned (琥珀點)。陣列照 after 排 (穩定排序: 往上移 = 排在那一段的最後、往下 = 最前, 同一隻的先後不會變) */
export function moveVideoFoe(doc: AxisDoc, j: number, after: number, shown: (number | null)[]): AxisDoc {
  const list = doc.enemy;
  if (!list?.[j]) return doc;
  let prev = -1;
  const base = movedAfters(doc) ?? vtAfters(doc) ?? list.map((_, k) => (prev = Math.max(prev, shown[k] ?? prev)));
  // 標了 pinned 又沒有 home 的看不出原本在哪 (needsHomes), 不可以把現在的位置當成原本的
  const homed = stampHomes(list, base).map((e, k) => (list[k]!.pinned && !list[k]!.home ? list[k]! : e));
  // 拖回原本的位置 = 照影片 (同一段裡的先後也回去)
  if (homed[j]!.home?.after === after && base[j] !== after) return resetVideoFoe({ ...doc, enemy: homed.map((e, k) => ({ ...e, after: base[k]! })) }, j);
  const enemy = homed
    .map((e, k): EnemyCmd => (k === j ? { ...e, after, pinned: true } : { ...e, after: base[k]! }))
    .map((e, k) => ({ e, k }))
    .sort((a, b) => a.e.after! - b.e.after! || a.k - b.k)
    .map((x) => x.e);
  return { ...doc, enemy };
}
/** 影片的第 j 動改得回照影片嗎 (移過的一定標 pinned): 記得原本的位置 = 現在不在那裡才有得改; 沒記住的 = 秒數推得出來 (「按下去」的推不出來) */
export function canResetFoe(doc: AxisDoc, j: number): boolean {
  const e = doc.enemy?.[j];
  if (!e?.pinned || e.added) return false;
  return e.home ? e.after !== e.home.after : homeAfter(doc, e.t) != null;
}
/** 橘點「已移動」: 使用者拖過 (跟還原鈕同一個判斷) 或自己加的 —— 不看 pinned, 軸庫幾乎每一動都標了 (12/30) */
export const movedFoe = (doc: AxisDoc, j: number): boolean => !!doc.enemy?.[j]?.added || canResetFoe(doc, j);
/** 影片的第 j 動改回照影片 (home 記的位置, 那一段裡照影片的先後插回去; 我方沒改過而且沒有別的 pinned = 整份拿掉存的 after, 回到沒移過) */
export function resetVideoFoe(doc: AxisDoc, j: number): AxisDoc {
  const list = doc.enemy;
  if (!list || !canResetFoe(doc, j)) return doc;
  const strip = ({ after: _a, pinned: _p, ...e }: EnemyCmd): EnemyCmd => e; // eslint-disable-line @typescript-eslint/no-unused-vars
  const rest = list.some((e, k) => (k === j ? e.home?.pin : e.pinned));
  if (!doc.enemyEdited && !rest) {
    const back = list.every((e) => e.home) ? [...list].sort((a, b) => a.home!.seq - b.home!.seq) : list;
    return { ...doc, enemy: back.map(strip) };
  }
  const { pinned: _p, ...me } = list[j]!; // eslint-disable-line @typescript-eslint/no-unused-vars
  const back: EnemyCmd = me.home ? { ...me, after: me.home.after, ...(me.home.pin ? { pinned: true as const } : {}) } : { ...me, after: homeAfter(doc, me.t)! };
  const later = (e: EnemyCmd) => (e.home && back.home ? e.home.seq > back.home.seq : e.t > back.t);
  const rest2 = list.filter((_, k) => k !== j);
  let at = rest2.findIndex((e) => e.after! > back.after! || (e.after === back.after && later(e)));
  if (at < 0) at = rest2.length;
  return { ...doc, enemy: [...rest2.slice(0, at), back, ...rest2.slice(at)] };
}

/** 影片軸: 加一動對手 (12/14 使用者「可以自己根據這個關卡的對手技能增加或減少對面的出招」) —— 接在我方第 after 招之後 (畫面上加在最後, 再拖到要的位置);
 *  第一次動 = 整份補上 after (跟 moveVideoFoe 同一套), 新的那一筆 pinned + added (added: 不是影片上的, 沒有「照影片」可以回) */
export function addVideoFoe(doc: AxisDoc, e: Omit<EnemyCmd, "after" | "pinned" | "added">, after: number, shown: (number | null)[]): AxisDoc {
  const list = doc.enemy ?? [];
  let prev = -1;
  const base = movedAfters(doc) ?? vtAfters(doc) ?? list.map((_, k) => (prev = Math.max(prev, shown[k] ?? prev)));
  const enemy = [...list.map((x, k): EnemyCmd => ({ ...x, after: base[k]! })), { ...e, after, pinned: true as const, added: true as const }]
    .map((x, k) => ({ x, k }))
    .sort((a, b) => a.x.after! - b.x.after! || a.k - b.k)
    .map((o) => o.x);
  return { ...doc, enemy };
}
/** 拖曳「引擎接著排的」那幾動: 本來的那一格最早只能到接手那一刻 (再往前引擎不理); 多加的那一動拖進照影片的那一段 = 換到 doc.enemy */
export function dragAiFoe(doc: AxisDoc, foe: number, n: number, to: number): AxisDoc {
  return setFoeAfter(doc, foe, n, Math.max(to, takeoverAt(doc) ?? -1));
}
export function dragAddedFoe(doc: AxisDoc, id: string, to: number, sync: boolean): AxisDoc {
  const from = takeoverAt(doc), a = doc.foeAdds?.find((x) => x.id === id);
  if (!a || from == null || to > from) return moveAiFoeAdd(doc, id, to);
  const t = Math.max(0, ...doc.enemy!.filter((e) => e.after! <= to).map((e) => e.t + 0.1));
  return addVideoFoe(removeAiFoeAdd(doc, id), { t, foe: a.foe, moveId: a.moveId, ...(sync ? { sync: true } : {}) }, to, []);
}
/** 拖曳照影片的那幾動: 影片上的留在 doc.enemy (拖到後面 = 引擎晚一點才接手); 自己加的拖到接手之後 = 換到 foeAdds */
export function dragVideoFoe(doc: AxisDoc, j: number, to: number, shown: (number | null)[]): AxisDoc {
  const e = doc.enemy?.[j];
  if (e?.added && e.moveId != null) {
    const rest = removeVideoFoe(doc, j), from = takeoverAt(rest);
    if (from != null && to > from) return addAiFoe(rest, e.foe, e.moveId, to);
  }
  return moveVideoFoe(doc, j, to, shown);
}
/** 影片軸: 拿掉第 j 動 (其他每一筆的位置照舊: 移過的照存的 after, 沒移過的照影片秒數) */
export function removeVideoFoe(doc: AxisDoc, j: number): AxisDoc {
  if (!doc.enemy?.[j]) return doc;
  return { ...doc, enemy: doc.enemy.filter((_, k) => k !== j) };
}
