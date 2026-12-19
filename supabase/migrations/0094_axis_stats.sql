-- 0094 排軸清單的傷害明細 (2026-12-19 使用者:「在軸的UI上 分出哪些是物理傷害 哪些是特殊傷害 然後分別對三隻造成了多少傷害」
--   「還有我方的三隻分別出了多少傷害跟比例」「把軸展開 然後跟點進去 有一點分別」「讓物理特殊也變成可以篩選的狀態」)
--
--   * axes.stats = 存檔時算好的傷害明細 (lib/axis/damage-split.ts 的 AxisStats: 物理 / 特殊 × 全部 / 每一隻對手 / 每一對),
--     跟 score / engine 一樣是「存檔時的那一份」: 清單直接畫、照物理 / 特殊篩選與排序, 不用每一列叫一次引擎。
--     引擎改版 (engine 指紋不同) 時排軸頁打開會重算再寫回 (只有自己的軸, RLS 本來就只讓本人改)。
--   * 只動 stats / score / engine 不算「改過這份軸」: updated_at 不跟著變。
--     不然補明細 (打開自己的軸 / 補資料的腳本) 會把清單的「最新」排序整個洗掉 —— 那份排序是給人看「我最近改了哪一份」。
--   * 新欄位 nullable、沒有預設值: 還沒算過的軸 = null, 清單上照舊畫得出來 (展開時才現算)。
--   ⚠ 部署順序: 先套這支再上前端 —— 前端的 select 有 stats, 沒套之前那一句 400, 清單整個是空的。

alter table public.axes add column if not exists stats jsonb
  check (stats is null or (jsonb_typeof(stats) = 'object' and octet_length(stats::text) <= 4000));

create or replace function public.axes_touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (to_jsonb(new) - array['stats', 'score', 'engine', 'updated_at']) is distinct from (to_jsonb(old) - array['stats', 'score', 'engine', 'updated_at']) then
    new.updated_at := now();
  else
    new.updated_at := old.updated_at;
  end if;
  return new;
end;
$$;

drop trigger if exists axes_set_updated_at on public.axes;
create trigger axes_set_updated_at
  before update on public.axes
  for each row execute function public.axes_touch_updated_at();
