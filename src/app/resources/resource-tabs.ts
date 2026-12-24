// 我的資源的網址參數 —— server 的 page.tsx 讀、client 寫。這個檔不可以標 "use client" (見 lib/url-params.ts 的前科)
import type { GearSlot } from "@/lib/axis/engine-types";
import { GEAR_SLOTS } from "@/lib/axis/skill-gear";
import { pickParam } from "@/lib/url-params";

/** 道具 / 裝備套裝 (gear) / 裝備 (pieces) / 屬性; 預設道具 (不寫進網址) */
export const RESOURCE_TABS = ["items", "gear", "pieces", "types"] as const;
export type ResourceTab = (typeof RESOURCE_TABS)[number];

/** 「裝備」(一件一件) 的入口先隱藏 (2026-12-24 使用者:「左右的用法為什麼是反過來的 不太能理解 這一頁也先隱藏好了」「入口隱藏」)。
 *  直接打 /resources?tab=pieces 照樣進得去, 填過的都留著; 版面重做完再改回 true */
export const PIECES_IN_TABS: boolean = false;

type Raw = Record<string, string | string[] | undefined>;
const word = (v: string | string[] | undefined, re: RegExp) => (typeof v === "string" && re.test(v) ? v : null);

/** tab = 哪一頁 / set = 選著哪一套 (短碼) / new = 從拍組側板過來開新的一套 (拍組 id)
 *  裝備那一頁: piece = 選著哪一件 (短碼) / slot = 只看哪個部位 / tags = 篩哪幾個主題 (編號, 底線隔開) */
export type ResourceParams = { initialTab: ResourceTab; initialSet: string | null; initialPair: string | null; initialPieces: PieceParams };
export type PieceParams = { piece: string | null; slot: GearSlot | "all"; tags: number[] };

export function parseResourceParams(sp: Raw): ResourceParams {
  return {
    initialTab: pickParam(sp.tab, RESOURCE_TABS, "items"),
    initialSet: word(sp.set, /^[0-9a-f]{8}$/),
    initialPair: word(sp.new, /^[\w-]{1,40}$/),
    initialPieces: {
      piece: word(sp.piece, /^[0-9a-f]{8}$/),
      slot: pickParam(sp.slot, ["all", ...GEAR_SLOTS] as const, "all"),
      tags: (word(sp.tags, /^\d{8}(_\d{8}){0,34}$/) ?? "").split("_").filter(Boolean).map(Number),
    },
  };
}
