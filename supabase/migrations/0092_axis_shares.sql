-- 0092: 排軸工具的分享做細 —— 一份軸可以分享到好幾館, 每一館各自決定顧問看不看得到
--
-- 2026-12-10 使用者:「顧問可以分享他的軸 反正分享跟權限你可以做細一點」。
-- 0091 是一份軸一個 gym_id, 只能分享到一館, 而且那一館的顧問一定看得到。改成:
--   * 權限照舊三選一 (axes.visibility): private 只有自己 / gym 道館成員可以看 / link 有連結就能看 (免登入、唯讀);
--   * **分享到哪幾館**另外一張表 axis_shares (一館一列):
--       - gym  = 這幾館的成員看得到;
--       - link = 有連結的人都看得到, 另外也列在這幾館的清單上 (跟 0091 的「link + gym_id」一樣, 只是可以好幾館);
--       - private 的時候 axis_shares 留著不刪 (切回道館時勾過的館還在), 但一律不生效 —— 判斷都看 visibility。
--   * **advisors** (預設 true): 那一館的顧問看不看得到。false = 只有那一館的正式成員 (管理員 / 成員) 看得到。
--     顧問是別館的人來觀察的 (例: 隔壁館的館主), 軸是打法, 有人會想只給自己館的人看。
--   * **顧問也可以分享** (使用者明講): 分享到某一館只要「我是那一館的人」(is_gym_member = 正式成員 + 顧問),
--     顧問分享的軸那一館的成員照樣看得到。待確認的人 (0071) 一律不算。
--   * 不共編照舊: 只有作者改得動軸、改得動分享設定 (axis_is_mine)。
--   * 人離開道館之後, 他分享到那一館的列不清 (跟 0091 一樣, 刪不刪由他自己)。
--
-- ⚠ RLS 不可以「axes 的 policy 查 axis_shares、axis_shares 的 policy 再查 axes」—— 那是無限遞迴。
--   兩邊都改叫 security definer 的 axis_is_mine / axis_shared_with_me (表的 owner 不吃 RLS, 跟 is_gym_member 同一招)。
--   這兩支被 policy 用到, **不可以**對 authenticated 收 EXECUTE (AGENTS: policy 以呼叫端角色評估)。
--
-- 部署順序: 先套這支再上前端 (前端讀 axis_shares、不再讀 axes.gym_id)。0091 時還沒有前端在線上, 沒有舊前端要相容。

create table public.axis_shares (
  axis_id uuid not null references public.axes(id) on delete cascade,
  gym_id uuid not null references public.gyms(id) on delete cascade,
  advisors boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (axis_id, gym_id)
);
create index axis_shares_gym_idx on public.axis_shares (gym_id);

-- 0091 的 gym_id 搬過來 (顧問照舊看得到 = 0091 的行為)
insert into public.axis_shares (axis_id, gym_id)
select id, gym_id from public.axes where gym_id is not null
on conflict do nothing;

-- ── helpers (security definer: 不吃 RLS, 避免兩張表的 policy 互相查) ──
create or replace function public.axis_is_mine(p_axis uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.axes where id = p_axis and user_id = auth.uid());
$$;

-- 這份軸有沒有分享給我: 不是 private, 而且分享到的某一館我看得到 (advisors = false 那一館只有正式成員算)
create or replace function public.axis_shared_with_me(p_axis uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
      from public.axes a
      join public.axis_shares s on s.axis_id = a.id
     where a.id = p_axis
       and a.visibility in ('gym', 'link')
       and case when s.advisors then public.is_gym_member(s.gym_id) else public.is_gym_editor(s.gym_id) end
  );
$$;

revoke all on function public.axis_is_mine(uuid) from public, anon;
revoke all on function public.axis_shared_with_me(uuid) from public, anon;
grant execute on function public.axis_is_mine(uuid) to authenticated;
grant execute on function public.axis_shared_with_me(uuid) to authenticated;

-- ── axes 的 policy 改吃 axis_shares (drop 再 create: permissive policy 是 OR, 名字打錯舊的就還在) ──
drop policy if exists "axes_select" on public.axes;
create policy "axes_select" on public.axes
  for select using (user_id = auth.uid() or public.axis_shared_with_me(id));
drop policy if exists "axes_insert" on public.axes;
create policy "axes_insert" on public.axes
  for insert with check (user_id = auth.uid());
drop policy if exists "axes_update" on public.axes;
create policy "axes_update" on public.axes
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 清單上的作者名: 跟 select 同一個條件
create or replace function public.axis_authors(p_ids uuid[])
returns table (axis_id uuid, author_name text, author_line text, author_avatar text)
language sql stable security definer set search_path = public as $$
  select a.id, coalesce(p.display_name, ''), p.line_name, p.avatar_url
    from public.axes a
    left join public.profiles p on p.id = a.user_id
   where a.id = any(p_ids)
     and (a.user_id = auth.uid() or public.axis_shared_with_me(a.id));
$$;

-- gym_id 搬完了, 拿掉 (policy 已經不參照它)
alter table public.axes drop constraint if exists axes_gym_needs_gym;
drop index if exists public.axes_gym_idx;
alter table public.axes drop column if exists gym_id;

-- ── axis_shares 的 policy ──
alter table public.axis_shares enable row level security;

-- 看得到哪幾列: 自己的軸全部; 別人的軸只看得到「我是透過哪一館看到它」的那幾列 (哪一館沒分享給我, 就不知道它也分享到那裡)
drop policy if exists "axis_shares_select" on public.axis_shares;
create policy "axis_shares_select" on public.axis_shares
  for select using (
    public.axis_is_mine(axis_id)
    or (public.axis_shared_with_me(axis_id)
        and case when advisors then public.is_gym_member(gym_id) else public.is_gym_editor(gym_id) end)
  );
-- 分享到某一館: 軸是我的, 而且我是那一館的人 (正式成員或顧問; 待確認不算) —— 不然可以往別館的清單塞東西
drop policy if exists "axis_shares_insert" on public.axis_shares;
create policy "axis_shares_insert" on public.axis_shares
  for insert with check (public.axis_is_mine(axis_id) and public.is_gym_member(gym_id));
drop policy if exists "axis_shares_update" on public.axis_shares;
create policy "axis_shares_update" on public.axis_shares
  for update using (public.axis_is_mine(axis_id))
  with check (public.axis_is_mine(axis_id) and public.is_gym_member(gym_id));
-- 取消分享: 軸是我的就可以 (離開那一館之後也收得回來)
drop policy if exists "axis_shares_delete" on public.axis_shares;
create policy "axis_shares_delete" on public.axis_shares
  for delete using (public.axis_is_mine(axis_id));

grant select, insert, update, delete on public.axis_shares to authenticated, service_role;
revoke all on public.axis_shares from anon;

-- ── 刪除封存 (有 gym_id 的表一律要; 不要加進 0082 的清單) ──
do $$
declare
  t text;
begin
  foreach t in array array['axis_shares'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_archive_deleted', t);
    execute format(
      'create trigger %I after delete on public.%I referencing old table as old_rows '
      'for each statement execute function public.archive_deleted_rows()',
      t || '_archive_deleted', t
    );
  end loop;
end;
$$;
