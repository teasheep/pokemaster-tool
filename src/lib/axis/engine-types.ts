// 排軸工具 (2026-12-10): 排軸用的資料形狀 —— 關卡 / 招式 / 潛能 / 石盤由 lib/game 給 (公開的遊戲資料), 算完的結果由計算引擎給 (引擎本身不在這個 repo)
//   ⚠ 這份是「引擎那一邊」的形狀, 改的時候對照 sim 交的版本 (C:\code\team\axis-tool\SPEC.md); 推薦 / 計算佇列那些欄位刻意不抄 (排軸工具不出現我們算好的東西)
//   這個檔不可以標 "use client" (server 的 route handler 與 page.tsx 都會 import)

export type EngineMove = {
  moveId: number; name: string; typeId: number; power: number; /** 命中率 (null = 必中 / 不判定) */ acc?: number | null; gauge: number; uses: number | null; trainer: boolean;
  category: "physical" | "special" | "status";
  /** 遊戲的目標代號: 0 我方一位 / 1 我方全體 / 2 對手單體 / 3 對手全體 / 4 自己 / 7 我方場地 / 8 對手場地 / 9 整個場地 */
  target: string; ally: boolean; charge: boolean; unlock: string | null; desc: string;
  /** 招式欄以外的招 (太晶招式 / 極巨化 / 超級進化之後換上來的招) */
  extra?: boolean;
  /** 極巨化: 倒數歸零時取代拍招, 一場一次 */
  max?: boolean;
};
/** 練度。syncGrid = 石盤力量上限的段數 (0..5 → 60..70; 沒給 = 寶數允許的上限) */
export type PairState = { level: number; bonusLevel: number; currentRarity: number; exRoleEnabled: boolean; syncGrid?: number;
  /** 寶數夠、引擎會自動點亮, 但玩家沒點的 0 能量格 (cellId) —— 例: 「首次拍組招式後變成劇毒領域」場上已經是 EX 領域時只會多演一段 */
  unlit?: string[] };
export type PotentialOpt = { id: number; name: string; desc: string };
export type SpecialPotentials = { kind: "exclusive" | "tower1" | "tower2" | "gym" | "other"; label: string; options: PotentialOpt[] }[];
export type PotentialGroup = { key: string; label: string; cookie: string; options: PotentialOpt[] };
/** 引擎看到的一對拍組: 招式 + 預設練度 / 潛能 / 石盤 (使用者沒改過的就用這份) */
export type EnginePair = {
  id: string; name: string; role: number; state: PairState; potential: number | null;
  grid: string[]; gridFrom: string; sync: { name: string; typeId: number | null; desc: string; target?: string; category?: EngineMove["category"] }; moves: EngineMove[];
  /** 換形態才有、不在 moves 裡的招 (只拿來查名字 / 威力 / 打誰, 不畫成出招鍵) —— 查招式一律走 pair-move.ts 的 moveIn */
  formMoves?: EngineMove[];
  /** 引擎還沒模擬的句子 */
  gaps?: { kind: string; name: string; text: string }[];
  special?: SpecialPotentials;
};
export type GearSlot = "Bracelet" | "Bandana" | "Pin";
export type SkillPiece = { stats?: Partial<Record<string, number>>; skills?: number[]; match?: boolean; tags?: number[] };
/** (舊) 一對自己的裝備 —— 12/12 以前的軸與影片軸才有, 讀進來就轉成整隊一套 (GearSet) */
export type PairGear = { kind: "none" } | { kind: "type"; type: number | "own"; rarity?: number } | { kind: "skill"; slots: Partial<Record<GearSlot, SkillPiece>> };
/** 整隊一套裡的一件: 一般裝備 (一個屬性, ★3 Lv15) / 技能裝備 (主題 + 白值 + 詞條) */
export type GearPiece = { kind: "type"; type: number; rarity?: number } | ({ kind: "skill" } & SkillPiece);
/** 直接填數值 (2026-12-15 使用者): stat = 攻擊與特攻各加多少 (三件白值加起來, 0–100); move / sync = 裝備倍率 % (合計 ≤ 45) */
export type FlatGear = {
  stat: number; move: number; sync: number;
  /** 特攻跟攻擊不一樣時才有 (影片軸從傷害反推: 攻 90 / 特攻 100); 有它的時候 stat 只算攻擊 */
  spa?: number;
  /** 條件詞條: 對手有那個狀態 / 要害 / 無傷 (自己 HP 全滿) / 在那個天氣・場地・領域時 (或只有物理 / 特殊的招式) 才加的 % (也算在合計 45 裡; poma-sim gear.js FLAT_WHEN) —— 反推出來的裝備才有, 畫面上有才畫 */
  when?: FlatWhen[];
};
/** who = 只有那一對吃得到 (拍組 id): 反推出來兩對的倍率不一樣 = 有一件的主題只有牠相符, 影片分不出是哪個主題 → 寫「誰」; 有 who 的可以沒有 when (= 一直都加)
 *  on: "stat" = 只有那一對吃到的白值 (一定有 who、沒有 when; pct = 加多少, 攻擊特攻都加, 跟整隊的合起來 ≤ 100, 不佔 45%) —— 手繩的主題只有牠相符 (2026-12-17 #133)
 *  on: "atk" / "spa" = 同上, 但只加攻擊或只加特攻 (12/25 引擎 #50); 那一對的「整隊的 + stat + 這個」≤ 100 */
export type FlatWhen = { on: "move" | "sync" | "stat" | "atk" | "spa"; when?: string; who?: string; pct: number };
/** 整隊一套三件 (遊戲規則: 一隊共用; lib/axis/gear-set.ts); 一件 null = 沒穿。
 *  flat 有值 = 改用直接填的數值 (三件照樣留著, 切回「三件」就回來) */
export type GearSet = Record<GearSlot, GearPiece | null> & { flat?: FlatGear };
/** (舊) 整隊的裝備字串: none = 沒穿 / type = 每一對自己屬性 ★3 / type:<屬性> —— 只剩讀舊的軸時轉成 GearSet */
export type TeamGear = "none" | "type" | `type:${number}`;

/** 道館戰這一輪: 規則 / 券 / 三隻 HP */
export type GymStageInfo = {
  edition: { id: string; nth: number; title: string[]; provisional: boolean }; stage: number; weak: string; leader: string;
  round: number; roundLabel: string; rounds: number; tickets: number; timeLimitSec: number; syncBuffInit: number;
  rules: string[]; foes: { trainer: string; pokemon: string; weak: string; hp: number }[];
  score?: number | null; scoreGuess?: boolean;
};
/** 一關的資訊 (引擎 stage(); 推薦清單不會出現在這裡) */
export type EngineStageInfo = {
  dcId: string; stage: number; weak: number; nFoes: number;
  potentials: PotentialOpt[];
  gym?: GymStageInfo;
  /** 每一隻敵人 (引擎的順序: 中 / 右 / 左) 在這一關會用的招 (sim-e72l; 舊版引擎沒有) */
  foeMoves?: FoeMoves[];
};
/** 道館戰延續的狀態 (上一位留下的: HP / 能力階段 / 屬性抵抗 / 異常) */
/** 能力階段的 key (引擎 cleanCarry 的 CARRY_STATS; ct = 要害階段) */
export type CarryStat = "atk" | "def" | "spa" | "spd" | "spe" | "acc" | "eva" | "ct";
/** rebuffs 的 key = 屬性的繁中名 (「電」), 值 −1..−3; statuses = 引擎的名字 (灼傷 / 麻痺 / … / 物理爆傷 / 特殊爆傷 / 拍招爆傷) */
export type GymCarry = { hpPct?: number; ranks?: Partial<Record<CarryStat, number>>; rebuffs?: Record<string, number>; statuses?: string[] };

/** 一招指令。sync = 拍招 (wait = 倒數沒到就等); target = 打第幾隻; allyTarget = 給哪一位隊友;
 *  (waitUntil「照影片晚按」/ waitFoe「等對面出招」12/13 拿掉: 使用者「時機 那個詞跟邏輯也很怪」→ 改成對手的招上下移, lib/axis/foe-order.ts; 舊軸讀進來丟掉)
 *  passiveProcs = 這一招「被動的」機率效果當作有發生; procs = 這一招「招式本身的」機率效果當作有發生
 *  (排軸頁一個開關兩個一起設; procs 要引擎的 checkLab 放行才有作用, sim 12/11); paraSkip = 這一招麻痺不動;
 *  crit = 這一招要害 (true) / 不要害 (false) / 沒寫 = 照機率 (sim 12/10 cfbb27b3) */
export type Cmd = {
  actor: number; sync?: true; wait?: true; auto?: true; moveId?: number; target?: number; allyTarget?: number; try?: true;
  /** (舊) 強制發生 / 強制要害 —— 機率改成「過半預設 + 逐項開關」(chances) 之後只留給影片軸與舊的軸; 設了 = 那一招那些事件不會出現在 chances */
  passiveProcs?: true; procs?: true; paraSkip?: true; crit?: boolean;
  /** 這一招的機率事件, 使用者改過的 (key = 引擎給的 Chance.id, 原封不動; 多選一的送序號); 跟著那一招走, 插招 / 刪招不用重算 */
  chances?: ChanceSet;
  /** 影片上這一招是第幾秒按的 (戰鬥時鐘, 秒; 跟 Row.t / 1000 比) —— 影片軸複製來的才有, 跟著那一招走 (插招 / 刪招不用重算); **不送引擎** (toRunBody 拿掉) */
  vt?: number;
  /** 影片上這一招是第幾秒排進 NEXT 的 (戰鬥時鐘, 秒) —— **會送引擎**, 只用來判斷場地 / 天氣到期時它算不算「已經按好」(按好的會撐到演完; 2026-12-30)。
   *  影片軸看得到才寫, 沒寫 = 引擎自己推。前面的出招改過就不準了 → 從改的地方開始拿掉 (spans.ts dropPt) */
  pt?: number;
  /** 影片上這一招打在每一隻身上的數字 (畫面 左 / 中 / 右; 讀不到的那隻不寫) —— 跟 vt 一樣只拿來對照 (落在引擎區間外 = 琥珀點), **不送引擎**
   *  12/14 使用者:「這種跑完有落差的 要做出提示」 */
  vd?: Partial<Record<"L" | "C" | "R", number>>;
  /** 不管時間, 照樣算這一招 (12/13 使用者:「系統沒有出手的招式 我也沒辦法改成有成功出手阿 秒數不要那麼相信系統」)
   *  true = 當作有出手 / false = 照引擎 (影片軸的招明確關掉); 沒有 = 預設 —— 有 vt 的 (影片上就是放出去了) 當作有出手, 其他照引擎 (`forceOf`)
   *  送引擎只送 true (toRunBody) */
  force?: boolean;
  /** 這一招之後自己倒下 (反衝把自己打倒; 傷害挑戰沒有我方真血量, 影片軸照實標) —— 「陷入瀕死狀態前」的被動會發動 (阿球「好~啊球~!」拍招倒數 −9) */
  faint?: true;
};
/** 機率事件「過半預設 + 逐項開關」(sim c42a7589, run 的 chance: "majority"; 2026-12-12 使用者:「超過50%就預設中 低於50%就預設不中 但都要有開關」)
 *  what: hit 命中 / crit 要害 / effect 追加效果 / para 麻痺不動 / confuse 混亂自傷 / pick 多選一
 *  target: 我方的判定 = 敵人 0/1/2; 敵方的判定 = 我方第幾對。p = 發生的機率, def = 預設 (p ≥ 0.5), on = 這次算的, set = 使用者改過 */
export type Chance =
  | { id: string; what: "hit" | "crit" | "effect" | "para" | "confuse"; label: string; target?: number; p: number; def: boolean; on: boolean; set: boolean;
      /** 被動的機率事件: 被動名 (label 是效果名; sim d718e6fe) */
      source?: string;
      /** 事件的種類 (proc / crit / acc / rank / status …); "foe" = 對手讓我方中的 (中毒 / 劇毒 / 灼傷, sim 0fa73d26) —— 那時 target = 我方第幾對 */
      kind?: string;
      /** 連續攻擊的要害每一段一個事件 (sim 2026-12-18): 第幾段 (0 起算); id = crit|<actor>|<招>|<敵人>|hit#<第幾段> —— 舊引擎沒有 = 整招一個開關 */
      hit?: number }
  | { id: string; what: "pick"; label?: string; target?: number; options: string[]; probs: number[]; def: number; pick: number; set: boolean; kind?: string;
      /** "ally" = 抽的是我方 (target = 隊伍第幾對; id 的那一段是 a<第幾對>) —— 畫那一對的卡面, 不是對手的三個點 */
      side?: "ally" | "foe" };
export type ChanceSet = Record<string, boolean | number>;
/** 影片上敵方什麼時候出什麼招 (影片軸才有; 使用者自己排的不帶 = 敵方照 AI) */
export type EnemyCmd = {
  t: number; foe: number; moveId?: number; sync?: boolean;
  /** 照順序: 我方第幾招之後 (−1 = 我方還沒動); 送引擎時由 enemyForRun 照 vt 算 (sim kwp2, 引擎 2ed35677) ——
   *  使用者上下移過 (有一筆 pinned) 之後照存的 (lib/axis/foe-order.ts) */
  after?: number;
  /** 使用者移過的那一筆 (琥珀點); 不送引擎 */
  pinned?: true;
  /** 影片上原本的位置 (「照影片」回到這裡; foe-order.ts withHomes) —— after 跟著我方加 / 刪一招挪, seq = 影片上的第幾筆 (同一段裡的先後), pin = 原本就標 pinned; 不送引擎 */
  home?: { after: number; seq: number; pin?: true };
  /** 使用者自己加的那一筆 (不是影片上的; foe-order.ts addVideoFoe); 不送引擎 */
  added?: true;
  /** 單體攻擊打中我方第幾對 (隊伍的順序; 選填, sim 直接寫進 doc; 引擎 474a392e) */
  target?: number;
  /** 我方第 after 招是兩段式 (飛翔 / 彈跳 …), 這一動在起跳與落下之間; 沒寫 = 落下之後 (引擎 fafb49db) */
  air?: true;
};
/** 有時間長度的效果「蓋到第幾招」(script 序號, 頭尾都含) —— 使用者微調的單位; value false = 這個效果整個拿掉 */
export type Span = { effect: string; value: string | number | boolean; ex?: boolean; label?: string; from: number; to: number };

export type MultSrc = { n: string; v: string; a?: number };
export type MultZone = { k: string; x: number; note?: string; src?: MultSrc[] };
export type Mult = { crit: number; isCrit: boolean; base: { power: number; atk: number; def: number; dmg: number }; z: MultZone[]; hi: number | null };
/** 算完的一招 */
export type Row = {
  i: number; actor: number; sync: boolean; moveId: number | null; t: number | null; wall: number | null;
  /** 這一招是物理還是特殊 (蓄力放出 / 極巨招看實際那一招, 拍招看這一對的拍招; poma-sim 12/19) —— 變化招 / 舊引擎沒有 */
  cat?: "physical" | "special";
  /** 真的打出去的屬性 (1 一般 … 18 妖精, 99 星晶; 被動換屬性 / 太晶 / 變成對手弱點都算在裡面); 舊引擎沒有 */
  ty?: number;
  dmg: number; lo: number | null; hi: number | null; crit: number | null; miss: boolean; late: boolean; lock: number | null;
  /** 打 0 的原因 (只有打 0 的列): 屬性不是弱點 / 道館那一輪的規則 / 沒打中 / 蓄力那一動 / 那一隻已經沒血 */
  zero?: "type" | "rule" | "miss" | "charge" | "down";
  /** 骰子 (要害 / 降對手能力 / 隨機挑能力) 全好 ~ 全壞時這一招的傷害 [低, 高] —— 只有會浮動的那幾列有 (diceRange, 2026-12-16 使用者「不影響軸 但會讓傷害浮動的 … 在UI裡面標註顯示」) */
  dice?: [number, number];
  gauge: number | null; cd: number | null; skip: string | null; passives: string[];
  charge?: true; release?: number; capped?: true;
  /** 按下去的時間 / 打中的時間 (ms) */
  input?: number; hitAt?: number;
  per?: number[]; perLo?: (number | null)[]; perHi?: (number | null)[];
  mult?: Mult;
  /** 輪到這一招、準備按下去那一刻的狀態 (sim-ntd7): 出招鍵照這份亮 / 暗 */
  avail?: Avail;
  /** 拍招倒數還沒到, 引擎等到歸零才放 (那一列照樣有出手) */
  defer?: string;
  /** 這一招 (含它觸發的被動 / 延遲生效的) 對天氣 / 場地 / 領域 / 鬥陣做了什麼 (sim ec576aff; 新版引擎每一列都有, 舊版沒有這一欄) */
  fx?: RowFx[];
  /** 這一下真的會擲骰的機率效果: 招式本身的 { name: "對手畏縮", p } / 被動的 { name: 被動名, effect: "對手畏縮", p, passive: true }; 100% 的不列 */
  procs?: RowProc[];
  /** 輪到這一招時這一對麻痺中, 而且這一招會因為麻痺失敗 (寶可夢招式; 拍招 / 訓練家招式 / 極巨化 / 蓄力放出不算)
   *  道館戰 / 傷害挑戰 / 激鬥: 引擎不讓我方真的中異常, 但敵方會麻痺的招打中過這一對 (還沒被解除) 時也是 true, 外加 paraP (sim 963381dc) */
  para?: boolean;
  /** 只是提示 (不擲骰、不改分數): 這一對輪到這一招時可能麻痺中的機率 0..1 (1 = 一定); 真的會麻痺的模式沒有這一欄 */
  paraP?: number;
  /** 讓它可能麻痺的那一下 (上次解除之後的第一發): 第幾隻 (0 = 中) / 招式 / 戰鬥第幾秒 */
  paraBy?: { foe: number; moveId?: number; move: string; t: number };
  /** 會影響這一招結果 (傷害 / 追加效果 / 被動條件) 的效果 key (跟 windows / spans 同一套; sim 8d867ead, 引擎開關一個一個重算比出來的)。
   *  沒出手 / 變化招多半是 []。舊引擎沒有這一欄 = 全部當作有關 */
  uses?: string[];
  /** 這一招的機率事件 (chance: "majority" 才有; 沒有就是 []) */
  chances?: Chance[];
  /** 本來會「時間到 / 沒有出手」, 因為 script[i].force 才算的 (sim, 12/13) —— late 維持原意 (時間到之前按、之後才打中, 照樣計分) */
  forced?: boolean;
  /** 這一招 (連同它觸發的被動 / 追加效果) 結算完那一刻的狀態, 在敵方行動 / 下一招之前 (12/13 跟 sim 要的; 沒有 = 出招回饋退回下一招那一刻) */
  after?: BattleState;
};
export type RowProc = { name: string; effect?: string; p: number; passive?: boolean };
/** open = 開 (一般 → EX 也算) / refresh = 同一種重新計時 / keep = 同一種但原本剩得比較久, 沒變 / exExtend = EX 期間補同一種的一般版 → EX 延長 /
 *  extend = 6★EX 首次拍招延長剩下的 / replace = 換成別種 (from = 原本的) / fail = 沒開成 (why: "ex" = EX 期間放別種一般版, "locked" = 禁止變更)
 *  name 跟 spans 的 label 同一套 (「EX 大地領域」「天氣：晴天」「關都鬥陣（物理）」) */
export type RowFx = {
  key: string; value?: string | number | boolean; name: string; ex: boolean;
  op: "open" | "refresh" | "keep" | "exExtend" | "extend" | "replace" | "fail";
  from?: string; why?: "ex" | "locked" | string;
};
/** 某一刻「能按什麼」(sim-ntd7, 12/10): ok = 放在這裡引擎會出這一招 —— 計量槽不夠不算不行 (遊戲裡就是等槽滿再按); why = 中文原因 */
export type MoveAvail = {
  ok: boolean; why?: string; left: number | null; cost: number;
  /** 那一刻真的用的屬性 (被動換過屬性才給, 跟招式資料的 typeId 不一樣時; sim 5d4035c7) */
  type?: number;
};
export type Avail = {
  t: number; cd: number; gauge: number;
  /** 每一對現在能不能放拍招 / 不能的原因 */
  sync: boolean[]; syncWhy: (string | null)[];
  /** 三對的拍招換過的屬性 (沒換 = null; 三對都沒換就沒有這一欄; sim 5d4035c7) */
  syncType?: (number | null)[];
  max?: boolean[];
  /** [actor][moveId] (拍招不在這裡, 看 sync) */
  moves: Record<number, Record<number, MoveAvail>>;
  /** 這一刻雙方的能力 / 抵抗 / 狀態 (2026-12-11 跟 sim 要的, gym-hsdg; 沒有 = 舊引擎, 排軸頁只畫場地類) */
  state?: BattleState;
};
export type StatKey = "atk" | "def" | "spa" | "spd" | "spe" | "acc" | "eva";
/** 有名字的狀態: left = 還剩幾 ms (有時間的才給), n = 層數 / 次數 (有才給) */
export type StateTag = { name: string; left?: number; n?: number };
/** hp = 剩幾 % (只有引擎有在算我方 HP 的模式、而且 < 100 才給) */
export type AllyState = { ranks: Partial<Record<StatKey, number>>; crit?: number; tags?: StateTag[]; hp?: number };
/** rebuffs: 屬性繁中名 (「地面」) → -1..-3 (屬性抵抗↓); 跟 carry.rebuffs 同一套 key (sim 438e5887)
 *  hpLeft = 那一刻真的剩多少血 (整數, 含劇毒那些持續傷害; poma-sim 01bb45ed) —— 只有道館戰有, 沒有血量上限的模式與舊引擎沒有這一欄 */
export type FoeState = { ranks: Partial<Record<StatKey, number>>; crit?: number; rebuffs?: Record<string, number>; tags?: StateTag[]; hpLeft?: number };
/** team = 我方全體共用的 (計量槽加速 / 物理特殊減傷…); 天氣 / 場地 / 領域 / 鬥陣不在這裡, 照 windows */
export type BattleState = { allies: AllyState[]; foes: FoeState[]; team?: StateTag[] };
/** 敵方的一次行動 (sim-e72l): n = 那一隻的第幾次 (0 起; 拍招 / 待機 / 被取消的也佔一格)
 *  skipped = 這一格沒動的原因 (麻痺 / 畏縮 / 睡眠…); cancel = 排好的招被取消; edited = 使用者改的有吃到
 *  avail = 這一格「那一刻真的可能」改成什麼: moves = 還有次數的招 / para = 牠麻痺中 / flinch = 前面我方有一招擲過畏縮沒中 */
export type EnemyRow = {
  /** n: 多加的那一動 (added) 是 null —— 那一列用 id 認 */
  foe: number; n: number; t: number; moveId: number | null; name: string; sync?: boolean; skipped?: string; cancel?: boolean; edited?: boolean;
  /** 落在我方第幾招後面 (−1 = 開場; 引擎 7e64b713 起每一列都有) —— 列表照這個擺; pinned = 使用者移過 (enemyEdit 的 after) */
  after?: number; pinned?: true;
  /** added = 使用者多加的一動 (id = FoeAdd.id; 改不了招, 沒有 chances) / removed = 拿掉的那一格 (畫面上不畫) */
  added?: true; removed?: true; id?: string;
  /** 影片軸改過出招 (body.enemyFollow) 才有: v = 照影片的那幾動, doc.enemy 的第幾筆 (n 是 null, 要改就動那一筆); 沒有 v = 引擎接著排的, 跟 AI 軸一樣改
   *  revived = 影片上被異常擋下、現在那個異常不在了 → 照排的招出手 */
  v?: number; revived?: true;
  avail: { moves: number[]; para: boolean; flinch: boolean };
  /** 那一格的機率事件 (麻痺沒動 / 命中 / 追加效果; chance: "majority" 才有) */
  chances?: Chance[];
};
/** 使用者改的敵方行動: 第 foe 隻的第 n 次改用這一招 / 麻痺沒動 / 畏縮沒動 (不可能的改法引擎直接忽略);
 *  after = 排在我方第 after 招之後 (−1 = 開場; 12/13 拿掉「時機」改成上下移, sim xlwf / 引擎 7e64b713) —— 可以只有 after (招式照 AI) */
export type EnemyEdit = { foe: number; n: number; moveId?: number; skip?: "para" | "flinch"; after?: number;
  /** 單體招打我方第幾對 (0–2; 沒給 = 照 AI 挑)。12/15 gym 影片軸 99PTRoMjkWc: 跺腳打小優, AI 挑阿球 → 阿球「無傷時」不見; 畫面還沒有改它的地方 */
  target?: number;
  /** 拿掉這一格 (整格不動: 不演、不擲骰、不扣次數; 輪序 / 招式循環 / 拍招倒數照舊; sim 892d73a8) */
  remove?: true };
/** 使用者多加的一動 (AI 軸; 12/14 使用者「可以自己根據這個關卡的對手技能增加或減少對面的出招」, sim 892d73a8):
 *  排在我方第 after 招之後 (−1 = 開場), 一定出手 (不吃計量槽、不推輪序 / 倒數、不擲骰); id 照回 (enemyRows 那一列的 id)
 *  存在 doc.foeAdds, 送引擎時併進 enemyEdit ({ foe, add: true, moveId, after, id }) */
export type FoeAdd = { foe: number; moveId: number; after: number; id: string };
/** 一隻敵人在這一關會用的招 (stage().foeMoves) */
export type FoeMoves = { moves: { moveId: number; name: string; uses: number | null; trainer?: true }[]; sync: { moveId: number; name: string } | null };
export type FoeRow = { t: number; foe: number; pos: string; move: string; sync: boolean; ms: number };
export type CancelRow = { t: number; foe: number; pos: string; why: string };
export type GymRun = {
  tickets: number; timeLimitSec: number; syncBuffInit: number; hpMax: number[]; hpLeft: number[]; dealt: number[]; koT: (number | null)[]; cleared: boolean;
  points?: number; pointsBase?: number; hpFull?: number[];
};
/** 有時間長度的效果在戰鬥時間上的區間 (ms; 引擎算的, 畫時間軸用) */
export type EffectWindow = { key: string; value: string | number | boolean; ex: boolean; from: number; to: number; end: string; lane: "field" | "circle" | "foe" | "ally" | string; kind: string; name: string; foe?: number; pos?: string; plus?: number };
export type EngineResult = {
  windows?: EffectWindow[];
  /** 每一招算傷害時生效的效果 → 連續區間 (沒微調的照引擎, 微調過的照使用者) */
  spans?: Span[];
  score: number; perActor: number[]; rows: Row[]; foes: FoeRow[]; cancels?: CancelRow[]; limit: number;
  opening: number | null;
  end: { t: number; gauge: number | null; cd: number | null; avail?: Avail };
  /** 第一招之前 (開場) 的狀態; script 空的時候也有 */
  start?: Avail;
  /** 敵方每一次出手 (含當下能改成什麼); 有 doc.enemy (影片) 時照影片, 沒有這一欄 */
  enemyRows?: EnemyRow[];
  range: { n: number; p10: number; median: number; p90: number; clearRate?: number; koRate?: number[] } | null;
  /** 總分區間 = 每一列 lo / hi 的加總 (照目前的機率開關; chance: "majority" 才有) */
  lo?: number; hi?: number;
  /** 骰子浮動: 只讓傷害浮動、不改出招的機率事件全好 ~ 全壞時的總分 (diceRange; 道館戰沒有) */
  dice?: { lo: number; hi: number };
  /** 第一招之前的機率事件 (開場被動之類, 通常是空的) */
  openChances?: Chance[];
  gym?: GymRun;
  /** true = avail.state.allies[i].hp 是真的剩幾 % (沒給 = 100); 沒有 = 只有「滿 / 被打過 (99)」兩態, 不是血量 (sim 55a50fa7; 目前只有每週特訓 cyc-* 帶) */
  allyHpAbs?: true;
  perFoe?: number[];
  /** 引擎指紋 (存軸時記下來; 引擎改版後要重算) */
  engine?: string;
  /** 使用者自己點的石盤不合這一對的練度 (寶數不夠 / 能量超過 / 沒連到中心): 引擎照樣算 (不偷砍) → 分數偏高; 全部合規則就沒有這個欄位 (sim d43573ec) */
  gridIssues?: GridIssue[];
};
/** actor = 第幾對 (0..2); used / energy = 用了 / 上限; errors = 繁中 (「寶數不夠 <格子 id>」「能量超過上限 68/66」「沒有連到中心 <格子 id>」) */
export type GridIssue = { actor: number; used: number; energy: number; errors: string[] };

/** 關卡清單 (選關卡用) */
export type EngineStage = { i: number; weak: string; weakId: number; npcs: number; theme: string; enemy: string; foes: { monster: string; name: string; weakId?: number; stat?: number[] }[] };
export type EngineStages = {
  dcs: { id: string; title: string; start: string; end: string; stages: EngineStage[] }[];
  gvg?: { id: string; nth: number; title: string; start: string; end: string; provisional: boolean; stages: (EngineStage & { leader: string; rounds: number; dataRounds?: number })[] }[];
};

/** 公開影片的軸 (軸庫; 只收有影片連結的) —— hits = 影片上每一發的數字對引擎區間 */
export type AxisHit = { row: number; seen: number; lo: number; hi: number; ok: boolean };
export type VideoAxis = {
  id: string; title: string; mode: string | null; modeLabel: string; site: { dcId: string; stage: number } | null;
  source: { url: string; author?: string | null; date?: string | null; title?: string | null }; score: number | null; status: string;
  team: { id: string; name: string; state: PairState; potential: number | null; grid: string[] | null; gear: PairGear | null }[];
  script: (Cmd & { t?: number })[]; spans: Span[]; hits: AxisHit[];
  /** 迎擊順位 (照 team 順序; 沒有 = 遊戲預設) */
  orders?: number[];
  gym?: { carry: GymCarry[] | null; cheer: boolean; enemy?: EnemyCmd[] };
  /** 整份軸 (排軸頁存的那個格式) —— 有就照這一份 (docFromVideo), 上面那幾欄給清單畫卡片用 */
  doc?: Record<string, unknown>;
};
/** 影片軸清單的一列 (引擎 videoIndex()): 只有首頁畫得到的那幾欄, 沒有出招 —— 整份打開才拿 (video(id)) */
export type VideoAxisLight = Pick<VideoAxis, "id" | "title" | "mode" | "modeLabel" | "site" | "source" | "score" | "status"> & { team: Pick<VideoAxis["team"][number], "id" | "state">[] };
