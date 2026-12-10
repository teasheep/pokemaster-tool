// 排軸工具的導覽列入口開關 (2026-12-10 使用者:「你可以部署但不要直接出現在工具上嗎 比如先把入口隱藏起來 我用url進去測就好」)
//   線上 (production build) 先不掛入口, 直接打 /axes 照樣進得去; 本機 next dev 照舊看得到。
//   要正式開放: 改成 true (SiteHeader 與 MobileTabBar 兩邊都吃這一個)。
//   這個檔不可以標 "use client" (server 的 SiteHeader 也 import)。
export const AXES_IN_NAV = process.env.NODE_ENV !== "production";
