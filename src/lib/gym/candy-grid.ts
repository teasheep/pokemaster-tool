// 道具在寬螢幕 (xl) 的排法: 七欄對齊, 糖果一排 / 體系一排 / 突破界限 2 + 其他 4 同一排
//   candy.tsx 與骨架 (skeletons.tsx) 都要用 → 放中立的檔案, 不可以標 "use client"
/** 每一組佔七欄的哪幾欄 (順序 = CANDY_GROUPS) */
export const CANDY_WIDE_GROUP = ["xl:col-span-7", "xl:col-span-7", "xl:col-span-2", "xl:col-span-4 xl:col-start-4"];
/** 組裡面幾欄 (佔滿整排的那兩組照七欄, 格子才會上下對齊) */
export const candyWideGrid = (n: number) => (n <= 2 ? "xl:grid xl:grid-cols-2" : n <= 4 ? "xl:grid xl:grid-cols-4" : "xl:grid xl:grid-cols-7");
