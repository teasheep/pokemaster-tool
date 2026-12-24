import { redirect } from "next/navigation";

import { GoogleSignInButton } from "@/components/google-signin-button";
import { PageShell } from "@/components/page-shell";
import { loadPairsForClient } from "@/lib/pairs/loader";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import { getSessionUser } from "@/lib/supabase/server";
import { ART_PAIR_IDS } from "./home-art-pairs";
import { HomeHeroBoards } from "./home-hero-boards";
import { HomePairArt } from "./home-pair-art";
import { pickLatestPairRows } from "./home-latest-pairs";

export const dynamic = "force-dynamic";

/**
 * 首頁 — **對外的門面**: 讓別的道館 3 秒內看懂這是什麼, 並且一步之內動手。
 *
 * 誰會看到這一頁: **只有沒登入的訪客** —— 有登入的人 (不管有沒有道館) 一律直接進 /gyms,
 * 所以這一頁只為「別的道館的陌生人」與「第一次從 LINE 點連結進來的成員」設計。
 *
 * 設計 (2026-09-02 重做, 使用者原話: 「簡潔明瞭 CTA 清楚 對手機板使用者友善」):
 *   - **文案只講「這是什麼」**: 道館戰工具。功能細節 (挑戰券/出刀/持有率…) 一個字都不寫 ——
 *     使用者明講「產品的核心是道館戰工具, 不需要把細節描述出來」。
 *   - **用看的不用讀的**: 旁邊放兩塊看板縮影輪替 (home-hero-boards.tsx) 當插圖 —
 *     全館拍組持有 (最新上架的五組, 20 人中幾人有) 與道館戰 (誰還剩幾張券),
 *     正好對上標題那句的兩件事。
 *     陌生人瞄一眼就知道這是個什麼樣的工具, 不用讀說明。
 *   - **看得出是哪一款遊戲** (2026-09-03 補, 使用者:「完全看不出來跟遊戲有關」):
 *     看板每一列帶拍組頭像 (訓練家 + 右下角的寶可夢, 就是官方卡面的排法, 不是兩顆分開的圓),
 *     背後再加一層**真的 SyncPairCard** 浮在有景深的空間裡 (home-pair-art.tsx),
 *     滑鼠一動整個空間跟著微微傾斜。氛圍層中央是挖空的, 字與 CTA 上面永遠不會有東西。
 *   - **只有一顆 CTA, 而且是真正的 Google 按鈕**: 按下去直接去 Google, 不是先跳 /login。
 *     不放「逛圖鑑」—— 訪客在導覽列已經看得到「拍組」, 首頁再放一顆就是第二個入口。
 *   - **進場錯開**: 文案 → 看板 → CTA 依序淡入上浮 (0/140/260ms)。距離 8px、曲線收得慢,
 *     要的是「安靜地就位」不是「跳出來」; `prefers-reduced-motion` 直接是最終畫面。
 *   - 手機: 直向堆疊, 看板在 h1 正下方, CTA 整條可點 (48px)。桌機: 文字在左、看板在右。
 */
export default async function HomePage() {
  // getSessionUser 是 request 級快取 — 跟 SiteHeader 共用同一次 auth 往返
  const user = await getSessionUser();

  // 有登入就直接進道館 —— 已有道館的人每天進站不需要看門面; 還沒有道館的人, /gyms 本來就是
  // 「建立道館 / 用邀請碼加入」那一頁 (空狀態), 首頁再放一顆同樣的按鈕只是重複。
  // 順帶省掉舊版那次 gyms count 查詢 (每個登入者進首頁都要多跑一趟跨太平洋, 只為了決定要不要跳)。
  if (user) redirect("/gyms");

  // 氛圍層要的是**真的 catalog 紀錄** (SyncPairCard 吃的就是它)。
  // 一定要走 loadPairsForClient —— 它是所有對外輸出的唯一收口, 未公布拍組在這裡就被濾掉了
  // (撈不到的 slot 由 HomePairArt 自己跳過)。結果有台北日期快取, 不會每個請求重算。
  const catalog = await loadPairsForClient();
  const wanted = new Set(ART_PAIR_IDS);
  const artPairs = catalog.filter((p) => wanted.has(p.pairId));

  // 看板列的是**最新上架的五組**, 持有人數隨機 (兩個都是使用者指定; 細節與理由見 home-latest-pairs.ts)
  const pairRows = pickLatestPairRows(catalog);
  // 示範卡 = 清單第一列那組的完整紀錄 (SyncPairCard 吃的是 catalog 紀錄不是那份精簡列)
  const demoPair = catalog.find((p) => p.pairId === pairRows[0]?.pairId) ?? null;

  return (
    // relative 是氛圍層的定位基準 (它自己 absolute inset-0 + -z-10, 蓋不到內容也吃不到點擊);
    // 桌機把整塊垂直置中 (這頁很短, 貼著 header 會像沒排完), 手機不用 —— 第一屏要先看到內容
    <main className="relative flex flex-1 flex-col md:justify-center">
      {/* 結構化資料 —— 讓搜尋結果知道站名與這是什麼 (SearchAction 之類的刻意不寫:
          站上沒有 `?q=` 的搜尋網址, 宣告一個不存在的東西只會被判成不實)。 */}
      <script
        type="application/ld+json"
        // 內容是本檔寫死的常數, 沒有任何使用者輸入
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebApplication",
            name: SITE_NAME,
            url: SITE_URL,
            description: SITE_DESCRIPTION,
            applicationCategory: "GameApplication",
            operatingSystem: "Web",
            inLanguage: "zh-Hant",
            isAccessibleForFree: true,
            offers: { "@type": "Offer", price: "0", priceCurrency: "TWD" },
          }),
        }}
      />
      <HomePairArt pairs={artPairs} />
      <PageShell className="py-8 sm:py-14 md:py-12">
        {/* 三個區塊共用一個 grid, 插圖**只渲染一次** (它是 client 元件, 渲染兩份 = 兩套 timer):
            手機 1 欄, 自然順序 文案 → 看板 → CTA (先看到東西再決定要不要按);
            桌機 2 欄, 文案與 CTA 在左欄上下兩列, 看板在右欄跨兩列置中。 */}
        <div className="mx-auto grid max-w-5xl gap-6 md:grid-cols-[1.15fr_1fr] md:gap-x-12 md:gap-y-6">
          <div className="animate-rise-in text-center motion-reduce:animate-fade-in md:col-start-1 md:row-start-1 md:self-end md:text-left">
            <p className="text-sm font-medium text-muted-foreground">Pokémon Masters EX</p>
            <h1 className="mt-2 text-[2.25rem] font-bold leading-tight tracking-tight sm:text-5xl">
              道館對戰工具
            </h1>
            <p className="mx-auto mt-4 max-w-md text-base text-balance text-muted-foreground sm:text-lg md:mx-0">
              拍組、道館、分配，一目了然。
            </p>
          </div>

          <HomeHeroBoards
            pairRows={pairRows}
            demoPair={demoPair}
            className="mx-auto w-full max-w-sm animate-rise-in motion-reduce:animate-fade-in md:col-start-2 md:row-span-2 md:row-start-1 md:self-center md:justify-self-center"
            style={{ animationDelay: "140ms" }}
          />

          {/* CTA = **真正的 Google 按鈕**, 不是連到 /login 的假鈕。
              舊版是 shadcn primary Button 寫著「用 Google 登入」但只是換頁 —— 既不符合 Google
              品牌規範 (底色/尺寸/logo 全錯), 又拿 Google 的名字代表一個「其實只是跳頁」的動作。
              直接放 GoogleSignInButton: 按下去就真的去 Google, 而且外觀是官方那顆。
              這**不是第二個登入實作** —— 全站只有 google-signin-button.tsx 一份, 這裡只是多一個掛載點。
              「先逛拍組圖鑑」刻意不放: 訪客在桌機 header 與手機底部分頁列都已經看得到「拍組」。 */}
          <div
            className="flex animate-rise-in justify-center motion-reduce:animate-fade-in md:col-start-1 md:row-start-2 md:justify-start md:self-start"
            style={{ animationDelay: "260ms" }}
          >
            <GoogleSignInButton />
          </div>
        </div>
      </PageShell>
    </main>
  );
}
