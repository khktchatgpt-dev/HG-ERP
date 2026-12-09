-- 0315 — SỔ KHO GIỮ 6 SỐ LẺ: `warehouse_movements.qty` numeric(14,2) → numeric(18,6).
--
-- VÌ SAO (09/12/2026). 0314 cho mã có ĐƠN VỊ KHÁC (long đền mua theo Kg, tổ xin theo
-- Con: 1 kg = 1.200 con). Gõ 100 con = 0,0833 kg, nhưng cột 2 số lẻ lưu 0,08 kg = 96
-- con; 4 con = 0,0033 kg → lưu 0,00 (mất hẳn). Chủ dự án chọn mở cột lên 6 số lẻ (lệch
-- tối đa 1 con / 1.000 lượt) thay vì ép số con tròn. Dữ liệu cũ KHÔNG đổi giá trị (2 lẻ
-- nằm gọn trong 6 lẻ); phần nguyên vẫn tới 12 chữ số như trước.
--
-- CÁCH LÀM. Postgres không cho đổi kiểu cột đang có view đọc, nên: gỡ 5 view phụ thuộc
-- (đo bằng pg_depend 09/12) → đổi cột → dựng lại NGUYÊN VĂN định nghĩa đang chạy trên DB
-- (`pg_get_viewdef` lấy 09/12, không chép từ file migration cũ — vài view đã sửa nhiều
-- lần). Thứ tự: v_supply_balance đọc warehouse_stock + supply_po_line_status nên gỡ
-- trước, dựng sau cùng. Chạy trong một giao dịch: hỏng giữa chừng là không gì đổi.
--
-- RLS: không đổi bảng nào. Năm view dựng lại vẫn `with (security_invoker = on)` như
-- trước — đọc theo quyền người gọi, anon bị chặn vì bảng gốc enable RLS không policy.
-- Idempotent: `drop view if exists` + đổi kiểu cột chạy lại vẫn ra cùng kết quả.

drop view if exists public.v_supply_balance;
drop view if exists public.warehouse_stock;
drop view if exists public.v_warehouse_stock_by_bin;
drop view if exists public.supply_po_line_status;
drop view if exists public.v_lsx_material_status;

alter table public.warehouse_movements alter column qty type numeric(18, 6);

create view public.warehouse_stock with (security_invoker = on) as
 SELECT m.id AS material_id,
    m.code,
    m.name,
    m.unit,
    m.group_name,
    m.min_stock,
    m.shelf_location,
    m.is_active,
    COALESCE(sum(
        CASE mv.direction
            WHEN 'in'::text THEN mv.qty
            WHEN 'out'::text THEN - mv.qty
            ELSE 0::numeric
        END), 0::numeric) AS on_hand,
    m.min_stock > 0::numeric AND COALESCE(sum(
        CASE
            WHEN mv.stock_status = 'ok'::text THEN
            CASE mv.direction
                WHEN 'in'::text THEN mv.qty
                WHEN 'out'::text THEN - mv.qty
                ELSE 0::numeric
            END
            ELSE 0::numeric
        END), 0::numeric) < m.min_stock AS is_low,
    COALESCE(sum(
        CASE
            WHEN mv.stock_status = 'ok'::text THEN
            CASE mv.direction
                WHEN 'in'::text THEN mv.qty
                WHEN 'out'::text THEN - mv.qty
                ELSE 0::numeric
            END
            ELSE 0::numeric
        END), 0::numeric) AS qty_ok,
    COALESCE(sum(
        CASE
            WHEN mv.stock_status = 'qc'::text THEN
            CASE mv.direction
                WHEN 'in'::text THEN mv.qty
                WHEN 'out'::text THEN - mv.qty
                ELSE 0::numeric
            END
            ELSE 0::numeric
        END), 0::numeric) AS qty_qc,
    COALESCE(sum(
        CASE
            WHEN mv.stock_status = 'blocked'::text THEN
            CASE mv.direction
                WHEN 'in'::text THEN mv.qty
                WHEN 'out'::text THEN - mv.qty
                ELSE 0::numeric
            END
            ELSE 0::numeric
        END), 0::numeric) AS qty_blocked,
    m.search_text
   FROM warehouse_materials m
     LEFT JOIN warehouse_movements mv ON mv.material_id = m.id
  GROUP BY m.id;

create view public.v_warehouse_stock_by_bin with (security_invoker = on) as
 SELECT mv.material_id,
    mv.bin_id,
    b.code AS bin_code,
    b.name AS bin_name,
    b.kind AS bin_kind,
    mv.stock_status,
    sum(
        CASE mv.direction
            WHEN 'in'::text THEN mv.qty
            WHEN 'out'::text THEN - mv.qty
            ELSE 0::numeric
        END) AS qty
   FROM warehouse_movements mv
     LEFT JOIN warehouse_bins b ON b.id = mv.bin_id
  GROUP BY mv.material_id, mv.bin_id, b.code, b.name, b.kind, mv.stock_status
 HAVING sum(
        CASE mv.direction
            WHEN 'in'::text THEN mv.qty
            WHEN 'out'::text THEN - mv.qty
            ELSE 0::numeric
        END) <> 0::numeric;

create view public.supply_po_line_status with (security_invoker = on) as
 SELECT l.id,
    l.po_id,
    l.material_id,
    l.qty_ordered,
    l.unit_price,
    l.spec,
    l.qty2,
    l.unit2,
    l.note,
    l.sort_order,
    COALESCE(sum(
        CASE
            WHEN mv.direction = 'in'::text THEN mv.qty + mv.qty_rejected
            ELSE - mv.qty
        END), 0::numeric) AS qty_received,
    COALESCE(sum(
        CASE
            WHEN mv.direction = 'in'::text THEN mv.qty_rejected
            ELSE 0::numeric
        END), 0::numeric) AS qty_rejected,
    l.qty_ordered - COALESCE(sum(
        CASE
            WHEN mv.direction = 'in'::text THEN mv.qty + mv.qty_rejected
            ELSE - mv.qty
        END), 0::numeric) AS qty_missing,
    COALESCE(sum(
        CASE
            WHEN mv.direction = 'in'::text THEN mv.qty2_actual
            ELSE - mv.qty2_actual
        END), 0::numeric) AS kg_received,
    max(mv.created_at) FILTER (WHERE mv.direction = 'in'::text) AS last_received_at,
    l.closed_short_at,
    GREATEST(
        CASE
            WHEN l.closed_short_at IS NOT NULL THEN 0::numeric
            ELSE l.qty_ordered - COALESCE(sum(
            CASE
                WHEN mv.direction = 'in'::text THEN mv.qty + mv.qty_rejected
                ELSE - mv.qty
            END), 0::numeric)
        END, 0::numeric) AS qty_open
   FROM supply_purchase_order_lines l
     LEFT JOIN warehouse_movements mv ON mv.po_line_id = l.id
  WHERE l.material_id IS NOT NULL
  GROUP BY l.id;

create view public.v_lsx_material_status with (security_invoker = on) as
 WITH bom AS (
         SELECT s.production_order_id,
            s.product_id,
            s.material_code,
            s.qty_per_unit
           FROM production_order_boms s
        UNION ALL
         SELECT pol.production_order_id,
            pol.product_id,
            pp.material_code,
            sum(pp.qty) AS sum
           FROM production_order_lines pol
             JOIN technical_product_parts pp ON pp.product_id = pol.product_id
          WHERE pol.product_id IS NOT NULL AND pp.material_code IS NOT NULL AND pp.qty IS NOT NULL AND NOT (EXISTS ( SELECT 1
                   FROM production_order_boms s2
                  WHERE s2.production_order_id = pol.production_order_id AND s2.product_id = pol.product_id))
          GROUP BY pol.production_order_id, pol.product_id, pp.material_code
        ), need AS (
         SELECT pol.production_order_id,
            m_1.id AS material_id,
            sum(b.qty_per_unit * pol.qty) AS qty_needed
           FROM production_order_lines pol
             JOIN bom b ON b.production_order_id = pol.production_order_id AND b.product_id = pol.product_id
             JOIN warehouse_materials m_1 ON m_1.code = b.material_code
          WHERE pol.product_id IS NOT NULL
          GROUP BY pol.production_order_id, m_1.id
        ), issued AS (
         SELECT mv.production_order_id,
            mv.material_id,
            sum(mv.qty) AS qty_issued
           FROM warehouse_movements mv
          WHERE mv.direction = 'out'::text AND mv.production_order_id IS NOT NULL
          GROUP BY mv.production_order_id, mv.material_id
        )
 SELECT COALESCE(n.production_order_id, i.production_order_id) AS production_order_id,
    COALESCE(n.material_id, i.material_id) AS material_id,
    m.code AS material_code,
    m.name AS material_name,
    m.unit,
    COALESCE(n.qty_needed, 0::numeric) AS qty_needed,
    COALESCE(i.qty_issued, 0::numeric) AS qty_issued,
    COALESCE(n.qty_needed, 0::numeric) - COALESCE(i.qty_issued, 0::numeric) AS qty_remaining
   FROM need n
     FULL JOIN issued i ON i.production_order_id = n.production_order_id AND i.material_id = n.material_id
     JOIN warehouse_materials m ON m.id = COALESCE(n.material_id, i.material_id);

create view public.v_supply_balance with (security_invoker = on) as
 WITH demand AS (
         SELECT d_1.material_code,
            (array_agg(d_1.material_id) FILTER (WHERE d_1.material_id IS NOT NULL))[1] AS material_id,
            max(d_1.material_name) AS material_name,
            max(d_1.unit) AS unit,
            sum(d_1.qty_needed) AS qty_needed,
            min(d_1.need_by) AS need_by,
            count(*) AS lsx_count,
            array_agg(d_1.lsx_code ORDER BY d_1.need_by, d_1.lsx_code) AS lsx_codes
           FROM v_supply_demand d_1
          GROUP BY d_1.material_code
        ), po AS (
         SELECT upper(btrim(wm.code)) AS material_code,
            sum(s.qty_open) FILTER (WHERE p.status = ANY (ARRAY['approved'::text, 'ordered'::text, 'confirmed'::text, 'in_transit'::text, 'partial'::text])) AS qty_incoming,
            sum(s.qty_open) FILTER (WHERE p.status = ANY (ARRAY['draft'::text, 'pending_approval'::text])) AS qty_drafted
           FROM supply_po_line_status s
             JOIN supply_purchase_orders p ON p.id = s.po_id
             JOIN warehouse_materials wm ON wm.id = s.material_id
          WHERE s.qty_open > 0::numeric
          GROUP BY (upper(btrim(wm.code)))
        )
 SELECT d.material_code,
    d.material_id,
    d.material_name,
    d.unit,
    d.qty_needed,
    COALESCE(st.on_hand, 0::numeric) AS qty_on_hand,
    COALESCE(po.qty_incoming, 0::numeric) AS qty_incoming,
    COALESCE(po.qty_drafted, 0::numeric) AS qty_drafted,
    GREATEST(d.qty_needed - COALESCE(st.on_hand, 0::numeric) - COALESCE(po.qty_incoming, 0::numeric), 0::numeric) AS qty_short,
    d.need_by,
    d.lsx_count,
    d.lsx_codes
   FROM demand d
     LEFT JOIN warehouse_stock st ON upper(btrim(st.code)) = d.material_code
     LEFT JOIN po ON po.material_code = d.material_code;
