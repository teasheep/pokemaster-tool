-- 0099: 裝備清單 —— 一列 = 遊戲裡的一件技能裝備 (部位 / 主題 / 白值 / 詞條)
--
-- 2026-12-24 使用者:「把裝備改成裝備套裝 然後在此基礎上 先平行做一個可以填三件裝備的介面放在資源裡面
-- 但不會計入比較、選人 因為那個統計起來就很複雜」→ 選「一筆一件」: 像遊戲的裝備清單, 同一件只填一次。
-- 跟裝備套裝 (0098) 互不影響; 道館那邊完全讀不到這張表 (沒有給道館看的函式, 只有本人讀寫)。
--
-- 值的範圍 = 遊戲 (poma-sim research/gear.md; src/data/skill-gear.json 的 stats): 白值都是 5 的倍數、最多 3 項,
-- 主題 / 詞條各最多 3 個。0 = 沒有這一項。每個部位各自的上下限由畫面照資料檔夾, 這裡只擋不可能的數字。
-- 個人帳號資料, 不進刪除封存 (0082 第 2 條), 也沒有 gym_id。
-- 部署順序: 先套這支再上前端。前端先上也不會壞 (表不存在 = 沒有「裝備」那個分頁)。

create table if not exists public.user_gear_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  slot text not null check (slot in ('Bracelet', 'Bandana', 'Pin')),
  tags int[] not null default '{}' check (cardinality(tags) <= 3),
  skills int[] not null default '{}' check (cardinality(skills) <= 3),
  hp int not null default 0 check (hp between 0 and 100 and hp % 5 = 0),
  atk int not null default 0 check (atk between 0 and 80 and atk % 5 = 0),
  def int not null default 0 check (def between 0 and 30 and def % 5 = 0),
  spa int not null default 0 check (spa between 0 and 80 and spa % 5 = 0),
  spd int not null default 0 check (spd between 0 and 30 and spd % 5 = 0),
  spe int not null default 0 check (spe between 0 and 30 and spe % 5 = 0),
  created_at timestamptz not null default now(),
  constraint user_gear_items_stats_max check (num_nonnulls(nullif(hp, 0), nullif(atk, 0), nullif(def, 0), nullif(spa, 0), nullif(spd, 0), nullif(spe, 0)) <= 3)
);
create index if not exists user_gear_items_user_idx on public.user_gear_items (user_id, created_at);

alter table public.user_gear_items enable row level security;
drop policy if exists "user_gear_items_own" on public.user_gear_items;
create policy "user_gear_items_own" on public.user_gear_items
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.user_gear_items from anon;
grant select, insert, update, delete on public.user_gear_items to authenticated, service_role;
