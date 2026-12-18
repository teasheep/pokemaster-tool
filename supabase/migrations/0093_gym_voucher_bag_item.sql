-- 0093: 背包加「道館對戰兌換券」
--
-- ⚠ 不要自己寫 begin/commit —— scripts/setup-supabase.mjs 已經幫每一份 migration
--    各包一層交易, 多包一層會提早 commit 掉外層, 失敗時就回滾不了。
--
-- 2026-12-18 使用者 (轉貼成員的建議「這道具要不要也放在…」):「這個道具加進教練休息室」。
--
-- 名稱照遊戲解包 (brybry lsd other_item_name_*, OtherItem 19280100001):
--   道館對戰兌換券  ジムバトル引換券  Gym Battle Voucher   訓練家道館的交換處用
--   (別跟「道館對戰挑戰券」19300000001 搞混 —— 那是打道館戰用的券, 站上的挑戰券是 member_tickets, 不在背包)
-- 稀有度 0 (OtherItem.rarity) = 藍綠盤, 跟每日券 / 蛋糕捲兌換券同一種。
-- 圖 = 解包的 i192_0010_00 (pokemon.brybry.ch 的 _256.png), 與現有道具圖同一套美術、同樣 256×256。
--
-- ⚠ 這張表的 check 是「值域的全集」不是選單 —— 加值一律 drop + add 重寫整份 (0064 檔頭那條)。
--   下面這一份就是目前的全集, 新的一個在最後一段。
--
-- ⚠ **加新道具是三件事同一個 commit** (AGENTS): 這支 migration / candy.tsx / 圖 (png + webp)。
--   tests/bag-items.test.ts 三件都釘住。
--
-- 部署順序: **先套這支 migration 再上前端** (放寬值域; 反過來的話新的那一格按 ＋ 只會 toast 更新失敗)。

alter table public.member_candies drop constraint if exists member_candies_candy_type_check;
alter table public.member_candies
  add constraint member_candies_candy_type_check check (
    candy_type in (
      -- 0015: 招式糖 (依角色) + 通用糖 + 棒棒糖
      'universal', 'strike', 'tech', 'support', 'sprint', 'field', 'superawakening',
      -- 0036: 潛能盤 / 6★EX / 技能裝備的素材 (⚠ 至今仍未出現在 UI 上 —— 沒有圖)
      'potential_cookie', 'potential_scroll', 'champion_spirit', 'legendary_spirit', 'skill_feather',
      -- 0064: 體系蛋糕捲 (解鎖 EX 體系) 與 5★ 成長潛力券
      'cake_strike', 'cake_tech', 'cake_support', 'cake_sprint', 'cake_field', 'power_up',
      -- 0074: 突破界限的兩種證明, 與三種兌換/保護類道具
      'proof_excellence', 'proof_perfection', 'ever_pin', 'cake_voucher', 'daily_ticket',
      -- 0093: 道館對戰兌換券
      'gym_voucher'
    )
  );
