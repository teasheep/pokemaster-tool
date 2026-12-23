"use client";

// 一個數值: 名稱 + [−] 輸入框 [＋] (2026-12-23 使用者:「正常的輸入框 可以加減 數值以5為單位 %數以1為單位」)
//   打字: 聚焦全選, 清空離開 = 回到原本的值; 超過上限就停在上限; 不是 step 的倍數 = 進到最近的 (離開時看到)
//   按住 − / ＋ 連著加; 原本就不是倍數的值 (影片反推的) 沒動就不改
import { useCallback, useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";

import { snapTo, stepBy } from "@/lib/axis/gear-set";
import { cn } from "@/lib/utils";

const HOLD_MS = 400;
const REPEAT_MS = 90;

function StepButton({ dir, label, disabled, onStep }: { dir: 1 | -1; label: string; disabled: boolean; onStep: () => void }) {
  const step = useRef(onStep);
  const timer = useRef<number | undefined>(undefined);
  const held = useRef(false);
  useEffect(() => {
    step.current = onStep;
  });
  const stop = useCallback(() => window.clearTimeout(timer.current), []);
  // 到頂 = 按鈕變灰, 這時候放開的事件不會來
  useEffect(() => {
    if (disabled) stop();
    return stop;
  }, [disabled, stop]);
  const Icon = dir > 0 ? Plus : Minus;
  return (
    <button
      type="button"
      aria-label={`${label} ${dir > 0 ? "增加" : "減少"}`}
      disabled={disabled}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        held.current = false;
        const tick = () => {
          held.current = true;
          step.current();
          timer.current = window.setTimeout(tick, REPEAT_MS);
        };
        stop();
        timer.current = window.setTimeout(tick, HOLD_MS);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        // 按住連加過的, 放開那一下不再加一次
        if (!held.current) onStep();
        held.current = false;
      }}
      className="grid size-9 shrink-0 select-none place-items-center text-foreground transition-colors hover:bg-(--ax-fill-2) active:bg-(--ax-fill-3) disabled:pointer-events-none disabled:opacity-25 pointer-coarse:size-11"
    >
      <Icon className="size-4" />
    </button>
  );
}

export function StepField({ name, label, title, value, max, step, unit, editable, onChange }: {
  /** 畫面上的名稱 (圖 + 字) */
  name: React.ReactNode;
  label: string;
  title?: string;
  value: number;
  max: number;
  step: number;
  unit?: "" | "%";
  editable: boolean;
  onChange: (v: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const move = (dir: 1 | -1) => {
    const next = stepBy(value, dir, step, max);
    setDraft(null);
    if (next !== value) onChange(next);
  };
  return (
    <div className="flex min-w-0 flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2" title={title}>
      <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium">{name}</span>
      <div className="flex shrink-0 items-center overflow-hidden rounded-lg border focus-within:ring-2 focus-within:ring-ring/50">
        <StepButton dir={-1} label={label} disabled={!editable || value <= 0} onStep={() => move(-1)} />
        <label className="flex h-9 min-w-0 flex-1 items-center justify-center border-x sm:w-14 sm:flex-none pointer-coarse:h-11">
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            aria-label={label}
            disabled={!editable}
            value={draft ?? String(value)}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => {
              const t = e.target.value.replace(/\D/g, "").slice(0, 3);
              const over = Number(t) > max;
              setDraft(over ? String(max) : t);
              if (t !== "") onChange(snapTo(Number(t), step, max));
            }}
            onBlur={() => setDraft(null)}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            style={{ width: `${Math.max(1, (draft ?? String(value)).length)}ch` }}
            className="min-w-[1ch] bg-transparent text-center text-base font-semibold tabular-nums outline-none sm:text-sm"
          />
          {unit && <span className="ml-px text-xs text-(--ax-sub)">{unit}</span>}
        </label>
        <StepButton dir={1} label={label} disabled={!editable || value >= max} onStep={() => move(1)} />
      </div>
    </div>
  );
}

/** 圖 + 全名 (裝備的四個數值) */
export function GearValueName({ icons, name, children, className }: { icons: readonly string[]; name: string; children?: React.ReactNode; className?: string }) {
  return (
    <span className={cn("flex items-center gap-1.5 whitespace-nowrap", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {icons.map((src) => <img key={src} src={src} alt="" draggable={false} className="size-5 shrink-0 object-contain" />)}
      {name}
      {children}
    </span>
  );
}
