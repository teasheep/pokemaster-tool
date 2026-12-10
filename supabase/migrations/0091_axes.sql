-- 0091: 排軸工具的軸 (2026-12-10 使用者定案; 規格 C:\code\team\axis-tool\SPEC.md, AGENTS「排軸工具」)
--
-- 一份軸 = 一列: 關卡 (引擎的關卡代號 + 第幾關) + doc (隊伍 / 出招 / 使用者微調的效果區間, lib/axis/doc.ts 的 AxisDoc)。
--
-- 設計判斷:
--   * **軸跟著人走**: user_id 是建立的人, 只有他改得動 (使用者:「不要同時可以改的功能」) ——
--     別人想改就「複製一份」(insert 一列自己的, forked_from 記從哪裡來)。所以 update 一律 user_id = auth.uid()。
--   * **權限三選一** (visibility):
--       private = 只有自己;
--       gym     = gym_id 那一館的成員看得到 (is_gym_member: 正式成員 + 顧問, 待確認的看不到 —— 0071);
--       link    = 有連結就能看 (免登入、唯讀)。
--     ⚠ link **不是**開一條「anon 可以 select」的 policy —— 那樣任何人都能把所有 link 的軸整批列出來,
--       「有連結才能看」就變成「誰都能看」。免登入的讀取只走 get_link_axis(id) 這支 security definer, 一次一份, 要知道 id。
--       link 的軸如果也指定了 gym_id, 那一館的成員照樣在清單上看得到 (link 比 gym 寬)。
--   * 分享到道館 (gym_id) 要是那一館的成員才設得進去 (insert / update 的 with check), 不然可以往別館的清單塞東西。
--     人離開道館之後他的軸還留在那一館的清單上 (不清; 跟排刀表分頁一樣), 刪不刪由他自己。
--   * score / engine = 存檔時算的分數與引擎指紋, 清單直接顯示用; 引擎改版 (指紋不同) 時畫面要重算, 不能信這個數字。
--   * 刪除照樣進 0082 的封存 (有 gym_id 的表一律要; 不小心刪掉的軸救得回來)。

create table public.axes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default '' check (char_length(title) <= 60),
  dc_id text not null check (char_length(dc_id) between 1 and 80),
  stage int not null default 0 check (stage between 0 and 20),
  doc jsonb not null check (jsonb_typeof(doc) = 'object' and octet_length(doc::text) <= 100000),
  visibility text not null default 'private' check (visibility in ('private', 'gym', 'link')),
  gym_id uuid references public.gyms(id) on delete set null,
  note text not null default '' check (char_length(note) <= 2000),
  video_url text check (video_url is null or (video_url ~ '^https?://' and char_length(video_url) <= 300)),
  forked_from text check (forked_from is null or char_length(forked_from) <= 80),
  score bigint,
  engine text check (engine is null or char_length(engine) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint axes_gym_needs_gym check (visibility <> 'gym' or gym_id is not null)
);
create index axes_user_idx on public.axes (user_id, updated_at desc);
create index axes_gym_idx on public.axes (gym_id, updated_at desc) where gym_id is not null;

create trigger axes_set_updated_at
  before update on public.axes
  for each row execute function public.set_updated_at();

alter table public.axes enable row level security;

drop policy if exists "axes_select" on public.axes;
create policy "axes_select" on public.axes
  for select using (
    user_id = auth.uid()
    or (visibility in ('gym', 'link') and gym_id is not null and public.is_gym_member(gym_id))
  );
drop policy if exists "axes_insert" on public.axes;
create policy "axes_insert" on public.axes
  for insert with check (user_id = auth.uid() and (gym_id is null or public.is_gym_member(gym_id)));
drop policy if exists "axes_update" on public.axes;
create policy "axes_update" on public.axes
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid() and (gym_id is null or public.is_gym_member(gym_id)));
drop policy if exists "axes_delete" on public.axes;
create policy "axes_delete" on public.axes
  for delete using (user_id = auth.uid());

grant select, insert, update, delete on public.axes to authenticated, service_role;
-- anon 一律不能直接碰這張表 (Supabase 的 default privileges 會把七種權限都給 anon —— AGENTS「grant 不代表只有這些」)
revoke all on public.axes from anon;

-- ── 有連結就能看: 一次一份, 要知道 id ──
--   回傳不含 user_id (auth uid 不外流); 建立者的名字 / 頭貼照 profiles (「名字跟人走」; 畫面用 memberLabel 組「社群名(遊戲名)」)
create or replace function public.get_link_axis(p_id uuid)
returns jsonb
language sql stable security definer set search_path = public as $$
  select (to_jsonb(a) - 'user_id')
         || jsonb_build_object('author_name', coalesce(p.display_name, ''), 'author_line', p.line_name, 'author_avatar', p.avatar_url, 'mine', coalesce(a.user_id = auth.uid(), false))
    from public.axes a
    left join public.profiles p on p.id = a.user_id
   where a.id = p_id and a.visibility = 'link';
$$;
revoke all on function public.get_link_axis(uuid) from public, anon, authenticated;
grant execute on function public.get_link_axis(uuid) to anon, authenticated;

-- ── 清單上的作者名: 我看得到的軸 (自己的 + 分享到我道館的) 的建立者名字 ──
--   profiles 的 RLS 只讓人讀自己那一列, 清單上別人的名字走這支 (只回我本來就看得到的那幾份軸的作者)
create or replace function public.axis_authors(p_ids uuid[])
returns table (axis_id uuid, author_name text, author_line text, author_avatar text)
language sql stable security definer set search_path = public as $$
  select a.id, coalesce(p.display_name, ''), p.line_name, p.avatar_url
    from public.axes a
    left join public.profiles p on p.id = a.user_id
   where a.id = any(p_ids)
     and (a.user_id = auth.uid()
          or (a.visibility in ('gym', 'link') and a.gym_id is not null and public.is_gym_member(a.gym_id)));
$$;
revoke all on function public.axis_authors(uuid[]) from public, anon, authenticated;
grant execute on function public.axis_authors(uuid[]) to authenticated;

-- ── 刪除封存 (0082 的同一支函式; 不要加進 0082 的清單) ──
do $$
declare
  t text;
begin
  foreach t in array array['axes'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_archive_deleted', t);
    execute format(
      'create trigger %I after delete on public.%I referencing old table as old_rows '
      'for each statement execute function public.archive_deleted_rows()',
      t || '_archive_deleted', t
    );
  end loop;
end;
$$;
