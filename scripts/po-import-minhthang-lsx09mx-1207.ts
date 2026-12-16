/**
 * ĐƠN BULON / VÍT / TÁN — MINH THẮNG — LỆNH 09/26-27 - MX — nạp từ ảnh tờ đơn 07/12/2026.
 *
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/po-import-minhthang-lsx09mx-1207.ts           # dò khô
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/po-import-minhthang-lsx09mx-1207.ts --apply   # ghi
 *
 * Tờ: "Số ĐH 7/2026- HG/MT · LSX 9.26.27 HG-MX", đề ngày 25/09/2026, người lập Đặng T. Thanh Nga,
 * GĐ đã ký. Vật liệu (ô gộp cả 12 dòng) "Sắt xi 7M". SL cần đặt = SL ĐH × 1,03 — tiền trên tờ
 * tính bằng số LẺ (154,5 bộ tip; 1.318,4 vít 4x20) nên giữ số lẻ để tổng khớp tờ.
 * User: đơn đã duyệt, chờ anh Hào nhập kho → đi đúng luồng app: chị Nga tạo + gửi duyệt,
 * Quản trị viên duyệt (người duyệt các đơn gần đây). Dừng ở "Đã duyệt" — Kho nhận được.
 */
import { db } from '@/server/db'
import { posService } from '@/modules/dept/supply/pos.service'
import { poCreateSchema } from '@/modules/dept/supply/pos.schema'
import { usersRepo } from '@/modules/core/users/users.repo'

const APPLY = process.argv.includes('--apply')
const NCC = '6923f995-e481-4847-a740-d4152050923e' // MT
const LSX = '09/26-27 - MX'
const SO_DH = '7/2026- HG/MT'
const GRADE = 'Sắt xi 7M'
const HEN_GIAO = '2026-12-18'
// [mã VT, quy cách, SL ĐH, SL đặt, đơn giá, ghi chú]
const DONG: [string, string | null, number, number, number, string | null][] = [
  ['BUL0055', '6x30x13', 1200, 1236, 220, '1/ 380 bàn NK 65 · 2/ 100 ghế Amalfi có pen (2c/sp)'],
  ['NK-0237', '4x15', 9000, 9270, 105, '1/ Hệ NK'],
  ['NK-0125', null, 600, 618, 350, '1/ 100 bàn polywood · 2/ Bàn NK 150'],
  ['NK-0157', null, 150, 154.5, 6100, '1/ 100 bàn polywood · 2/ Bàn NK 150'],
  ['BUL0214', '6x30x15', 200, 206, 1750, '1/ 100 ghế Amalfi có pen'],
  ['DCC0028', null, 100, 103, 1000, '1/ 100 ghế Amalfi có pen'],
  ['VIT0059', '6x15x13', 400, 412, 240, '1/ 200 ghế 5 bậc Verona'],
  ['BUL0193', '6x18x15', 400, 412, 480, '1/ 200 ghế 5 bậc Verona'],
  ['NK-0030', null, 800, 824, 45, '1/ 200 ghế 5 bậc Verona'],
  ['NK-0029', null, 800, 824, 195, '1/ 200 ghế 5 bậc Verona'],
  ['NK-0010', '6x40x15', 400, 412, 1900, '1/ 200 ghế 5 bậc Verona'],
  ['VIT0035', '4x20', 1280, 1318.4, 140, '1/ 240 ghế Relax'],
]

async function main() {
  const hang = Math.round(DONG.reduce((s, d) => s + d[3] * d[4], 0))
  const vat = Math.round(hang * 0.08)
  if (hang !== 4_329_296 || hang + vat !== 4_675_640) throw new Error(`lệch tờ: ${hang} / ${vat}`)
  console.log(`Tiền hàng ${hang.toLocaleString('vi-VN')} + VAT 8% ${vat.toLocaleString('vi-VN')} = ${(hang + vat).toLocaleString('vi-VN')} — khớp tờ`) // prettier-ignore

  const sb = db()
  const { data: da } = await sb.from('supply_purchase_orders').select('code, status').eq('supplier_id', NCC).eq('supplier_doc_no', SO_DH).neq('status', 'cancelled') // prettier-ignore
  if (da?.length) return console.log(`ĐÃ CÓ: ${da.map((x) => `${x.code} (${x.status})`).join(', ')} — dừng.`) // prettier-ignore
  const { data: lsx } = await sb.from('production_orders').select('id, status').eq('code', LSX).single() // prettier-ignore
  if (!lsx) throw new Error(`không thấy lệnh ${LSX}`)
  const nga = await usersRepo.findByEmail('kehoach1@hoanggia.de')
  const admin = await usersRepo.findByEmail('admin@hg.com')
  if (!nga || !admin) throw new Error('thiếu chị Nga / Quản trị viên')
  const { data: mats } = await sb.from('warehouse_materials').select('id, code, name, unit').in('code', DONG.map((d) => d[0])) // prettier-ignore
  const by = new Map((mats ?? []).map((m) => [m.code, m]))
  for (const d of DONG) {
    const m = by.get(d[0])
    if (!m) throw new Error(`không thấy mã ${d[0]}`)
    console.log(`  ${m.code.padEnd(8)} ${m.name.padEnd(30)} ${String(d[3]).padStart(7)} ${m.unit} × ${d[4]}`)
  }
  console.log(`Lệnh ${LSX} (${lsx.status}) · người lập ${nga.name} · duyệt ${admin.name}`)
  if (!APPLY) return console.log('Dò khô — thêm --apply để ghi.')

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
      expected_at: HEN_GIAO,
      terms_quality: 'Đúng mẫu, đúng chuẩn loại như trên đơn hàng',
      terms_delivery_place: 'CÔNG TY TNHH SX & TM HOÀNG GIA',
      terms_payment: 'Thanh toán công nợ cuối tháng',
      terms_invoice: 'Hóa đơn GTGT',
      terms_lead_time: 'Từ 7 đến 10 ngày kể ngày xác nhận đơn đặt hàng ( không tính ngày lễ và Chủ nhật)', // prettier-ignore
      signer_role: 'NGƯỜI LẬP',
      note: 'Nạp từ ảnh tờ đơn đã ký (đề ngày 25/09/2026, LSX 9.26.27 HG-MX) ngày 07/12/2026 — đơn đã duyệt ngoài hệ thống, chờ Kho nhận.', // prettier-ignore
      lines: DONG.map((d) => ({
        material_id: by.get(d[0])!.id,
        material_grade: GRADE,
        spec: d[1],
        qty_demand: d[2],
        qty_ordered: d[3],
        unit_price: d[4],
        note: d[5],
      })),
    }),
  )
  const e1 = await sb.from('supply_purchase_orders').update({ supplier_doc_no: SO_DH }).eq('id', po.id) // prettier-ignore
  if (e1.error) throw new Error(`số ĐH: ${e1.error.message}`)
  let st = (await posService.submit(nga, po.id)).status
  if (st === 'pending_approval') st = (await posService.decide(admin, po.id, 'approve')).status
  const { data: chk } = await sb.from('supply_purchase_orders').select('code, status, subtotal, total').eq('id', po.id).single() // prettier-ignore
  console.log(`✓ ${po.code} → ${st}`, chk)
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e)
    process.exit(1)
  },
)
