"use client";

// 排軸工具的 modal (2026-12-11 使用者:「有些東西該收起來收起來 像分享權限這種就應該去右上角然後跳 modal」
//   「裝備石盤潛能 感覺也能設計新的UI 新的 modal 去編輯」)
//   手機 = 從下面滑上來的一張 (跟站上的側板一樣是 bottom sheet), 桌機 = 置中
//   head = 標題那一塊 (固定), bar = 標題下面固定的一條 (分頁), children = 會捲的內容 —— 捲的是內容那一層, 標題與分頁不跟著捲
//   石盤的黏頂列用 GRID_STICKY.dialog (top-0): 捲動的那一層沒有上邊距
import { useSmoothHeight } from "@/components/motion";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export function AxisDialog({
  open, onOpenChange, title, description, head, bar, foot, keepOpen = false, quietFocus = false, children, className,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 對話框的名字 (讀螢幕用; head 沒給時也畫出來) */
  title: string;
  description?: string;
  /** 自己畫標題那一塊 (要自己放 <DialogTitle>), 沒給 = 一行標題 */
  head?: React.ReactNode;
  bar?: React.ReactNode;
  /** 固定在最下面的一塊 (合計 / 取消・儲存), 不跟著捲 */
  foot?: React.ReactNode;
  /** 有還沒儲存的東西: 點到外面不關 (× / Esc / 取消照樣關) */
  keepOpen?: boolean;
  /** 打開時不把游標放進第一個輸入框 (手機會直接跳出鍵盤) */
  quietFocus?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const size = useSmoothHeight();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        ref={size}
        ownLayout
        // 提示 (toast) 上的鈕在視窗外面: 按「復原」不可以順便把視窗關掉
        onInteractOutside={(e) => { if (keepOpen || (e.target as HTMLElement | null)?.closest?.("[data-sonner-toaster]")) e.preventDefault(); }}
        onOpenAutoFocus={quietFocus ? (e) => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); } : undefined}
        className={cn(
          "flex max-h-[min(90dvh,56rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg",
          // 手機: 貼著底部、整個寬, 上面兩個角圓的
          "t-modal-sheet max-sm:top-auto max-sm:bottom-0 max-sm:max-h-[92dvh] max-sm:max-w-full max-sm:translate-y-0 max-sm:rounded-b-none max-sm:pb-[env(safe-area-inset-bottom)]",
          className,
        )}
      >
        <div className="shrink-0 px-4 pb-3 pt-4 pr-12">
          {head ?? <DialogTitle className="text-base font-semibold">{title}</DialogTitle>}
          <DialogDescription className={description ? "mt-0.5 text-xs text-(--ax-sub)" : "sr-only"}>{description ?? title}</DialogDescription>
        </div>
        {bar && <div className="shrink-0 px-4 pb-3">{bar}</div>}
        <div data-dialog-scroll className="scroll-fade min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-5">{children}</div>
        {foot && <div className="shrink-0 border-t border-(--ax-line) px-4 py-3">{foot}</div>}
      </DialogContent>
    </Dialog>
  );
}
