"use client";

// 清單上按「分享」= 排軸頁那個分享視窗 (ShareDialog), 不用先打開那一份軸 (2026-12-27 使用者:「僅自己 那個應該可以直接變成分享的按鈕」)
//   改了就存 (0.7 秒合併, 關掉 / 離開前立刻送), 跟排軸頁同一條規則; 清單那一列跟著變
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { setAxisShares, updateAxis } from "@/lib/axis/rows";
import { createClient } from "@/lib/supabase/client";

import { ShareDialog, type AxisMeta } from "../editor/share-dialog";
import type { AxisCardData } from "./card-data";
import { defaultTitle } from "./stage-text";

export type CardMeta = Pick<AxisCardData, "title" | "visibility" | "shares" | "note" | "videoUrl">;

export function ShareCard({ card, gyms, demo, onMeta, onClose, onDelete }: {
  card: AxisCardData;
  gyms: { id: string; name: string }[];
  demo?: boolean;
  onMeta: (p: Partial<CardMeta>) => void;
  onClose: () => void;
  onDelete: () => Promise<void>;
}) {
  const sb = useMemo(() => createClient(), []);
  const id = card.id!;
  const [meta, setMeta] = useState<AxisMeta>(() => ({ title: card.title, visibility: card.visibility ?? "private", shares: card.shares ?? [], note: card.note ?? "", videoUrl: card.videoUrl }));
  const saved = useRef(meta);
  const pending = useRef<null | (() => Promise<void>)>(null);
  const change = (p: Partial<AxisMeta>) => {
    setMeta((m) => ({ ...m, ...p }));
    onMeta(p);
  };
  useEffect(() => {
    if (demo || meta === saved.current) return;
    const run = async () => {
      pending.current = null;
      const was = saved.current;
      saved.current = meta;
      try {
        await updateAxis(sb, id, { title: meta.title, visibility: meta.visibility, note: meta.note, videoUrl: meta.videoUrl });
        if (JSON.stringify(meta.shares) !== JSON.stringify(was.shares)) await setAxisShares(sb, id, meta.shares);
      } catch (e) {
        saved.current = was;
        toast.error("儲存失敗", { description: String((e as Error)?.message ?? e) });
      }
    };
    pending.current = run;
    const t = setTimeout(run, 700);
    return () => clearTimeout(t);
  }, [demo, id, meta, sb]);
  useEffect(() => {
    const flush = () => void pending.current?.();
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);
  return (
    <ShareDialog
      open
      onOpenChange={(o) => !o && onClose()}
      id={id}
      meta={meta}
      stageLabel={defaultTitle(card.label)}
      gyms={gyms}
      onMeta={change}
      onDelete={async () => {
        pending.current = null;
        await onDelete();
      }}
    />
  );
}
