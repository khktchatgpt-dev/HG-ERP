-- 0309: ĐIỀN / SỬA ĐƠN GIÁ DÒNG NHẬP KHO + NHẬT KÝ (giá trị tồn B2, bản vẽ
-- https://claude.ai/artifact/SWXCvdReASeQNAu7sNmpeb mục 3, Q3 duyệt 02/12/2026).
--
-- 1. `warehouse_price_log` — MỘT dòng cho mỗi lần đổi `unit_cost` của một dòng sổ
--    nhập: giá cũ (null = điền giá còn thiếu), giá mới, lý do, ghi chú, ai, lúc nào.
--    Chỉ chèn, không sửa / xoá.
-- 2. `warehouse_set_unit_cost` — đổi giá + ghi nhật ký trong MỘT giao dịch, có điều
--    kiện "giá hiện tại vẫn là giá người sửa đã thấy" (`is not distinct from`):
--    hai người sửa cùng lúc thì người sau nhận false → 409, không ghi đè im lặng.
--    Chỉ nhận dòng NHẬP không theo đơn mua (giá đơn mua do Cung ứng sửa trên đơn).
--    Quyền (trưởng kho / Kế toán trưởng) và khoá kỳ kiểm ở service.
--
-- Sửa giá KHÔNG đổi số lượng, không lập phiếu: Báo cáo tháng / Tồn kho tính lại
-- bình quân từ sổ ngay lần đọc sau.
--
-- RLS: bảng mới ENABLE RLS không policy (anon bị chặn, khoá bí mật của server đi
-- qua). Hàm `security invoker` (mặc định), chỉ server gọi bằng khoá bí mật.

create table if not exists public.warehouse_price_log (
  id uuid primary key default gen_random_uuid(),
  movement_id uuid not null references public.warehouse_movements(id) on delete cascade,
  material_id uuid not null references public.warehouse_materials(id) on delete cascade,
  old_cost numeric,
  new_cost numeric not null check (new_cost > 0),
  reason text not null check (reason in ('bo_sung', 'nham', 'hoa_don', 'khac')),
  note text,
  changed_by uuid references public.users(id) on delete set null,
  changed_at timestamptz not null default now()
);

create index if not exists warehouse_price_log_material_idx
  on public.warehouse_price_log (material_id, changed_at desc);

alter table public.warehouse_price_log enable row level security;

create or replace function public.warehouse_set_unit_cost(
  p_movement uuid,
  p_old numeric,
  p_new numeric,
  p_reason text,
  p_note text,
  p_user uuid
) returns boolean
language plpgsql
as $$
declare
  v_material uuid;
begin
  update public.warehouse_movements
     set unit_cost = p_new
   where id = p_movement
     and direction = 'in'
     and po_line_id is null
     and unit_cost is not distinct from p_old
  returning material_id into v_material;

  if v_material is null then
    return false;
  end if;

  insert into public.warehouse_price_log
    (movement_id, material_id, old_cost, new_cost, reason, note, changed_by)
  values
    (p_movement, v_material, p_old, p_new, p_reason, nullif(btrim(p_note), ''), p_user);
  return true;
end;
$$;

-- Không để search_path đổi được (advisor), và chỉ khoá bí mật của server gọi.
alter function public.warehouse_set_unit_cost(uuid, numeric, numeric, text, text, uuid)
  set search_path = public;
revoke execute on function public.warehouse_set_unit_cost(uuid, numeric, numeric, text, text, uuid)
  from public, anon, authenticated;
