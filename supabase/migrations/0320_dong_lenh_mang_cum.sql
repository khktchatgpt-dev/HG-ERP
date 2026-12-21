-- 0320_dong_lenh_mang_cum.sql — DÒNG LỆNH + DÒNG ĐƠN MANG CỤM (C2, bản vẽ "Đặt một
-- phần của SP", vòng 2 duyệt K1–K5 16/12/2026).
--
--   Đơn hàng bù đặt MỘT PHẦN của SP: dòng đơn = SP gốc + cụm định mức. Dòng lệnh của
--   mảnh khách (product_id null, mã HG gốc, mã khách `1705778.P1`) và dòng đơn bán
--   của nó trỏ tới cụm mang mã phần P1 (0319). Null = dòng SP nguyên chiếc, HOẶC mảnh
--   khách mà Kỹ thuật chưa chia cụm (K2: không chặn lệnh, dòng "chờ chia cụm").
--
--   Cột này CHỈ do hàm nối cụm (`cum-noi.ts`) ghi — tính lại từ mã phần mỗi lần tạo
--   lệnh từ file hoặc Kỹ thuật đổi cụm. Màn soạn dòng lệnh không gửi / không ghi nó.
--   Xoá cụm → `on delete set null`, dòng về "chờ chia cụm", không mất dòng nào.
--
-- Chỉ THÊM cột + index: mã đang chạy trên main không đọc tới.
-- RLS: hai bảng đã ENABLE từ trước, không đổi (anon chặn, server secret key bypass).
-- Idempotent: add column if not exists / create index if not exists.
-- Apply xong: "sync types" (database.types.ts đã vá tay kèm migration).

alter table public.production_order_lines
  add column if not exists cluster_id uuid
    references public.technical_product_clusters (id) on delete set null;

alter table public.sales_order_lines
  add column if not exists cluster_id uuid
    references public.technical_product_clusters (id) on delete set null;

comment on column public.production_order_lines.cluster_id is
  'Cụm định mức của mảnh khách (0320) — null: SP nguyên chiếc hoặc chờ Kỹ thuật chia cụm.';
comment on column public.sales_order_lines.cluster_id is
  'Cụm định mức khi đơn đặt một phần của SP (0320) — null: cả chiếc hoặc chờ chia cụm.';

create index if not exists production_order_lines_cluster_idx
  on public.production_order_lines (cluster_id) where cluster_id is not null;
create index if not exists sales_order_lines_cluster_idx
  on public.sales_order_lines (cluster_id) where cluster_id is not null;
