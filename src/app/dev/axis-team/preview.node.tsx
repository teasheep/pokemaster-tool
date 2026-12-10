"use client";

// 隊伍的本機預覽: 這裡扮演排軸頁 (gym) 的角色 —— 持有 AxisDoc、讀引擎 (/api/axis/stage、/api/axis/team), 把 TeamBuilder 的動作接回來
import { useEffect, useState } from "react";

import { TeamBuilder } from "@/components/axis/team/team-builder";
import { ordersOf } from "@/components/axis/team/team-state";
import { emptyDoc, type AxisDoc, type AxisPair } from "@/lib/axis/doc";
import type { EnginePair, EngineStageInfo } from "@/lib/axis/engine-types";

const PRESETS = [
  ["gvg-8110-1-4-3", 0, "第5回道館戰 第1關 小剛 Ex1"],
  ["gvg-8110-2-1-3", 0, "第5回道館戰 第2關 R1"],
  ["cyc-1030460600406010", 0, "傷害挑戰 莎娜"],
] as const;

export function AxisTeamPreview() {
  const [doc, setDoc] = useState<AxisDoc>(() => emptyDoc(PRESETS[0][0], PRESETS[0][1]));
  const [info, setInfo] = useState<EngineStageInfo | null>(null);
  const [pairs, setPairs] = useState<EnginePair[] | null>(null);
  const [readOnly, setReadOnly] = useState(false);
  // 排軸頁才有的東西, 這裡用假資料試畫面: 打了幾成 / 石盤 ⚠ / 戰鬥畫面點空格 / 右欄的寬度
  const [demo, setDemo] = useState(false);
  const [req, setReq] = useState<{ k: number; n: number } | undefined>(undefined);
  const [w, setW] = useState("max-w-xl");
  // 排軸頁的版面: 設定攤在卡片下面 + 出招鍵選哪一對 (active 由「排軸頁」持有)
  const [inline, setInline] = useState(true);
  const [active, setActive] = useState(0);

  useEffect(() => {
    let on = true;
    fetch(`/api/axis/stage?dc=${encodeURIComponent(doc.dcId)}&s=${doc.stage}`)
      .then((r) => r.json())
      .then((j) => on && setInfo(j?.error ? null : j), () => on && setInfo(null));
    return () => {
      on = false;
    };
  }, [doc.dcId, doc.stage]);

  // undefined 放進陣列會被 JSON 變成 null (= 不帶潛能), 所以沒改過的只放 id
  const key = JSON.stringify(doc.team.map((p) => (p.potential === undefined ? [p.id] : [p.id, p.potential])));
  useEffect(() => {
    let on = true;
    const team = JSON.parse(key) as [string, number | null | undefined][];
    if (!team.length) return;
    fetch("/api/axis/team", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ dcId: doc.dcId, stage: doc.stage, team: team.map(([id, potential]) => ({ id, ...(potential !== undefined ? { potential } : {}) })) }),
    })
      .then((r) => r.json())
      .then((j) => on && setPairs(Array.isArray(j) ? j : null), () => on && setPairs(null));
    return () => {
      on = false;
    };
  }, [key, doc.dcId, doc.stage]);

  const blank = (id: string): AxisPair => ({ id, state: null, grid: null, gear: null });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <select className="h-9 rounded-md border bg-background px-2" value={`${doc.dcId}|${doc.stage}`}
          onChange={(e) => { const [dc, s] = e.target.value.split("|"); setDoc(emptyDoc(dc!, Number(s))); setPairs(null); }}>
          {PRESETS.map(([dc, s, label]) => <option key={dc} value={`${dc}|${s}`}>{label}</option>)}
        </select>
        <label className="flex items-center gap-1"><input type="checkbox" checked={readOnly} onChange={(e) => setReadOnly(e.target.checked)} />唯讀</label>
        <label className="flex items-center gap-1"><input type="checkbox" checked={demo} onChange={(e) => setDemo(e.target.checked)} />假的傷害佔比 / 石盤 ⚠</label>
        <button type="button" className="h-9 rounded-md border px-2" onClick={() => setReq((r) => ({ k: doc.team.length, n: (r?.n ?? 0) + 1 }))}>戰鬥畫面點空格</button>
        <label className="flex items-center gap-1"><input type="checkbox" checked={inline} onChange={(e) => setInline(e.target.checked)} />攤開 (排軸頁)</label>
        <select className="h-9 rounded-md border bg-background px-2" value={active} onChange={(e) => setActive(Number(e.target.value))} aria-label="出招鍵選第幾對">
          {[0, 1, 2].map((k) => <option key={k} value={k}>出招鍵: 第 {k + 1} 對</option>)}
        </select>
        <select className="h-9 rounded-md border bg-background px-2" value={w} onChange={(e) => setW(e.target.value)} aria-label="寬度">
          <option value="max-w-xl">36rem</option><option value="max-w-[30rem]">30rem</option><option value="max-w-[26rem]">26rem</option>
        </select>
      </div>
      <div className={`${w} rounded-xl border p-3`}>
        <TeamBuilder dcId={doc.dcId} stage={doc.stage} info={info} team={doc.team} orders={doc.orders} teamGear={doc.teamGear} pairs={pairs} readOnly={readOnly}
          share={demo ? [0.62, 0.3, 0.08].slice(0, doc.team.length) : undefined}
          gridIssues={demo && doc.team.length > 1 ? [{ actor: 1, used: 59, energy: 62, errors: ["寶數不夠 1030200213"] }] : undefined}
          requestPick={req}
          inline={inline} active={active} onActive={setActive}
          onPick={(k, id) => setDoc((d) => { const team = [...d.team]; if (k >= team.length) team.push(blank(id)); else team[k] = blank(id); return { ...d, team, orders: [], script: [] }; })}
          onRemove={(k) => setDoc((d) => ({ ...d, team: d.team.filter((_, i) => i !== k), orders: [], script: [] }))}
          onPair={(k, patch) => setDoc((d) => ({ ...d, team: d.team.map((p, i) => { if (i !== k) return p; const next = { ...p, ...patch }; if ("potential" in patch && patch.potential === undefined) delete next.potential; return next; }) }))}
          onOrder={(k) => setDoc((d) => {
            const cur = ordersOf(d.orders, d.team.length);
            const rest = cur.map((o, i) => [o, i] as const).filter(([, i]) => i !== k).sort((a, b) => a[0] - b[0]);
            const next = [...cur];
            next[k] = 1;
            rest.forEach(([, i], j) => { next[i] = j + 2; });
            return { ...d, orders: next };
          })}
          onTeamGear={(g) => setDoc((d) => ({ ...d, teamGear: g }))} />
      </div>
      <pre className="max-h-96 overflow-auto rounded-md bg-muted p-2 text-[11px]">{JSON.stringify({ team: doc.team, orders: doc.orders, teamGear: doc.teamGear }, null, 1)}</pre>
    </div>
  );
}
