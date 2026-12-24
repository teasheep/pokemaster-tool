"use client";

// 分享 modal (2026-12-11 使用者:「像分享權限這種就應該去右上角然後跳 modal」)
//   入口 = 排軸頁最上面右上角那一顆 (圖示照現在的權限: 鎖 / 道館 / 連結); 以前攤在頁面最下面
//   內容: 名稱 (選填) / 誰看得到 (只有自己 / 道館成員可以看 / 有連結就能看) + 分享到哪幾館 / 影片連結 / 備註 / 刪除
import { useState } from "react";
import { Check, Link2, Lock, Trash2, Users } from "lucide-react";
import { toast } from "sonner";

import { Glide, IconSwap, Swap } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { VISIBILITY_LABELS, type AxisShare, type AxisVisibility } from "@/lib/axis/rows";
import { cn } from "@/lib/utils";
import { AxisDialog } from "../dialog";
import { segGlide, segItem, segTrack } from "../ui";

export type AxisMeta = { title: string; visibility: AxisVisibility; shares: AxisShare[]; note: string; videoUrl: string | null };

export const VISIBILITY_ICON = { private: Lock, gym: Users, link: Link2 } as const;

export function ShareDialog({ open, onOpenChange, id, meta, stageLabel, gyms, onMeta, onDelete }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  id: string;
  meta: AxisMeta;
  stageLabel: string;
  gyms: { id: string; name: string }[];
  onMeta: (p: Partial<AxisMeta>) => void;
  onDelete: () => Promise<void>;
}) {
  const [confirm, setConfirm] = useState(false);
  const [copied, setCopied] = useState(false);
  const [video, setVideo] = useState(meta.videoUrl ?? "");
  const vis: AxisVisibility[] = ["private", "gym", "link"];
  return (
    <AxisDialog open={open} onOpenChange={onOpenChange} title="分享">
      <div className="space-y-5 text-sm">
        <Row label="公開範圍">
          <div role="radiogroup" aria-label="公開範圍" className={segTrack}>
            {vis.map((v) => {
              const Icon = VISIBILITY_ICON[v];
              return (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={meta.visibility === v}
                  disabled={v === "gym" && !gyms.length}
                  // 切到「道館成員可以看」時一館都沒勾 → 先勾第一館 (勾過的館切回「只有自己」也留著, 那時不生效)
                  onClick={() => onMeta(v === "gym" && !meta.shares.length && gyms[0] ? { visibility: v, shares: [{ gymId: gyms[0].id, advisors: true }] } : { visibility: v })}
                  className={cn(segItem(meta.visibility === v), "whitespace-nowrap px-1.5 text-xs sm:text-sm")}
                >
                  <Icon className="size-3.5 shrink-0" />
                  {VISIBILITY_LABELS[v]}
                </button>
              );
            })}
            <Glide className={segGlide} />
          </div>
          {meta.visibility === "link" && (
            <Button
              size="sm"
              variant="outline"
              className="mt-2 pointer-coarse:min-h-11"
              onClick={() => navigator.clipboard.writeText(`${location.origin}/axes/${id}`).then(() => { toast.success("已複製連結"); setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => toast.error("複製失敗"))}
            >
              <IconSwap on={copied} className="mr-1" a={<Link2 className="size-4" />} b={<Check className="size-4" />} />
              複製連結
            </Button>
          )}
        </Row>

        {meta.visibility !== "private" && (gyms.length > 0 || meta.shares.length > 0) && (
          <Row label="道館">
            <GymShares meta={meta} gyms={gyms} onMeta={onMeta} />
          </Row>
        )}

        <Row label="名稱">
          {/* 沒取名字 = 關卡名 (卡片上就寫關卡); 清空 = 回到關卡名 */}
          <input
            value={meta.title === stageLabel ? "" : meta.title}
            onChange={(e) => onMeta({ title: e.target.value.slice(0, 60) || stageLabel })}
            placeholder={stageLabel}
            className="h-9 w-full rounded-md border bg-background px-2 text-sm pointer-coarse:h-11"
            aria-label="名稱"
          />
        </Row>

        <Row label="影片">
          <input
            value={video}
            onChange={(e) => setVideo(e.target.value)}
            onBlur={() => {
              const v = video.trim();
              if (v && !/^https?:\/\//.test(v)) return toast.error("請輸入完整的影片網址");
              onMeta({ videoUrl: v ? v.slice(0, 300) : null });
            }}
            placeholder="https://"
            inputMode="url"
            aria-label="影片連結"
            className="h-9 w-full rounded-md border bg-background px-2 text-sm pointer-coarse:h-11"
          />
        </Row>

        <Row label="備註">
          <textarea
            value={meta.note}
            onChange={(e) => onMeta({ note: e.target.value.slice(0, 2000) })}
            rows={3}
            aria-label="備註"
            className="w-full rounded-md border bg-background px-2 py-1.5 text-sm"
          />
        </Row>

        <div className="flex justify-end border-t pt-3">
          <Button size="sm" variant={confirm ? "destructive" : "ghost"} className="pointer-coarse:min-h-11" onClick={() => (confirm ? void onDelete() : setConfirm(true))} onBlur={() => setConfirm(false)}>
            <Trash2 className="mr-1 size-4" />
            <Swap value={confirm ? "再按一次刪除" : "刪除排軸"} />
          </Button>
        </div>
      </div>
    </AxisDialog>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="space-y-1.5">
      <h3 className="text-xs font-medium text-(--ax-sub)">{label}</h3>
      {children}
    </section>
  );
}

/** 分享到哪幾館 (0092): 一館一顆, 勾了的那一館旁邊再一顆「含顧問」(預設含)。
 *  「道館成員可以看」至少要一館 (最後一館拿不掉); 「有連結就能看」可以一館都不勾 (= 只靠連結, 不上任何一館的清單)。
 *  已經離開的館 (gyms 裡沒有) 照樣列出來給他收回 —— 名字讀不到 (gyms 的 RLS), 寫「已離開的道館」 */
function GymShares({ meta, gyms, onMeta }: { meta: AxisMeta; gyms: { id: string; name: string }[]; onMeta: (p: Partial<AxisMeta>) => void }) {
  const list = [...gyms, ...meta.shares.filter((s) => !gyms.some((g) => g.id === s.gymId)).map((s) => ({ id: s.gymId, name: "已離開的道館" }))];
  const on = (gid: string) => meta.shares.find((s) => s.gymId === gid);
  const toggle = (gid: string) => {
    if (on(gid)) {
      if (meta.visibility === "gym" && meta.shares.length === 1) return toast.error("請至少選擇一個道館");
      onMeta({ shares: meta.shares.filter((s) => s.gymId !== gid) });
    } else onMeta({ shares: [...meta.shares, { gymId: gid, advisors: true }] });
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {list.map((g) => {
        const s = on(g.id);
        return (
          <span key={g.id} className={cn("inline-flex items-center overflow-hidden rounded-full text-xs", s ? "bg-(--ax-fill-2)" : "text-(--ax-sub) ring-1 ring-inset ring-border")}>
            <button type="button" onClick={() => toggle(g.id)} aria-pressed={!!s} className={cn("max-w-40 truncate px-3 py-1 pointer-coarse:min-h-11", s ? "font-medium" : "hover:bg-(--ax-fill-3)")}>
              {g.name}
            </button>
            {s && (
              <label className="flex cursor-pointer items-center gap-1 border-l border-foreground/10 py-1 pl-2 pr-2.5 pointer-coarse:min-h-11">
                <input
                  type="checkbox"
                  checked={s.advisors}
                  onChange={(e) => onMeta({ shares: meta.shares.map((x) => (x.gymId === g.id ? { ...x, advisors: e.target.checked } : x)) })}
                  className="size-3.5 accent-foreground"
                />
                含顧問
              </label>
            )}
          </span>
        );
      })}
    </div>
  );
}
