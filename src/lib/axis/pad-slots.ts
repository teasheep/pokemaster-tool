// 排軸頁: 出招鍵的四格裡現在是哪四招 (battle-pad.tsx) —— 純函式, 不可以標 "use client" (測試要 import)
import type { EngineMove, EnginePair } from "@/lib/axis/engine-types";

type Avail = Record<number, { ok: boolean; why?: string | null }> | undefined;

/** 四格裡現在是哪四招 —— 照遊戲: 會跟著狀態換的招式直接換過去 (12/14 使用者「你還是去學遊戲好了 這種會跟著狀態變換的招式 就直接幫我變換過去」)
 *  代歐奇希斯選了形態 = 四格整組換成那個形態的招; 超級進化 = 那一格換成超級進化之後的招 (同一格, 位置不動)
 *  用過一次會變的招 (赤紅（1996）的起始之打雷 → 榮耀之打雷, 12/23 L74) 不在 moves 裡, 在 formMoves: 引擎的 avail 有列、而且說現在有 = 補進空出來的那一格
 *  「這一格現在沒有這一招」由引擎講 (avail 的 why); 舊引擎沒有 avail = 照圖鑑的前四招, 其他排在下面
 *  太晶招不佔格: 一顆寶石圖示 (TeraKey); 極巨招照舊排在下面 */
const NOT_HERE = /目前的形態沒有這一招|超級進化之後才有這一招|這一格換成別的招式/;
export function slotsOf(e: EnginePair, av: Avail): { slots: (EngineMove | null)[]; rest: EngineMove[]; tera: EngineMove | null } {
  const mega = (m: EngineMove) => !!m.unlock?.startsWith("拍招超級進化之後");
  const tera = e.moves.find((m) => m.extra && !m.max && !mega(m)) ?? null;
  const pool = e.moves.filter((m) => !m.max && m !== tera);
  const home = Array.from({ length: 4 }, (_, i) => pool.filter((m) => !m.extra)[i] ?? null);
  const maxes = e.moves.filter((m) => m.max);
  if (!av) return { slots: home, rest: [...pool.filter((m) => !home.includes(m)), ...maxes], tera };
  const gone = (m: EngineMove) => { const a = av[m.moveId]; return !!a && !a.ok && NOT_HERE.test(a.why ?? ""); };
  const slots = home.map((m) => (m && !gone(m) ? m : null));
  const forms = (e.formMoves ?? []).filter((m) => av[m.moveId]);
  const spare = [...pool, ...forms].filter((m) => !gone(m) && !slots.includes(m));
  for (let i = 0; i < 4; i++) if (!slots[i]) slots[i] = spare.shift() ?? null;
  return { slots, rest: [...spare, ...maxes], tera };
}

