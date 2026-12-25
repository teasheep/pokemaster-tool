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
  // 裝備的條件詞條「物理 / 特殊拍組招式威力提升N%」(gear-set.ts FLAT_WHEN): 物理 / 特殊威力增強的圖 (12/23 使用者)
  物理: "boost_physical", 特殊: "boost_special",
  // 「對手異常狀態妨害時招式威力提升N%」= 好幾種狀態合起來一條, 遊戲沒有一張圖 → 共用的「其他效果」, 名稱在 title
  異常妨害: "effect_other",
  // 「異常狀態時招式威力提升N%」= 自己中毒 / 灼傷 … 的時候 (對手的條件沒有「劇毒」, 所以這張不會撞)
  自己異常: "abnormal_bad_poison",
  // 「擊中要害時招式威力提升N%」
  要害: "stat_crit",
  // 「無傷時招式威力提升N%」= 自己 HP 全滿 (遊戲沒有圖, make-effect-icons.mjs 補的滿滿的愛心)
  無傷: "effect_hp_full",
  // 這一下打倒了對手 (影片軸的 chances["ko|…"], 2026-12-22 mango) / 開場就倒下的那一隻: 遊戲裡被打倒那一刻頭上的大紅 ✕ (make-effect-icons.mjs 補的)
  倒下: "effect_ko",
  // 特殊狀態
  下次效果絕佳威力提升: "special_super_effective_up_next",
  下次必中要害: "special_sure_crit_next", 下次必定擊中要害: "special_sure_crit_next", 下次必中: "special_sure_hit_next",
  下次計量槽消耗0: "special_free_move_next", 下次傷害防禦: "special_damage_guard_next", 挺住: "special_endure", 挺住後重振旗鼓: "special_endure_restore",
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
export const SHORT_OF: Record<string, string> = { 薄霧場地: "霧", 下雪: "雪", 傷害場地: "傷" };
/** 1 層也寫數字的 (「>」那一類); 數字跟其他狀態一樣在右下角 (12/13 使用者:「狀態有些數字在右下有些在右上 統一一下」) */
export const LAYER_NUM = new Set(["boost_physical", "boost_special", "boost_sync"]);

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

const STAT_FILE: Record<string, string> = { 攻擊: "atk", 防禦: "def", 特攻: "spa", 特防: "spd", 速度: "spe", 命中: "acc", 閃避: "eva", 要害: "crit" };
const TYPE_ZH = ["一般", "火", "水", "電", "草", "冰", "格鬥", "毒", "地面", "飛行", "超能力", "蟲", "岩石", "幽靈", "龍", "惡", "鋼", "妖精"]; // 順序 = idOfType (rebuff_*_01..18)
const STATUS_IN_TEXT = ["劇毒", "中毒", "灼傷", "麻痺", "冰凍", "睡眠", "混亂", "畏縮", "束縛"];

/** 機率效果的名字 → 一定畫得出來的圖檔名 (排軸的機率開關用; 2026-12-12 使用者:「加一個icon 讓我點 … 旁邊寫個機率 … 不需要那麼多文字」)
 *  名字是自由文字 (招式的「對手畏縮」、被動的「招式後招式次數回復2」、「攻擊/特攻 +1」…): 先找狀態圖, 再照關鍵字分類;
 *  遊戲沒有圖的幾類用 scripts/make-effect-icons.mjs 補的 effect_* (同風格), 都分不到 = effect_other —— **不退回文字**, 名字在 title */
export function effectIconFile(name: string): string {
  const direct = iconFileOf(name);
  if (direct) return direct;
  const whole = name.replace(/\s+/g, "").replace(/^(對手|自己|我方|敵方|己方|全體)+/, "");
  // 被動名多半是「<條件>時 / 後<效果>」: 看效果那一段 (「攻擊時HP回復」不是攻擊提升)
  const s = whole.split(/時|後/).filter(Boolean).pop() ?? whole;
  const fromS = iconFileOf(s);
  if (fromS) return fromS;
  // 「對手麻痺/灼傷/中毒任一」= 寫在最前面的那一個 (完整的在 title)
  const st0 = STATUS_IN_TEXT.map((k) => [k, s.indexOf(k)] as const).filter(([, at]) => at >= 0).sort((a, b) => a[1] - b[1])[0];
  if (st0) return ICON_OF[st0[0]]!;
  if (/次數(回復|\+|＋)/.test(s)) return "effect_move_restore";
  if (/計量槽?加速/.test(s)) return "gauge_accel";
  if (/計量槽?\s*(\+|＋|回復|增加)/.test(s)) return "effect_gauge_restore";
  if (/倒數/.test(s)) return "effect_sync_countdown";
  if (/必中要害|必定擊中要害/.test(s)) return "special_sure_crit_next";
  if (/效果絕佳/.test(s)) return "special_super_effective_up_next";
  if (/(物理|特殊|拍組|拍招).*威力增強/.test(s)) return /物理/.test(s) ? "boost_physical" : /特殊/.test(s) ? "boost_special" : "boost_sync";
  const rb = s.match(/(一般|火|水|電|草|冰|格鬥|毒|地面|飛行|超能力|蟲|岩石|幽靈|龍|惡|鋼|妖精|星晶)屬性抵抗.*?(降低|下降|↓|提升|上升|↑)/);
  if (rb) return `rebuff_${/提升|上升|↑/.test(rb[2]!) ? "up" : "down"}_${String(rb[1] === "星晶" ? 99 : TYPE_ZH.indexOf(rb[1]!) + 1).padStart(2, "0")}`;
  // 沒寫哪個屬性 (招式的「屬性抵抗降低」): 灰盾 + 箭頭
  if (/屬性抵抗/.test(s)) return /提升|上升|↑/.test(s) ? "effect_rebuff_up" : "effect_rebuff_down";
  if (/HP.{0,2}回復|回復.{0,3}HP|^回復/.test(s)) return "effect_heal";
  const st = s.match(/攻擊|防禦|特攻|特防|速度|命中|閃避|要害/);
  if (st) return `stat_${STAT_FILE[st[0]]}${/降低|下降|↓|-\d|−\d|－/.test(s) ? "_down" : ""}`;
  if (/回復/.test(s)) return "effect_heal";
  return "effect_other";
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
