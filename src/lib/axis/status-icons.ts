// 排軸工具: 狀態 / 場地的名字 → 遊戲的圖 (public/reference/ui/battle/, scripts/fetch-battle-icons.mjs 抓的, 一律 64×64 同樣的留邊)
//   2026-12-12 使用者:「麻毒燒睡凍 那些 都用icon 不要文字 文字真的好醜」→ 排軸頁 (場上狀態 / 出招列表 / 開場狀態) 與排軸圖卡 (mango) 共用這一份
//   key = 引擎的 zh 名 (sim fxName; windows / avail.state / spans 的 label / carry 的 statuses 同一套); 同一個狀態的不同寫法都列
//   鬥陣另外 parse「<地區>鬥陣 <物理|特殊|防禦>」(全形括號也認); 「天氣：晴天」這種 spans 的 label 先拿掉前綴
//   這個檔不可以標 "use client" (圖卡在 canvas 裡畫, 測試也會 import)

export type StatusIcon =
  /** 遊戲的圖; ex = 角落加一個「EX」(EX 版沒有自己的圖) */
  | { kind: "img"; src: string; ex?: boolean }
  /** 還沒有遊戲圖: 一個字 */
  | { kind: "text"; short: string; ex?: boolean };

export const battleIconSrc = (file: string) => `/reference/ui/battle/${file}.webp`;

/** 引擎的狀態名 → 圖檔名 */
export const ICON_OF: Record<string, string> = {
  // 異常 / 妨害
  中毒: "abnormal_poison", 劇毒: "abnormal_bad_poison", 灼傷: "abnormal_burn", 麻痺: "abnormal_paralysis",
  冰凍: "abnormal_freeze", 睡眠: "abnormal_sleep", 睡著: "abnormal_sleep",
  混亂: "hindrance_confusion", 畏縮: "hindrance_flinch", 束縛: "hindrance_trap",
  // 爆擊狀態 (對手身上; carry 的名字是「物理爆傷」, 畫面上叫「物理爆擊」)
  物理爆傷: "break_physical", 特殊爆傷: "break_special", 拍招爆傷: "break_sync", 拍組招式爆傷: "break_sync",
  物理爆擊: "break_physical", 特殊爆擊: "break_special", 拍招爆擊: "break_sync",
  // spans 的 label 帶「爆擊狀態」尾巴 (「中物理爆傷爆擊狀態」拿掉位置之後) —— mango 12/12 抓到退回一個字的方塊
  物理爆傷爆擊狀態: "break_physical", 特殊爆傷爆擊狀態: "break_special", 拍招爆傷爆擊狀態: "break_sync", 拍組招式爆傷爆擊狀態: "break_sync",
  物理招式爆擊狀態: "break_physical", 特殊招式爆擊狀態: "break_special", 拍組招式爆擊狀態: "break_sync",
  // 「>」下次招式威力增強 (遊戲裡是「>」+ 圖案, 層數寫在右上方)
  下次物理招式威力增強: "boost_physical", 下次特殊招式威力增強: "boost_special", 下次拍組招式威力增強: "boost_sync",
  // 特殊狀態
  下次效果絕佳威力提升: "special_super_effective_up_next",
  下次必中要害: "special_sure_crit_next", 下次必定擊中要害: "special_sure_crit_next", 下次必中: "special_sure_hit_next",
  下次計量槽消耗0: "special_free_move_next", 挺住: "special_endure", 挺住後重振旗鼓: "special_endure_restore",
  禁止替換: "special_no_switch", 無法閃避: "special_must_hit", 異常狀態妨害賦予無效: "special_damage_guard_next",
  // 我方場地
  計量槽加速: "gauge_accel", 物理減傷: "reduce_physical", 特殊減傷: "reduce_special",
  // 天氣 / 場地
  日照強烈: "weather_sun", 大晴天: "weather_sun", 晴天: "weather_sun", 下雨: "weather_rain", 雨天: "weather_rain", 沙暴: "weather_sandstorm", 冰雹: "weather_hail",
  電氣場地: "terrain_electric", 青草場地: "terrain_grassy", 精神場地: "terrain_psychic",
  // 領域 (遊戲裡就這 13 種; 名字見 pair-facets.ts)
  淨空領域: "zone_normal", 冰柱領域: "zone_ice", 拳頭領域: "zone_fighting", 劇毒領域: "zone_poison", 大地領域: "zone_ground",
  藍天領域: "zone_flying", 玉蟲領域: "zone_bug", 岩石領域: "zone_rock", 妖怪領域: "zone_ghost", 龍之領域: "zone_dragon",
  惡顏領域: "zone_dark", 鋼鐵領域: "zone_steel", 妖精領域: "zone_fairy",
};
const REGION: Record<string, string> = {
  關都: "kanto", 城都: "johto", 豐緣: "hoenn", 神奧: "sinnoh", 合眾: "unova", 卡洛斯: "kalos", 阿羅拉: "alola", 伽勒爾: "galar", 帕底亞: "paldea", 帕西歐: "pasio",
};
const CIRCLE_KIND: Record<string, string> = { 物理: "physical", 特殊: "special", 防禦: "defensive" };
/** 還沒有遊戲圖的: 方塊上的一個字; 沒列到的取第一個字 */
export const SHORT_OF: Record<string, string> = { 薄霧場地: "霧", 下雪: "雪", 傷害場地: "傷", 倒下: "倒" };
/** 層數寫在右上方、1 層也寫的 (「>」那一類) */
export const TOP_NUM = new Set(["boost_physical", "boost_special", "boost_sync"]);

/** 「EX 大地領域」→ { ex: true, base: "大地領域" }; 「天氣：晴天」→ base「晴天」 */
export function splitStatusName(name: string): { ex: boolean; base: string } {
  const ex = /^EX\s*/.test(name.trim());
  const base = name.trim().replace(/^EX\s*/, "").replace(/^(天氣|場地|領域|鬥陣)[：:]\s*/, "").trim();
  return { ex, base };
}

/** 圖檔名 (沒有圖 = null) —— 給要自己畫的人 (圖卡) */
export function iconFileOf(name: string): string | null {
  const { base } = splitStatusName(name);
  const file = ICON_OF[base];
  if (file) return file;
  // 鬥陣: 「神奧鬥陣 特殊」「神奧鬥陣（物理）」(後面可能還有 Lv2)
  const c = base.match(/^(\S+?)鬥陣\s*[（(]?(物理|特殊|防禦)/);
  if (c && REGION[c[1]!]) return `circle_${REGION[c[1]!]}_${CIRCLE_KIND[c[2]!]}`;
  return null;
}

/** 名字 → 圖 (EX 版用一般版 + 「EX」); 沒有圖 = null */
export function iconOf(name: string): StatusIcon | null {
  const file = iconFileOf(name);
  if (!file) return null;
  const { ex } = splitStatusName(name);
  return { kind: "img", src: battleIconSrc(file), ...(ex ? { ex } : {}) };
}

/** 一定畫得出來的: 有圖用圖, 沒有就一個字的方塊 */
export function statusIconOf(name: string): StatusIcon {
  const { ex, base } = splitStatusName(name);
  return iconOf(name) ?? { kind: "text", short: SHORT_OF[base] ?? base.slice(0, 1), ...(ex ? { ex } : {}) };
}
