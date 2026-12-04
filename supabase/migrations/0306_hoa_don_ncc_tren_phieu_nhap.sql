-- 0306_hoa_don_ncc_tren_phieu_nhap.sql
-- SỐ HOÁ ĐƠN NCC TRÊN PHIẾU NHẬP KHO (bản vẽ XrJg473jDFvKXHZfKAX6vA bản 2, chủ dự
-- án duyệt 26/11/2026, Q1–Q7 theo đề xuất). Kế toán làm sổ ở MISA; số hoá đơn là
-- khoá DUY NHẤT nối một phiếu nhập trên ERP với một hoá đơn mua vào trên MISA. Ô
-- "Số phiếu NCC" (`supplier_doc_no`) cũ là số TỜ GIAO HÀNG và đang bị ghi mã đơn
-- HG — không dùng làm khoá được, nên hoá đơn có ba cột riêng.
--
--   supplier_invoice_symbol — ký hiệu (vd 1C26TMT, NĐ 123 / TT 78); null với HĐ giấy cũ
--   supplier_invoice_no     — số hoá đơn (lưu đã đệm 0 tới 8 chữ số nếu toàn chữ số)
--   supplier_invoice_date   — ngày hoá đơn; bắt buộc khi có số (check bên dưới)
--   supplier_invoice_by/_at — ai ghi, lúc nào (vết trước → sau vẫn đi qua sự kiện
--                             `warehouse.doc.info_edited` vào Trao đổi của đơn mua)
--
-- Q2: MỘT hoá đơn gom NHIỀU phiếu (cùng NCC) — nên KHÔNG unique trên số hoá đơn.
-- Q3: mỗi phiếu MỘT hoá đơn — ba cột trên chính phiếu, không bảng nối.
-- Q5: cùng số ở NCC KHÁC thì chặn — kiểm ở service (NCC suy từ dòng đơn mua, không
--     nằm trên phiếu), index dưới đây để tra nhanh.
-- Q6: ghi được cả sau khi kỳ kho đã chốt — hoá đơn không đổi tồn, không đổi giá.
--
-- RLS: bảng `warehouse_docs` đã ENABLED không policy (0017) — chỉ thêm cột, tư thế
-- không đổi. Idempotent: add column if not exists, constraint drop-if-exists rồi tạo.

alter table public.warehouse_docs
  add column if not exists supplier_invoice_symbol text,
  add column if not exists supplier_invoice_no text,
  add column if not exists supplier_invoice_date date,
  add column if not exists supplier_invoice_by uuid references public.users(id) on delete set null,
  add column if not exists supplier_invoice_at timestamptz;

alter table public.warehouse_docs
  drop constraint if exists warehouse_docs_hoa_don_co_ngay;
alter table public.warehouse_docs
  add constraint warehouse_docs_hoa_don_co_ngay
  check (supplier_invoice_no is null or supplier_invoice_date is not null);

create index if not exists warehouse_docs_supplier_invoice_idx
  on public.warehouse_docs (supplier_invoice_no, supplier_invoice_symbol)
  where supplier_invoice_no is not null;
