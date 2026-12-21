-- 0319_cum_ma_phan_khach.sql — MÃ PHẦN CỦA KHÁCH TRÊN CỤM (C1, bản vẽ "Đặt một phần
-- của SP", vòng 2 duyệt K1–K5 16/12/2026).
--
--   Đơn hàng bù (LAURA 03/26-27) đặt MỘT PHẦN của SP: khách gọi phần bằng hậu tố
--   sau mã SKU của họ (`1705778.P1` = Khung ngồi, `.FIX` = túi phụ kiện). Phần =
--   CỤM trong định mức, Kỹ thuật chia lại cụm theo mảnh khách. Cột mới ghi hậu tố
--   đó (`P1`, `FIX`) trên cụm để tờ bù lần sau tự nhận ra cụm (K1).
--
--   Một SP không có hai cụm cùng mã phần (so không phân biệt hoa thường).
--
-- Chỉ THÊM cột + index: mã đang chạy trên main không đọc tới.
-- RLS: bảng đã ENABLE từ trước, không đổi (anon chặn, server secret key bypass).
-- Idempotent: add column if not exists / create index if not exists.
-- Apply xong: "sync types" (database.types.ts đã vá tay kèm migration).

alter table public.technical_product_clusters
  add column if not exists customer_part_code text
    check (customer_part_code is null or length(customer_part_code) between 1 and 40);

comment on column public.technical_product_clusters.customer_part_code is
  'Hậu tố mã phần của khách (P1, FIX…) — phần khách đặt riêng = cụm này (0319).';

create unique index if not exists technical_product_clusters_part_code_uq
  on public.technical_product_clusters (product_id, lower(customer_part_code))
  where customer_part_code is not null;
