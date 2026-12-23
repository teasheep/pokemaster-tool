"use client";

/* eslint-disable @next/next/no-img-element */

// 糖果圖標與庫存列 — 遊戲真實制度:
//   招式糖 (升寶數) 按「拍組角色」分五種: 攻擊/技巧/輔助/衝刺/場地
//   + 通用糖 (5★ Move Candy, 群內俗稱黃糖) — 任何拍組都能吃
//   + 棒棒糖 (超覺醒糖果) — 升超覺醒; 通用糖可兌換棒棒糖
// 圖片 = 遊戲內 item 圖 (serebii / bulbapedia), 放 public/reference/ui/candy/。
// 副檔名一律 .webp — scripts/convert-card-images.mjs 把 256px 的 PNG 原檔縮到 128px
// (全站最大顯示 60px × DPR2) 再轉檔; PNG 留 repo 但不進部署 (public/.assetsignore)。
// 之後要放大顯示尺寸的話, 先去那支腳本把 CANDY_PX 調上去, 不然會糊。

import { useCallback, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { errText } from "@/lib/error-text";
import { candyWideGrid } from "@/lib/gym/candy-grid";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { useCoalescedWrite } from "@/lib/pairs/use-coalesced-write";
import type { SyncPairRole } from "@/lib/supabase/types";

export type CandyType =
  // 糖果 (0015)
  | "universal"
  | "strike"
  | "tech"
  | "support"
  | "sprint"
  | "field"
  | "superawakening"
  // 體系蛋糕捲與成長潛力券 (0064)
  | "cake_strike"
  | "cake_tech"
  | "cake_support"
  | "cake_sprint"
  | "cake_field"
  | "power_up"
  // 突破界限的兩種證明 + 兌換/保護類 (0074)
  | "proof_excellence"
  | "proof_perfection"
  | "ever_pin"
  | "cake_voucher"
  | "daily_ticket"
  // 道館對戰兌換券 (0093)
  | "gym_voucher";

/**
 * 背包的分組 —— 照 pomasters 背包分頁的分類 (2026-09-09 使用者指定抄那個版面)。
 *
 * 分組只影響**畫面**: 資料層仍然是同一張 member_candies (candy_type 的值域見 0064 的 check),
 * 所以總數、活動紀錄、compact 版都照舊吃 CANDY_TYPES 這一份攤平的清單。
 * 組內順序與角色糖一致 (攻擊/技術/輔助/速戰/場地), 五種蛋糕捲的顏色就是那五個角色。
 */
export const CANDY_GROUPS: { key: string; label: string; types: CandyType[] }[] = [
  {
    key: "candy",
    label: "糖果",
    types: ["universal", "strike", "tech", "support", "sprint", "field", "superawakening"],
  },
  {
    // 2026-09-11 使用者:「把蛋糕券歸類在體系, 把金票放在其他, 這樣體系與潛力就直接改成體系」
    // —— 兌換券換到的就是體系蛋糕捲, 跟它們放一起; 金票 (5★ 成長潛力券) 與體系無關。
    key: "role",
    label: "體系",
    types: ["cake_strike", "cake_tech", "cake_support", "cake_sprint", "cake_field", "cake_voucher"],
  },
  {
    key: "limit",
    label: "突破界限",
    types: ["proof_excellence", "proof_perfection"],
  },
  {
    // 剩下的共通點只有「不是練度素材」, 所以就叫其他
    key: "misc",
    label: "其他",
    types: ["power_up", "ever_pin", "daily_ticket", "gym_voucher"],
  },
];

/** 攤平的全集 (總數、compact 版、活動紀錄的對照都吃這一份) */
export const CANDY_TYPES: CandyType[] = CANDY_GROUPS.flatMap((g) => g.types);

/** 名稱一律照遊戲解包的 zh-TW (move_levelup / exrole_release / other_item_name), 數字用半形 */
export const CANDY_LABELS: Record<CandyType, string> = {
  universal: "技能糖果★5",
  strike: "技能糖果（紅）★5",
  tech: "技能糖果（綠）★5",
  support: "技能糖果（藍）★5",
  sprint: "技能糖果（橙）★5",
  field: "技能糖果（紫）★5",
  superawakening: "超覺醒糖果",
  // 名稱由使用者提供 (2026-09-09): 蛋糕捲依顏色區分, 顏色 → 角色的對應是從官方圖取樣的,
  // 與既有角色糖的配色完全一致 (紅 #ff2b4f 攻擊 / 綠 #05b294 技術 / 藍 #0096ea 輔助 /
  // 橙 #ef7a12 速戰 / 紫 #a72bee 場地)。
  cake_strike: "體系蛋糕捲（紅）",
  cake_tech: "體系蛋糕捲（綠）",
  cake_support: "體系蛋糕捲（藍）",
  cake_sprint: "體系蛋糕捲（橙）",
  cake_field: "體系蛋糕捲（紫）",
  power_up: "成長潛力券★5",
  // 0074. 名稱一律照官方 zh-TW 的用字 (神奇寶貝百科「道具列表（Masters）」對過日文與英文):
  //   極致之證 極致の証 Certificate of Excellence / 超越之證 超越の証 Plaque of Perfection
  //   不變別針 かわらずのピン Ever Pin (鎖住技能裝備的標籤與追加效果各一個)
  //   體系蛋糕捲獎牌兌換券 ロールケーキのメダル引換券 Roll Cake Coin Voucher
  //   每日券 デイリーチケット Daily Ticket
  proof_excellence: "極致之證",
  proof_perfection: "超越之證",
  ever_pin: "不變別針",
  cake_voucher: "體系蛋糕捲獎牌兌換券",
  daily_ticket: "每日券",
  // 0093 (2026-12-18 使用者:「這個道具加進教練休息室」): 名稱照遊戲解包 (OtherItem 19280100001,
  //   ジムバトル引換券 / Gym Battle Voucher), 訓練家道館的交換處用。不是打道館戰的「道館對戰挑戰券」。
  gym_voucher: "道館對戰兌換券",
};

/**
 * ⏸ **還欠一組**: 0036 那 5 種 (potential_cookie / potential_scroll / champion_spirit /
 * legendary_spirit / skill_feather) 的 check 約束 2026-08 就加了, 但到今天為止
 * **從來沒有出現在畫面上** —— 因為 public/reference/ui/candy/ 底下還沒有它們的圖。
 * 要上線就是: 找圖 → 放進 CANDY_GROUPS 的某一組 → 補 CANDY_LABELS。
 * 資料層不用再動 (0064 的 check 已經含這 5 種)。
 */

export function candyLabel(t: CandyType): string {
  return CANDY_LABELS[t];
}

/** 拍組角色 → 可吃的角色糖 (通用糖另計; 複合角色 multi 沒有專屬糖只吃通用) */
export function candyForRole(role: SyncPairRole | null): CandyType | null {
  if (role === null || role === "multi") return null;
  return role; // 其餘五種角色與角色糖同名 (strike/tech/support/sprint/field)
}

/** 道具圖 —— 畫面與匯出圖 (比較的下載圖片) 共用這一支, 不要各自拼路徑 */
export function candyIconSrc(type: CandyType): string {
  return `/reference/ui/candy/${type}.webp`;
}

export function CandyIcon({
  type,
  size = 22,
  className,
}: {
  type: CandyType;
  size?: number;
  className?: string;
}) {
  return (
    <img
      src={candyIconSrc(type)}
      alt={CANDY_LABELS[type]}
      width={size}
      height={size}
      draggable={false}
      className={cn("inline-block select-none object-contain", className)}
    />
  );
}

/**
 * 道具底盤的顏色 —— 遊戲裡每個道具坐在哪一種圓盤上是**固定的**, 它就是道具的稀有度。
 *
 * 2026-09-11 使用者:「兩個證是紅色的外框, 兩個券是一般藍綠色外框, 只有別針是對的」。
 * 對照神奇寶貝百科「道具列表（Masters）」每一列的稀有度圖示:
 *   稀有度 0 = 藍綠 (一般) / 3 = 金 / 8 = 紅 / 9 = 彩虹, 另有 1 銅 2 銀 (目前用不到)。
 * 我們原本**所有道具都套金盤** (上游 pomasters 的 items.json 12 種全是 gold),
 * 所以新加的五種一眼就看得出不對。
 *
 * ⚠ 沒列在這裡的一律金盤 —— 其餘糖果與體系蛋糕捲在百科上都是稀有度 3, 對得上。
 *
 * 2026-09-21 使用者:「棒棒糖外圍是彩色框欸」—— 又是同一類回報 (講的是遊戲裡的樣子, 我們畫錯)。
 * 查過我們這邊: 棒棒糖不在 PLATE 裡 → 吃預設金盤, 程式與圖都沒有任何彩色外框, 所以差異是我們少畫了。
 * 棒棒糖 (超覺醒糖果) 是稀有度 9 = 彩虹, 就是原本註解裡寫「目前用不到」的那一種。
 * ⚠ `item_plate_rainbow.png` **是百科的原件, 不要自己配色**。第一版我用金盤改色掃一圈色相,
 * 使用者回「是彩虹框沒錯 但顏色跑掉了」—— 實際的環不是單向漸層: 從 3 點鐘開始順時針是
 * 紅→橙→黃→綠→青→藍(6 點)→紫(9 點)→深藍→青綠→黃(12 點)→橙→紅, 等於繞一圈跑了兩次光譜, 自己配配不出來。
 * 取得方式: 神奇寶貝百科的 `File:PM_道具稀有度9_icon.png` (256×256) 縮到 100×100。
 * 已驗證那是同一套美術 —— 百科的稀有度 3 (金) 與我們原本的 item_plate 逐點對得上
 * (環色 148,108,35 vs 156,116,40、內盤 223,239,236 vs 223,239,235、白反光與邊界都一致)。
 * ⚠ 百科擋程式化下載 (curl/WebFetch 都 403), 要用瀏覽器開圖 → canvas → 存檔。
 */
const PLATE: Partial<Record<CandyType, "red" | "teal" | "rainbow">> = {
  proof_excellence: "red",
  proof_perfection: "red",
  cake_voucher: "teal",
  daily_ticket: "teal",
  gym_voucher: "teal", // 解包 OtherItem.rarity 0
  superawakening: "rainbow",
};

const PLATE_SRC = {
  gold: "/reference/ui/item_plate.webp",
  red: "/reference/ui/item_plate_red.webp",
  teal: "/reference/ui/item_plate_teal.webp",
  rainbow: "/reference/ui/item_plate_rainbow.webp",
} as const;

/** 這個道具坐的那一種圓盤 (匯出圖也吃這一支 —— 稀有度的顏色只有 PLATE 一份) */
export function candyPlateSrc(type: CandyType): string {
  return PLATE_SRC[PLATE[type] ?? "gold"];
}

/**
 * 遊戲內道具袋的圓盤底座 (`item_bg_*`) —— 糖果圖疊在它上面就是背包裡那一格的長相。
 * 2026-09-09 使用者指定抄 pomasters 的背包分頁版面。
 *
 * 底座**只是裝飾**, 所以 aria-hidden 且不進無障礙樹; 真正的名稱在 CandyIcon 的 alt。
 * 數量 0 時整格淡化 (與對方的 `.noItem` 同一個做法) —— 一眼看得出哪些還沒有。
 */
export function CandyPlate({
  type,
  size = 56,
  dim = false,
  className,
}: {
  type: CandyType;
  size?: number;
  dim?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn("relative inline-flex shrink-0 items-center justify-center", dim && "opacity-40", className)}
      style={{ width: size, height: size }}
    >
      <img
        src={candyPlateSrc(type)}
        alt=""
        aria-hidden
        width={size}
        height={size}
        draggable={false}
        className="absolute inset-0 select-none object-contain"
      />
      <CandyIcon type={type} size={Math.round(size * 0.82)} className="relative" />
    </span>
  );
}

export type CandyCounts = Partial<Record<CandyType, number>>;

/**
 * 數量上限 —— **與 `member_candies` 的 check 必須是同一個數字** (0073 從 999 放寬到 9999)。
 * 前端夾得比資料庫寬 = 打了 1200 會跳一句 check constraint 的英文錯誤;
 * 夾得比資料庫窄 = 打了 1200 靜靜變成上限。兩種都不會有人回報。
 * 輸入框收幾位數也吃它 (String(MAX_COUNT).length), 不要另外寫死位數。
 */
export const MAX_COUNT = 9999;

/**
 * 可以直接打字的數量格 (2026-09-11 使用者:「背包除了 +- 以外要多可以輸入數字的功能,
 * 否則一個一個點會很累」)。
 *
 * 一次拿到幾十顆糖是常態, 而 ＋ 一下加一 —— 要從 0 點到 40 就是 40 下。
 *
 * 幾個刻意的選擇:
 *  - **type="text" + inputMode="numeric"**: 手機叫得出數字鍵盤, 但沒有 number 那顆
 *    上下箭頭 (它在這個尺寸裡會把版面擠歪), 而且值由我們自己正規化, 不會出現
 *    "1e5"、"-3"、"007" 這種瀏覽器允許但我們不想要的東西。
 *  - **聚焦就全選**: 這個功能的重點是「一次改掉」, 不是在既有數字後面接著打。
 *  - **空白不等於 0**: 使用者清空是為了重打, 那一瞬間不要寫 0 進資料庫 (那會留下一筆
 *    歸零的紀錄)。離開時還是空的就退回原本的值。
 *  - 每打一個字就送一次 —— 沒關係, 寫入那一層會合併 (見 useMyCandies 的註解),
 *    打 "40" 只會送出最後的 40。
 */
function CountInput({
  type,
  value,
  onChange,
  className,
}: {
  type: CandyType;
  value: number;
  onChange: (next: number) => void;
  className?: string;
}) {
  /** null = 沒在編輯, 直接顯示 value */
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={draft ?? String(value)}
      aria-label={`${CANDY_LABELS[type]} 數量`}
      onFocus={(e) => {
        setDraft(String(value));
        e.currentTarget.select();
      }}
      onChange={(e) => {
        const raw = e.target.value.replace(/\D/g, "").slice(0, String(MAX_COUNT).length);
        setDraft(raw);
        if (raw !== "") onChange(Math.min(MAX_COUNT, Number(raw)));
      }}
      onBlur={() => setDraft(null)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
      }}
      className={cn(
        "shrink-0 rounded-md bg-transparent text-center font-bold tabular-nums",
        // 平常看起來就是那個數字; hover/聚焦才長出可以打字的樣子
        "cursor-text transition-colors hover:bg-accent/60 focus:bg-accent focus:outline-none",
        "focus:ring-2 focus:ring-primary/40",
        value === 0 && "text-muted-foreground",
        className
      )}
    />
  );
}


/** 桌機的 −/＋: 平常都藏, 滑過去才出現, 按不動的淡一點 —— disabled 不可以蓋過「藏」(原本數量 0 時只有 − 一直在) */
const STEP_REVEAL =
  "opacity-0 group-hover/candy:opacity-100 group-hover/candy:disabled:opacity-30 pointer-coarse:opacity-100 pointer-coarse:disabled:opacity-30 motion-reduce:transition-none";

/**
 * 糖果庫存列。
 * 增減: hover 每顆糖時左右浮出 −/＋ 鈕 (桌機); 觸控裝置 (pointer-coarse)
 * 沒有 hover, −/＋ 常駐顯示。editable=false 時純顯示 (看別人的庫存)。
 */
export function CandyBar({
  counts,
  onChange,
  editable = true,
  compact = false,
  types = CANDY_TYPES,
  wide = false,
}: {
  counts: CandyCounts;
  onChange?: (type: CandyType, next: number) => void;
  editable?: boolean;
  compact?: boolean;
  /** 只畫這幾種 (背包分組用)。不給就是全部 —— 看別人的庫存與 compact 版都吃全集。 */
  types?: CandyType[];
  /** 寬螢幕照外面的七欄排 (/resources, lib/gym/candy-grid.ts); 不給 = 固定寬的小卡換行 */
  wide?: boolean;
}) {
  const shown = compact ? types.filter((t) => (counts[t] ?? 0) > 0) : types;
  if (compact && shown.length === 0) return null;

  if (compact || !editable) {
    return (
      <div
        className={cn(
          "flex flex-wrap items-center gap-1.5",
          // 唯讀的完整庫存 (看別人的糖) 在手機也改成整寬一列, 才放得下名稱
          !compact && "max-sm:flex-col max-sm:items-stretch max-sm:gap-2"
        )}
      >
        {shown.map((t) => {
          const n = counts[t] ?? 0;
          return (
            <span
              key={t}
              title={`${CANDY_LABELS[t]}: ${n} 個`}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border bg-background px-2 py-1",
                !compact && "max-sm:w-full max-sm:gap-2 max-sm:rounded-xl max-sm:px-2.5 max-sm:py-1.5",
                n === 0 && "opacity-45"
              )}
            >
              <CandyIcon type={t} size={compact ? 22 : 34} />
              {!compact ? (
                <span className="min-w-0 text-sm font-medium max-sm:flex-1 sm:text-xs">
                  {CANDY_LABELS[t]}
                </span>
              ) : null}
              <span
                className={cn(
                  "tabular-nums font-semibold",
                  compact ? "text-xs" : "text-sm",
                  n === 0 && "text-muted-foreground"
                )}
              >
                {n}
              </span>
            </span>
          );
        })}
      </div>
    );
  }

  const clamp = (n: number, delta: number) => Math.max(0, Math.min(MAX_COUNT, n + delta));

  // 外層包一顆單純的 div: 呼叫端有人把 CandyBar 放在 space-y-* 容器裡,
  // 直接回傳 Fragment (兩個子節點) 會多長出一段間距。
  return (
    <div>
      {/* 手機: 每種糖各佔滿整列 (圖 + 繁中名稱 + −/數值/＋)。
          舊版是桌機那排小卡直接掉到手機 → 七張卡只用畫面左邊三分之一, 而且沒有名稱,
          只能靠圖案猜是哪一種糖 (桌機至少還有 hover title, 手機沒有 hover)。 */}
      <div className="flex flex-col gap-2 sm:hidden">
        {shown.map((t) => {
          const n = counts[t] ?? 0;
          const bump = (delta: number) => onChange?.(t, clamp(n, delta));
          return (
            <div
              key={t}
              className={cn(
                "flex w-full items-center gap-2 rounded-xl border bg-background py-1.5 pl-2.5 pr-1.5 transition-all",
                n > 0 ? "shadow-sm" : "opacity-60"
              )}
            >
              <CandyPlate type={t} size={48} dim={n === 0} className="shrink-0" />
              <span className="min-w-0 flex-1 text-sm font-medium leading-tight">
                {CANDY_LABELS[t]}
              </span>
              <button
                type="button"
                onClick={() => bump(-1)}
                disabled={n <= 0}
                aria-label={`${CANDY_LABELS[t]} -1`}
                className={cn(
                  "flex h-11 w-11 shrink-0 items-center justify-center rounded-full border text-xl font-bold leading-none text-muted-foreground transition-all",
                  "active:scale-90 disabled:opacity-30 motion-reduce:transition-none"
                )}
              >
                −
              </button>
              <CountInput
                type={t}
                value={n}
                onChange={(next) => onChange?.(t, next)}
                className="h-11 w-16 text-lg"
              />
              <button
                type="button"
                onClick={() => bump(1)}
                disabled={n >= MAX_COUNT}
                aria-label={`${CANDY_LABELS[t]} +1`}
                className={cn(
                  "flex h-11 w-11 shrink-0 items-center justify-center rounded-full border text-xl font-bold leading-none text-muted-foreground transition-all",
                  "active:scale-90 disabled:opacity-30 motion-reduce:transition-none"
                )}
              >
                ＋
              </button>
            </div>
          );
        })}
      </div>

      {/* 桌機: 維持原本的橫排小卡 (hover 才浮出 −/＋) */}
      <div className={cn("flex flex-wrap items-center gap-2 max-sm:hidden", wide && candyWideGrid(types.length))}>
        {shown.map((t) => {
          const n = counts[t] ?? 0;
          const bump = (delta: number) => onChange?.(t, clamp(n, delta));
          return (
            <div
              key={t}
              className={cn(
                "group/candy flex w-36 flex-col items-center gap-1 rounded-xl border bg-background px-1.5 py-1.5 transition-all",
                wide && "xl:w-auto",
                n > 0 ? "shadow-sm" : "opacity-55 hover:opacity-100"
              )}
            >
              <div className="flex items-center gap-1">
              {/* − 鈕: 桌機 hover 才浮現, 觸控裝置常駐 */}
              <button
                type="button"
                onClick={() => bump(-1)}
                disabled={n <= 0}
                aria-label={`${CANDY_LABELS[t]} -1`}
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full border pointer-coarse:h-11 pointer-coarse:w-11 text-base font-bold leading-none text-muted-foreground transition-all",
                  "hover:bg-destructive/10 hover:text-destructive active:scale-90",
                  STEP_REVEAL
                )}
              >
                −
              </button>
              <span className="flex flex-col items-center px-0.5">
                <CandyPlate type={t} size={60} dim={n === 0} />
                <CountInput
                  type={t}
                  value={n}
                  onChange={(next) => onChange?.(t, next)}
                  className="w-14 text-lg leading-tight"
                />
              </span>
              {/* ＋ 鈕 */}
              <button
                type="button"
                onClick={() => bump(1)}
                disabled={n >= MAX_COUNT}
                aria-label={`${CANDY_LABELS[t]} +1`}
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full border pointer-coarse:h-11 pointer-coarse:w-11 text-base font-bold leading-none text-muted-foreground transition-all",
                  "hover:bg-emerald-500/10 hover:text-emerald-600 active:scale-90",
                  STEP_REVEAL
                )}
              >
                ＋
              </button>
              </div>
              {/* 名稱固定兩行高, 一排才對得齊 */}
              <span className="flex h-[2.5em] w-full items-center justify-center text-center text-xs leading-tight text-balance">
                {CANDY_LABELS[t]}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** 一次寫入要送的東西。**gym/member 放在 payload 裡不是閉包裡** —— 見 flush 的註解。 */
type CandyWrite = { gymId: string; memberId: string; type: CandyType; count: number };

/**
 * 資料庫拒絕時要講人話 (2026-09-11 使用者:「超過 9999 的時候右上角會跳資料庫的錯誤,
 * 可以弄個合理一點的錯誤訊息」)。
 *
 * 預設的 `error.message` 是 Postgres 的原文, 長這樣:
 *   new row for relation "member_candies" violates check constraint "member_candies_count_check"
 * —— 對使用者完全沒有意義, 而且看起來像站壞了。
 *
 * ⚠ 這是**保底**不是主要防線: 正常情況下 CountInput 與 +/- 都夾在 MAX_COUNT 以內,
 * 根本送不出超過的值。會走到這裡只有兩種情況, 兩種都該講清楚是什麼事:
 *   1. 前端已經上線但 migration 還沒套 (上限或道具種類還是舊的);
 *   2. 有人繞過 UI 直接打 API。
 */
function candyErrorText(err: { message?: string; code?: string }): string {
  const m = err.message ?? "";
  if (/member_candies_count_check/.test(m)) return `數量只能填 0 到 ${MAX_COUNT}`;
  if (/member_candies_candy_type_check/.test(m)) return "這個道具還沒開放, 稍後再試一次";
  return errText(m) ?? "請再試一次";
}

/** 自己的糖果庫存 (載入 + 樂觀更新), 給我的拍組頁用 */
export function useMyCandies(gymId: string | null, memberId: string | null) {
  const supabase = useMemo(() => createClient(), []);
  const [counts, setCounts] = useState<CandyCounts | null>(null);

  const load = async () => {
    if (!memberId) return;
    const { data } = await supabase
      .from("member_candies")
      .select("candy_type, count")
      .eq("member_id", memberId);
    const m: CandyCounts = {};
    for (const r of data ?? []) m[r.candy_type as CandyType] = r.count;
    setCounts(m);
  };

  /**
   * 同一種糖的寫入要**排隊**。
   *
   * ⚠ 前科 (2026-09-10, 使用者:「為什麼 9/9 草地人會從 5→6? 是記錄問題還是預設問題?」):
   * 舊版是「每按一次就立刻送一個**絕對值** upsert」, 連點時五六個請求同時在飛,
   * 而 **HTTP 不保證到達順序** —— 送出去的 1,2,3,4,5 有機會以 3,2,1,4,5 落地。
   * 症狀有兩種, 都很難懷疑到這裡:
   *   1. 道館紀錄冒出讀不懂的跳號 (實測線上 277 筆糖果異動裡有 7 筆: 1→4 / 5→7 / 第一筆就是 3);
   *   2. **最後存下來的數字可能少一格** —— 雷歐 2026-09-10 那次, 畫面顯示 7 而資料庫是 6,
   *      持續了 5 秒; 他當時如果收手就真的少一顆, 而畫面不會告訴他。
   * 樂觀更新讓畫面永遠是對的, 所以這個壞法完全沒有徵兆。
   *
   * 解法兩層: `useCoalescedWrite` 讓連點只送最後一個值 (450ms), 再加**每一種糖各一條佇列**
   * 保證跨視窗的先後 —— 只有合併沒有佇列的話, 慢的那一趟還是可能後到。
   *
   * ⚠ **gymId / memberId 走 payload 不走閉包**: 這支 hook 的 memberId 會變 (管理員在
   * 成員頁換人看), 而 useCoalescedWrite 記住的是**最新那顆 flush**。用閉包的話,
   * 換人當下還在等的那一筆會被寫到**新的那個人**身上。
   */
  const queues = useRef(new Map<string, Promise<void>>());
  const flush = useCallback(
    (key: string, w: CandyWrite) => {
      const tail = (queues.current.get(key) ?? Promise.resolve()).then(async () => {
        const { error } = await supabase.from("member_candies").upsert(
          { gym_id: w.gymId, member_id: w.memberId, candy_type: w.type, count: w.count },
          { onConflict: "member_id,candy_type" }
        );
        if (error) toast.error("更新失敗", { description: candyErrorText(error) });
      });
      queues.current.set(key, tail);
      return tail;
    },
    [supabase]
  );
  /** 合併規則 = 後者整包取代 (payload 就是「這種糖最後是幾個」, 不是差量) */
  const schedule = useCoalescedWrite<CandyWrite>(flush, (_prev, next) => next);

  const change = (type: CandyType, next: number) => {
    if (!gymId || !memberId) return;
    // 畫面照舊立刻動 —— 合併的只有網路那一段
    setCounts((prev) => ({ ...(prev ?? {}), [type]: next }));
    schedule(`${memberId}:${type}`, { gymId, memberId, type, count: next });
  };

  return { counts, load, change };
}
