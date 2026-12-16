import { notFound } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { canAction } from '@/modules/core/rbac/rbac.service'
import { stockService } from '@/modules/dept/warehouse/stock.service'
import { loadChiTietPhieuNhap } from '@/modules/dept/supply/phieu-nhap-chi-tiet.repo'
import { suyMaTuLichSu } from '@/lib/kho-ma-ly-do'
import { canDao } from '@/lib/kho-dao-phieu'
import { dieuChinhCua } from '@/lib/da-ve'
import { docsRepo } from '@/modules/dept/warehouse/stock.repo'
import { giaPhieuService } from '@/modules/dept/warehouse/gia-phieu.service'
import { hienGiaPhieu } from '@/lib/kho-gia-phieu'
import { duCuaPhieu, hienDu } from '@/lib/kho-nhan-du'
import { nhanTruocPhieu } from '@/modules/dept/warehouse/nhan-du.repo'
import { PhieuChiTietScreen } from './PhieuChiTietScreen'
import { suaPhieuService } from '@/modules/dept/warehouse/sua-phieu.service'
import { vuongSuaXuat } from '@/lib/kho-sua-phieu'
import { noiNhanService } from '@/modules/dept/warehouse/noi-nhan.service'
import type { DongDc } from './dieu-chinh-bang'

export const metadata = { title: 'Kho · Chi tiết phiếu' }
export const dynamic = 'force-dynamic'

/**
 * CHI TIẾT MỘT PHIẾU KHO — Khuôn D.
 *
 * Lý do tồn tại không phải "xem lại cho đẹp" mà là chỗ ĐẢO PHIẾU: tới
 * 16/09/2026 thủ kho ghi nhầm thì không có đường sửa nào trong khu Kho —
 * `reverseDoc` đã chạy được từ 0161 nhưng nút gọi nó nằm ở màn Cung ứng.
 *
 * Điều kiện đảo được TÍNH Ở SERVER (`canDao`, thuần + có test) rồi truyền
 * xuống, vì luật chặn nằm trong service: bày nút rồi để service ném lỗi là
 * đúng lối mòn "cho bấm rồi mới báo" mà luật kiểm của /design-lab cấm.
 */
export default async function PhieuChiTietPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const user = await authService.requirePageUser()
  const { id } = await params

  // Ba nguồn SONG SONG. Phiếu nhập theo đơn thì nạp thêm dữ liệu của trang chi
  // tiết Cung ứng (`loadChiTietPhieuNhap` — kết quả nhận, lịch sử, đảo/lập lại)
  // để Kho sửa phiếu ngay tại đây (Kho đợt 2 · Bước 2, 12/10/2026). Phiếu khác
  // loại thì hàm trả null / 'khong-theo-don' — rẻ, một truy vấn.
  const [detail, canEdit, ct] = await Promise.all([
    stockService.docDetail(user, id).catch(() => null),
    user.role === 'admin'
      ? Promise.resolve(true)
      : canAction(user, 'warehouse.stock.write'),
    loadChiTietPhieuNhap(id).catch(() => null),
  ])
  if (!detail) notFound()
  const { doc, lines, stocktake_lines, reversed_by } = detail
  const nhap = ct && ct !== 'khong-theo-don' ? ct : null
  // Giá (B2, 07/12/2026): cùng hàm với phiếu in — số trên màn = số trên giấy.
  // Còn phải nhận lúc lập phiếu + "Dư x" (lib/kho-nhan-du, 07/12/2026) — song song với giá.
  const poLineIds = [...new Set(lines.map((l) => l.po_line_id).filter((x): x is string => !!x))] // prettier-ignore
  // Sửa số lượng TẠI CHỖ: mọi phiếu nhập còn hiệu lực (09/12/2026) + phiếu xuất
  // còn hiệu lực do người lập ở màn Xuất hàng (12/12/2026, `vuongSuaXuat` — cùng
  // hàm máy chủ chặn).
  const nhapXuat = doc.kind === 'receipt' || doc.kind === 'issue'
  const taiChoDuoc =
    nhapXuat &&
    doc.status === 'posted' &&
    !doc.reversal_of_code &&
    !reversed_by &&
    (doc.kind === 'receipt' || vuongSuaXuat(lines) === null)
  const chieu = doc.kind === 'issue' ? 'out' : 'in'
  // Sửa thông tin phiếu xuất (12/12/2026): đầu phiếu + danh mục nơi nhận, chỉ khi sửa được.
  const thongTinDuoc = taiChoDuoc && doc.kind === 'issue'
  const [giaRaw, truoc, lichSuSua, dauXuat, noiNhan] = await Promise.all([
    nhapXuat && doc.status === 'posted' ? giaPhieuService.cuaPhieu(user, doc) : null,
    nhap && poLineIds.length ? nhanTruocPhieu(doc.id, doc.created_at, poLineIds) : null,
    nhapXuat ? suaPhieuService.lichSu(doc.id) : [],
    thongTinDuoc ? suaPhieuService.dauXuat(doc.id) : null,
    thongTinDuoc && canEdit
      ? noiNhanService.list(user).catch(() => ({ rows: [], gan: [] }))
      : { rows: [], gan: [] },
  ])
  const thongTinXuat = dauXuat ? { dau: dauXuat, noiNhan: noiNhan.rows, gan: noiNhan.gan } : null // prettier-ignore
  const taiCho =
    taiChoDuoc || lichSuSua.length > 0
      ? {
          dong: taiChoDuoc
            ? lines
                .filter((l) => l.direction === chieu)
                .map((l) => ({
                  id: l.id,
                  code: l.material_code ?? '',
                  name: l.material_name ?? '',
                  unit: l.material_unit ?? '',
                  qty: l.qty,
                  qty_rejected: l.qty_rejected ?? 0,
                }))
            : [],
          lichSu: lichSuSua,
        }
      : null
  const du = truoc
    ? hienDu(
        duCuaPhieu(lines, truoc),
        (lid) => lines.find((l) => l.id === lid)?.material_unit,
      )
    : null
  const gia = giaRaw ? hienGiaPhieu(giaRaw) : null

  /*
   * Phiếu nhập NGOÀI ĐƠN (Mua lẻ tiền mặt, Mua phục vụ sản xuất…) còn hiệu lực:
   * sửa số lượng bằng điều chỉnh chênh lệch theo vật tư (04/12/2026). Trước đó chỉ
   * có Đảo phiếu — hàng đã xuất thì đảo bị chặn, gõ sai số là hết đường sửa.
   */
  const ngoaiDuoc =
    doc.kind === 'receipt' &&
    doc.status === 'posted' &&
    !doc.reversal_of_code &&
    !reversed_by &&
    !nhap &&
    !dieuChinhCua(doc.note) &&
    lines.length > 0 &&
    lines.every(
      (l) => l.direction === 'in' && !l.po_line_id && (l.qty_rejected ?? 0) === 0,
    )
  let ngoai: { dong: DongDc[]; daChinh: string[] } | null = null
  if (ngoaiDuoc) {
    const truoc = await docsRepo.adjustmentsOf(doc.code)
    const gom = new Map<string, DongDc>()
    for (const l of lines) {
      const cur = gom.get(l.material_id)
      if (cur) cur.hien += l.qty
      else
        gom.set(l.material_id, {
          po_line_id: l.material_id,
          code: l.material_code ?? '',
          name: l.material_name ?? '',
          unit: l.material_unit ?? '',
          hien: l.qty,
        })
    }
    for (const l of truoc.lines) {
      const d = gom.get(l.material_id)
      if (d) d.hien += l.direction === 'in' ? l.qty : -l.qty
    }
    ngoai = {
      dong: [...gom.values()].map((d) => ({
        ...d,
        hien: Math.round(d.hien * 1e6) / 1e6,
      })),
      daChinh: truoc.docs.filter((d) => !d.reversed).map((d) => d.code),
    }
  }

  return (
    <PhieuChiTietScreen
      doc={{
        id: doc.id,
        code: doc.code,
        kind: doc.kind,
        doc_date: doc.doc_date,
        counterparty: doc.counterparty,
        reason: doc.reason,
        note: doc.note,
        status: doc.status,
        supplier_doc_no: doc.supplier_doc_no,
        reversal_of_code: doc.reversal_of_code,
        created_by_name: doc.created_by_name,
        created_at: doc.created_at,
        approved_by_name: doc.approved_by_name,
        approved_at: doc.approved_at,
        reject_reason: doc.reject_reason,
      }}
      lines={lines.map((l) => ({
        id: l.id,
        material_code: l.material_code,
        material_name: l.material_name,
        material_unit: l.material_unit,
        direction: l.direction,
        qty: l.qty,
        qty_rejected: l.qty_rejected,
        qty_ordered: l.qty_ordered,
        shelf_location: l.shelf_location,
        note: l.note,
        // Dòng trước 0197 không mang mã — suy lại tại chỗ ĐỌC, không ghi đè
        // lịch sử (cùng luật với sổ phiếu).
        ma_ly_do: l.reason_code ?? suyMaTuLichSu(l.ref_type, l.direction),
      }))}
      soDongKiemKe={stocktake_lines.length}
      reversedBy={reversed_by}
      dao={canDao({
        kind: doc.kind,
        status: doc.status,
        laPhieuDao: doc.reversal_of_code != null,
        daBiDaoBoi: reversed_by?.code ?? null,
        coHangLoai: lines.some((l) => (l.qty_rejected ?? 0) > 0),
        soDong: lines.length,
      })}
      canEdit={canEdit}
      nhap={nhap}
      ngoai={ngoai}
      taiCho={taiCho}
      thongTinXuat={thongTinXuat}
      gia={gia}
      du={du}
    />
  )
}
