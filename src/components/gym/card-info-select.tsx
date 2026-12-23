"use client";

// 卡牆的「顯示」多選下拉 —— 讓使用者自己決定卡片下方要多顯示哪些資訊
// (2026-09-29 使用者:「在顯示的地方加一個多選下拉選單, 讓使用者自己決定要顯示哪些東西」)。
// 按鈕只有一顆圖示 (改過才亮), 跟排序 / 篩選同一排、同一個尺寸 (不要在旁邊再掛說明)。

import { Eye } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CARD_INFO_KEYS, CARD_INFO_LABELS, serializeCardInfo, type CardInfoKey } from "@/lib/pairs/potentials";

export function CardInfoSelect({
  value,
  onChange,
}: {
  value: CardInfoKey[];
  onChange: (next: CardInfoKey[]) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {/* 只有圖; 跟預設不一樣才亮 (原本寫「顯示 1」, 看不出 1 是什麼) */}
        <Button
          variant="outline"
          size="sm"
          aria-label="卡片顯示"
          title="卡片顯示"
          className={cn("h-9 w-9 shrink-0 px-0 pointer-coarse:h-11 pointer-coarse:w-11", serializeCardInfo(value) !== null && "border-primary bg-accent text-foreground")}
        >
          <Eye className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {CARD_INFO_KEYS.map((k) => (
          <DropdownMenuCheckboxItem
            key={k}
            checked={value.includes(k)}
            // 勾完不要關掉選單 —— 這是多選, 一次勾好幾個是常態
            onSelect={(e) => e.preventDefault()}
            onCheckedChange={(on) =>
              onChange(CARD_INFO_KEYS.filter((x) => (x === k ? on : value.includes(x))))
            }
            className="pointer-coarse:min-h-11"
          >
            {CARD_INFO_LABELS[k]}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
