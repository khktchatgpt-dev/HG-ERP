-- 0310_phieu_giao_to_nguoi.sql — PHIẾU GIAO TỔ ghi NGƯỜI GIAO / NGƯỜI NHẬN thật.
--
-- Bản vẽ https://claude.ai/artifact/C3CFrTWYecbksn1AP3WNSV, chủ dự án duyệt Q1–Q7
-- 02/12/2026 (B1). Q4: người giao / người nhận GÕ TỰ DO, mặc định tổ trưởng của tổ —
-- tổ trưởng thường không có tài khoản, nên không phải FK users. `created_by` /
-- `received_by` (0289) vẫn là TÀI KHOẢN bấm; hai cột mới là tên NGƯỜI ĐỨNG RA giao /
-- nhận hàng thật, in lên phiếu A4 cạnh chữ ký.
--
-- Chỉ thêm cột null được trên bảng đã có — phiếu cũ để trống. RLS của bảng giữ
-- nguyên (0289: ENABLE, không policy — anon chặn, secret key bypass). Idempotent:
-- `add column if not exists`, ràng buộc drop-rồi-tạo. Sau khi áp: "sync types".

alter table public.production_transfer_docs
  add column if not exists giver_name text,
  add column if not exists receiver_name text;

alter table public.production_transfer_docs
  drop constraint if exists production_transfer_docs_giver_name_len;
alter table public.production_transfer_docs
  add constraint production_transfer_docs_giver_name_len
  check (giver_name is null or char_length(giver_name) <= 100);

alter table public.production_transfer_docs
  drop constraint if exists production_transfer_docs_receiver_name_len;
alter table public.production_transfer_docs
  add constraint production_transfer_docs_receiver_name_len
  check (receiver_name is null or char_length(receiver_name) <= 100);

comment on column public.production_transfer_docs.giver_name is
  'Người giao hàng thật (gõ tự do, mặc định tổ trưởng tổ giao) — in lên phiếu. 0310.';
comment on column public.production_transfer_docs.receiver_name is
  'Người nhận hàng thật (gõ tự do, mặc định tổ trưởng tổ nhận) — in lên phiếu. 0310.';
