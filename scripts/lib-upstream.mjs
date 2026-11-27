/**
 * 讀上游 pomasters/SyncPairsTracker 鏡像 (src/data/pomasters/syncpairs.json) 的共用小工具。
 *
 * 上游 2026-11-26 (v2.75.0 前一天的 "Adjustments to filters") 改了結構, 沒有預告:
 *   - `internalTrainerName` / `internalPokemonName` 拿掉, 改叫 `trainerActorId` / `pokemonActorId`
 *     (值一模一樣 —— 舊鏡像 672 筆逐筆對過, 全部相同), 另外多了 `trainerId` 與 `version`。
 *   - `releaseDate` 從 "YYYY-MM-DD" 字串改成 **unix 秒數** (例: 1567054800 = 2019-08-29 05:00 UTC)。
 * 鏡像照上游原樣存 (git diff 才看得出對方改了什麼), 讀的人一律過這裡, 不要各自解析。
 */

/** 上游那一筆在我方的 join 鍵 (= 我方 catalog 的 `trainerId|pokemonId`) */
export const upstreamKey = (row) => `${row.trainerActorId}|${row.pokemonActorId}`;

/**
 * 上游的上架日 → 台北日期 "YYYY-MM-DD"; 讀不懂回 null。
 * 上游的時間全落在 05:00–15:00 UTC (= 台北同一天 13:00–23:00), 所以台北日期 = UTC 日期,
 * 換成台北只是跟站上其他日期 (`battleStatusFromDates` 等) 同一個時區。
 * 舊格式的字串照樣吃 —— 鏡像回退到舊 sha 時不會整批變成沒有日期。
 */
export function upstreamDate(v) {
  if (typeof v === "number" && Number.isFinite(v) && v > 0) {
    return new Date((v + 8 * 3600) * 1000).toISOString().slice(0, 10);
  }
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  return null;
}
