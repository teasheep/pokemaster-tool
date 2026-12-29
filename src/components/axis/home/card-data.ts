// 排軸工具首頁: 一份軸 = 一張卡要的資料 (mango, 2026-12-10)
//   我的軸 / 道館成員分享的軸 (axes 表, 讀寫一律 lib/axis/rows.ts) 與影片軸 (引擎的軸庫) 長相一樣,
//   都先轉成 AxisCardData 再畫 —— 只送卡片用得到的, 整份 doc (出招最多 400 招) 不進 client
//   ⚠ 這個檔不可以標 "use client": server 的 load-home.ts 用它組卡片
import type { AxisStats } from "@/lib/axis/damage-split";
import type { AxisDoc } from "@/lib/axis/doc";
import type { AxisOdds } from "@/lib/axis/odds";
import type { PairState, VideoAxisLight } from "@/lib/axis/engine-types";
import type { AxisRow, AxisVisibility } from "@/lib/axis/rows";
import type { StageText } from "./stage-text";

/** 卡片上的一對拍組: 這份軸的練度 (沒改過 = 引擎預設, 卡片上不標寶數與星數) */
export type AxisFace = { pairId: string; grade: number | null; star: number | null };

export type AxisCardData = {
  key: string;
  kind: "mine" | "shared" | "video";
  /** axes.id (影片軸沒有: 打開 /axes/v-<videoId>) */
  id: string | null;
  /** 影片軸在引擎軸庫裡的 id */
  videoId: string | null;
  dcId: string;
  stage: number;
  label: StageText;
  title: string;
  score: number | null;
  /** 存分數的那一版引擎 (跟現在的不同 = 首頁重算一次, 分數直接換) */
  engine?: string | null;
  /** 還沒有任何出招 (分數寫「尚無出招」) */
  empty?: boolean;
  /** 傷害明細 (物理 / 特殊 × 每一隻 / 每一對; 展開那一列 + 物理 / 特殊篩選): 我的 / 道館的 = axes.stats (0094), 影片軸 = data/video-axis-stats.json; 還沒算過 = null (展開時才現算) */
  stats: AxisStats | null;
  /** 機率 / 難易度 / 標籤 (lib/axis/odds.ts): 影片軸 = data/video-axis-odds.json; 還沒算過 = 沒有 (那兩格留空) */
  odds?: AxisOdds | null;
  /** 自己的軸: 機率算完了 (odds 是 null = 不寫); false = 首頁補算 (use-odds.ts) */
  oddsDone?: boolean;
  /** 排「最新」用: 我的軸 / 道館的軸 = 最後改的時間; 影片軸 = 影片日期 (軸庫有寫才有) */
  date: string | null;
  /** 影片軸: 存檔時的引擎分數跟影片差超過 2% (lib/axis/video-gap.ts 的 listGap; 正 = 引擎多) */
  gap?: number | null;
  /** 影片上的分數 (傷害; 道館戰是「分」不比 = null): 分數換成新引擎的之後 gap 跟著重算 (use-scores.ts) */
  videoScore?: number | null;
  /** 道館對戰這一輪的被動 (標籤 / 搜尋 / 篩選; 全部的在展開那一塊) */
  passive?: string | null;
  faces: AxisFace[];
  /** 道館成員分享的軸: 誰建的 */
  author: AxisRow["author"];
  /** 影片軸: 影片是誰的 (頻道名); 標題已經有, 清單上不畫, 只拿來搜尋 */
  channel: string | null;
  /** 從影片軸存下來的: 頻道名 (軸庫已經沒有那一支 = 空字串); 不是 = 沒有這一欄 */
  fromVideo?: string | null;
  /** 從哪一份存下來的 (v:<影片軸> / 別人的軸 id); 影片軸與別人的軸那一列用它看「我的軸裡有沒有」 */
  forkedFrom?: string | null;
  visibility: AxisVisibility | null;
  /** 我的軸: 分享到哪幾館 (分享視窗用) */
  shares?: AxisRow["shares"];
  /** 分享到哪一館 (加入不只一館時才寫) */
  gymName: string | null;
  videoUrl: string | null;
  /** 影片原標題 / 備註 = 資訊視窗 (ⓘ) 裡的字; 清單上不畫, 只拿來搜尋 (12/25 使用者:「反正就是可以搜尋資訊裡的文字」) */
  videoTitle?: string | null;
  note?: string | null;
};

/** 「最近刪除」的一份 (0096) */
export type TrashCard = { id: string; title: string; label: StageText; faces: AxisFace[]; daysLeft: number };

/** 引擎的 bonusLevel 跟站上的寶數同一條軸: 1-5 = 寶1-5, 6-10 = 超覺醒1-5 (components/axis/team/team-state.ts) */
export function faceOf(id: string, state: PairState | null | undefined): AxisFace {
  return { pairId: String(id), grade: state?.bonusLevel ?? null, star: state?.currentRarity ?? null };
}

export const docFaces = (doc: AxisDoc): AxisFace[] => doc.team.slice(0, 3).map((p) => faceOf(p.id, p.state));
export const videoFaces = (v: Pick<VideoAxisLight, "team">): AxisFace[] => v.team.slice(0, 3).map((p) => faceOf(p.id, p.state));
