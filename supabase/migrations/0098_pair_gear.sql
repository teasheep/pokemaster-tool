-- 0098: 拍組的裝備 —— 一套 = 招式 % / 拍招 % / 物攻 / 特攻, 套用到哪些拍組
--
-- 2026-12-23 使用者:「最簡單的 招式+0~45% 拍招+0~45% 物攻白質 0~100 特攻白質 0~100 這樣子
-- 然後可以選套用到哪些拍組 不用幫他們做媒合之類的」「要判斷的時候 只需要知道最簡資訊就好」。
--
-- 跟帳號走 (同 0080 的道理): 換道館不用重填, 也**沒有** member_pairs 的鏡像欄位 —— 道館要看的時候現查
-- (gym_pair_gear)。鏡像對不上的坑踩過三次, 不要再加一份。
--   user_gear_sets  一套一列
--   user_gear_pairs 一隻一列 (主鍵 user_id + pair_id = 一隻只套一套; 套到另一套 = 換過去)
-- 刪掉一套, 套用的那幾列一起刪; 拍組變成未持有時列留著 (畫面不顯示, 同「未持有不清值」)。
--
-- 上限跟排軸「填數值」同一組 (lib/axis/gear-set.ts 的 FLAT_MAX): 招式 + 拍招 合計 45, 物攻 / 特攻 各 100;
-- 物攻 / 特攻 必須是 5 的倍數 (遊戲的裝備白值都是)。
-- 寫: 只有本人。讀: 本人直接讀表; 同館的人走 gym_pair_gear。
-- 個人帳號資料, 不進刪除封存 (0082 第 2 條), 也沒有 gym_id。
--
-- 部署順序: 先套這支再上前端。前端先上也不會壞 (表不存在 = 不畫裝備)。

create table if not exists public.user_gear_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null default '' check (char_length(name) <= 12),
  move_pct int not null default 0 check (move_pct between 0 and 45),
  sync_pct int not null default 0 check (sync_pct between 0 and 45),
  atk int not null default 0 check (atk between 0 and 100 and atk % 5 = 0),
  spa int not null default 0 check (spa between 0 and 100 and spa % 5 = 0),
  created_at timestamptz not null default now(),
  constraint user_gear_sets_pct_total check (move_pct + sync_pct <= 45),
  -- 給 user_gear_pairs 的複合外鍵用: 只能套自己的那一套
  unique (id, user_id)
);
create index if not exists user_gear_sets_user_idx on public.user_gear_sets (user_id);

create table if not exists public.user_gear_pairs (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  pair_id text not null check (char_length(pair_id) between 1 and 40),
  set_id uuid not null,
  primary key (user_id, pair_id),
  foreign key (set_id, user_id) references public.user_gear_sets (id, user_id) on delete cascade
);
create index if not exists user_gear_pairs_set_idx on public.user_gear_pairs (set_id);

alter table public.user_gear_sets enable row level security;
alter table public.user_gear_pairs enable row level security;

drop policy if exists "user_gear_sets_own" on public.user_gear_sets;
create policy "user_gear_sets_own" on public.user_gear_sets
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "user_gear_pairs_own" on public.user_gear_pairs;
create policy "user_gear_pairs_own" on public.user_gear_pairs
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.user_gear_sets from anon;
revoke all on public.user_gear_pairs from anon;
grant select, insert, update, delete on public.user_gear_sets to authenticated, service_role;
grant select, insert, update, delete on public.user_gear_pairs to authenticated, service_role;

-- 這一館每個人的裝備 (一隻一列)。看得到的人 = is_gym_member (正式成員 + 顧問, 待確認不算);
-- 列出來的人 = 正式成員 (顧問的練度不屬於這一館, 0072)。
create or replace function public.gym_pair_gear(p_gym uuid)
returns table (member_id uuid, pair_id text, name text, move_pct int, sync_pct int, atk int, spa int)
language sql stable security definer
set search_path = public
as $$
  select m.id, gp.pair_id, gs.name, gs.move_pct, gs.sync_pct, gs.atk, gs.spa
    from public.gym_members m
    join public.user_gear_pairs gp on gp.user_id = m.user_id
    join public.user_gear_sets gs on gs.id = gp.set_id and gs.user_id = gp.user_id
   where m.gym_id = p_gym
     and m.status = 'active'
     and m.role <> 'advisor'
     and public.is_gym_member(p_gym);
$$;

-- Supabase 的 default privileges 會把 EXECUTE 授給 anon —— 只 revoke public 無效 (見 0050)
revoke all on function public.gym_pair_gear(uuid) from public, anon;
grant execute on function public.gym_pair_gear(uuid) to authenticated;
