-- 0096 排軸的「最近刪除」: 刪掉的軸留 30 天, 本人可以還原 (2026-12-23 使用者:「整理」那一項 —— 清單可以多選一起刪, 刪掉的 30 天內救得回來)
--
--   * **不是在 axes 加「已刪除」欄位**: 那樣每一條讀 axes 的路 (RLS / 免登入的連結 / 道館清單 / 作者名) 都要記得擋, 漏一條 = 刪掉的軸別人還看得到。
--     刪除照舊是真的刪掉那一列, 這裡的 trigger 在刪之前把整份 (軸 + 分享到哪幾館 + 歷史版本) 搬進 axis_trash。
--     → 舊的前端 (v1.25.0) 刪的也進得來, 不用一起改。
--   * 還原 = 同一個 id 放回去 (分享連結照樣通、最後修改時間不變); 分享只放回「現在還是那一館的人」的館。
--   * 30 天到了是真的刪掉: 沒有排程 (這個專案沒裝 pg_cron), 任何人刪軸 / 打開排軸首頁時順手清掉**所有人**過期的; 還沒清到的也讀不到、還原不了。
--   * 刪帳號 = 一起消失 (外鍵 cascade; 那時候 axes 被連帶刪, trigger 看到帳號不在了就不留)。
--   * 沒有任何 RLS policy: 讀寫只走這裡的函式。
--   * 留不成就不給刪 (trigger 不吞例外) —— 畫面說救得回來, 就不可以靜靜救不回來。

create table if not exists public.axis_trash (
  axis_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  data jsonb not null,                       -- axes 那一列
  shares jsonb not null default '[]'::jsonb, -- axis_shares 那幾列
  versions jsonb not null default '[]'::jsonb, -- axis_versions 那幾列
  deleted_at timestamptz not null default now()
);
create index if not exists axis_trash_user_idx on public.axis_trash (user_id, deleted_at desc);
create index if not exists axis_trash_age_idx on public.axis_trash (deleted_at);
alter table public.axis_trash enable row level security;
revoke all on public.axis_trash from anon, authenticated;
grant select, insert, update, delete on public.axis_trash to service_role;

create or replace function public.axis_trash_purge()
returns void language sql security definer set search_path = public as $$
  delete from public.axis_trash where deleted_at <= now() - interval '30 days';
$$;
revoke all on function public.axis_trash_purge() from public, anon, authenticated;

create or replace function public.axes_to_trash()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from auth.users u where u.id = old.user_id) then
    insert into public.axis_trash (axis_id, user_id, data, shares, versions)
    values (
      old.id, old.user_id, to_jsonb(old),
      coalesce((select jsonb_agg(to_jsonb(s)) from public.axis_shares s where s.axis_id = old.id), '[]'::jsonb),
      coalesce((select jsonb_agg(to_jsonb(v)) from public.axis_versions v where v.axis_id = old.id), '[]'::jsonb)
    )
    on conflict (axis_id) do update set data = excluded.data, shares = excluded.shares, versions = excluded.versions, deleted_at = now();
    perform public.axis_trash_purge();
  end if;
  return old;
end;
$$;
revoke all on function public.axes_to_trash() from public, anon, authenticated;

-- before: 分享與歷史版本是跟著軸 cascade 刪的, after 就讀不到了
drop trigger if exists axes_keep_trash on public.axes;
create trigger axes_keep_trash
  before delete on public.axes
  for each row execute function public.axes_to_trash();

-- 我的最近刪除 (新的在前)
create or replace function public.my_axis_trash()
returns table (id uuid, title text, dc_id text, stage int, doc jsonb, score bigint, stats jsonb, deleted_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  perform public.axis_trash_purge();
  return query
    select t.axis_id, t.data ->> 'title', t.data ->> 'dc_id', (t.data ->> 'stage')::int, t.data -> 'doc', (t.data ->> 'score')::bigint, t.data -> 'stats', t.deleted_at
      from public.axis_trash t
     where t.user_id = auth.uid()
     order by t.deleted_at desc, t.axis_id
     limit 200;
end;
$$;
revoke all on function public.my_axis_trash() from public, anon;
grant execute on function public.my_axis_trash() to authenticated;

-- 還原自己的; 不是自己的 / 過期 / 沒有 = false
create or replace function public.restore_axis(p_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  t public.axis_trash;
  cols text;
begin
  select * into t from public.axis_trash x where x.axis_id = p_id and x.user_id = auth.uid() and x.deleted_at > now() - interval '30 days' for update;
  if not found then return false; end if;
  -- 只放回當時就有的欄位: 之後 axes 多加的欄位吃自己的預設值 (整列照塞會變成 null)
  select string_agg(quote_ident(a.attname), ', ') into cols
    from pg_attribute a
   where a.attrelid = 'public.axes'::regclass and a.attnum > 0 and not a.attisdropped and t.data ? a.attname;
  execute format('insert into public.axes (%1$s) select %1$s from jsonb_populate_record(null::public.axes, $1)', cols) using t.data;
  insert into public.axis_shares (axis_id, gym_id, advisors)
    select p_id, (s ->> 'gym_id')::uuid, coalesce((s ->> 'advisors')::boolean, true)
      from jsonb_array_elements(t.shares) s
     where public.is_gym_member((s ->> 'gym_id')::uuid)
    on conflict do nothing;
  insert into public.axis_versions (id, axis_id, doc, score, engine, created_at)
    select v.id, p_id, v.doc, v.score, v.engine, v.created_at from jsonb_populate_recordset(null::public.axis_versions, t.versions) v
    on conflict do nothing;
  delete from public.axis_trash x where x.axis_id = p_id;
  return true;
end;
$$;
revoke all on function public.restore_axis(uuid) from public, anon;
grant execute on function public.restore_axis(uuid) to authenticated;
