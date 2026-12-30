// 排軸工具 (2026-12-10 使用者定案, 規格 C:\code\team\axis-tool\SPEC.md): 一份軸 = 這個檔的 AxisDoc
//   存在 Supabase axes.doc (jsonb); 送給引擎算的內容由 toEngineBody() 轉 —— 引擎只認它自己的格式, 這份是我們的
//   這個檔不可以標 "use client" (server 的 route handler / page.tsx 也會 import; 從 use client 的檔 import 到的是 client reference)
import type { ChanceSet, Cmd, EnemyCmd, EnemyEdit, FoeAdd, GearSet, GymCarry, PairGear, PairState, Span, TeamGear, VideoAxis } from "./engine-types";
import { cleanDerived, type AxisDerived } from "./derived";
import { movedAfters, vtAfters, withHomes } from "./foe-order";
import { legacyGearSet, normalizeGearSet } from "./gear-set";

/** 關卡的種類: 道館戰 / 傷害挑戰 (每週) / 激鬥訓練 / 自訂關卡 —— 由引擎的關卡代號決定, 不另外存 */
export type AxisMode = "gvg" | "dc" | "strong" | "custom";
export const AXIS_MODE_LABELS: Record<AxisMode, string> = { gvg: "道館對戰", dc: "傷害挑戰", strong: "激鬥訓練", custom: "自訂關卡" };
/** gvg-<期>-<關>-<輪>-<券>[-r<規則>] / cyc-<編號> / 數字 (激鬥) / custom-… */
export function modeOf(dcId: string): AxisMode {
  if (dcId.startsWith("gvg-")) return "gvg";
  if (dcId.startsWith("cyc-")) return "dc";
  if (dcId.startsWith("custom-")) return "custom";
  return "strong";
}

/** 潛能 id 一律存數字: 字串的 ("13016403") 引擎照算, 但排軸頁與圖卡用數字查名字 → 查不到就整個不畫 (12/15 使用者:「潛能不見了」, 那幾份是腳本存成字串的);
 *  null = 不裝潛能, 讀不懂的 = 照預設 (拿掉這一鍵) */
function potentialOf(v: unknown): { potential?: number | null } {
  if (v === null) return { potential: null };
  if (v === undefined || (typeof v === "string" && !v.trim())) return {};
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? { potential: n } : {};
}

/** 一對拍組。state / potential / grid 是 null 或沒給 = 用引擎的預設 (使用者沒改過);
 *  potential: undefined = 預設, null = 不裝潛能 (一對只有一個潛能 —— 遊戲規則, poma-sim MECHANICS.md)
 *  gear: 舊的軸才有 (每一對各自一套, 遊戲裡做不到) —— normalizeDoc 讀進來就轉成整隊的 gearSet, 不再寫回 */
export type AxisPair = { id: string; state: PairState | null; potential?: number | null; grid: string[] | null; gear?: PairGear | null };

export type AxisDoc = {
  v: 1;
  /** 引擎的關卡代號 + 第幾關 */
  dcId: string;
  stage: number;
  /** 0..3 對; 順序 = 遊戲編制的順序 (script 的 actor 指的是這裡的序號) */
  team: AxisPair[];
  /** 迎擊順位 (1 = 敵方單體攻擊先打這一對); 長度跟 team 不一樣 = 遊戲預設 */
  orders: number[];
  /** 裝備 = 整隊一套三件 (lib/axis/gear-set.ts); 沒給 = 預設 (弱點屬性的一般裝備 ★3 三件) */
  gearSet?: GearSet;
  /** (舊) 12/12 以前的整隊裝備字串 —— 讀進來轉成 gearSet, 不再寫回 */
  teamGear?: TeamGear;
  script: Cmd[];
  /** 使用者微調過的效果區間 —— 只放動過的效果, 沒動過的照引擎 */
  spans: Span[];
  /** 道館戰: 上一位留下的狀態 + 聲援 */
  carry?: GymCarry[] | null;
  cheer?: boolean;
  /** 影片上敵方的出招 (從影片軸複製來才有)。我方加 / 刪 / 移 / 改一招照樣留著 (12/23 使用者:「有影片就照影片」), 只有換掉 / 拿掉一對拍組才拿掉 = 敵方照 AI */
  enemy?: EnemyCmd[];
  /** 影片軸的我方出招改過了 (spans.ts keepEnemy): 對手的位置照 enemy[].after 存的, 影片的用完後由引擎接著排; 沒改過的不帶 */
  enemyEdited?: true;
  /** 使用者改過的敵方出手 (第幾隻的第幾次改成什麼 / 麻痺沒動); 跟 enemy (影片) 不會同時有 —— 有影片時以影片為準 */
  enemyEdit?: EnemyEdit[];
  /** 使用者多加的對手行動 (AI 軸; 有影片時不送 —— 影片軸加的一動在 enemy 裡, added) */
  foeAdds?: FoeAdd[];
  /** 敵方那一格的機率事件, 使用者改過的: "第幾隻:第幾次" (= enemyRows 的 foe / n, 跟 enemyEdit 同一套) → { Chance.id: 發不發生 } */
  foeChances?: Record<string, ChanceSet>;
  /** 第一招之前的機率事件, 使用者改過的 */
  openChances?: ChanceSet;
  /** 影片上的分數 (影片軸複製來的才有; 畫在總分旁邊, 差多少一眼看得到) —— 每一招影片上的秒數在 script[i].vt */
  videoScore?: number;
  /** script[i].vt 是哪一種時間: act = 出手 / press = 按下去 (早幾秒, 不能拿來跟引擎的出手時間比, 也不能推對手排在哪); 沒寫 = 當作出手 */
  vtKind?: "act" | "press";
  /** 影片軸: 練度每一項是影片看得到的 / 從傷害反推的 / 推定的 (lib/axis/derived.ts; gym 的腳本寫, 畫在 ⓘ 那個視窗) */
  derived?: AxisDerived;
};

/** 機率開關讀回來: 只留 key 是字串、值是 true / false / 0..9 的 (引擎那邊格式不對的也是丟掉不報錯) */
/** 多選一選到第幾個的上限 = 引擎 lab/run.mjs cleanChances 的「< 20」(怪炎驚爆大頭 0~10 有 11 個選項; 2026-12-25 #56, 原本 9 = 選「10」會被丟掉) */
const MAX_PICK = 19;
export function cleanChanceSet(x: unknown): ChanceSet | null {
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const out: ChanceSet = {};
  for (const [k, v] of Object.entries(x as Record<string, unknown>).slice(0, 40))
    if (k && (typeof v === "boolean" || (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= MAX_PICK))) out[k] = v as boolean | number;
  return Object.keys(out).length ? out : null;
}

export const emptyDoc = (dcId: string, stage: number): AxisDoc => ({ v: 1, dcId, stage, team: [], orders: [], script: [], spans: [] });
/** 遊戲預設的迎擊順位 (中鋒 1 / 左翼 2 / 右翼 3) */
export const defaultOrders = (n: number) => (n >= 3 ? [2, 1, 3] : n === 2 ? [1, 2] : [1]);

/** 存進資料庫之前 / 讀回來之後: 形狀不保證 (別人的舊版 / 手改的), 讀不懂的丟掉 */
export function normalizeDoc(x: unknown): AxisDoc | null {
  if (!x || typeof x !== "object") return null;
  const d = x as Partial<AxisDoc>;
  if (typeof d.dcId !== "string" || !Number.isInteger(d.stage)) return null;
  const team = Array.isArray(d.team) ? d.team.filter((p): p is AxisPair => !!p && typeof p.id === "string").slice(0, 3) : [];
  const script = Array.isArray(d.script)
    ? d.script
        .filter((c): c is Cmd => !!c && Number.isInteger(c.actor) && c.actor >= 0 && c.actor < team.length)
        .slice(0, 400)
        .map((c) => {
          // 「照影片晚按」(waitUntil) / 「等對面出招」(waitFoe) 12/13 拿掉 (改成對手的招上下移); 線上 30 份軸沒有一份用到, 讀進來直接丟
          if ("waitUntil" in c || "waitFoe" in c) {
            const { waitUntil: _w, waitFoe: _f, ...rest } = c as Cmd & { waitUntil?: unknown; waitFoe?: unknown }; // eslint-disable-line @typescript-eslint/no-unused-vars
            c = rest;
          }
          if (c.vt !== undefined && !(typeof c.vt === "number" && c.vt >= 0 && c.vt <= 900)) {
            const { vt: _bad, ...rest } = c; // eslint-disable-line @typescript-eslint/no-unused-vars
            c = rest;
          }
          // pt 送引擎 (場地到期時算不算已經按好), 上限跟引擎 checkLab 一樣; 讀不懂的拿掉
          if (c.pt !== undefined && !(typeof c.pt === "number" && c.pt >= 0 && c.pt <= 600)) {
            const { pt: _bad, ...rest } = c; // eslint-disable-line @typescript-eslint/no-unused-vars
            c = rest;
          }
          // vd 只留 左 / 中 / 右 的非負數字; 一個都沒有 = 整欄拿掉
          if (c.vd !== undefined) {
            const { vd, ...rest } = c;
            const ok = vd && typeof vd === "object" ? Object.fromEntries(Object.entries(vd).filter(([k, v]) => ["L", "C", "R"].includes(k) && typeof v === "number" && Number.isFinite(v) && v >= 0)) : {};
            c = Object.keys(ok).length ? { ...rest, vd: ok } : rest;
          }
          // force 只留 true / false (預設 = 沒有這一欄; 跟預設一樣的也拿掉, setForce 那邊已經不存, 這裡是保險)
          if (c.force !== undefined && (typeof c.force !== "boolean" || c.force === (c.vt != null))) {
            const { force: _f, ...rest } = c; // eslint-disable-line @typescript-eslint/no-unused-vars
            c = rest;
          }
          if (c.chances === undefined) return c;
          const ch = cleanChanceSet(c.chances);
          const { chances: _drop, ...rest } = c; // eslint-disable-line @typescript-eslint/no-unused-vars
          return ch ? { ...rest, chances: ch } : rest;
        })
    : [];
  const foeChances = d.foeChances && typeof d.foeChances === "object"
    ? Object.fromEntries(
        Object.entries(d.foeChances)
          .filter(([k]) => /^\d+:\d+$/.test(k))
          .slice(0, 300)
          .flatMap(([k, v]) => {
            const ch = cleanChanceSet(v);
            return ch ? [[k, ch] as const] : [];
          }),
      )
    : {};
  const openChances = cleanChanceSet(d.openChances);
  const enemyEdit = Array.isArray(d.enemyEdit) ? d.enemyEdit.flatMap((e) => cleanEnemyEdit(e)).slice(0, 200) : [];
  const foeAdds = Array.isArray(d.foeAdds) ? d.foeAdds.flatMap((e) => cleanFoeAdd(e)).slice(0, 60) : [];
  const spans = Array.isArray(d.spans) ? d.spans.filter((s): s is Span => !!s && typeof s.effect === "string" && Number.isInteger(s.from) && Number.isInteger(s.to)).slice(0, 200) : [];
  const teamGear = d.teamGear === "none" || (typeof d.teamGear === "string" && /^type(:([1-9]|1[0-8]))?$/.test(d.teamGear)) ? d.teamGear : undefined;
  // 裝備: 新的 gearSet 優先; 沒有就從舊的 (每一對各自一套 / 整隊字串) 轉; 都沒有 = 預設
  const gearSet = d.gearSet !== undefined ? normalizeGearSet(d.gearSet) : legacyGearSet(team.map((p) => p.gear), teamGear);
  return {
    v: 1, dcId: d.dcId, stage: d.stage!, team: team.map((p) => ({ id: String(p.id), state: p.state ?? null, ...potentialOf(p.potential), grid: Array.isArray(p.grid) ? p.grid.map(String) : null })),
    orders: Array.isArray(d.orders) && d.orders.length === team.length ? d.orders.map(Number) : [], ...(gearSet ? { gearSet } : {}), script, spans,
    ...(d.carry !== undefined ? { carry: d.carry } : {}), ...(d.cheer ? { cheer: true } : {}),
    ...(Array.isArray(d.enemy) && d.enemy.length ? { enemy: d.enemy.filter((e): e is EnemyCmd => !!e && Number.isFinite(e.t) && Number.isInteger(e.foe)).slice(0, 300).map(cleanEnemy), ...(d.enemyEdited === true ? { enemyEdited: true as const } : {}) } : {}),
    ...(enemyEdit.length ? { enemyEdit } : {}),
    ...(foeAdds.length ? { foeAdds } : {}),
    ...(Object.keys(foeChances).length ? { foeChances } : {}),
    ...(openChances ? { openChances } : {}),
    ...(typeof d.videoScore === "number" && Number.isFinite(d.videoScore) && d.videoScore > 0 ? { videoScore: Math.round(d.videoScore) } : {}),
    ...(d.vtKind === "act" || d.vtKind === "press" ? { vtKind: d.vtKind } : {}),
    ...(() => {
      const derived = cleanDerived(d.derived, team.length);
      return derived ? { derived } : {};
    })(),
  };
}

const isAfter = (a: unknown): a is number => Number.isInteger(a) && (a as number) >= -1 && (a as number) < 400;
/** 影片的一動: after 只留 −1..; pinned 只留 true; home (原本的位置) 讀不懂就丟掉 */
function cleanEnemy(e: EnemyCmd): EnemyCmd {
  const { after, pinned, home, ...rest } = e;
  const origin = home && isAfter(home.after) && Number.isInteger(home.seq) ? { home: { after: home.after, seq: home.seq, ...(home.pin === true ? { pin: true as const } : {}) } } : {};
  return { ...rest, ...origin, ...(isAfter(after) ? { after } : {}), ...(pinned === true && isAfter(after) ? { pinned: true as const } : {}) };
}
/** 改過的一格: 招式 / 沒動 / 位置 (after) 至少一樣, 讀不懂的欄位丟掉 */
function cleanEnemyEdit(e: unknown): EnemyEdit[] {
  if (!e || typeof e !== "object") return [];
  const x = e as Record<string, unknown>;
  if (!Number.isInteger(x.foe) || !Number.isInteger(x.n) || (x.n as number) < 0) return [];
  const out: EnemyEdit = { foe: x.foe as number, n: x.n as number };
  if (Number.isInteger(x.moveId)) out.moveId = x.moveId as number;
  else if (x.skip === "para" || x.skip === "flinch") out.skip = x.skip;
  if (isAfter(x.after)) out.after = x.after;
  if (Number.isInteger(x.target) && (x.target as number) >= 0 && (x.target as number) <= 2) out.target = x.target as number;
  if (x.remove === true) return [{ foe: out.foe, n: out.n, remove: true }];
  return out.moveId != null || out.skip || out.after != null || out.target != null ? [out] : [];
}
/** 多加的一動: 第幾隻 / 招式 / 位置 / id 都要對 (id 照引擎的規則 [A-Za-z0-9_-]{1,40}) */
function cleanFoeAdd(e: unknown): FoeAdd[] {
  if (!e || typeof e !== "object") return [];
  const x = e as Record<string, unknown>;
  if (!Number.isInteger(x.foe) || (x.foe as number) < 0 || (x.foe as number) > 2 || !Number.isInteger(x.moveId) || !isAfter(x.after)) return [];
  if (typeof x.id !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(x.id)) return [];
  return [{ foe: x.foe as number, moveId: x.moveId as number, after: x.after, id: x.id }];
}

/** 敵方出招照不照影片 —— 送不送 `enemy` 給引擎 (engine.ts toRunBody) 與畫面上「敵方照影片」用同一條
 *  ⚠ 不分模式: 2026-12-12 以前只有道館戰送, 激鬥 / 傷害挑戰的影片軸畫面寫照影片、引擎其實照 AI (sim 測試軸 4,359 萬 vs 5,705 萬); 自訂關卡引擎自己丟 */
export function followsVideoEnemy(doc: Pick<AxisDoc, "enemy">): boolean {
  return !!doc.enemy?.length;
}

/** 送給引擎的敵方出招 (影片軸): 每一招都有影片秒數 (vt) 才帶 `after` = 影片上牠出手前我方已經按了幾招 − 1 (−1 = 我方還沒動)
 *  —— 引擎照順序插 (敵方那一動佔時間), 不帶就是「到時間插進去、不佔時間」, 我方的招越排越快 (sim kwp2 / 8r22, 引擎 2ed35677:
 *  jVc 最後一招影片 173.7 秒, 照時間插 126.5, 照順序 166.5)。
 *  使用者上下移過 (12/13 拿掉「時機」改成上下移, foe-order.ts) / 我方出招改過 (enemyEdited) = 照存的 after; 沒移過一律照 vt 重算 (sim 寫進 doc 的 after 有一份跟 vt 推的不一樣, 不默默換);
 *  有一招沒有 vt (自己插的 / 舊軸) 又沒移過 = 全部不帶, 引擎照舊照時間插。pinned 不送 */
export function enemyForRun(doc: Pick<AxisDoc, "enemy" | "enemyEdited" | "script" | "vtKind">): EnemyCmd[] | undefined {
  if (!doc.enemy?.length) return undefined;
  const after = movedAfters(doc) ?? vtAfters(doc);
  return doc.enemy.map(({ after: _drop, pinned: _p, added: _a, home: _h, ...e }, j) => (after ? { ...e, after: after[j]! } : e)); // eslint-disable-line @typescript-eslint/no-unused-vars
}

/** 這一招算不算有出手 (不管時間): 存了就照存的, 沒存 = 有影片秒數的 (影片上就是放出去了) 算 —— 12/13 使用者「秒數不要那麼相信系統 只是輔助用」 */
export const forceOf = (c: Pick<Cmd, "force" | "vt">): boolean => c.force ?? c.vt != null;

/** 改「當作有出手」: 跟預設一樣就不存 (預設跟著 vt 走) */
export function setForce(script: Cmd[], i: number, on: boolean): Cmd[] {
  const c = script[i];
  if (!c) return script;
  const { force: _old, ...rest } = c; // eslint-disable-line @typescript-eslint/no-unused-vars
  const next = on === (c.vt != null) ? rest : { ...rest, force: on };
  return script.map((x, k) => (k === i ? next : x));
}

/** 引擎判這一招沒出手 (時間到 / 沒有出手 —— 規則擋掉的那種 skip 不算) */
export const noShow = (r: { t: number | null; skip: string | null } | null | undefined): boolean => !!r && r.t == null && (r.skip === "時間到" || r.skip === "沒有出手");

/** 影片軸 → 一份自己的軸 (複製; 敵方出招照影片; 每一招影片上的秒數留在 vt、影片分數留在 videoScore) */
export function docFromVideo(v: VideoAxis): AxisDoc | null {
  if (!v.site) return null;
  // 軸庫那一條自己帶著整份軸 = 只認整份: 直接填數值的裝備 / 對手移過的順序 / 機率開關 / 練度來源, 下面那幾欄裝不下 (裝備會靜靜變回預設; 2026-12-23)
  //   整份讀不懂 = 打不開 (複製失敗 / 404), 不退回下面那幾欄; 招式沒有影片秒數的照 script 的 t 補
  if (v.doc) {
    const doc = normalizeDoc({ ...v.doc, ...(v.doc.videoScore == null && v.score ? { videoScore: v.score } : {}) });
    return doc && withHomes(withVideoTimes(doc, v));
  }
  const old = normalizeDoc({
    v: 1, dcId: v.site.dcId, stage: v.site.stage,
    team: v.team.map((p) => ({ id: p.id, state: p.state, potential: p.potential, grid: p.grid, gear: p.gear })),
    orders: v.orders ?? [],
    script: v.script.map(({ t, ...c }) => (t != null && Number.isFinite(t) ? { ...c, vt: t } : c)), spans: v.spans,
    ...(v.gym ? { carry: v.gym.carry, cheer: v.gym.cheer, ...(v.gym.enemy?.length ? { enemy: v.gym.enemy } : {}) } : {}),
    ...(v.score ? { videoScore: v.score } : {}),
  });
  return old && withHomes(old);
}

/** 影片上的秒數 / 分數補回去 —— 12/12 以前複製的影片軸 (forked_from = v:<id>) 複製時把秒數丟了; 出招可能改過, 照「同一對的同一招」對齊 (最長共同子序列),
 *  對不上的那幾招 (自己加的) 就沒有。已經有秒數的不動 */
export function withVideoTimes(doc: AxisDoc, v: VideoAxis): AxisDoc {
  if (doc.script.some((c) => c.vt != null)) return doc;
  const key = (c: Cmd) => `${c.actor}|${c.sync ? "s" : c.moveId ?? ""}`;
  const a = doc.script.map(key), b = v.script.map(key);
  const n = a.length, m = b.length;
  const L: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const vt: (number | undefined)[] = new Array(n);
  for (let i = 0, j = 0; i < n && j < m; ) {
    if (a[i] === b[j]) { const t = v.script[j].t; if (t != null && Number.isFinite(t)) vt[i] = t; i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) i++;
    else j++;
  }
  return {
    ...doc,
    script: doc.script.map((c, i) => (vt[i] != null ? { ...c, vt: vt[i] } : c)),
    ...(doc.videoScore == null && v.score ? { videoScore: v.score } : {}),
  };
}
