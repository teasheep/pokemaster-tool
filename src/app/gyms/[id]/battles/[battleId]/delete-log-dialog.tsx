"use client";

// 刪除對戰紀錄的確認 —— 關卡卡片與「對戰紀錄」側板共用同一個 (動的是全館共享的紀錄, 誤觸不能直接刪)

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export function DeleteLogDialog({
  open,
  onClose,
  onConfirm,
  who,
  where,
  tickets,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  who: string;
  /** 輪次 (R1 / Ex3); 沒記輪次 = null */
  where: string | null;
  tickets: number;
}) {
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>刪除這筆對戰紀錄?</AlertDialogTitle>
          <AlertDialogDescription>
            {`${who}${where ? ` 在 ${where}` : ""} 的對戰紀錄會被刪除${tickets > 0 ? `, 並退回 ${tickets} 張挑戰券` : ""}。`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>先不要</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className="bg-destructive text-white hover:bg-destructive/90"
          >
            {tickets > 0 ? "刪除紀錄並退回挑戰券" : "刪除紀錄"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
