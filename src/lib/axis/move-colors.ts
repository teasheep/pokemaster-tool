// 出招鍵的顏色 = 遊戲畫面上的顏色 (2026-12-13 使用者:「瞪眼應該是灰色的 你再看看遊戲影片那些的好不好 顏色再調整一下」)
//   ⚠ 不要換回站上的 TYPE_HEX (components/gym/export-image.ts) —— 那是本傳的配色: 一般 = 卡其、格鬥 = 紅、龍 = 紫、惡 = 咖啡,
//     遊戲 (寶可夢大師) 的出招盤是 一般 = 灰、格鬥 = 橘、龍 = 藍綠、惡 = 藍灰。
//   取色兩個來源互相對照 (對照表 C:\code\team\axis-tool\move-colors-1213.md):
//     1. 本機片庫 (docs/strategy-videos/archive) 的出招盤截格 —— 可以按的那一招的圓 = 那個屬性面板深的那一階 (水 / 龍 / 幽靈 取樣一致);
//        同一個屬性的面板有亮 / 深兩階 (遊戲的狀態), 一律取深的那一階
//     2. 遊戲自己的屬性徽章 (public/reference/ui/TYPE_0xx.webp) 的底色 —— 色相以它為準, 亮度照截格
//   這個檔不可以標 "use client" (排軸圖卡 axis-card-image.ts 之後也可以吃同一份)
import type { SyncPairType } from "@/lib/supabase/types";
import { typeIconUrl } from "@/data/sync-pairs";

export const MOVE_TYPE_HEX: Record<SyncPairType, string> = {
  normal: "#aaa9a9",
  fire: "#e84f51",
  water: "#54b9e6",
  electric: "#f8c52c",
  grass: "#45b850",
  ice: "#6cbcc6",
  fighting: "#f0814c",
  poison: "#c07acb",
  ground: "#c06e3f",
  flying: "#7395ed",
  psychic: "#f173a2",
  bug: "#a3c63c",
  rock: "#b08a6d",
  ghost: "#b787b2",
  dragon: "#2696bb",
  dark: "#7d7d97",
  steel: "#8797c3",
  fairy: "#f495a8",
};

/** 訓練家招式 = 遊戲出招盤上淺的藍綠 (截格: 「……!」「ブーストエナジー」可以按的時候 #63a4a0–#70b0ab) */
export const TRAINER_MOVE_HEX = "#66a9a5";

/** 拍招六角裡的屬性圖: 只有圖形 (屬性色 + 深色外框), 照遊戲 —— 不是圓形徽章; 由 scripts/make-type-glyphs.mjs 從徽章摳出來用上面的色票重新上色 */
export function typeGlyphUrl(type: SyncPairType): string {
  return typeIconUrl(type).replace("/ui/TYPE_", "/ui/type-glyph/TYPE_");
}
