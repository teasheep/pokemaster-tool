// 排軸頁最上面那張關卡卡片的資料 (VS 誰 / 立繪 / 弱點 / 對手的臉) —— 原本寫在 page.tsx 裡, 12/15 抽出來給圖卡的本機預覽 (scratchpad) 共用
import type { StageHeroData } from "@/components/axis/editor/stage-hero";
import { defaultTitle, parseGvgId, periodsOf, shortDate, stageText, type PickMode, type TrainerNames } from "@/components/axis/home/stage-text";
import { modeOf } from "@/lib/axis/doc";
import { roundLabel } from "@/lib/gym/types";
import type { EngineStages } from "@/lib/axis/engine-types";
import { loadPairsForClient } from "@/lib/pairs/loader";

/** 最上面那張關卡卡片: 這一關 VS 誰 / 立繪 / 弱點 (跟首頁選關卡同一份資料; 訓練家名字從圖鑑查, 查不到的 NPC 不畫立繪)
 *  sf 要先過 withExtraDcs —— 少了的話舊一期的傷害挑戰只剩「傷害挑戰」四個字, 沒有對手 (12/15 使用者:「傷害挑戰應該還是有一個主要敵人」) */
export async function heroOf(dcId: string, stage: number, sf: EngineStages | null): Promise<{ data: StageHeroData; names: TrainerNames }> {
  const mode = modeOf(dcId);
  const st = stageText(dcId, stage, sf);
  const fallback = { data: { sub: st.modeLabel, boss: defaultTitle(st), weakId: st.weakId, art: null }, names: {} };
  if (!sf || mode === "custom") return fallback;
  const find = (names: TrainerNames) => {
    const periods = periodsOf(sf, mode as PickMode, names);
    if (mode === "gvg") {
      const g = parseGvgId(dcId);
      const p = g ? periods.find((x) => x.id === g.edition) : undefined;
      return { p, s: g ? p?.stages.find((x) => x.key === g.stage) : undefined };
    }
    const p = periods.find((x) => x.id === dcId);
    return { p, s: p?.stages.find((x) => x.key === stage) ?? p?.stages[0] };
  };
  const first = find({});
  if (!first.s) return fallback;
  const names: TrainerNames = {};
  // 頭目 + 每一隻對手的訓練家 (對手那一排寫「訓練家 & 寶可夢」, 12/14 使用者:「文字部分一律是拍組的完整名稱」)
  const actors = new Set([first.s.trainer, ...first.s.foeActors.map((a) => a.trainer)].filter((x): x is string => !!x));
  if (actors.size) {
    const votes = new Map<string, Map<string, number>>();
    for (const r of await loadPairsForClient().catch(() => [])) {
      if (!r.trainerId || !actors.has(r.trainerId) || !r.trainerNameZh) continue;
      const m = votes.get(r.trainerId) ?? new Map<string, number>();
      m.set(r.trainerNameZh, (m.get(r.trainerNameZh) ?? 0) + 1);
      votes.set(r.trainerId, m);
    }
    for (const [id, m] of votes) {
      const best = [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0];
      if (best) names[id] = best[0];
    }
  }
  const { p, s } = find(names);
  if (!p || !s) return fallback;
  const year = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Taipei" }).slice(0, 4);
  // 遊戲資料只到第幾輪 (目前 Ex12); 之後的血量 / 規則沿用最後一輪 = 推定
  const guess = st.roundKey != null && s.dataRounds != null && st.roundKey > s.dataRounds ? `沿用 ${roundLabel(s.dataRounds)}` : undefined;
  const sub =
    mode === "gvg" ? [`${st.period}道館對戰`, `第 ${s.no} 關`, st.round, guess ? "推定" : null].filter(Boolean).join(" · ")
    : mode === "dc" ? `傷害挑戰 · ${shortDate(p.start, year)}–${shortDate(p.end, year)}`
    : ["激鬥訓練", p.title !== "激鬥訓練" ? p.title : shortDate(p.start, year), p.stages.length > 1 ? `第 ${s.no} 關` : null].filter(Boolean).join(" · ");
  const boss = s.boss || s.foes[0] || "";
  return { data: { sub, guess, boss: boss ? `VS ${boss}` : st.modeLabel, weakId: s.weakId, art: s.trainer && names[s.trainer] ? s.trainer : null, foes: s.foes,
    // 立繪只給圖鑑裡有的訓練家 (NPC 沒有圖, 不畫就不會多一個 404); 寶可夢的圖畫面上載不到就藏
    foeFaces: s.foeActors.map((a) => ({ trainer: a.trainer && names[a.trainer] ? a.trainer : null, monster: a.monster, trainerName: a.trainer ? names[a.trainer] ?? null : null })) }, names };
}
