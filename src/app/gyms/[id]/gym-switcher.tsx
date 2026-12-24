"use client";

// 道館切換器 — 一人可加入多館 (顧問常同時看好幾館)。
// 只有一館也要是下拉: 「加入 / 建立道館」的入口只在這裡, 而 /gyms 會自動轉進唯一道館 —
// 之前一館的人拿到別館的顧問碼根本無處輸入 (使用者抓包)。
//
// 館名旁邊的鉛筆 = 改道館名稱 (2026-12-13 使用者:「我的道館工具好像沒有可以更改道館名稱的地方」)。
// 只有這一館的管理員看得到 (RLS 的 gyms_update_admin 也只放管理員); 全站只有這一個入口。
// 做法照單場看板的「改賽事名稱」: 就地變輸入框, Enter / 離開存、Esc 取消。

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, Pencil, Plus, Shield } from "lucide-react";
import { toast } from "sonner";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { errText } from "@/lib/error-text";
import { Input } from "@/components/ui/input";
import { GYM_NAME_MAX, cleanGymName } from "@/lib/gym/gym-name";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const ROLE_LABELS: Record<string, string> = {
  admin: "管理員",
  member: "成員",
  advisor: "顧問",
};

export function GymSwitcher({
  currentId,
  gyms,
}: {
  currentId: string;
  gyms: { gymId: string; gymName: string; role: string }[];
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [renaming, setRenaming] = useState(false);
  // 樂觀的新名字: 存檔那一刻就換上, router.refresh 帶回新的 props 之後自然退場
  // (from 對不上現在的名字 = server 已經給了新的, 不再蓋)
  const [pending, setPending] = useState<{ from: string; to: string } | null>(null);
  // Esc 取消: 輸入框卸載時有的瀏覽器會補一次 blur, 不擋的話 Esc 也會存
  const cancelled = useRef(false);

  const current = gyms.find((g) => g.gymId === currentId);
  if (gyms.length === 0) return null;

  const nameOf = (g: { gymId: string; gymName: string }) =>
    g.gymId === currentId && pending && pending.from === g.gymName ? pending.to : g.gymName;
  const isAdmin = current?.role === "admin";

  async function saveName(raw: string) {
    setRenaming(false);
    if (cancelled.current || !current) return;
    const v = cleanGymName(raw);
    const before = current.gymName;
    if (!v || v === nameOf(current)) return;
    setPending({ from: before, to: v });
    // select 回來看有沒有真的改到: RLS 擋下的 update 不會報錯, 只是 0 列
    const { data, error } = await supabase.from("gyms").update({ name: v }).eq("id", current.gymId).select("id");
    if (error || !data?.length) {
      setPending(null);
      toast.error("名稱變更失敗", { description: errText(error) ?? "僅管理員可變更道館名稱" });
      return;
    }
    toast.success(`名稱已變更為「${v}」`);
    router.refresh();
  }

  const label = (
    <>
      <Shield className="h-4 w-4 shrink-0 text-amber-500" />
      {/* 手機獨佔一列: 名稱吃掉剩餘寬度 (館名可能很長, 截斷但看得到開頭),
          角色籤與 v 收在最右邊。桌機維持原本的 max-w-[9rem] 內嵌尺寸。 */}
      <span className="min-w-0 flex-1 truncate text-left sm:max-w-[9rem] sm:flex-none">
        {current ? nameOf(current) : "道館"}
      </span>
      {current && current.role !== "member" ? (
        // 手機字級下限 12px (text-xs), 桌機維持原本的 10px 小籤
        <span className="shrink-0 rounded-full bg-muted px-1.5 text-[10px] text-muted-foreground max-sm:text-xs">
          {ROLE_LABELS[current.role]}
        </span>
      ) : null}
    </>
  );

  return (
    // 手機: 自成一列 (切換器吃掉剩餘寬度, 鉛筆在最右); 桌機: 內嵌在分頁左邊
    <div className="flex w-full min-w-0 items-center gap-0.5 sm:w-auto sm:shrink-0">
      {renaming && current ? (
        <div className="flex min-w-0 flex-1 items-center gap-1.5 py-1 sm:flex-none">
          <Shield className="h-4 w-4 shrink-0 text-amber-500" />
          <Input
            autoFocus
            defaultValue={nameOf(current)}
            maxLength={GYM_NAME_MAX}
            aria-label="道館名稱"
            className="h-8 min-w-0 flex-1 sm:w-56 sm:flex-none"
            onFocus={(e) => e.currentTarget.select()}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") {
                cancelled.current = true;
                setRenaming(false);
              }
            }}
            onBlur={(e) => void saveName(e.currentTarget.value)}
          />
        </div>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              data-tour="gym-switcher"
              className={cn(
                "flex min-w-0 items-center gap-1.5 rounded-md py-2 pr-1.5 text-sm font-medium",
                "transition-colors hover:bg-accent",
                // 手機: 整列可點 (鉛筆以外); 觸控裝置再撐到 44px 高
                "flex-1 pointer-coarse:min-h-11 sm:flex-none sm:shrink-0"
              )}
              title="切換道館"
            >
              {label}
              <ChevronDown className="h-3.5 w-3.5 opacity-60" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            {gyms.map((g) => (
              // 直接指終點 /members: 指 /gyms/[id] 會多吃一次 next.config 的 307 轉導,
              // 而且 Link 預取不到轉導來源 (轉導規則保留給直接打網址的人)。
              // cookie 仍由目標道館頁的 ActiveGymSync 寫入。
              <DropdownMenuItem
                key={g.gymId}
                asChild
                // 觸控裝置每一列 44px (與頭像選單同一套做法)
                className={cn("pointer-coarse:min-h-11", g.gymId === currentId && "bg-accent")}
              >
                <Link href={`/gyms/${g.gymId}/members`}>
                  <Shield className="mr-2 h-4 w-4 text-amber-500" />
                  <span className="truncate">{nameOf(g)}</span>
                  <span className="ml-auto text-xs text-muted-foreground">{ROLE_LABELS[g.role]}</span>
                </Link>
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild className="pointer-coarse:min-h-11">
              <Link href="/gyms?list=1" data-tour="gym-switcher-add">
                <Plus className="mr-2 h-4 w-4" />
                加入 / 建立道館
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {isAdmin && !renaming ? (
        <button
          type="button"
          data-gym-rename
          onClick={() => {
            cancelled.current = false;
            setRenaming(true);
          }}
          title="變更道館名稱"
          aria-label="變更道館名稱"
          className="inline-flex min-h-7 min-w-7 shrink-0 items-center justify-center rounded p-1.5 text-muted-foreground transition-colors hover:text-foreground pointer-coarse:min-h-11 pointer-coarse:min-w-11"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  );
}
