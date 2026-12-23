"use client";

// 建立賽事 — 放在「道館賽一覽」標題列右側。
// (原本只存在於沒有分頁的道館總覽頁, 一般人根本找不到)
//
// 可以套用**系統層級的模板** (lib/gym/battle-templates.ts): 遊戲每一回道館對戰的
// 8 關弱點屬性是固定的, 選一個就一次填好, 不用建立完再一格一格點 8 次。
// 「先不套用」永遠留著 —— 遊戲開了新的一回而模板還沒補上時, 那是唯一能用的路。

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";

import { errText } from "@/lib/error-text";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TypeIcon } from "@/components/sync-pair-badges";
import { TYPE_LABELS } from "@/data/sync-pairs";
import {
  BATTLE_TEMPLATES,
  battleTemplate,
  templateBattleName,
  templateStageRules,
} from "@/lib/gym/battle-templates";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/** 最新的一回排第一而且預選 (12/23 L58); 「先不套用」照舊留著 */
const NEWEST = BATTLE_TEMPLATES[BATTLE_TEMPLATES.length - 1]!;
const NEWEST_FIRST = [...BATTLE_TEMPLATES].reverse();

export function CreateBattleButton({ gymId }: { gymId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(templateBattleName(NEWEST));
  /** 選了模板但名稱是自己打的 → 不要覆蓋他 */
  const [nameTouched, setNameTouched] = useState(false);
  const [templateId, setTemplateId] = useState<string | null>(NEWEST.id);
  const [busy, setBusy] = useState(false);

  const template = battleTemplate(templateId);

  function pickTemplate(id: string | null) {
    setTemplateId(id);
    // 模板名稱直接當賽事名稱的預設值 —— 使用者自己打過就不動
    const t = battleTemplate(id);
    if (t && !nameTouched) setName(templateBattleName(t));
  }

  async function create() {
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error("請輸入賽事名稱");
      return;
    }
    setBusy(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("gym_battles")
        .insert({ gym_id: gymId, name: trimmed })
        .select("id")
        .single();
      if (error || !data) {
        toast.error("建立失敗", { description: errText(error) });
        return;
      }

      // 8 關由 DB trigger 在上面那筆 insert 之後自動開好 (屬性預設 normal),
      // 所以這裡是 upsert 覆蓋而不是新增 —— 走 (battle_id, seq) 的唯一鍵, 一趟就好。
      // 每輪的館主被動 / 限制 / HP **不寫進資料庫** —— 看板依 8 關屬性認出模板直接畫成 tag
      // (lib/gym/battle-templates.ts 的 matchTemplate)。說明欄 (stage_round_notes) 留給大家寫戰術。
      if (template) {
        const { error: stageErr } = await supabase.from("battle_stages").upsert(
          template.types.map((weak_type, i) => ({
            gym_id: gymId,
            battle_id: data.id,
            seq: i + 1,
            weak_type,
          })),
          { onConflict: "battle_id,seq" }
        );
        // 賽事已經建起來了 —— 屬性沒套用不是致命錯誤, 講清楚讓他自己補就好,
        // 不要把整個動作當成失敗 (那會讓人以為要重建一場)
        if (stageErr) {
          toast.warning("賽事建好了, 但屬性沒套用成功", {
            description: "可以在賽事頁自己選 8 關的屬性。",
          });
        }
      }

      setOpen(false);
      setName(templateBattleName(NEWEST));
      setNameTouched(false);
      setTemplateId(NEWEST.id);
      router.push(`/gyms/${gymId}/battles/${data.id}`);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" data-tour="battle-create">
          <Plus className="mr-1 h-4 w-4" />
          建立賽事
        </Button>
      </DialogTrigger>
      {/* 矮的手機放不下全部模板 (每多一回就再高 50px): 視窗不高過畫面, 只有模板那一段自己捲 */}
      <DialogContent ownLayout className="flex max-h-[calc(100dvh-2rem)] flex-col">
        <DialogHeader>
          <DialogTitle>建立賽事</DialogTitle>
          <DialogDescription className="sr-only">選模板與賽事名稱</DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-col gap-2">
          <Label>套用模板</Label>
          <div className="scroll-fade grid min-h-0 auto-rows-max gap-1.5 overflow-y-auto overscroll-contain" data-tour="battle-template">
            {/* 四個選項的結構完全一樣 (第一行標題 + 第二行細節), 所以三個模板的
                屬性列一定對得齊 —— 名字長短不同也不會把 icon 推到不同的位置。 */}
            {NEWEST_FIRST.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => pickTemplate(templateId === t.id ? null : t.id)}
                aria-pressed={templateId === t.id}
                className={cn(
                  "flex min-h-11 w-full flex-col gap-1.5 rounded-lg border px-3 py-2 text-left transition-colors",
                  templateId === t.id ? "border-primary bg-accent" : "hover:bg-accent/50"
                )}
              >
                <span className="flex items-baseline gap-2">
                  <span className="text-sm font-medium">{t.name}</span>
                  <span className="min-w-0 truncate text-xs text-muted-foreground">
                    {t.subtitle}
                  </span>
                </span>
                {/* 8 顆屬性 icon = 這個模板到底會填什麼, 選之前就看得到。
                    自己一列 → 三個模板的屬性列上下對齊, 一眼能比較。 */}
                <span className="flex items-center gap-1">
                  {t.types.map((ty, i) => {
                    const leader = templateStageRules(t)?.[i]?.leader;
                    return (
                      // TypeIcon 只吃 type/className, 提示字掛在外層 (第 N 關是哪一屬性、哪位館主)
                      <span
                        key={i}
                        title={`第 ${i + 1} 關 · ${TYPE_LABELS[ty]}${leader ? ` · ${leader}` : ""}`}
                        className="flex"
                      >
                        <TypeIcon type={ty} className="h-5 w-5" />
                      </span>
                    );
                  })}
                </span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => pickTemplate(null)}
              aria-pressed={templateId === null}
              className={cn(
                "flex min-h-11 w-full flex-col gap-1.5 rounded-lg border px-3 py-2 text-left transition-colors",
                templateId === null ? "border-primary bg-accent" : "hover:bg-accent/50"
              )}
            >
              <span className="text-sm font-medium">先不套用</span>
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="battle-name">賽事名稱</Label>
          <Input
            id="battle-name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setNameTouched(true);
            }}
            placeholder="第3回 城都館主"
            maxLength={50}
          />
        </div>

        <DialogFooter>
          <Button onClick={create} disabled={busy}>
            建立
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
