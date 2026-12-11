"use client";

// 排軸頁本體 (2026-12-10, gym): 持有一份 AxisDoc
//   版面照遊戲 (使用者 12/10 重做): 上面一整塊是「戰鬥畫面」—— 關卡卡片 + 分數 / 出招列表 / 出招鍵 (三對 + 計量槽), 剛好一個螢幕高
//   往下滑 (桌機: 右欄) 才是隊伍 (lamb 的 TeamBuilder; 一對的石盤 / 潛能 / 練度 / 裝備在 modal 裡)
//   分享 = 最上面右上角那一顆開 modal (share-dialog.tsx); 道館戰的開場狀態 = HP 那一排右邊開 modal (opening-dialog.tsx)
//   改了就重算 (/api/axis/run, 300ms 合併), 自己的軸自動存檔 (700ms 合併; 離開分頁前立刻存)
//   別人的軸只能看, 想改就「複製一份」(使用者:「不要同時可以改的功能」)
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronRight, Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";

import { useFullCatalog } from "@/components/axis/team/data";
import { TeamBuilder } from "@/components/axis/team/team-builder";
import { MemberAvatar, memberLabel } from "@/components/gym/member-card";
import { Button } from "@/components/ui/button";
import { defaultOrders, type AxisDoc, type AxisPair } from "@/lib/axis/doc";
import type { Cmd, EnginePair, EngineResult, EngineStageInfo, TeamGear } from "@/lib/axis/engine-types";
import { createAxis, deleteAxis, setAxisShares, updateAxis, VISIBILITY_LABELS, type AxisRow } from "@/lib/axis/rows";
import { insertCmd, removePair, replacePair } from "@/lib/axis/spans";
import { createClient } from "@/lib/supabase/client";
import { foeCarryParts, foeCarryShort } from "@/lib/axis/carry";
import { cn } from "@/lib/utils";
import { AxisList } from "./axis-list";
import { BattlePad, type PadState } from "./battle-pad";
import { OpeningDialog } from "./opening-dialog";
import { ShareDialog, VISIBILITY_ICON, type AxisMeta } from "./share-dialog";
import { StageHero, type StageHeroData } from "./stage-hero";

type Computed = { pairs: EnginePair[]; result: EngineResult | null; error?: string };
/** 復原最多幾步 */
const HISTORY = 100;

type Meta = AxisMeta;

export function AxisEditor({
  row, stageLabel, hero, initial, gyms, loggedIn,
}: {
  row: AxisRow;
  /** 關卡的預設標題 (沒取名字 = 這一句) */
  stageLabel: string;
  hero: StageHeroData;
  initial: Computed;
  gyms: { id: string; name: string }[];
  loggedIn: boolean;
}) {
  const router = useRouter();
  const sb = useMemo(() => createClient(), []);
  const editable = row.mine;
  const [doc, setDoc] = useState<AxisDoc>(row.doc);
  const [sel, setSel] = useState<number | null>(null);
  /** 出招鍵現在展開哪一對 (= 下面隊伍設定攤開的那一對) */
  const [active, setActive] = useState(0);
  /** 出招鍵上點了空的拍組格 → 隊伍那一塊打開挑拍組 */
  const [pickReq, setPickReq] = useState<{ k: number; n: number } | undefined>(undefined);
  /** 剛加進來的那一招 (列表滑進來 + 捲過去) */
  const [flash, setFlash] = useState<{ i: number; n: number } | null>(null);
  // ── 復原 / 重做: 每一次修改都經過 edit() ──
  //   docRef 同步更新 → 同一個 tick 裡連續好幾次修改會一個接一個疊上去 (隊伍的「帶入我的練度」一次改三對), 而且只算一步
  //   touched = 使用者動過 (沒動過就不重算、不存檔; 第一次的結果是 server 算好的)
  const docRef = useRef(row.doc);
  const hist = useRef<{ past: AxisDoc[]; future: AxisDoc[]; batching: boolean }>({ past: [], future: [], batching: false });
  const touched = useRef(false);
  const [steps, setSteps] = useState({ undo: 0, redo: 0 });
  const apply = useCallback((n: AxisDoc) => {
    docRef.current = n;
    touched.current = true;
    setDoc(n);
    setSteps({ undo: hist.current.past.length, redo: hist.current.future.length });
  }, []);
  const edit = useCallback(
    (f: (d: AxisDoc) => AxisDoc) => {
      const cur = docRef.current;
      const n = f(cur);
      if (n === cur) return;
      const h = hist.current;
      if (!h.batching) {
        h.past.push(cur);
        if (h.past.length > HISTORY) h.past.shift();
        h.batching = true;
        queueMicrotask(() => (h.batching = false));
      }
      h.future = [];
      apply(n);
    },
    [apply],
  );
  const travel = useCallback(
    (dir: -1 | 1) => {
      const h = hist.current;
      const [from, to] = dir < 0 ? [h.past, h.future] : [h.future, h.past];
      const n = from.pop();
      if (!n) return;
      to.push(docRef.current);
      h.batching = false;
      apply(n);
      setSel((x) => (x != null && x >= n.script.length ? null : x));
    },
    [apply],
  );
  useEffect(() => {
    if (!row.mine) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      if ((e.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable=true]")) return;
      const k = e.key.toLowerCase();
      if (k === "z" || k === "y") {
        e.preventDefault();
        travel(k === "y" || e.shiftKey ? 1 : -1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [row.mine, travel]);
  const [meta, setMeta] = useState<Meta>({ title: row.title, visibility: row.visibility, shares: row.shares, note: row.note, videoUrl: row.videoUrl });
  const [calc, setCalc] = useState<Computed>(initial);
  const [computing, setComputing] = useState(false);
  const [info, setInfo] = useState<EngineStageInfo | null>(null);
  const changeMeta = (p: Partial<Meta>) => {
    touched.current = true;
    setMeta((m) => ({ ...m, ...p }));
  };

  const catalog = useFullCatalog();
  const catalogById = useMemo(() => new Map(catalog.map((p) => [p.pairId, p])), [catalog]);

  // ── 重算 ──
  const seq = useRef(0);
  useEffect(() => {
    if (!touched.current || !loggedIn) return;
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
  const savedShares = useRef(JSON.stringify(row.shares));
  const score = calc.result?.score ?? null;
  const fp = calc.result?.engine ?? null;
  useEffect(() => {
    if (!editable || !touched.current) return;
    const run = async () => {
      pending.current = null;
      setSave("saving");
      try {
        await updateAxis(sb, row.id, { doc, title: meta.title, visibility: meta.visibility, note: meta.note, videoUrl: meta.videoUrl, score, engine: fp });
        // 分享到哪幾館另外一張表 (0092), 有改才送
        const k = JSON.stringify(meta.shares);
        if (k !== savedShares.current) {
          await setAxisShares(sb, row.id, meta.shares);
          savedShares.current = k;
        }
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

  const pairsOk = calc.pairs.length === doc.team.length && calc.pairs.every((p, k) => p.id === doc.team[k].id);

  // 下一招接在哪裡 + 那一刻的狀態 (出招鍵照這個亮 / 暗、寫倒數)
  const at = sel == null ? doc.script.length : Math.min(sel + 1, doc.script.length);
  const pad = useMemo<PadState>(() => {
    const r = calc.result;
    const rowAt = r?.rows.find((x) => x.i === at) ?? null;
    const atEnd = at >= doc.script.length;
    const avail = rowAt?.avail ?? (atEnd ? (doc.script.length ? r?.end.avail : r?.start) : null) ?? null;
    const used = new Map<string, number>();
    for (const c of doc.script.slice(0, at)) if (!c.sync && c.moveId != null) used.set(`${c.actor}:${c.moveId}`, (used.get(`${c.actor}:${c.moveId}`) ?? 0) + 1);
    return {
      avail,
      cd: avail?.cd ?? rowAt?.cd ?? (atEnd ? r?.end.cd ?? null : null),
      gauge: avail?.gauge ?? rowAt?.gauge ?? (atEnd ? r?.end.gauge ?? null : null),
      used,
      t: avail?.t ?? rowAt?.t ?? null,
      limit: r?.limit ?? 180_000,
      stale: computing,
    };
  }, [calc.result, at, doc.script, computing]);

  const add = (cmd: Cmd) => {
    edit((d) => insertCmd(d, at, cmd));
    if (sel != null) setSel(at);
    setFlash((f) => ({ i: at, n: (f?.n ?? 0) + 1 }));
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


  const customTitle = meta.title.trim() && meta.title.trim() !== stageLabel ? meta.title.trim() : "";
  const cur = Math.min(active, Math.max(0, doc.team.length - 1));

  const [shareOpen, setShareOpen] = useState(false);
  const [openingOpen, setOpeningOpen] = useState(false);
  const isGym = doc.dcId.startsWith("gvg-");
  const POS = ["中", "右", "左"];
  const gymFoes = info?.gym?.foes ?? [];
  const foes = (gymFoes.length ? gymFoes.map((f) => f.pokemon || f.trainer) : (calc.result?.gym?.hpMax ?? [0]).map(() => "")).map((name, i, a) => ({ pos: a.length > 1 ? POS[i] ?? "" : "", name: name || `第 ${i + 1} 隻` }));
  // 屬性抵抗只列「這一隊打得出來的屬性」+ 弱點屬性 (使用者:「很多效果如果拍組沒有不需要顯示讓他加」)
  const rebuffTypes = useMemo(() => {
    const ids = new Set<number>();
    if (info?.weak) ids.add(info.weak);
    if (pairsOk) for (const p of calc.pairs) {
      for (const m of p.moves) if (m.power > 0 && m.category !== "status" && m.typeId) ids.add(m.typeId);
      if (p.sync.typeId) ids.add(p.sync.typeId);
    }
    return [...ids].filter((x) => x >= 1 && x <= 18);
  }, [info?.weak, pairsOk, calc.pairs]);
  // 開場狀態: 最上面那一行只寫 HP 與狀態 (短版), 滑過去 (title) 才是全部
  const perFoe = (f: (c: NonNullable<AxisDoc["carry"]>[number]) => string[]) =>
    (doc.carry ?? []).flatMap((c, i) => {
      const p = f(c);
      return p.length ? [foes.length > 1 ? `${foes[i]?.pos ?? ""} ${p.join(" ")}` : p.join(" ")] : [];
    });
  const carryParts = perFoe(foeCarryParts);
  const carryShort = perFoe(foeCarryShort);
  const VisIcon = VISIBILITY_ICON[meta.visibility];

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(24rem,28rem)] lg:items-start lg:gap-5">
      {/* 戰鬥畫面: 一個螢幕高 (手機扣掉上面的頁首與下面的分頁列), 出招列表在裡面自己捲, 出招鍵永遠在底下
          整塊只有一張卡 (2026-12-11 使用者:「不要那麼多框框」): 關卡 / 出招列表 / 出招鍵之間用細線分開, 各自不再有框 */}
      <section
        aria-label="排軸"
        className="flex h-[calc(100dvh-8.5rem-env(safe-area-inset-bottom))] min-h-[30rem] flex-col overflow-hidden rounded-2xl border bg-card sm:h-[calc(100dvh-6.5rem)] lg:sticky lg:top-[4.5rem] lg:h-[calc(100dvh-5.5rem)]"
      >
        <StageHero
          hero={hero}
          title={customTitle}
          result={calc.result}
          error={calc.error}
          computing={computing}
          doc={doc}
          action={
            editable ? (
              <button
                type="button"
                data-axis="share"
                onClick={() => setShareOpen(true)}
                title={`分享: ${VISIBILITY_LABELS[meta.visibility]}`}
                aria-label={`分享 (${VISIBILITY_LABELS[meta.visibility]})`}
                className="relative grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors after:absolute after:-inset-1.5 after:content-[''] hover:bg-accent hover:text-foreground"
              >
                <VisIcon className="size-4" />
              </button>
            ) : (
              <Button size="sm" variant="outline" className="h-8 pointer-coarse:min-h-10" onClick={fork}>
                <Copy className="mr-1 size-3.5" />
                複製一份
              </Button>
            )
          }
          opening={
            isGym && (editable || carryParts.length || doc.cheer) ? (
              <button
                type="button"
                data-axis="opening"
                onClick={() => setOpeningOpen(true)}
                title={carryParts.length || doc.cheer ? [doc.cheer ? "聲援" : "", ...carryParts].filter(Boolean).join("\n") : "開場狀態 (接力 / 聲援)"}
                className={cn(
                  "-my-1 inline-flex max-w-[55%] shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-[11px] transition-colors hover:bg-accent pointer-coarse:min-h-10",
                  carryParts.length || doc.cheer ? "text-foreground" : "text-muted-foreground",
                )}
              >
                <span className="truncate">{carryShort.length || doc.cheer ? [doc.cheer ? "聲援" : "", ...carryShort].filter(Boolean).join(" · ") : "開場狀態"}</span>
                <ChevronRight className="size-3 shrink-0" />
              </button>
            ) : undefined
          }
        />

        {!editable && (row.author || meta.videoUrl) && (
          <div className="flex shrink-0 items-center gap-2 border-b px-3 py-1.5 text-sm">
            {row.author && (
              <>
                <MemberAvatar member={{ id: row.id, displayName: row.author.displayName, lineName: row.author.lineName, avatarUrl: row.author.avatarUrl }} size="sm" />
                <span className="min-w-0 truncate">{memberLabel({ displayName: row.author.displayName, lineName: row.author.lineName })}</span>
              </>
            )}
            {meta.videoUrl && (
              <a href={meta.videoUrl} target="_blank" rel="noreferrer" className="ml-auto inline-flex shrink-0 items-center gap-1 text-primary hover:underline">
                看影片 <ExternalLink className="size-3.5" />
              </a>
            )}
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto px-1.5 [scrollbar-gutter:stable]">
          {doc.script.length ? (
            <AxisList
              doc={doc}
              pairs={pairsOk ? calc.pairs : []}
              result={calc.result}
              info={info}
              stale={computing}
              catalogById={catalogById}
              editable={editable}
              sel={sel}
              onSel={setSel}
              onDoc={edit}
              flash={flash}
            />
          ) : (
            <div className="grid h-full min-h-32 place-items-center p-6 text-center text-sm text-muted-foreground">
              {!editable ? "還沒有出招" : doc.team.length ? "點下面的招式, 一招一招排出來" : "先在下面挑三對拍組"}
            </div>
          )}
        </div>

        {editable && (
          <div className="shrink-0 border-t px-2.5 pb-3">
            <BattlePad
              doc={doc}
              pairs={pairsOk ? calc.pairs : []}
              catalogById={catalogById}
              active={cur}
              onActive={setActive}
              state={pad}
              after={sel}
              onClearAfter={() => setSel(null)}
              onAdd={add}
              onEmpty={(k) => setPickReq((r) => ({ k, n: (r?.n ?? 0) + 1 }))}
              undo={steps.undo}
              redo={steps.redo}
              onUndo={() => travel(-1)}
              onRedo={() => travel(1)}
              save={save}
            />
          </div>
        )}
      </section>

      {/* 往下滑 (桌機: 右欄) = 隊伍設定 + 分享 */}
      <div className="mt-6 space-y-4 lg:mt-0">
        {!editable && meta.note && <p className="whitespace-pre-wrap rounded-xl border bg-card px-3 py-2 text-sm">{meta.note}</p>}
        <TeamBuilder
          dcId={doc.dcId}
          stage={doc.stage}
          info={info}
          team={doc.team}
          orders={doc.orders}
          teamGear={doc.teamGear}
          pairs={pairsOk ? calc.pairs : null}
          readOnly={!editable}
          onActive={setActive}
          share={calc.result && calc.result.score > 0 ? calc.result.perActor.map((x) => x / calc.result!.score) : undefined}
          gridIssues={calc.result?.gridIssues}
          requestPick={pickReq}
          onPick={(k, id) => edit((d) => (k >= d.team.length ? (d.team.length >= 3 ? d : { ...d, team: [...d.team, { id, state: null, grid: null, gear: null }], orders: [] }) : replacePair(d, k, id)))}
          onRemove={(k) => edit((d) => removePair(d, k))}
          onPair={(k, patch) => edit((d) => ({ ...d, team: d.team.map((p, i) => (i === k ? ({ ...p, ...patch } as AxisPair) : p)) }))}
          onOrder={(k) =>
            edit((d) => {
              const n = d.team.length;
              const cur = d.orders.length === n ? d.orders : defaultOrders(n);
              const rest = cur.map((o, i) => [o, i] as const).filter(([, i]) => i !== k).sort((a, b) => a[0] - b[0]);
              const next = Array.from({ length: n }, () => 1);
              rest.forEach(([, i], r) => (next[i] = r + 2));
              return { ...d, orders: next };
            })
          }
          onTeamGear={(g: TeamGear) => edit((d) => ({ ...d, teamGear: g }))}
        />

        {!loggedIn && (
          <p className="px-1 text-center text-sm text-muted-foreground">
            <Link href={`/login?redirect=/axes/${row.id}`} className="text-primary hover:underline">登入</Link>
            後可以複製一份自己改
          </p>
        )}
      </div>

      {editable && (
        <ShareDialog
          open={shareOpen}
          onOpenChange={setShareOpen}
          id={row.id}
          meta={meta}
          stageLabel={stageLabel}
          gyms={gyms}
          onMeta={changeMeta}
          onDelete={async () => {
            pending.current = null;
            await deleteAxis(sb, row.id);
            router.push("/axes");
          }}
        />
      )}
      {isGym && (
        <OpeningDialog
          open={openingOpen}
          onOpenChange={setOpeningOpen}
          foes={foes}
          carry={doc.carry}
          cheer={!!doc.cheer}
          types={rebuffTypes}
          editable={editable}
          onChange={(carry, cheer) => edit((d) => ({ ...d, carry, cheer: cheer || undefined }))}
        />
      )}
    </div>
  );
}
