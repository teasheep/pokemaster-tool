-- 0097 刪掉的軸 30 天後真的刪掉: 拿掉 axes / axis_shares 的永久封存 (2026-12-23 使用者選「30 天後真的刪掉」)
--
--   * 0091 / 0092 照道館資料表的慣例掛了 0082 的封存 (deleted_rows, 沒有期限)。軸是**個人的東西**, 不是道館資料:
--     誤刪由 0096 的「最近刪除」接住 (30 天內本人自己還原), 期滿與刪帳號都要真的不見 —— 留著永久封存就兩件都不成立。
--   * **只拿掉這兩張表的 trigger**; 道館資料表的封存 (0082 / 0083 …) 全部照舊。
--   * deleted_rows 裡已經有的軸與分享一筆都不刪、不改 (使用者知道而且選的)。
--   * 已知的副作用: 整個道館被刪再從封存救回來時, 「哪些軸分享給這一館」不會跟著回來, 要各自重新分享。
--   * ⚠ 一定要在 0096 之後 (不然中間刪掉的軸兩邊都沒有)。

drop trigger if exists axes_archive_deleted on public.axes;
drop trigger if exists axis_shares_archive_deleted on public.axis_shares;
