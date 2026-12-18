-- 0322_phuong_an_lam_ngoai.sql — GIA CÔNG NGOÀI B1: phương án làm ngoài trên lệnh.
--
-- Tài liệu https://claude.ai/artifact/3Yfe4hmmGvYHuGZm9RDTsJ (Q2–Q12 duyệt 17/12/2026),
-- bản vẽ B1 https://claude.ai/artifact/XjhnTj3ksfKYmBZrchjSDa (B1-1…B1-7 duyệt 17/12).
--
--   1. `supply_suppliers.is_outsource` — nhãn "Gia công" trên danh mục NCC dùng chung
--      (Q3): điểm gia công là một NCC, Thống kê / Kế hoạch thêm được tại chỗ. Đánh dấu
--      sẵn NCC đã có đơn mẫu 'outsourcing' và NCC tên bắt đầu "Gia công".
--   2. `production_outsource_plans` — một dòng = MỘT phần của lệnh làm ngoài:
--      mã SP (product_code, gộp mọi đợt — B1-3) × phạm vi (cả SP khi cluster_name
--      null, hoặc một cụm theo TÊN trên lệnh) × khoảng công đoạn [stage_from..stage_to]
--      × điểm (supplier_id) × SL (null = theo thực tế giao — B1-4).
--      Nhiều điểm cho cùng một cụm = nhiều dòng (B1-5). Đơn gia công tuỳ (po_id, B1-7).
--      `auto_created` = dòng do lượt ghi giao tự tạo (Q2, dùng từ B2).
--      Không xoá khi đã có phiếu giao (B2 chặn ở service); đóng = status 'closed' + lý do.
--
-- Mã cũ trên main không đọc cột / bảng nào ở đây → áp trước khi mã lên main an toàn.
-- RLS: bảng mới ENABLE, không policy — anon chặn, secret key của server bypass.
-- Idempotent: if not exists / add column if not exists / update chỉ bật cờ.
-- Apply xong: "sync types" (database.types.ts đã vá tay kèm migration).

alter table public.supply_suppliers
  add column if not exists is_outsource boolean not null default false;

update public.supply_suppliers s
   set is_outsource = true
 where s.is_outsource = false
   and (
     s.name ilike 'gia công%'
     or exists (
       select 1 from public.supply_purchase_orders po
        where po.supplier_id = s.id and po.template = 'outsourcing'
     )
   );

create table if not exists public.production_outsource_plans (
  id                  uuid primary key default gen_random_uuid(),
  production_order_id uuid not null
    references public.production_orders (id) on delete cascade,
  product_code        text not null,
  -- null = cả SP; có giá trị = một cụm, khớp production_components.name (kind assembly).
  cluster_name        text,
  stage_from          text not null,
  stage_to            text not null,
  supplier_id         uuid not null
    references public.supply_suppliers (id) on delete restrict,
  qty                 numeric(14, 2) check (qty is null or qty > 0),
  due_date            date,
  po_id               uuid references public.supply_purchase_orders (id) on delete set null,
  note                text,
  auto_created        boolean not null default false,
  status              text not null default 'open' check (status in ('open', 'closed')),
  closed_reason       text,
  created_by          uuid references public.users (id) on delete set null,
  updated_by          uuid references public.users (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint production_outsource_plans_close_reason
    check (status = 'open' or length(trim(coalesce(closed_reason, ''))) >= 3)
);

-- Một phương án MỞ cho mỗi (lệnh × mã × phạm vi × khoảng × điểm).
create unique index if not exists production_outsource_plans_open_uq
  on public.production_outsource_plans
     (production_order_id, product_code, coalesce(cluster_name, ''), stage_from, stage_to, supplier_id)
  where status = 'open';

create index if not exists production_outsource_plans_lsx_idx
  on public.production_outsource_plans (production_order_id);
create index if not exists production_outsource_plans_supplier_idx
  on public.production_outsource_plans (supplier_id);
create index if not exists production_outsource_plans_po_idx
  on public.production_outsource_plans (po_id) where po_id is not null;

drop trigger if exists production_outsource_plans_updated_at on public.production_outsource_plans;
create trigger production_outsource_plans_updated_at
  before update on public.production_outsource_plans
  for each row execute function public.set_updated_at();

alter table public.production_outsource_plans enable row level security;
