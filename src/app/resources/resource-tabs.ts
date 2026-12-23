// 我的資源的網址參數 —— server 的 page.tsx 讀、client 寫。這個檔不可以標 "use client" (見 lib/url-params.ts 的前科)
import { pickParam } from "@/lib/url-params";

/** 道具 / 裝備 / 屬性; 預設道具 (不寫進網址) */
export const RESOURCE_TABS = ["items", "gear", "types"] as const;
export type ResourceTab = (typeof RESOURCE_TABS)[number];

type Raw = Record<string, string | string[] | undefined>;
const word = (v: string | string[] | undefined, re: RegExp) => (typeof v === "string" && re.test(v) ? v : null);

/** tab = 哪一頁 / set = 選著哪一套裝備 (短碼) / new = 從拍組側板過來開新的一套 (拍組 id) */
export function parseResourceParams(sp: Raw): { initialTab: ResourceTab; initialSet: string | null; initialPair: string | null } {
  return {
    initialTab: pickParam(sp.tab, RESOURCE_TABS, "items"),
    initialSet: word(sp.set, /^[0-9a-f]{8}$/),
    initialPair: word(sp.new, /^[\w-]{1,40}$/),
  };
}
