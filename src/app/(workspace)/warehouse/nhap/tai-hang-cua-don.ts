import type { User } from '@/modules/core/users/users.repo'
import { posService } from '@/modules/dept/supply/pos.service'
import { poTrackingService } from '@/modules/dept/supply/po-tracking.service'
import { hangLenhService } from '@/modules/dept/warehouse/hang-lenh.service'
import { loadReceiptBatches } from '@/modules/dept/supply/po-receipts.service'
import { khuChoVaoTheoPhieu } from '@/modules/dept/supply/khu-cho.repo'
import { supplyRepo } from '@/modules/dept/supply/supply.repo'
import { soDonMuaRepo } from '@/modules/dept/warehouse/so-don-mua.repo'
import { HttpError } from '@/server/http'
import { todayVn } from '@/lib/date-vn'

/**
 * NẠP ĐƠN MUA CHO KHO — trang đơn `/warehouse/don-mua/[id]` (23/11/2026; trước
 * đó là hộp "Hàng của đơn" `?don=`, bản vẽ B1-3) + hộp Báo sự cố. Thay cho link
 * sang `/mua-hang/don/[id]`: NV Kho không có quyền vào khu Mua hàng.
 *
 * CHỈ XEM. Không truy vấn mới: đúng ba hàm trang đơn và hộp Giao nhận của Cung
 * ứng dùng (`posService.detail` · `listShipments`), nên "đã về / còn chờ" ở đây
 * không thể lệch với bên đó. Việc với NCC (hẹn/dời đợt, chốt thiếu) ở lại Cung ứng.
 *
 * Trả `null` khi đơn không tồn tại — tham số hỏng thì màn bỏ qua, không vỡ.
 */
export async function taiHangCuaDon(user: User, poId: string) {
  let detail
  try {
    detail = await posService.detail(user, poId)
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) return null
    throw e
  }
  const { po, lines, status_lines, extra_lsx, warehouse_docs } = detail
  const lineIds = lines.map((l) => l.id).filter((x): x is string => !!x)
  const nguoiId = po.assigned_to ?? po.created_by
  const [shipments, { issues }, phieuDong, batches, khuChoVao, anh, lienHe] =
    await Promise.all([
      posService.listShipments(user, po.id),
      // Sổ sự cố của đơn (0213) — Kho xem + báo (Bước 3); đóng là việc của Cung ứng.
      poTrackingService.forPo(user, po.id),
      // Cột "Đã nhận ở phiếu" (bản vẽ 3, Q16): phiếu nhập đã ghi cho từng dòng.
      hangLenhService.phieuTheoDong(user, lineIds),
      // B2 (07/12/2026): lưới dòng × phiếu — CÙNG nguồn "Đợt n" trang đơn Cung ứng.
      loadReceiptBatches([po.id]).then((m) => m[po.id] ?? []),
      khuChoVaoTheoPhieu(lineIds),
      supplyRepo.anhPhieuGiao(po.id),
      // Người phụ trách + số điện thoại (bước 3, 11/12/2026) — cùng nguồn với sổ Đơn mua.
      nguoiId ? soDonMuaRepo.lienHe([nguoiId]) : Promise.resolve(new Map()),
    ])
  const st = new Map(status_lines.map((s) => [s.id, s]))
  const dotCuaDong = new Map<string, number[]>()
  const songs = shipments
    .filter((s) => s.status !== 'cancelled')
    .sort((a, b) => a.seq - b.seq)
  for (const s of songs)
    for (const l of s.lines)
      dotCuaDong.set(l.po_line_id, [...(dotCuaDong.get(l.po_line_id) ?? []), s.seq])

  const dongVt = lines.filter((l) => l.id && l.material_id)
  return {
    po: {
      id: po.id,
      code: po.code,
      status: po.status as string,
      supplier_name: po.supplier_name ?? '?',
      lsx_code: po.lsx_code ?? null,
      lsx_id: po.production_order_id ?? null,
      extra_lsx: extra_lsx.map((x) => x.code),
      expected_at: po.expected_at ? po.expected_at.slice(0, 10) : null,
      assignee_name: po.assignee_name ?? null,
      phu_trach: (nguoiId && lienHe.get(nguoiId)) || null,
      // Thông tin đơn Kho cần khi nhận (01/12/2026, chủ dự án: "trang sơ sài").
      ordered_at: po.ordered_at ? po.ordered_at.slice(0, 10) : null,
      contract_no: po.contract_no ?? null,
      supplier_doc_no: po.supplier_doc_no ?? null,
      note: po.note ?? null,
      giao_tai: po.terms_delivery_place ?? null,
      thoi_han: po.terms_lead_time ?? null,
      currency: po.currency ?? 'VND',
      gom_vat: !!po.price_includes_vat,
    },
    lines: dongVt.map((l) => {
      const s = st.get(l.id!)
      return {
        id: l.id!,
        code: l.material_code || null,
        name: l.material_name,
        unit: l.material_unit,
        ordered: Number(s?.qty_ordered ?? l.qty_ordered),
        received: Number(s?.qty_received ?? 0),
        open: Number(s?.qty_open ?? 0),
        /** Đang ở khu chờ (hỏng / sai chờ xử lý) — không tính là đã nhận. */
        khu_cho: Number(s?.qty_khu_cho ?? 0),
        closed_short: s?.closed_short_at != null,
        dots: dotCuaDong.get(l.id!) ?? [],
        spec: l.spec ?? null,
        line_note: l.note ?? null,
        unit_price: l.unit_price == null ? null : Number(l.unit_price),
        /** doc_id các phiếu nhập đã ghi cho dòng — theo thứ tự ghi. */
        phieu: phieuDong.get(l.id!) ?? [],
      }
    }),
    /** Dòng tự do (gỗ theo mã SP…) — không vào sổ kho, chỉ đếm để nói thật. */
    free_lines: lines.length - dongVt.length,
    shipments: songs.map((s) => ({
      id: s.id,
      seq: s.seq,
      date: s.expected_date.slice(0, 10),
      status: s.status,
      note: s.note,
      lines: s.lines.map((l) => ({ po_line_id: l.po_line_id, qty: Number(l.qty) })),
    })),
    issues: issues.map((i) => ({
      id: i.id,
      kind: i.kind,
      qty: i.qty,
      po_line_id: i.po_line_id,
      description: i.description,
      status: i.status,
      resolution: i.resolution,
      created_by_name: i.created_by_name,
      created_at: i.created_at,
    })),
    docs: warehouse_docs.map((d) => ({
      doc_id: d.doc_id,
      code: d.code,
      kind: d.kind,
      // `at` là ngày thuần HOẶC mốc giờ UTC (`docEventAt`) — quy về ngày giờ VN:
      // PNK-2026-0099 ghi 05/10 23:02 UTC = 06/10 ở xưởng, cắt chuỗi sẽ in 05/10.
      at: d.at.length > 10 ? todayVn(new Date(d.at)) : d.at.slice(0, 10),
      qty_total: d.qty_total,
      units: d.units,
      reversed_by: d.reversed_by,
      so_ncc: d.so_ncc,
      nguoi_lap: d.nguoi_lap,
    })),
    /** Lần nhận theo phiếu (phiếu đảo bỏ, DCK riêng) — cột của lưới dòng hàng. */
    batches,
    /** doc_id → dòng → lượng vào khu chờ ở phiếu đó. */
    khu_cho_vao: khuChoVao,
    /** Ảnh phiếu giao NCC; tên tệp mở đầu bằng mã phiếu nhập (`phieuCuaAnh`). */
    anh,
  }
}

export type HangCuaDonData = NonNullable<Awaited<ReturnType<typeof taiHangCuaDon>>>
