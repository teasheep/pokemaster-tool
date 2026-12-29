// 排軸工具的選擇控制, 全頁同一套 (2026-12-11 使用者:「不要那麼多框框」「顏色 框線 背景圖這些我們就可以弄得簡約一點」)
//   分段 (一次選一個、選項少: 裝備種類 / 潛能分頁 / 分享) = 灰色軌道 + 白色滑塊, 沒有橘色、沒有外框
//   開關 / 標籤 (可以多選或單獨一顆: 要害 / 主題 / 詞條篩選) = 選中墨色, 沒選灰底
//   清單的一列 (潛能 / 詞條) = 沒有框, 滑過灰底, 選中灰底 + 打勾
//   橘色 (primary) 留給站上的導覽與主要按鈕; 排軸頁裡「選中」一律用墨色 / 白滑塊, 不要再混回 border-primary bg-primary/10
//   2026-12-12 (使用者:「AI 味很重」「配色」): 灰底一律是墨色的幾 % (--ax-fill / --ax-fill-2, globals.css), 不用帶黃的 muted;
//     按下去一律縮一點點 (--ax-ease), 滑塊與墨色的切換一律 150ms
import { cn } from "@/lib/utils";

const press = "transition-[background-color,color,box-shadow,scale] duration-150 ease-(--ax-ease) active:scale-[0.97]";

/** 裡面最後放一顆 <Glide className={segGlide} /> = 白滑塊滑過去 */
export const segGlide = "rounded-lg bg-card shadow-[0_1px_2px_rgb(0_0_0/0.08),0_0_0_0.5px_rgb(0_0_0/0.06)]";
export const segTrack = "flex gap-0.5 rounded-[10px] bg-(--ax-fill-2) p-0.5";
export const segItem = (on: boolean) =>
  cn(
    "flex min-h-8 flex-1 items-center justify-center gap-1 rounded-lg px-2 text-sm pointer-coarse:min-h-10 disabled:opacity-40",
    press,
    on ? "bg-card font-medium text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.08),0_0_0_0.5px_rgb(0_0_0/0.06)]" : "text-(--ax-sub) hover:text-foreground",
  );

export const chip = (on: boolean) =>
  cn(
    "inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs pointer-coarse:h-9 disabled:opacity-35",
    press,
    on ? "bg-foreground font-medium text-background" : "bg-(--ax-fill-2) text-foreground/85 hover:bg-(--ax-line)",
  );

export const listRow = (on: boolean) =>
  cn("flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left transition-colors duration-150 pointer-coarse:min-h-11", on ? "bg-(--ax-fill-2)" : "hover:bg-(--ax-fill)");

/** 有字的小鈕 (清單一列的「明細」「開啟」、排軸頁分數旁邊的「明細」): 清單上只有它們有框 = 看得出哪裡可以按 (標籤不可以再畫框) */
export const textBtn =
  "relative inline-flex h-8 shrink-0 items-center gap-0.5 whitespace-nowrap rounded-lg pl-2.5 pr-1.5 text-xs font-medium ring-1 ring-inset ring-foreground/20 transition-colors duration-150 after:absolute after:inset-x-0 after:content-[''] pointer-coarse:h-9 pointer-coarse:after:-inset-y-1";

/** 排軸頁的小圖示鈕 (復原 / 分享 / 往前往後…): 32px, 觸控 40px */
export const iconBtn = cn(
  "grid size-8 shrink-0 place-items-center rounded-lg text-(--ax-sub) hover:bg-(--ax-fill-2) hover:text-foreground disabled:pointer-events-none disabled:opacity-30 pointer-coarse:size-10",
  press,
);
