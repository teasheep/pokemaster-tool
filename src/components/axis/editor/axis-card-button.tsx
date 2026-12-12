"use client";

// 排軸圖卡的入口 (2026-12-12 gym 派工): 關卡卡片右上角一顆圖示鈕 (lamb 在 StageHero 的 action 接這一行, 分享鈕的左邊)
//   按下去才 dynamic import 畫圖那支 (axis-card-image.ts), 畫好放進 modal 預覽 —— 手機「分享」(系統分享 → LINE) / 「複製」/「下載」
//   圖全部用頁面上已經有的資料畫, 不叫 API: 自己的軸、別人的軸、沒登入的訪客都匯得出來
//   按的那一刻的樣子就是圖的樣子 (modal 開著時改了軸不會跟著重畫; 關掉再按一次就是新的)
import { useEffect, useRef, useState } from "react";
import { Copy, Download, ImageDown, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { downloadCanvas } from "@/components/gym/export-image";
import { cn } from "@/lib/utils";
import { AxisDialog } from "../dialog";
import { iconBtn } from "../ui";
import type { AxisCardInput } from "./axis-card-image";

type Shot = { cv: HTMLCanvasElement; blob: Blob; url: string; name: string };

export function AxisCardButton({ className, ...input }: AxisCardInput & { className?: string }) {
  const [open, setOpen] = useState(false);
  const [shot, setShot] = useState<Shot | null>(null);
  const [failed, setFailed] = useState(false);
  const run = useRef(0);
  const ready = !!input.result;

  // 預覽圖的網址跟著 shot 走: 換掉 / 卸載就收回
  useEffect(() => () => {
    if (shot) URL.revokeObjectURL(shot.url);
  }, [shot]);

  const start = async () => {
    const id = ++run.current;
    setShot(null);
    setFailed(false);
    setOpen(true);
    try {
      const { renderAxisCard, axisCardFilename } = await import("./axis-card-image");
      const cv = await renderAxisCard(input);
      const blob = await new Promise<Blob | null>((res) => cv.toBlob(res, "image/png"));
      if (!blob) throw new Error("toBlob");
      if (run.current !== id) return; // 已經關掉 / 又按了一次
      setShot({ cv, blob, url: URL.createObjectURL(blob), name: axisCardFilename(input) });
    } catch (e) {
      console.error(e);
      if (run.current === id) setFailed(true);
    }
  };
  const close = (v: boolean) => {
    if (v) return;
    run.current++;
    setOpen(false);
    setShot(null);
  };

  const file = shot ? new File([shot.blob], shot.name, { type: "image/png" }) : null;
  const canShare = !!file && typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [file] });
  const canCopy = !!shot && typeof ClipboardItem !== "undefined" && !!navigator.clipboard?.write;

  const share = async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") toast.error("分享失敗");
    }
  };
  const copy = async () => {
    if (!shot) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": shot.blob })]);
      toast.success("已複製圖片");
    } catch {
      toast.error("複製失敗");
    }
  };

  return (
    <>
      <button
        type="button"
        data-axis="card"
        disabled={!ready}
        onClick={() => void start()}
        title="匯出圖卡"
        aria-label="匯出圖卡"
        className={cn(iconBtn, className)}
      >
        <ImageDown className="size-4" />
      </button>
      <AxisDialog
        open={open}
        onOpenChange={close}
        title="匯出圖卡"
        bar={
          <div className="flex gap-2">
            {canShare && (
              <Button size="sm" className="flex-1 pointer-coarse:min-h-11" onClick={() => void share()}>
                <Share2 className="mr-1 size-4" />
                分享
              </Button>
            )}
            {canCopy && (
              <Button size="sm" variant={canShare ? "outline" : "default"} className="flex-1 pointer-coarse:min-h-11" onClick={() => void copy()}>
                <Copy className="mr-1 size-4" />
                複製
              </Button>
            )}
            <Button
              size="sm"
              variant={canShare || canCopy ? "outline" : "default"}
              className="flex-1 pointer-coarse:min-h-11"
              disabled={!shot}
              onClick={() => shot && downloadCanvas(shot.cv, shot.name)}
            >
              <Download className="mr-1 size-4" />
              下載
            </Button>
          </div>
        }
      >
        {shot ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shot.url} alt="排軸圖卡" width={shot.cv.width} height={shot.cv.height} className="h-auto w-full rounded-xl" />
        ) : failed ? (
          <div className="grid place-items-center gap-2 py-10 text-sm text-(--ax-sub)">
            圖卡畫不出來
            <Button size="sm" variant="outline" onClick={() => void start()}>
              再試一次
            </Button>
          </div>
        ) : (
          <div className="skeleton aspect-[1/1.9] w-full rounded-xl" />
        )}
      </AxisDialog>
    </>
  );
}
