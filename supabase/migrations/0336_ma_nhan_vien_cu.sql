-- 0336: MÃ NHÂN VIÊN CŨ — 31/12/2026, chủ dự án duyệt.
--
-- Từ 24/12/2026 hai máy chấm công mới đánh ID 1, 2, 3… không sửa được, còn mã nhân viên
-- chuyển sang dạng HG-YYNNN. Trước đó mã NV chính là số trên máy, nên một số có thể là hai
-- người (mã cũ 10 và ID 10 trên máy mới không phải một người).
--
-- hr_employees.old_code giữ mã trước khi đổi sang HG để tra giấy tờ, bảng lương cũ và để
-- nạp Excel còn ghi mã cũ. Migration này CHỈ THÊM CỘT, không đổi mã của ai.
-- Không unique: mã cũ là vết, hai người từng dùng chung một số vẫn phải ghi lại được.
--
-- RLS: bảng đã bật RLS không policy từ trước (anon bị chặn, secret key đi qua); không đổi.
alter table public.hr_employees add column if not exists old_code text;

comment on column public.hr_employees.old_code is
  'Mã nhân viên trước khi đổi sang HG-YYNNN; null = chưa đổi mã. Chỉ để tra cứu.';
