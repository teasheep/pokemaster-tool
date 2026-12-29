"use client";

// 排軸工具: 新增軸時選關卡 (道館戰 / 傷害挑戰 / 激鬥訓練) —— mango (規格 C:\code\team\axis-tool\SPEC.md)
//   資料: GET /api/axis/stages (關卡清單) + /api/axis/stage?dc=&s= (道館戰這一輪的時間 / HP / 規則)
//   流程: 種類 → 期別 (預設帶最該看的那一期, 點開才列全部) → 第幾關 → 道館戰再選輪與券 → 開始排軸
//   期別的順序: 進行中 → 即將開始 → 已結束 (越近越前面); 進行中的標出來
//   關卡代號規則在 home/stage-text.ts (首頁卡片上的字也是那一份)
/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useState, useTransition } from "react";
import { ChevronDown, Loader2 } from "lucide-react";

import { Collapse, Glide } from "@/components/motion";
import { Sk } from "@/components/skeletons";
import { TypeIcon } from "@/components/sync-pair-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SidePanel } from "@/components/ui/side-panel";
import { TYPE_LABELS } from "@/data/sync-pairs";
import type { EngineStageInfo, EngineStages } from "@/lib/axis/engine-types";
import { roundLabel } from "@/lib/gym/types";
import { cn } from "@/lib/utils";

import {
  defaultTitle,
  GVG_TICKETS,
  gvgId,
  PICK_MODES,
  periodsOf,
  periodStatus,
  shortDate,
  sortPeriods,
  stageText,
  taipeiToday,
  type Period,
  type PeriodStage,
  type PickMode,
  type TrainerNames,
} from "./home/stage-text";
import { typeOfId } from "./team/team-state";
import { chip, segGlide, segItem, segTrack } from "./ui";

export type PickedStage = { dcId: string; stage: number; title: string };

const MODE_LABELS: Record<PickMode, string> = { gvg: "道館對戰", dc: "傷害挑戰", strong: "激鬥訓練" };

/** 訓練家立繪 (檔名 = actorId); 線上沒部署到的圖 (.assetsignore) 載不到就藏起來 */
export const trainerArt = (actor: string) => `/reference/trainer/${actor}_128.webp`;
const hideBroken = (e: React.SyntheticEvent<HTMLImageElement>) => {
  e.currentTarget.style.display = "none";
};

const wan = (n: number) => (n >= 1e4 ? `${Math.round(n / (n >= 1e6 ? 1e4 : 1e3)) / (n >= 1e6 ? 1 : 10)}萬` : n.toLocaleString());

// ── 資料: 關卡清單一個分頁只抓一次 (開關側板不重抓); 失敗就丟掉, 下次再試 ──
let stagesReq: Promise<EngineStages> | null = null;
async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url);
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error((j as { error?: string } | null)?.error ?? `${r.status}`);
  return j as T;
}
function loadStages(): Promise<EngineStages> {
  if (!stagesReq) {
    stagesReq = getJson<EngineStages>("/api/axis/stages");
    stagesReq.catch(() => {
      stagesReq = null;
    });
  }
  return stagesReq;
}
const infoCache = new Map<string, Promise<EngineStageInfo>>();
function loadStageInfo(dcId: string): Promise<EngineStageInfo> {
  let p = infoCache.get(dcId);
  if (!p) {
    p = getJson<EngineStageInfo>(`/api/axis/stage?dc=${encodeURIComponent(dcId)}&s=0`);
    infoCache.set(dcId, p);
    p.catch(() => infoCache.delete(dcId));
  }
  return p;
}

const NO_NAMES: TrainerNames = {};

export function StagePicker({
  onPick,
  trainerNames = NO_NAMES,
}: {
  /** 在 transition 裡跑: 回傳 Promise 的話按鈕轉圈 (不能再按) 直到它結束; 裡面跳頁要用
   *  startTransition(() => router.push(...)) 包著, 才會一路轉到新頁面畫出來 (不然建完軸、還在等新頁的那段可以再按一次 = 建兩份)。
   *  錯誤自己接 (toast) —— 這裡吞掉, 丟出 transition 會跑到 error boundary */
  onPick: (s: PickedStage) => void | Promise<void>;
  /** 外框 (側板) 自己有關閉鈕; 留著是約定的一部分 */
  onClose?: () => void;
  /** 頭目訓練家的名字 (actorId → 名字); 沒給就寫寶可夢的名字 */
  trainerNames?: TrainerNames;
}) {
  const [sf, setSf] = useState<EngineStages | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    loadStages().then(
      (d) => alive && setSf(d),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [attempt]);

  const today = taipeiToday();
  const [mode, setMode] = useState<PickMode>("gvg");
  const [periodId, setPeriodId] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [stageKey, setStageKey] = useState<number | null>(null);
  const [round, setRound] = useState(1);
  const [tickets, setTickets] = useState(3);
  const [busy, startPick] = useTransition();

  const periods = useMemo(() => (sf ? sortPeriods(periodsOf(sf, mode, trainerNames), today) : []), [sf, mode, trainerNames, today]);
  const period = periods.find((p) => p.id === periodId) ?? periods[0] ?? null;
  const stage: PeriodStage | null = !period ? null : period.stages.length === 1 ? period.stages[0] : (period.stages.find((s) => s.key === stageKey) ?? null);
  const rounds = stage?.rounds ?? 0;
  const r = Math.min(round, Math.max(1, rounds));
  const t = r <= 3 ? 3 : tickets;

  const pick: PickedStage | null = !period || !stage || !sf ? null : (() => {
    const dcId = mode === "gvg" ? gvgId({ edition: period.id, stage: stage.key, round: r, tickets: t }) : period.id;
    const st = mode === "strong" ? stage.key : 0;
    return { dcId, stage: st, title: defaultTitle(stageText(dcId, st, sf, trainerNames)) };
  })();

  // 道館戰這一輪的時間 / HP / 規則 (選到才抓; 連點輪次時只抓最後一個)
  const gvgDc = mode === "gvg" ? (pick?.dcId ?? null) : null;
  const [info, setInfo] = useState<{ dcId: string; data: EngineStageInfo | null } | null>(null);
  useEffect(() => {
    if (!gvgDc) return;
    let alive = true;
    const timer = setTimeout(() => {
      loadStageInfo(gvgDc).then(
        (d) => alive && setInfo({ dcId: gvgDc, data: d }),
        () => alive && setInfo({ dcId: gvgDc, data: null }),
      );
    }, 120);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [gvgDc]);
  const gym = info && info.dcId === gvgDc ? info.data?.gym ?? null : undefined; // undefined = 還在抓

  const chooseMode = (m: PickMode) => {
    if (m === mode) return;
    setMode(m);
    setPeriodId(null);
    setStageKey(null);
    setListOpen(false);
  };
  const choosePeriod = (p: Period) => {
    if (p.id !== period?.id) setStageKey(null);
    setPeriodId(p.id);
    setListOpen(false);
  };
  const confirm = () => {
    if (!pick || busy) return;
    const sel = pick;
    startPick(async () => {
      try {
        await onPick(sel);
      } catch (err) {
        console.error("[axes] onPick", err);
      }
    });
  };

  return (
    <div className="flex min-h-0 flex-col gap-4">
      <nav className={segTrack} role="tablist" aria-label="關卡種類">
        {PICK_MODES.map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => chooseMode(m)}
            className={segItem(mode === m)}
          >
            {MODE_LABELS[m]}
          </button>
        ))}
        <Glide className={segGlide} />
      </nav>

      {failed ? (
        <div className="flex items-center gap-3 text-sm text-(--ax-sub)">
          <span>關卡資料讀取失敗</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setFailed(false);
              setAttempt((n) => n + 1);
            }}
          >
            重試
          </Button>
        </div>
      ) : !sf ? (
        <PickerSkeleton />
      ) : !period ? (
        <p className="text-sm text-(--ax-sub)">無關卡</p>
      ) : (
        <>
          <section className="space-y-1.5">
            <button
              type="button"
              aria-expanded={listOpen}
              onClick={() => setListOpen((v) => !v)}
              className="block w-full rounded-xl text-left"
              title={listOpen ? undefined : "變更期別"}
            >
              <PeriodRow p={period} today={today} active brief={period.stages.length > 1} trailing={<ChevronDown className={cn("size-4 shrink-0 text-(--ax-sub) transition-transform", listOpen && "rotate-180")} />} />
            </button>
            <Collapse open={listOpen} className="-mt-1.5">
              <div role="listbox" aria-label="期別" className="scroll-fade mt-1.5 max-h-[60dvh] space-y-0.5 overflow-y-auto">
                {periods.map((p) => (
                  <button key={p.id} type="button" role="option" aria-selected={p.id === period.id} onClick={() => choosePeriod(p)} className="block w-full rounded-xl text-left">
                    <PeriodRow p={p} today={today} active={p.id === period.id} />
                  </button>
                ))}
              </div>
            </Collapse>
          </section>

          {/* 期別清單開著 = 下面先收起來 */}
          {!listOpen && period.stages.length > 1 ? (
            <section role="radiogroup" aria-label="關卡" className={cn("grid gap-1.5", period.stages.length > 3 ? "grid-cols-4" : "grid-cols-3")}>
              {period.stages.map((s) => (
                <StageTile key={s.key} s={s} numbered={period.mode !== "gvg"} active={stage?.key === s.key} portrait={period.stages.length <= 3} onClick={() => setStageKey(s.key)} />
              ))}
            </section>
          ) : null}

          {!listOpen && stage && mode !== "gvg" ? (
            <p className="text-xs text-(--ax-sub)">
              {stage.trio ? "多體" : "單體"}：{stage.foes.join("、")}
            </p>
          ) : null}

          {!listOpen && mode === "gvg" && stage ? (
            <section className="space-y-2">
              <Row label="輪">
                {[1, 4].map((from) => {
                  const to = from === 1 ? Math.min(3, rounds) : rounds;
                  if (to < from) return null;
                  return (
                    <span key={from} role="group" aria-label={from === 1 ? "R1–R3" : "Ex"} className="flex flex-wrap gap-1.5">
                      {Array.from({ length: to - from + 1 }, (_, k) => from + k).map((n) => (
                        <button key={n} type="button" aria-pressed={r === n} onClick={() => setRound(n)} className={cn(chip(r === n), "tabular-nums pointer-coarse:h-11")}>
                          {roundLabel(n)}
                        </button>
                      ))}
                    </span>
                  );
                })}
              </Row>
              <Row label="券">
                {GVG_TICKETS.filter((x) => r > 3 || x.n === 3).map((x) => (
                  <button key={x.n} type="button" aria-pressed={t === x.n} onClick={() => setTickets(x.n)} title={`開場氣魄 ${x.volt}`} className={cn(chip(t === x.n), "pointer-coarse:h-11")}>
                    <span className="tabular-nums">{x.n} 張</span>
                    <span className="text-[10px] tabular-nums opacity-70">{x.sec} 秒</span>
                  </button>
                ))}
              </Row>
              <GymLine gym={gym} guess={stage.dataRounds && r > stage.dataRounds ? `沿用 ${roundLabel(stage.dataRounds)}` : null} />
            </section>
          ) : null}

          {/* z-20: 關卡格的字是 relative z-10 (疊在頭目立繪上面), 不墊高的話捲動時會透到按鈕上 */}
          {!listOpen && (
          <div className="sticky z-20 bg-popover pt-2 max-sm:-bottom-[calc(1rem+env(safe-area-inset-bottom))] max-sm:-mx-4 max-sm:-mb-[calc(1rem+env(safe-area-inset-bottom))] max-sm:px-4 max-sm:pb-[calc(1rem+env(safe-area-inset-bottom))] sm:-bottom-5 sm:-mx-5 sm:-mb-5 sm:px-5 sm:pb-5">
            <Button className="h-11 w-full rounded-full bg-foreground text-base text-background hover:bg-foreground/90 sm:h-10" disabled={!pick || busy} onClick={confirm}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              開始排軸
            </Button>
          </div>
          )}
        </>
      )}
    </div>
  );
}

/** 「新增軸」側板 (手機 = bottom sheet): 首頁用; 排軸頁要換關卡也可以直接拿去用 */
export function StagePickerPanel({
  open,
  onClose,
  onPick,
  trainerNames,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (s: PickedStage) => void | Promise<void>;
  trainerNames?: TrainerNames;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return (
    <SidePanel open={open} onClose={onClose} title="新增軸" className="max-sm:h-[85dvh]">
      <StagePicker onPick={onPick} onClose={onClose} trainerNames={trainerNames} />
    </SidePanel>
  );
}

function StatusBadge({ p, today }: { p: Period; today: string }) {
  const st = periodStatus(p, today);
  if (p.provisional && st !== "past") return <Badge variant="secondary" className="bg-amber-400/30 text-amber-700 dark:text-amber-300">預估</Badge>;
  if (st === "live") return <Badge variant="secondary" className="bg-green-500/20 text-green-700 dark:text-green-300">進行中</Badge>;
  return <span className="text-(--ax-sub)">{st === "soon" ? "即將開始" : "已結束"}</span>;
}

/** 一期: 狀態 + 日期 / 名字 / 每一關的弱點屬性; 右邊頭目立繪 (道館戰八個館主放不下, 不畫) */
function PeriodRow({ p, today, active, brief, trailing }: { p: Period; today: string; active: boolean; /** 選好的那一期: 手機不列屬性 (下面每一關自己有), 壓成矮的一條 */ brief?: boolean; trailing?: React.ReactNode }) {
  const year = today.slice(0, 4);
  const boss = p.mode !== "gvg" ? p.stages[0]?.art : null;
  return (
    <div
      className={cn(
        "relative flex min-h-16 items-center gap-2 overflow-hidden rounded-xl px-3 py-2 transition-colors",
        brief && "max-sm:min-h-12",
        active ? "bg-(--ax-fill-2)" : "hover:bg-(--ax-fill)",
      )}
    >
      <div className="relative z-10 min-w-0 flex-1 space-y-0.5">
        <div className="flex items-center gap-1.5 text-xs">
          <StatusBadge p={p} today={today} />
          <span className="tabular-nums text-(--ax-sub)">
            {shortDate(p.start, year)}～{shortDate(p.end, year)}
          </span>
        </div>
        <div className={cn("truncate text-sm font-semibold", boss && "pr-12")}>{p.title}</div>
        <div className={cn("flex items-center gap-0.5", brief && "max-sm:hidden")}>
          {p.stages.map((s) => {
            const ty = typeOfId(s.weakId);
            return ty ? <TypeIcon key={s.key} type={ty} className="size-4" /> : null;
          })}
          {p.mode === "dc" && p.stages[0] ? <span className="ml-1 truncate text-[11px] text-(--ax-sub)">{p.stages[0].trio ? "多體" : "單體"}</span> : null}
        </div>
      </div>
      {boss ? (
        <img
          src={trainerArt(boss)}
          alt=""
          aria-hidden
          draggable={false}
          onError={hideBroken}
          className={cn("pointer-events-none absolute right-7 bottom-0 h-14 w-14 object-contain object-bottom", !active && "opacity-50 grayscale")}
        />
      ) : null}
      {trailing ? <span className="relative z-10">{trailing}</span> : null}
    </div>
  );
}

/** 一關: 弱點屬性 + 第幾關 (道館對戰不寫, 寫屬性) + VS 誰 (選到 = 主色框); 三關以內右下角放頭目立繪 */
function StageTile({ s, numbered, active, portrait, onClick }: { s: PeriodStage; numbered: boolean; active: boolean; portrait: boolean; onClick: () => void }) {
  const ty = typeOfId(s.weakId);
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      title={s.foes.join(" / ")}
      className={cn(
        "relative flex min-h-14 min-w-0 flex-col items-start justify-center gap-0.5 overflow-hidden rounded-xl px-2 py-1.5 text-left transition-[background-color,box-shadow,transform] active:scale-95",
        active ? "bg-(--ax-fill-3) ring-2 ring-inset ring-foreground" : "bg-(--ax-fill) hover:bg-(--ax-fill-3)",
      )}
    >
      <span className="relative z-10 flex items-center gap-1 text-[11px] text-(--ax-sub)">
        {ty ? <TypeIcon type={ty} className="size-4" /> : null}
        {numbered ? <span className="tabular-nums">第{s.no}關</span> : ty ? TYPE_LABELS[ty] : null}
      </span>
      <span className={cn("relative z-10 w-full truncate text-xs font-medium sm:text-[13px]", portrait && s.art && "pr-8")}>
        {s.boss || (ty ? TYPE_LABELS[ty] : "")}
      </span>
      {portrait && s.art ? (
        <img
          src={trainerArt(s.art)}
          alt=""
          aria-hidden
          draggable={false}
          onError={hideBroken}
          className={cn("pointer-events-none absolute right-0 bottom-0 h-full w-10 object-contain object-right-bottom", !active && "opacity-60 grayscale")}
        />
      ) : null}
    </button>
  );
}

/** 道館戰這一輪: 三隻 HP / 規則 (秒數在券那一排); 資料還沒到的輪次 = 推定 */
function GymLine({ gym, guess }: { gym: EngineStageInfo["gym"] | null | undefined; guess: string | null }) {
  if (gym === undefined) return <Sk className="h-4 w-56" />;
  if (!gym) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs tabular-nums">
      {guess ? <Badge variant="secondary" title={guess}>推定</Badge> : null}
      <span className="text-green-700 dark:text-green-400">HP {gym.foes.map((f) => wan(f.hp)).join(" / ")}</span>
      {gym.rules.map((x) => (
        <Badge key={x} variant="secondary" className="bg-red-500/15 text-red-700 dark:text-red-300">
          {x.replace(/\s+/g, "")}
        </Badge>
      ))}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <span className="mt-1.5 w-6 shrink-0 text-xs text-(--ax-sub) max-sm:mt-3">{label}</span>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">{children}</div>
    </div>
  );
}

/** 等關卡清單的骨架 —— 跟真的一樣: 一期的卡 + 八關 (4 × 2) */
function PickerSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      <Sk className="h-16 w-full rounded-xl" />
      <div className="grid grid-cols-4 gap-1.5">
        {Array.from({ length: 8 }, (_, i) => (
          <Sk key={i} className="h-14 rounded-xl" delay={i * 100} />
        ))}
      </div>
    </div>
  );
}
