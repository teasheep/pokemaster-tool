"use client";

// 排軸頁本體 (2026-12-10, gym): 持有一份 AxisDoc —— 隊伍 (lamb 的 TeamBuilder) / 出招表 + 逐招微調 / 出招鍵 / 分享
//   改了就重算 (/api/axis/run, 300ms 合併), 自己的軸自動存檔 (700ms 合併; 離開分頁前立刻存)
//   別人的軸只能看, 想改就「複製一份」(使用者:「不要同時可以改的功能」)
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Copy, ExternalLink, Link2, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { useFullCatalog } from "@/components/axis/team/data";
import { TeamBuilder } from "@/components/axis/team/team-builder";
import { MemberAvatar, memberLabel } from "@/components/gym/member-card";
import { Button } from "@/components/ui/button";
import { defaultOrders, type AxisDoc, type AxisPair } from "@/lib/axis/doc";
import type { Cmd, EnginePair, EngineResult, EngineStageInfo, TeamGear } from "@/lib/axis/engine-types";
import { createAxis, deleteAxis, updateAxis, VISIBILITY_LABELS, type AxisRow, type AxisVisibility } from "@/lib/axis/rows";
import { insertCmd, removePair, replacePair } from "@/lib/axis/spans";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { clock, wan } from "./format";
import { MovePad } from "./move-pad";
import { ScriptTable } from "./script-table";

type Computed = { pairs: EnginePair[]; result: EngineResult | null; error?: string };
type Meta = { title: string; visibility: AxisVisibility; gymId: string | null; note: string; videoUrl: string | null };

export function AxisEditor({
  row, stageLabel, initial, gyms, loggedIn,
}: {
  row: AxisRow;
  stageLabel: string;
  weakId: number | null;
  initial: Computed;
  gyms: { id: string; name: string }[];
  loggedIn: boolean;
}) {
  const router = useRouter();
  const sb = useMemo(() => createClient(), []);
  const editable = row.mine;
  const [doc, setDoc] = useState<AxisDoc>(row.doc);
  const [meta, setMeta] = useState<Meta>({ title: row.title, visibility: row.visibility, gymId: row.gymId, note: row.note, videoUrl: row.videoUrl });
  const [calc, setCalc] = useState<Computed>(initial);
  const [computing, setComputing] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const [info, setInfo] = useState<EngineStageInfo | null>(null);

  const catalog = useFullCatalog();
  const catalogById = useMemo(() => new Map(catalog.map((p) => [p.pairId, p])), [catalog]);

  // ── 重算 ──
  const first = useRef(true);
  const seq = useRef(0);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!loggedIn) return;
    const my = ++seq.current;
    setComputing(true);
    const t = setTimeout(async () => {
      try {
        const r = await fetch("/api/axis/run", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ doc }) });
        const j = (await r.json()) as Computed & { error?: string };
        if (my !== seq.current) return;
        setCalc(r.ok ? { pairs: j.pairs ?? [], result: j.result ?? null } : { ...calc, error: j.error ?? `計算失敗 (${r.status})` });
      } catch (e) {
        if (my === seq.current) setCalc((c) => ({ ...c, error: String((e as Error)?.message ?? e) }));
      } finally {
        if (my === seq.current) setComputing(false);
      }
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, loggedIn]);

  // 這一關的資訊 (潛能 / 裝備選項; 隊伍設定用)
  useEffect(() => {
    if (!loggedIn) return;
    let alive = true;
    fetch(`/api/axis/stage?dc=${encodeURIComponent(doc.dcId)}&s=${doc.stage}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => alive && setInfo(j as EngineStageInfo | null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [doc.dcId, doc.stage, loggedIn]);

  // ── 自動存檔 (只有自己的) ──
  const [save, setSave] = useState<"saved" | "saving" | "error">("saved");
  const pending = useRef<null | (() => Promise<void>)>(null);
  const score = calc.result?.score ?? null;
  const fp = calc.result?.engine ?? null;
  const firstSave = useRef(true);
  useEffect(() => {
    if (!editable) return;
    if (firstSave.current) {
      firstSave.current = false;
      return;
    }
    const run = async () => {
      pending.current = null;
      setSave("saving");
      try {
        await updateAxis(sb, row.id, { doc, title: meta.title, visibility: meta.visibility, gymId: meta.gymId, note: meta.note, videoUrl: meta.videoUrl, score, engine: fp });
        setSave("saved");
      } catch (e) {
        setSave("error");
        toast.error(`存檔失敗: ${String((e as Error)?.message ?? e)}`);
      }
    };
    pending.current = run;
    setSave("saving");
    const t = setTimeout(run, 700);
    return () => clearTimeout(t);
  }, [doc, meta, score, fp, editable, sb, row.id]);
  useEffect(() => {
    const flush = () => void pending.current?.();
    const onHide = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  const onDoc = useCallback((f: (d: AxisDoc) => AxisDoc) => setDoc(f), []);
  const pairsOk = calc.pairs.length === doc.team.length && calc.pairs.every((p, k) => p.id === doc.team[k].id);

  const add = (cmd: Cmd) => {
    const at = sel == null ? doc.script.length : sel + 1;
    setDoc((d) => insertCmd(d, at, cmd));
    if (sel != null) setSel(sel + 1);
  };

  const fork = async () => {
    if (!loggedIn) return router.push(`/login?redirect=/axes/${row.id}`);
    try {
      const id = await createAxis(sb, doc, { title: `${meta.title || stageLabel}（複製）`, forkedFrom: row.id, videoUrl: meta.videoUrl });
      router.push(`/axes/${id}`);
    } catch (e) {
      toast.error(`複製失敗: ${String((e as Error)?.message ?? e)}`);
    }
  };

  const nFoes = info?.nFoes ?? calc.result?.foes.reduce((m, f) => Math.max(m, f.foe + 1), 1) ?? 1;
  const limit = calc.result?.limit ?? 180000;

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* 標題列 */}
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
        <div className="min-w-0 flex-1">
          {editable ? (
            <input
              value={meta.title}
              onChange={(e) => setMeta((m) => ({ ...m, title: e.target.value.slice(0, 60) }))}
              placeholder={stageLabel}
              className="w-full rounded-md border border-transparent bg-transparent px-1 text-xl font-bold tracking-tight outline-none hover:border-border focus:border-border sm:text-2xl"
              aria-label="標題"
            />
          ) : (
            <h1 className="px-1 text-xl font-bold tracking-tight sm:text-2xl">{meta.title || stageLabel}</h1>
          )}
          <p className="px-1 text-xs text-muted-foreground">{stageLabel}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2 pt-1 text-xs text-muted-foreground">
          {editable ? (
            <span className={cn(save === "error" && "text-destructive")}>{save === "saving" ? "儲存中…" : save === "error" ? "沒存到" : "已儲存"}</span>
          ) : (
            <Button size="sm" onClick={fork}>
              <Copy className="mr-1 size-4" />
              複製一份
            </Button>
          )}
        </div>
      </div>

      {!editable && row.author && (
        <div className="flex items-center gap-2 px-1 text-sm">
          <MemberAvatar member={{ id: row.id, displayName: row.author.displayName, lineName: row.author.lineName, avatarUrl: row.author.avatarUrl }} size="sm" />
          <span>{memberLabel({ displayName: row.author.displayName, lineName: row.author.lineName })}</span>
          {meta.videoUrl && (
            <a href={meta.videoUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
              影片 <ExternalLink className="size-3.5" />
            </a>
          )}
        </div>
      )}
      {!editable && meta.note && <p className="whitespace-pre-wrap px-1 text-sm">{meta.note}</p>}

      <Summary result={calc.result} error={calc.error} computing={computing} enemyFromVideo={!!doc.enemy?.length} />

      <TeamBuilder
        dcId={doc.dcId}
        stage={doc.stage}
        info={info}
        team={doc.team}
        orders={doc.orders}
        teamGear={doc.teamGear}
        pairs={pairsOk ? calc.pairs : null}
        readOnly={!editable}
        onPick={(k, id) => setDoc((d) => (k >= d.team.length ? (d.team.length >= 3 ? d : { ...d, team: [...d.team, { id, state: null, grid: null, gear: null }], orders: [] }) : replacePair(d, k, id)))}
        onRemove={(k) => setDoc((d) => removePair(d, k))}
        onPair={(k, patch) => setDoc((d) => ({ ...d, team: d.team.map((p, i) => (i === k ? ({ ...p, ...patch } as AxisPair) : p)) }))}
        onOrder={(k) =>
          setDoc((d) => {
            const n = d.team.length;
            const cur = d.orders.length === n ? d.orders : defaultOrders(n);
            const rest = cur.map((o, i) => [o, i] as const).filter(([, i]) => i !== k).sort((a, b) => a[0] - b[0]);
            const next = Array.from({ length: n }, () => 1);
            rest.forEach(([, i], r) => (next[i] = r + 2));
            return { ...d, orders: next };
          })
        }
        onTeamGear={(g: TeamGear) => setDoc((d) => ({ ...d, teamGear: g }))}
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="min-w-0">
          {doc.script.length ? (
            <ScriptTable
              doc={doc}
              pairs={pairsOk ? calc.pairs : []}
              result={calc.result}
              stale={computing}
              catalogById={catalogById}
              editable={editable}
              nFoes={nFoes}
              sel={sel}
              onSel={setSel}
              onDoc={onDoc}
            />
          ) : (
            doc.team.length > 0 && <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">{editable ? "點出招鍵開始排" : "還沒有出招"}</div>
          )}
          {calc.result && doc.script.length > 0 && (
            <p className="mt-1.5 px-1 text-right text-xs tabular-nums text-muted-foreground">
              結束 {clock(limit, calc.result.end.t)}
            </p>
          )}
        </div>
        {editable && doc.team.length > 0 && (
          <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom)+0.5rem)] z-20 min-w-0 sm:bottom-2 lg:top-20 lg:bottom-auto">
            <MovePad doc={doc} pairs={pairsOk ? calc.pairs : []} catalogById={catalogById} after={sel} onAdd={add} onClearAfter={() => setSel(null)} />
          </div>
        )}
      </div>

      {editable && (
        <ShareBox
          id={row.id}
          meta={meta}
          gyms={gyms}
          onMeta={(p) => setMeta((m) => ({ ...m, ...p }))}
          onDelete={async () => {
            pending.current = null;
            await deleteAxis(sb, row.id);
            router.push("/axes");
          }}
        />
      )}
      {!loggedIn && (
        <p className="px-1 text-center text-sm text-muted-foreground">
          <Link href={`/login?redirect=/axes/${row.id}`} className="text-primary hover:underline">登入</Link>
          後可以複製一份自己改
        </p>
      )}
    </div>
  );
}

/** 總傷害 / 道館戰的剩餘 HP / 分數 */
function Summary({ result, error, computing, enemyFromVideo }: { result: EngineResult | null; error?: string; computing: boolean; enemyFromVideo: boolean }) {
  if (error) return <div className="rounded-xl border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</div>;
  if (!result) return null;
  const g = result.gym;
  return (
    <div className={cn("flex flex-wrap items-end gap-x-5 gap-y-2 rounded-xl border bg-card px-3 py-2 transition-opacity", computing && "opacity-60")}>
      <div>
        <div className="text-[11px] text-muted-foreground">總傷害</div>
        <div className="text-2xl font-bold tabular-nums">{wan(result.score)}</div>
      </div>
      {result.range && (
        <div className="text-xs tabular-nums text-muted-foreground">
          {wan(result.range.p10)} – {wan(result.range.p90)}
        </div>
      )}
      {g && (
        <>
          {g.hpMax.map((hp, f) =>
            hp > 0 ? (
              <div key={f} className="min-w-24">
                <div className="text-[11px] text-muted-foreground">{["中", "右", "左"][f]} 剩 {wan(g.hpLeft[f])}</div>
                <div className="mt-0.5 h-1.5 w-24 overflow-hidden rounded-full bg-muted">
                  <div className="h-full bg-rose-500" style={{ width: `${Math.max(0, Math.min(100, (g.hpLeft[f] / hp) * 100))}%` }} />
                </div>
              </div>
            ) : null,
          )}
          <div>
            <div className="text-[11px] text-muted-foreground">{g.cleared ? "打倒" : "沒打倒"}</div>
            {g.points != null && <div className="text-sm font-semibold tabular-nums">{g.points.toLocaleString("en-US")} 分</div>}
          </div>
        </>
      )}
      {computing && <Loader2 className="ml-auto size-4 animate-spin text-muted-foreground" />}
      {enemyFromVideo && <span className="ml-auto rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground" title="改了出招之後, 敵方改照 AI">敵方出招照影片</span>}
    </div>
  );
}

/** 分享: 只有自己 / 道館成員可以看 / 有連結就能看 + 影片連結 + 備註 + 刪除 */
function ShareBox({ id, meta, gyms, onMeta, onDelete }: { id: string; meta: Meta; gyms: { id: string; name: string }[]; onMeta: (p: Partial<Meta>) => void; onDelete: () => Promise<void> }) {
  const [confirm, setConfirm] = useState(false);
  const [video, setVideo] = useState(meta.videoUrl ?? "");
  const vis: AxisVisibility[] = ["private", "gym", "link"];
  return (
    <section className="space-y-3 rounded-xl border bg-card p-3 text-sm">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="w-9 shrink-0 text-xs text-muted-foreground">分享</span>
        {vis.map((v) => (
          <button
            key={v}
            type="button"
            disabled={v === "gym" && !gyms.length}
            onClick={() => onMeta({ visibility: v, gymId: v === "gym" ? meta.gymId ?? gyms[0]?.id ?? null : v === "link" ? meta.gymId : null })}
            className={cn("rounded-full border px-3 py-1 text-xs max-sm:min-h-11", meta.visibility === v ? "border-primary bg-primary/10 font-medium" : "text-muted-foreground hover:bg-accent", v === "gym" && !gyms.length && "opacity-40")}
          >
            {VISIBILITY_LABELS[v]}
          </button>
        ))}
        {meta.visibility === "gym" && gyms.length > 1 && (
          <select value={meta.gymId ?? ""} onChange={(e) => onMeta({ gymId: e.target.value })} className="h-8 rounded-md border bg-background px-2 text-xs max-sm:h-11" aria-label="哪一館">
            {gyms.map((g) => (
              <option key={g.id} value={g.id}>{g.name}</option>
            ))}
          </select>
        )}
        {meta.visibility === "link" && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigator.clipboard.writeText(`${location.origin}/axes/${id}`).then(() => toast.success("已複製連結"), () => toast.error("複製失敗"))}
          >
            <Link2 className="mr-1 size-4" />
            複製連結
          </Button>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        <span className="w-9 shrink-0 text-xs text-muted-foreground">影片</span>
        <input
          value={video}
          onChange={(e) => setVideo(e.target.value)}
          onBlur={() => {
            const v = video.trim();
            if (v && !/^https?:\/\//.test(v)) return toast.error("影片連結要是 http(s) 網址");
            onMeta({ videoUrl: v ? v.slice(0, 300) : null });
          }}
          placeholder="https://"
          inputMode="url"
          className="h-9 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm max-sm:h-11"
        />
      </div>
      <div className="flex items-start gap-1.5">
        <span className="w-9 shrink-0 pt-2 text-xs text-muted-foreground">備註</span>
        <textarea
          value={meta.note}
          onChange={(e) => onMeta({ note: e.target.value.slice(0, 2000) })}
          rows={2}
          className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
        />
      </div>
      <div className="flex justify-end">
        <Button size="sm" variant={confirm ? "destructive" : "ghost"} onClick={() => (confirm ? void onDelete() : setConfirm(true))} onBlur={() => setConfirm(false)}>
          <Trash2 className="mr-1 size-4" />
          {confirm ? "再按一次刪除" : "刪除這份軸"}
        </Button>
      </div>
    </section>
  );
}
