-- 0307_bien_ban_loi_ncr.sql — BIÊN BẢN XỬ LÝ SẢN PHẨM LỖI (NCR), bậc 1.
--
-- Bản vẽ https://claude.ai/artifact/61sckCd7E3HewzPdATuCoH, chủ dự án duyệt Q1–Q7
-- 28/11/2026. Thống kê lập biên bản từ MỘT phiếu báo sản lượng (PBS) có dòng Lỗi /
-- Sửa lại, in theo mẫu ISO HG-QT-01/M01 (Drive "QT01-M01 Danh mục tai lieu sản
-- phẩm lỗi.doc"); mục 1–3 phần mềm điền, mục 4–10 ghi tay + ký trên giấy. Không
-- có bước duyệt trên phần mềm (bậc 2 mới có).
--
--   · Mã cấp qua next_doc_code('NCR') (0164) → NCR-YYYY-NNNN, reset theo năm.
--   · `lines` CHỤP số lúc lập (Q4): giấy đã ký phải khớp ERP; sổ sửa sau thì màn
--     báo "sổ đã đổi", muốn số mới thì huỷ rồi lập lại.
--   · Không xoá, chỉ HUỶ có lý do (Q3). Mỗi phiếu tối đa MỘT biên bản còn hiệu
--     lực (unique partial index); huỷ rồi lập lại được.
--   · doc_id `on delete set null`: phiếu bị xoá thì biên bản vẫn còn, nhờ số
--     chụp + doc_no chụp. (Service chặn xoá phiếu đang có biên bản còn hiệu lực.)
--
-- RLS: ENABLE, không policy — anon chặn, secret key của server bypass (chuẩn dự
-- án). Idempotent: if not exists, chạy lại an toàn. Sau khi áp: "sync types".

create table if not exists public.production_ncr (
  id                  uuid primary key default gen_random_uuid(),
  code                text not null,
  doc_id              uuid references public.production_entry_docs (id) on delete set null,
  doc_no              text not null,
  production_order_id uuid references public.production_orders (id) on delete set null,
  stage               text not null,
  team_department_id  uuid references public.departments (id) on delete set null,
  entry_date          date not null,
  -- Người phát hiện gõ tự do (tổ trưởng, QC… chưa chắc có tài khoản).
  detector            text,
  description         text,
  severity            text check (severity in ('critical', 'major', 'minor')),
  -- Số CHỤP lúc lập: [{entry_id, product_code, product_name, name, cluster,
  --   qty, defect, rework, reason}] — trang in đọc từ đây, không đọc sổ sống.
  lines               jsonb not null default '[]'::jsonb,
  created_by          uuid references public.users (id) on delete set null,
  created_at          timestamptz not null default now(),
  cancelled_at        timestamptz,
  cancelled_by        uuid references public.users (id) on delete set null,
  cancel_reason       text,
  constraint production_ncr_cancel_reason check (cancelled_at is null or length(trim(coalesce(cancel_reason, ''))) >= 3)
);

create unique index if not exists production_ncr_code_uq on public.production_ncr (code);
create unique index if not exists production_ncr_doc_active_uq
  on public.production_ncr (doc_id) where cancelled_at is null and doc_id is not null;
create index if not exists production_ncr_date_idx on public.production_ncr (entry_date desc);
create index if not exists production_ncr_lsx_idx on public.production_ncr (production_order_id);

comment on table public.production_ncr is
  'Biên bản xử lý sản phẩm lỗi (NCR, 0307) — lập từ một phiếu PBS có lỗi, in mẫu HG-QT-01/M01; số chụp ở lines, không xoá chỉ huỷ';

alter table public.production_ncr enable row level security;
