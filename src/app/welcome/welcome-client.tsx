"use client";

// 首次登入設定: 頭貼 + 遊戲名/社群名 (+ 尚未入館者可直接輸入邀請碼)
// 完成後寫 profiles.onboarded_at, 之後登入不再進來。

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { shake } from "@/lib/motion";
import { errText } from "@/lib/error-text";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MemberAvatar } from "@/components/gym/member-card";
import { createClient } from "@/lib/supabase/client";
import { saveProfile, uploadAvatar } from "@/lib/profile";
// 錯誤代碼 → 中文的對照只有一份 (lib/gym/gym-rpc.ts) —— 這頁與 /gyms 共用同一套訊息
import { readGymRpc } from "@/lib/gym/gym-rpc";

export function WelcomeClient({
  userId,
  next,
  initial,
  hasGym,
}: {
  userId: string;
  next: string;
  initial: { displayName: string; lineName: string | null; avatarUrl: string | null };
  hasGym: boolean;
}) {
  const router = useRouter();
  const supabase = createClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [displayName, setDisplayName] = useState(initial.displayName);
  const [lineName, setLineName] = useState(initial.lineName ?? "");
  const [avatarUrl, setAvatarUrl] = useState(initial.avatarUrl);
  const [inviteCode, setInviteCode] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  async function onPickAvatar(file: File) {
    setUploading(true);
    try {
      const url = await uploadAvatar(supabase, userId, file);
      setAvatarUrl(url);
      toast.success("頭貼已上傳");
    } catch (e) {
      toast.error("上傳失敗", { description: errText(e) });
    } finally {
      setUploading(false);
    }
  }

  async function finish() {
    const name = displayName.trim();
    if (!name) {
      toast.error("請填遊戲名稱");
      return;
    }
    setSaving(true);
    try {
      await saveProfile(supabase, userId, {
        display_name: name,
        line_name: lineName.trim() || null,
        ...(avatarUrl ? { avatar_url: avatarUrl } : {}),
        onboarded_at: new Date().toISOString(),
      });
      // 尚未入館且填了邀請碼 → 直接加入 (RPC 會把 profile 帶進成員列)
      const code = inviteCode.trim();
      if (!hasGym && code) {
        const { data, error } = await supabase.rpc("join_gym", { p_code: code });
        const res = readGymRpc(data, error);
        if (res.error) {
          shake(document.getElementById("invite"));
          toast.error("加入道館失敗", { description: errText(res.error) });
          setSaving(false);
          return;
        }
        // 0071: 貼碼是送出申請, 管理員按確認才進得去 —— 待確認的人讀不到那一館,
        // 直接導進去只會看到「找不到道館或你不是成員」。改成停在道館清單, 那裡有等待中的卡片。
        if (res.pending) {
          toast.success("已送出加入申請", { description: "等管理員確認後就會出現在這裡" });
          router.push("/gyms?list=1");
          router.refresh();
          return;
        }
        toast.success("已加入道館");
        router.push(`/gyms/${res.gymId}`);
        router.refresh();
        return;
      }
      toast.success("設定完成");
      router.push(hasGym ? next : "/gyms");
      router.refresh();
    } catch (e) {
      toast.error("儲存失敗", { description: errText(e) });
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          title="上傳頭貼"
          className="group relative rounded-full transition-transform hover:scale-105 active:scale-95"
        >
          <MemberAvatar
            member={{ id: userId, displayName: displayName || "?", avatarUrl }}
            size="lg"
            className="h-20 w-20 text-2xl"
          />
          {/* 相機在右下角, 不蓋住頭貼 / 縮寫 */}
          <span className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full border bg-background text-foreground shadow-sm">
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
          </span>
        </button>
        <div className="space-y-1">
          <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={uploading}>
            {uploading ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Camera className="mr-1 h-4 w-4" />}
            上傳頭貼
          </Button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void onPickAvatar(f);
            e.target.value = "";
          }}
        />
      </div>

      <div className="space-y-1.5">
        <Label>遊戲名稱 *</Label>
        <Input
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          maxLength={20}
        />
      </div>

      <div className="space-y-1.5">
        <Label>社群名稱</Label>
        <Input
          value={lineName}
          onChange={(e) => setLineName(e.target.value)}
          maxLength={20}
        />
      </div>

      {!hasGym ? (
        <div className="space-y-1.5">
          <Label>邀請碼</Label>
          <Input
            id="invite"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
            placeholder="12 碼"
            className="font-mono tracking-widest"
          />
        </div>
      ) : null}

      <Button onClick={finish} disabled={saving} className="w-full">
        {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
        完成設定
      </Button>
    </div>
  );
}
