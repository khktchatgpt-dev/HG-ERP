-- 0330: NHẬT KÝ SỬA BẢNG KÊ MUA (23/12/2026, bản vẽ 4 YCSJMgNZsrT3TeKCmXfFbg, Q6).
--
-- Từ bước này Cung ứng sửa bảng kê mua (0329) ngay trên màn "Vật tư theo lệnh":
-- gắn / bỏ mã vật tư, đánh dấu đã rà; các bước sau thêm sửa định mức, thêm và xoá
-- dòng. Bảng kê quyết định "còn phải đặt bao nhiêu" nên phải dò lại được ai đã đổi
-- gì: mỗi lượt Lưu ghi MỘT dòng cho mỗi dòng bảng kê bị đổi — ai · lúc nào · danh
-- sách thay đổi đã dựng thành chữ ở máy chủ (`changes` = mảng chuỗi). Chỉ chèn,
-- không sửa.
--
--   * need_id `on delete set null` + giữ `product_id`, `need_name`: xoá một dòng
--     bảng kê (bước 3) thì vết của nó vẫn còn và vẫn đọc được là dòng nào.
--   * product_id `on delete cascade`: xoá hẳn hồ sơ sản phẩm thì bảng kê của nó
--     cũng đi, vết đi theo.
--
-- RLS: enable row level security, KHÔNG policy — anon bị chặn, khoá bí mật (server)
--   bypass, cùng tư thế mọi bảng supply_*. Idempotent.
-- Mã ghi / đọc bảng này NUỐT LỖI khi bảng chưa có: sửa bảng kê vẫn thành, chỉ thiếu
--   vết — nên áp migration lúc nào cũng an toàn, trước hay sau khi mã lên main.

create table if not exists public.supply_product_need_log (
  id          uuid primary key default gen_random_uuid(),
  need_id     uuid references public.supply_product_needs(id) on delete set null,
  product_id  uuid not null
                references public.technical_products(id) on delete cascade,
  need_name   text not null,
  changes     jsonb not null default '[]'::jsonb,
  actor_id    uuid references public.users(id) on delete set null,
  created_at  timestamptz not null default now()
);

create index if not exists supply_product_need_log_need_idx
  on public.supply_product_need_log (need_id, created_at desc);

create index if not exists supply_product_need_log_product_idx
  on public.supply_product_need_log (product_id, created_at desc);

alter table public.supply_product_need_log enable row level security;
