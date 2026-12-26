-- 0332: GHI CHÚ + "KHÔNG PHẢI ĐẶT" THEO (LỆNH × VẬT TƯ) — 25/12/2026, bản vẽ 7
-- (https://claude.ai/artifact/SG827M6sMpvVXvLqBXEBpB), bước B4; chủ dự án duyệt "Tạo bảng đi".
--
-- Trang "Một vật tư trong lệnh" (/mua-hang/lenh-vat-tu/[lsx]/vat-tu/[vt]) cần hai thứ mà
-- bảng kê mua (0329) không chứa được, vì bảng kê là của SẢN PHẨM, dùng chung mọi lệnh:
--
--   * kind = 'note': ghi chú của Cung ứng cho vật tư này TRONG LỆNH NÀY — lời hẹn lại của
--     nhà cung cấp, lý do chưa đặt. Nhiều dòng, chỉ chèn và xoá (không sửa).
--   * kind = 'skip': đánh dấu KHÔNG PHẢI ĐẶT kèm lý do (dùng tồn kho, khách cấp…). Tối đa
--     MỘT dòng cho mỗi (lệnh × vật tư) — index duy nhất một phần. Vật tư mang dấu này rời
--     khỏi "Còn phải đặt" của lệnh. Bỏ đánh dấu = xoá dòng; mã ghi lại một dòng 'note'
--     nói ai bỏ và lý do cũ, nên vết không mất.
--
-- vt_key là CHỮ, không khoá ngoại: vật tư mức lệnh không phải một dòng của bảng nào. Nó
-- gom nhiều dòng bảng kê mua (hoặc dòng dựng từ định mức hồ sơ, không có trong DB) cùng
-- một mã kho. Hai dạng khoá, do `khoaGhiVtl` (src/lib/vat-tu-theo-lenh.ts) dựng:
--     'ma:<warehouse_materials.id>[:<quy cách đã chuẩn hoá>]'   vật tư đã gắn mã kho
--     'dong:<id dòng bảng kê>'                                   vật tư chưa gắn mã
-- material_name giữ tên vật tư lúc ghi — đọc lại được khi dòng gốc đã bị xoá, và để
-- không gán nhầm ghi chú khi dòng dựng từ hồ sơ đổi thứ tự.
--
-- RLS: enable row level security, KHÔNG policy — anon bị chặn, khoá bí mật (server)
--   bypass, cùng tư thế mọi bảng supply_*. Idempotent.
-- Mã ĐỌC bảng này nuốt lỗi khi bảng chưa có (màn vẫn lên, chỉ thiếu ghi chú) — áp trước
--   hay sau khi mã lên main đều an toàn. Không phụ thuộc 0331.

create table if not exists public.supply_lsx_material_notes (
  id                   uuid primary key default gen_random_uuid(),
  production_order_id  uuid not null
                         references public.production_orders(id) on delete cascade,
  vt_key               text not null
                         check (char_length(vt_key) between 6 and 160),
  kind                 text not null default 'note'
                         check (kind in ('note', 'skip')),
  body                 text not null
                         check (char_length(btrim(body)) between 1 and 1000),
  material_name        text not null default '',
  created_by           uuid references public.users(id) on delete set null,
  created_at           timestamptz not null default now()
);

create index if not exists supply_lsx_material_notes_lsx_idx
  on public.supply_lsx_material_notes (production_order_id, created_at desc);

-- Mỗi vật tư của một lệnh chỉ mang MỘT dấu "không phải đặt": hai người bấm cùng lúc thì
-- người sau nhận lỗi trùng, không ra hai dấu.
create unique index if not exists supply_lsx_material_notes_skip_uq
  on public.supply_lsx_material_notes (production_order_id, vt_key)
  where kind = 'skip';

alter table public.supply_lsx_material_notes enable row level security;
