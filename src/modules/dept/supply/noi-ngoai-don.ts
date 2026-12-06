import { db } from '@/server/db'
import { BadRequest, Conflict } from '@/server/http'
import { phieuCuaSuCo } from '@/lib/kho-lech-nhan'
import { poLineUnitCosts, supplyRepo } from './supply.repo'
import { syncShipmentsFromReceipts } from './po-shipments.sync'

/**
 * NỐI MÃ NGOÀI ĐƠN VÀO DÒNG ĐƠN (B2, 06/12/2026).
 *
 * Kho nhận một mã không có trong đơn (dòng sổ không gắn dòng đơn, kèm một sự cố
 * ngoài đơn). Cung ứng quyết "thêm vào đơn": sửa đơn thêm dòng mã đó, rồi đóng
 * sự cố chọn dòng vừa thêm. Đây là bước nối dòng sổ cũ vào dòng đơn mới — để
 * dòng đơn không hiện "chưa về" trong khi hàng đã nằm trong kho, và phiếu nhập
 * mang giá đơn như mọi dòng nhận theo đơn.
 *
 * Ngoại lệ HẸP của luật "sổ chỉ cộng thêm" (như ghi kg bổ sung): không đổi số
 * lượng, trạng thái, kệ — chỉ gắn dòng đơn + mã lý do N1 + giá đơn cho đúng
 * những dòng nhập của phiếu đó, mã đó, chưa gắn đơn. Vết nằm ở câu xử lý sự cố.
 */
/**
 * "NHẬN KHÔNG TÍNH TIỀN" cho mã ngoài đơn (06/12/2026): ghi giá 0 lên dòng nhập
 * của phiếu đó, mã đó (đọc từ câu sự cố), chưa gắn đơn, CHƯA có giá. Để trống
 * thì bình quân bỏ qua lượng này — hàng được cho không bị định giá theo giá
 * mua, giá trị tồn đội lên. Dòng Kho đã ghi giá tay thì không đụng.
 */
export async function ghiGiaKhongTien(description: string): Promise<number> {
  const ma = phieuCuaSuCo(description)
  if (!ma) return 0
  const { data: doc } = await db().from('warehouse_docs').select('id').eq('code', ma).maybeSingle() // prettier-ignore
  if (!doc) return 0
  const { data: mv, error } = await db()
    .from('warehouse_movements')
    .select('id, material:warehouse_materials(code)')
    .eq('doc_id', (doc as { id: string }).id)
    .eq('direction', 'in')
    .is('po_line_id', null)
    .is('unit_cost', null)
  if (error) throw new Error(error.message)
  const ids = (
    (mv ?? []) as { id: string; material: { code: string } | { code: string }[] | null }[]
  )
    .filter((m) => {
      const c = Array.isArray(m.material) ? m.material[0]?.code : m.material?.code
      return !!c && description.includes(` ${c} `)
    })
    .map((m) => m.id)
  if (ids.length === 0) return 0
  const { error: e2 } = await db().from('warehouse_movements').update({ unit_cost: 0 }).in('id', ids) // prettier-ignore
  if (e2) throw new Error(e2.message)
  return ids.length
}

export async function noiNgoaiDon(input: {
  po_id: string
  po_line_id: string
  description: string
}): Promise<{ so_dong: number; ma_phieu: string }> {
  const ma = phieuCuaSuCo(input.description)
  if (!ma) throw BadRequest('Sự cố không ghi mã phiếu nhập — không nối được')
  const dong = (await supplyRepo.lineStatus(input.po_id)).find(
    (l) => l.id === input.po_line_id,
  )
  if (!dong) throw BadRequest('Dòng đơn không thuộc đơn này — tải lại màn')
  if (!dong.material_id) throw BadRequest('Dòng đơn chưa gắn mã vật tư — không nối được')

  const { data: doc } = await db()
    .from('warehouse_docs')
    .select('id')
    .eq('code', ma)
    .maybeSingle()
  if (!doc) throw BadRequest(`Không thấy phiếu ${ma}`)
  const { data: dao } = await db()
    .from('warehouse_docs')
    .select('code')
    .eq('reversal_of_doc_id', (doc as { id: string }).id)
    .maybeSingle()
  if (dao)
    throw Conflict(
      `Phiếu ${ma} đã bị đảo bởi ${(dao as { code: string }).code} — không nối nữa`,
      'DOC_REVERSED',
    )

  const { data: mv, error } = await db()
    .from('warehouse_movements')
    .select('id')
    .eq('doc_id', (doc as { id: string }).id)
    .eq('material_id', dong.material_id)
    .eq('direction', 'in')
    .is('po_line_id', null)
  if (error) throw new Error(error.message)
  const ids = ((mv ?? []) as { id: string }[]).map((m) => m.id)
  if (ids.length === 0)
    throw BadRequest(
      `Phiếu ${ma} không có dòng ngoài đơn cùng mã với dòng đơn đã chọn — chọn đúng dòng mã Kho đã nhận`,
    )

  const gia = (await poLineUnitCosts([dong.id])).get(dong.id) ?? null
  const { error: e2 } = await db()
    .from('warehouse_movements')
    .update({
      po_line_id: dong.id,
      reason_code: 'N1',
      ...(gia != null ? { unit_cost: gia } : {}),
    })
    .in('id', ids)
  if (e2) throw new Error(e2.message)

  await supplyRepo.refreshStatusFromReceipts(input.po_id)
  await syncShipmentsFromReceipts(input.po_id)
  return { so_dong: ids.length, ma_phieu: ma }
}
