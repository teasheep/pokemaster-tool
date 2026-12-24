"use client";

// 道館子導覽 tabs — 所有 /gyms/[id]/** 頁共用, 解決「隊伍庫/攻略庫只能從賽事頁按鈕進」
// 的孤島問題。usePathname 高亮目前分頁。

import { useEffect, useSyncExternalStore } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";

import {
  GYM_SECTIONS,
  URL_STATE_EVENT,
  readGymUrl,
  rememberGymUrl,
  subscribeGymUrls,
  type GymSection,
} from "@/lib/gym/tab-memory";
import { Glide } from "@/components/motion";
import { cn } from "@/lib/utils";

/**
 * 導覽中的細線 — 點了到換頁之間什麼都不動, 使用者會以為沒點到。
 * useLinkStatus 必須是 <Link> 的後代才拿得到 pending (Next 16 的 next/link 匯出)。
 * delay-100 是去抖動: 預取命中的快導覽在 100ms 內就結束, 線根本不會浮出來。
 * -bottom-0.5 = 貼齊 border-b-2 那條帶 (仍在 border box 內, 不會被 nav 的
 * overflow-x-auto 裁掉); active tab 底下本來就是同一個 primary, 疊上去看不出差別。
 */
function TabPending() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-primary",
        "opacity-0 transition-opacity delay-100 duration-150 motion-reduce:transition-none",
        pending && "opacity-100"
      )}
    />
  );
}

export function GymTabs({ gymId }: { gymId: string }) {
  const pathname = usePathname();
  const base = `/gyms/${gymId}`;

  /**
   * 每個分頁記住上次停在哪 (gym/tab-memory.ts): 成員頁選了某個人、去道館戰看一下再回來,
   * 要回到那個人, 不是又跳回自己。換頁時記一次, 頁面改網址 (useUrlState) 時再記一次。
   */
  useEffect(() => {
    rememberGymUrl(window.location.pathname, window.location.search);
  }, [pathname]);
  useEffect(() => {
    const save = () => rememberGymUrl(window.location.pathname, window.location.search);
    window.addEventListener(URL_STATE_EVENT, save);
    return () => window.removeEventListener(URL_STATE_EVENT, save);
  }, []);
  // server 那份一律是空的 (= 原本的固定連結), hydration 之後才換成記住的網址, 兩邊對得起來。
  // snapshot 要是基本型別 (每次回新陣列會無限重繪) → 用空白串起來 (網址裡的空白一定是 %20, 不會撞)
  const remembered = useSyncExternalStore(
    subscribeGymUrls,
    () => GYM_SECTIONS.map((s) => readGymUrl(gymId, s) ?? "-").join(" "),
    () => ""
  );
  const rememberedOf = (s: GymSection) => {
    const url = remembered.split(" ")[GYM_SECTIONS.indexOf(s)];
    return url && url !== "-" ? url : null;
  };
  // 分頁名稱 = 頁面 h1 = 該頁唯一職責, 三者必須一致 (改任一個就三個一起改):
  //   成員與拍組 — 誰是誰、誰有什麼 (名冊/角色/邀請碼 + 全館拍組總覽 + 個人練度/糖果)
  //     ↑ 排最前 = 道館根路徑的預設頁 (使用者指定)
  //   道館戰 — 這次要打什麼、我打哪一關 (賽事一覽/建立賽事/單場看板)
  //   隊伍庫 — 每個屬性用哪三隻 (看板側板選隊用的是同一份 TeamLibrary)
  //   道館紀錄 — 誰在什麼時候改了誰的什麼 (2026-09-10 使用者要求加回來)
  // (道館攻略仍然下架 — 只拔入口, 頁面與資料留著, 之後重做; next.config 把 /guides 轉回 members)
  // (AI 串接改成個人的「資料連線」, 在頭像選單底下 — 金鑰跟人走不跟道館走)
  const tabs: { href: string; label: string; section: GymSection; match?: string[]; tour?: string }[] = [
    { href: `${base}/members`, label: "成員與拍組", section: "members", match: [`${base}/pairs`], tour: "gym-tab-members" },
    { href: `${base}/battles`, label: "道館對戰", section: "battles", tour: "gym-tab-battles" },
    { href: `${base}/teams`, label: "隊伍庫", section: "teams" },
    { href: `${base}/activity`, label: "道館紀錄", section: "activity" },
  ];

  const isActive = (t: { href: string; match?: string[] }) =>
    pathname.startsWith(t.href) || (t.match ?? []).some((m) => pathname.startsWith(m));

  return (
    // 手機: 四格等寬填滿整列 (grid-cols-4), 不橫捲 — 之前擠在切換器旁邊橫捲,
    //       「隊伍庫」永遠在畫面外而且沒有可捲提示 (使用者實測抓包)。
    // 桌機: 維持原本的 flex + 橫捲。
    <nav className="scrollbar-none grid grid-cols-4 sm:flex sm:flex-1 sm:gap-1 sm:overflow-x-auto">
      {tabs.map((t) => (
        <Link
          key={t.href}
          // 目前這個分頁 = 回到它的首頁 (例如從單場看板回賽事一覽); 其他分頁 = 回到上次停的地方
          href={isActive(t) ? t.href : (rememberedOf(t.section) ?? t.href)}
          data-tour={t.tour}
          aria-current={isActive(t) ? "page" : undefined}
          className={cn(
            // 等寬之後文字置中; 觸控裝置把每格撐到 44px (pointer-coarse, 與寬度無關)
            "relative flex items-center justify-center whitespace-nowrap border-b-2 px-2 py-2 text-sm transition-colors",
            "pointer-coarse:min-h-11 sm:shrink-0 sm:px-3",
            isActive(t)
              ? "border-primary font-medium text-foreground"
              : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"
          )}
        >
          {t.label}
          <TabPending />
        </Link>
      ))}
      <Glide kind="line" className="bg-primary" />
    </nav>
  );
}
