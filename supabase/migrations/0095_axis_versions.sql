-- 0095 排軸的歷史紀錄 (2026-12-22 使用者:「不然很容易不小心動到 最好加個歷史紀錄功能」)
--
--   * 一列 = 那份軸在某個時間點的整份內容 (doc + 那時候的分數)。「現在」不在這裡, 它就是 axes 那一列。
--   * 什麼時候留:
--       1. 開始編輯的那一刻 (snapshot_axis, 前端解鎖時叫) —— 跟最近一版一樣就不留
--       2. 編輯中每隔 10 分鐘 (axes 的 trigger, 留的是改之前那一份) —— 自動存檔 0.7 秒一次, 每次都留沒有意義
--     trigger 也接得到腳本 / 別的分頁直接改的 (不靠前端記得叫)。
--   * 一份軸最多 50 版, 舊的自動刪。一版約 4 KB。
--   * 只有作者看得到 (分享出去的人看不到以前的版本); 沒有任何寫入的 policy, 只有這裡的函式寫得進去。
--   * 留版本失敗不可以擋住存檔 (trigger 裡吞掉例外)。
--   * 還原 = 前端先 snapshot_axis 再把舊的 doc 照一般編輯存回去, 沒有第二條寫入 axes 的路。

create table if not exists public.axis_versions (
  id uuid primary key default gen_random_uuid(),
  axis_id uuid not null references public.axes(id) on delete cascade,
  doc jsonb not null,
  score bigint,
  engine text,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists axis_versions_axis_idx on public.axis_versions (axis_id, created_at desc, id);

alter table public.axis_versions enable row level security;
drop policy if exists "axis_versions_select" on public.axis_versions;
create policy "axis_versions_select" on public.axis_versions
  for select using (public.axis_is_mine(axis_id));
revoke all on public.axis_versions from anon, authenticated;
grant select on public.axis_versions to authenticated;
grant select, insert, update, delete on public.axis_versions to service_role;

create or replace function public.axis_version_push(p_axis uuid, p_doc jsonb, p_score bigint, p_engine text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_doc is not distinct from (select v.doc from public.axis_versions v where v.axis_id = p_axis order by v.created_at desc, v.id limit 1) then
    return;
  end if;
  insert into public.axis_versions (axis_id, doc, score, engine) values (p_axis, p_doc, p_score, p_engine);
  delete from public.axis_versions where id in (
    select v.id from public.axis_versions v where v.axis_id = p_axis order by v.created_at desc, v.id offset 50
  );
end;
$$;
revoke all on function public.axis_version_push(uuid, jsonb, bigint, text) from public, anon, authenticated;

create or replace function public.axis_versions_on_edit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    if not exists (select 1 from public.axis_versions v where v.axis_id = old.id and v.created_at > clock_timestamp() - interval '10 minutes') then
      perform public.axis_version_push(old.id, old.doc, old.score, old.engine);
    end if;
  exception when others then
    raise warning 'axis_versions: %', sqlerrm;
  end;
  return null;
end;
$$;
revoke all on function public.axis_versions_on_edit() from public, anon, authenticated;

drop trigger if exists axes_keep_version on public.axes;
create trigger axes_keep_version
  after update on public.axes
  for each row when (old.doc is distinct from new.doc)
  execute function public.axis_versions_on_edit();

-- 現在這一份留一版 (開始編輯 / 還原之前)。只有作者; 不是自己的 = 什麼都不做
create or replace function public.snapshot_axis(p_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare a public.axes;
begin
  select * into a from public.axes where id = p_id and user_id = auth.uid();
  if not found then return false; end if;
  perform public.axis_version_push(a.id, a.doc, a.score, a.engine);
  return true;
end;
$$;
revoke all on function public.snapshot_axis(uuid) from public, anon;
grant execute on function public.snapshot_axis(uuid) to authenticated, service_role;
