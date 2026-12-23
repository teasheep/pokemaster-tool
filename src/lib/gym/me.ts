// 頭像選單要畫「名冊上的那一顆頭像」—— 同一個人在右上角 / 個人設定 / 名冊要長得一樣。
// request 級快取: 站名列與排軸頁 (手機的縮小版) 同一次請求只查一次。
import { cache } from "react";

import type { MemberCardData } from "@/components/gym/member-card";
import { createClient } from "@/lib/supabase/server";

export const getMyFace = cache(async (userId: string): Promise<MemberCardData | null> => {
  try {
    const supabase = await createClient();
    const [{ data: p }, { data: m }] = await Promise.all([
      supabase.from("profiles").select("display_name, line_name, avatar_url").eq("id", userId).maybeSingle(),
      // 圓圈文字是館裡設的 (0062); 有好幾館就拿有設的那一個
      supabase.from("gym_members").select("badge_text").eq("user_id", userId).not("badge_text", "is", null).limit(1).maybeSingle(),
    ]);
    if (!p?.display_name) return null;
    return { id: userId, displayName: p.display_name, lineName: p.line_name, avatarUrl: p.avatar_url, badgeText: m?.badge_text ?? null };
  } catch {
    return null; // 查不到就退回信箱第一個字, 選單照樣能用
  }
});
