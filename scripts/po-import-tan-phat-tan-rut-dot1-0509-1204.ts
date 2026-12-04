/**
 * ĐƠN TÁN RÚT 8x18 — TÂN PHÁT — LSX 2 ROSCO (IBIZA) ĐỢT 1 — chị Nga SÓT, nạp bù 04/12/2026.
 *
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/po-import-tan-phat-tan-rut-dot1-0509-1204.ts           # dò khô
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/po-import-tan-phat-tan-rut-dot1-0509-1204.ts --apply   # ghi
 *
 * Tờ (ảnh): Số ĐH 2/2026- HG/TP · "LSX 2 - ROSCO (IBIZA) - Đợt 1" · 4 dòng cùng vật tư
 * NK-0212, mỗi dòng một SP: SL ĐH × đm/sp = SL đặt · 330 đ/con · VAT 8% → 8.536.493.
 * (Cùng số "2/2026- HG/TP" với PO-2026-0196 là ĐÚNG tờ — nên chốt chống nạp hai lần
 *  khoá theo `note`, không theo supplier_doc_no.)
 *
 * Hàng về 05/09/2026, TRƯỚC khi dùng hệ thống; tồn kho thực đã tính ngoài hệ thống →
 * phải CÓ phiếu nhập (đơn → "received", chứng từ đủ) nhưng KHÔNG đổi tồn. Hệ thống
 * không có cờ "nhập không cộng tồn" (tồn = tổng sổ cái), nên làm đúng tiền lệ nạp nền:
 *   1. phiếu nhập PNK ngày 05/09 (+23.952)
 *   2. một đợt "cập nhật số thực tế" (phiếu KK) CÙNG NGÀY 05/09 ghi thiếu −23.952
 *      (X5) cùng kệ/trạng thái → tồn ròng 0, mọi kỳ Nhập–xuất–tồn từ 05/09 vẫn đúng.
 * Phiếu nhập lùi 90 ngày vượt giới hạn 60 ngày của form (zod) — script gọi thẳng
 * service nên không dính, như các phiếu ghi hộ trước (PNK-0056…0077).
 */
import { db } from '@/server/db'
import { posService } from '@/modules/dept/supply/pos.service'
import { poCreateSchema } from '@/modules/dept/supply/pos.schema'
import { stockService } from '@/modules/dept/warehouse/stock.service'
import { usersRepo } from '@/modules/core/users/users.repo'
import { bookQtyAt, stocktakesRepo } from '@/modules/dept/warehouse/stocktakes.repo'
import {
  type StockStatus,
  docsRepo,
  insertMovements,
  warehousesRepo,
} from '@/modules/dept/warehouse/stock.repo'

const APPLY = process.argv.includes('--apply')
const NCC = '106fa686-5248-4f62-af92-65b01545da86' // TP — CÔNG TY TNHH DV & TM TÂN PHÁT
const LSX = '02/26-27 - ROSCO'
const SO_DH = '2/2026- HG/TP'
const NOTE = 'LSX 2 - ROSCO (IBIZA) - Đợt 1'
const VT_CODE = 'NK-0212'
const GIA = 330
const NGAY = '2026-09-05'
const DONG = [
  { sp: 638, dm: 24, note: '1/ 638 cái bàn CN Ibiza' },
  { sp: 960, dm: 4, note: '1/ 960 ghế bank 1' },
  { sp: 480, dm: 4, note: '1/ 480 ghế bank 3' },
  { sp: 480, dm: 6, note: '1/ 480 bàn tròn' },
]
// 08:00 +07 05/09 = 01:00Z
const at = (m: number) => new Date(Date.UTC(2026, 8, 5, 1, m)).toISOString()

async function main() {
  const sl = DONG.map((d) => d.sp * d.dm)
  const tong = sl.reduce((a, b) => a + b, 0)
  const hang = tong * GIA
  const vat = Math.round(hang * 0.08)
  if (
    sl.join() !== '15312,3840,1920,2880' ||
    hang !== 7_904_160 ||
    hang + vat !== 8_536_493
  )
    throw new Error(`lệch tờ: ${sl} / ${hang} / ${vat}`)
  console.log(`SL đặt ${sl.join(' + ')} = ${tong} con · tiền hàng ${hang.toLocaleString('vi-VN')} + VAT ${vat.toLocaleString('vi-VN')} = ${(hang + vat).toLocaleString('vi-VN')} — khớp tờ`) // prettier-ignore

  const sb = db()
  const { data: da } = await sb.from('supply_purchase_orders').select('code').eq('supplier_id', NCC).eq('note', NOTE).neq('status', 'cancelled') // prettier-ignore
  if (da?.length)
    return console.log(`ĐÃ NẠP: ${da.map((x) => x.code).join(', ')} — dừng.`)
  const { data: lsx } = await sb.from('production_orders').select('id, status').eq('code', LSX).single() // prettier-ignore
  if (!lsx) throw new Error(`không thấy lệnh ${LSX}`)
  const nga = await usersRepo.findByEmail('kehoach1@hoanggia.de')
  const hao = await usersRepo.findByEmail('wh1@hoanggia.de')
  const thao = await usersRepo.findByEmail('ketoan2@hoanggia.de')
  if (!nga || !hao || !thao) throw new Error('thiếu chị Nga / Hào / Thảo')
  const { data: vt } = await sb.from('warehouse_materials').select('id, code, name').eq('code', VT_CODE).single() // prettier-ignore
  if (!vt) throw new Error(`không thấy ${VT_CODE}`)
  const { data: st0 } = await sb.from('warehouse_stock').select('on_hand').eq('material_id', vt.id).single() // prettier-ignore
  const ton0 = Number(st0?.on_hand ?? 0)
  console.log(`Lệnh ${LSX} (${lsx.status}) · ${vt.code} ${vt.name} · tồn hiện ${ton0} → sau khi nạp phải vẫn ${ton0}`) // prettier-ignore
  if (!APPLY) return console.log('Dò khô — thêm --apply để ghi.')

  // 1. đơn mua (nháp, đứng tên chị Nga) → ghi hộ ký duyệt + gửi NCC mốc 05/09
  const po = await posService.create(
    nga,
    poCreateSchema.parse({
      production_order_id: lsx.id,
      supplier_id: NCC,
      template: 'accessory',
      currency: 'VND',
      vat_rate: 8,
      price_includes_vat: false,
      discount_amount: 0,
      terms_quality: 'Đúng mẫu, đúng chuẩn loại như trên đơn hàng.',
      terms_delivery_place: 'CÔNG TY TNHH SX & TM HOÀNG GIA',
      terms_payment: 'Thanh toán công nợ cuối tháng',
      terms_invoice: 'Hóa đơn GTGT',
      terms_lead_time: 'Hàng Giao theo Kế hoạch, Thời gian giao hàng từ 5 đến 7 ngày.',
      signer_role: 'NGƯỜI LẬP',
      note: NOTE,
      lines: DONG.map((d) => ({
        material_id: vt.id,
        material_grade: 'Sắt xi 7 màu',
        spec: '8x18',
        qty_demand: d.sp,
        dm_per_sp: d.dm,
        qty_ordered: d.sp * d.dm,
        unit_price: GIA,
        note: d.note,
      })),
    }),
  )
  const e1 = await sb.from('supply_purchase_orders').update({ supplier_doc_no: SO_DH }).eq('id', po.id) // prettier-ignore
  if (e1.error) throw new Error(`số ĐH: ${e1.error.message}`)
  const reason = 'Ghi hộ 04/12/2026: đơn sót, đã ký và gửi NCC ngoài hệ thống trước 05/09/2026. Tờ không ghi ngày ký nên lấy mốc ngày tạo đơn 03/09.' // prettier-ignore
  const e2 = await sb.from('approval_events').insert([
    { entity_type: 'po', entity_id: po.id, entity_code: po.code, action: 'submitted', actor_id: nga.id, created_at: at(0), reason: 'Ghi hộ — đơn đã trình ký ngoài hệ thống.' }, // prettier-ignore
    { entity_type: 'po', entity_id: po.id, entity_code: po.code, action: 'approved', actor_id: thao.id, created_at: at(1), reason }, // prettier-ignore
  ])
  if (e2.error) throw new Error(`nhật ký duyệt: ${e2.error.message}`)
  const e3 = await sb.from('supply_purchase_orders').update({ status: 'ordered', approved_by: thao.id, approved_at: at(1), ordered_at: at(5) }).eq('id', po.id).eq('status', 'draft') // prettier-ignore
  if (e3.error) throw new Error(`trạng thái đơn: ${e3.error.message}`)
  console.log(`✓ ${po.code} đã ký duyệt + gửi NCC (ghi hộ, mốc 05/09)`)

  // 2. phiếu nhập 05/09 — đứng tên trưởng kho Hào
  const { data: lines } = await sb.from('supply_purchase_order_lines').select('id, material_id, qty_ordered').eq('po_id', po.id).order('sort_order') // prettier-ignore
  if (lines?.length !== DONG.length) throw new Error('đơn không đủ dòng')
  const rc = await stockService.createReceiptDoc(hao, {
    po_id: po.id,
    counterparty: 'CÔNG TY TNHH DV & TM TÂN PHÁT',
    supplier_doc_no: SO_DH,
    doc_date: NGAY,
    backdate_reason: 'Đơn sót, hàng về 05/09/2026 trước khi dùng hệ thống; nhập bù chứng từ, tồn đã tính trong sổ ngoài.', // prettier-ignore
    note: 'Nhập bù chứng từ — hàng về 05/09/2026, KHÔNG cộng tồn (đã bù trừ bằng phiếu KK cùng ngày).', // prettier-ignore
    lines: lines.map((l) => ({
      material_id: l.material_id as string,
      qty: Number(l.qty_ordered),
      po_line_id: l.id,
    })),
  })
  console.log(`✓ Phiếu nhập ${rc.code} · đơn → ${rc.po_status}`)

  // 3. bù trừ: đợt cập nhật số thực tế ngày 05/09, ghi thiếu đúng số vừa nhập
  const { data: ins } = await sb.from('warehouse_movements').select('bin_id, stock_status, qty, warehouse_id').eq('doc_id', rc.id) // prettier-ignore
  const bookSau = Number((await sb.from('warehouse_stock').select('on_hand').eq('material_id', vt.id).single()).data?.on_hand ?? 0) // prettier-ignore
  const code = await docsRepo.nextCode('KK')
  const take = await stocktakesRepo.insert({
    code,
    scope_kind: 'list',
    scope_ref: { material_ids: [vt.id], nhanh: true, ly_do_chung: 'khac', xuat_bu: {} },
    scope_count: 1,
    blind_count: false,
    assigned_to: hao.id,
    note: `Bù trừ phiếu nhập ${rc.code} (đơn ${po.code}) — hàng về 05/09 đã nằm trong tồn ngoài hệ thống`,
    created_by: hao.id,
  })
  const frozen = new Date(Date.UTC(2026, 8, 5, 16, 59, 59)).toISOString()
  await stocktakesRepo.insertLines([
    {
      stocktake_id: take.id,
      material_id: vt.id,
      system_qty: bookSau,
      book_qty_frozen: bookSau,
      counted_qty: bookSau - tong,
      diff: -tong,
      counted_by: hao.id,
      counted_at: frozen,
      note: `Bù trừ ${rc.code}: không cộng tồn`,
    },
  ])
  await stocktakesRepo.patch(take.id, { status: 'review', freeze_at: frozen })
  const [docCode, whId] = await Promise.all([
    docsRepo.nextCode('KK'),
    warehousesRepo.mainId(),
  ])
  const doc = await docsRepo.insert({
    code: docCode,
    kind: 'stocktake',
    reason: `Cập nhật số thực tế ${take.code}`,
    note: `Bù trừ phiếu nhập ${rc.code} — không cộng tồn`,
    doc_date: NGAY,
    created_by: hao.id,
  })
  await insertMovements(
    (ins ?? []).map((m) => ({
      material_id: vt.id,
      direction: 'out' as const,
      qty: Number(m.qty),
      ref_type: 'adjust',
      reason_code: 'X5',
      note: `Đợt ${take.code}: bù trừ ${rc.code} (nhập bù chứng từ 05/09, không cộng tồn)`,
      created_by: hao.id,
      doc_id: doc.id,
      warehouse_id: m.warehouse_id ?? whId,
      bin_id: m.bin_id,
      stock_status: m.stock_status as StockStatus,
    })),
  )
  await stocktakesRepo.attachDoc(take.id, doc.id)
  await stocktakesRepo.patch(take.id, {
    status: 'approved',
    doc_id: doc.id,
    approved_by: hao.id,
    approved_at: new Date().toISOString(),
  })
  void bookQtyAt
  const { data: st1 } = await sb.from('warehouse_stock').select('on_hand').eq('material_id', vt.id).single() // prettier-ignore
  console.log(`✓ Phiếu bù trừ ${doc.code} (đợt ${take.code}) ngày 05/09 · tồn ${vt.code}: ${ton0} → ${st1?.on_hand}`) // prettier-ignore
  if (Number(st1?.on_hand) !== ton0) throw new Error('TỒN BỊ ĐỔI — kiểm tra ngay')
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e)
    process.exit(1)
  },
)
