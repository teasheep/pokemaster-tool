// 排軸工具的選擇控制, 全頁同一套 (2026-12-11 使用者:「不要那麼多框框」「顏色 框線 背景圖這些我們就可以弄得簡約一點」)
//   分段 (一次選一個、選項少: 裝備種類 / 潛能分頁 / 分享) = 灰色軌道 + 白色滑塊, 沒有橘色、沒有外框
//   開關 / 標籤 (可以多選或單獨一顆: 要害 / 主題 / 詞條篩選) = 選中墨色, 沒選灰底
//   清單的一列 (潛能 / 詞條) = 沒有框, 滑過灰底, 選中灰底 + 打勾
//   橘色 (primary) 留給站上的導覽與主要按鈕; 排軸頁裡「選中」一律用墨色 / 白滑塊, 不要再混回 border-primary bg-primary/10
import { cn } from "@/lib/utils";

export const segTrack = "flex gap-0.5 rounded-lg bg-muted p-0.5";
export const segItem = (on: boolean) =>
  cn(
    "flex min-h-8 flex-1 items-center justify-center gap-1 rounded-md px-2 text-sm transition-colors pointer-coarse:min-h-10 disabled:opacity-40",
    on ? "bg-background font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
  );

export const chip = (on: boolean) =>
  cn(
    "inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs transition-colors pointer-coarse:h-9 disabled:opacity-35",
    on ? "bg-foreground font-medium text-background" : "bg-muted hover:bg-accent",
  );

export const listRow = (on: boolean) =>
  cn("flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left transition-colors pointer-coarse:min-h-11", on ? "bg-muted" : "hover:bg-muted/60");
