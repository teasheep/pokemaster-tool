-- 0100: 裝備套裝多一格備註 (最多 10 個字)
--
-- 2026-12-25 成員意見: 道館對戰會限制異常 / 妨害, 裝備的增傷有的要「麻痺時」「無傷」才有 —— 只看合計的數字看不出來。
-- 使用者:「備註好像還是好一點 … 放得下幾個字就好」「想辦法弄成10個字左右」。10 個字 = 比較表 / 排刀選人一行放得下、不截斷。
--
-- 只加欄位, 既有的列 = 空白。gym_pair_gear 多回一欄 → 回傳型別變了, 一定要 drop 再建, 權限重收一次 (見 0050 / 0058)。
-- 部署順序: 先套這支再上前端。舊前端不受影響 (多一欄它不看); 新前端先上 = 看不到備註、寫備註會存不進去。

alter table public.user_gear_sets add column if not exists note text not null default '';
alter table public.user_gear_sets drop constraint if exists user_gear_sets_note_len;
alter table public.user_gear_sets add constraint user_gear_sets_note_len check (char_length(note) <= 10);

drop function if exists public.gym_pair_gear(uuid);
create function public.gym_pair_gear(p_gym uuid)
returns table (member_id uuid, pair_id text, name text, move_pct int, sync_pct int, atk int, spa int, note text)
language sql stable security definer
set search_path = public
as $$
  select m.id, gp.pair_id, gs.name, gs.move_pct, gs.sync_pct, gs.atk, gs.spa, gs.note
    from public.gym_members m
    join public.user_gear_pairs gp on gp.user_id = m.user_id
    join public.user_gear_sets gs on gs.id = gp.set_id and gs.user_id = gp.user_id
   where m.gym_id = p_gym
     and m.status = 'active'
     and m.role <> 'advisor'
     and public.is_gym_member(p_gym);
$$;
revoke all on function public.gym_pair_gear(uuid) from public, anon;
grant execute on function public.gym_pair_gear(uuid) to authenticated;
