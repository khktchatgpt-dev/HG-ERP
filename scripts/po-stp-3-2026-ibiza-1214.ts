/**
 * ĐƠN NHỰA SƠN TÍN PHÁT — 3/2026-HG/STP — LỆNH 02/26-27 - ROSCO (IBIZA) — nạp 14/12/2026.
 *
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/po-stp-3-2026-ibiza-1214.ts           # dò khô
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/po-stp-3-2026-ibiza-1214.ts --apply   # ghi
 *
 * Nguồn: hai ảnh chủ dự án gửi 14/12 —
 *   · tờ giấy đã ký (chị Nga lập, GĐ Điền ký + đóng dấu): 2 dòng, tiền hàng 83.964.240;
 *   · bản Excel cùng số ĐH, ngày 21/09/2026: thêm dòng 3 "Nút vuông 40x40 cấy eru 6 (Thay đổi)",
 *     tiền hàng 92.062.040, VAT 8% 7.364.963, tổng 99.427.003. LẤY BẢN EXCEL (bản sau, đủ dòng).
 * Đặt hàng 22/09/2026 (chủ dự án nhắn). Hàng về theo đợt, Kho (anh Hào) đang chờ nhập —
 * nên đơn KHÔNG để nháp: ghi hộ vòng duyệt đã làm trên giấy (như po-ghi-ho-duyet-giay.mjs)
 * → 'ordered', nằm trong RECEIVABLE để Kho nhận từng đợt trong trang đơn.
 */
import { db } from '@/server/db'
import { posService } from '@/modules/dept/supply/pos.service'
import { poCreateSchema } from '@/modules/dept/supply/pos.schema'
import { usersRepo } from '@/modules/core/users/users.repo'

const APPLY = process.argv.includes('--apply')
/** Ghi chú NỘI BỘ → Trao đổi (doc_notes), KHÔNG vào po.note: po.note in lên phiếu gửi NCC. */
const TRAO_DOI = 'Lập 14/12/2026 từ ảnh tờ đơn đã ký + bản Excel "3/2026-HG/STP · LSX 2.26.27 ROSCO IBIZA" (tờ ngày 21/09, đặt 22/09/2026). Lấy theo bản Excel 3 dòng — tờ giấy ký chỉ có 2 dòng đầu. Hàng về theo đợt.'
const NCC = '06060a46-9131-45ac-afb1-40240d7590bc' // CÔNG TY NHỰA SƠN TÍN PHÁT
const LSX = '02/26-27 - ROSCO'
const SO_DH = '3/2026-HG/STP'
const NGAY = '2026-09-22'
const GHI_CHU_DONG = '1/ 1950 ghế bank 3 · 2/ 5628 ghế bank 1'

const DONG = [
  { code: 'PKN0402', ten: 'Nút chân vuông 50 eru 8', spec: '50x50', dh: 7578, dm: 4, sl: 30312, gia: 1750, tt: 53_046_000 }, // prettier-ignore
  { code: 'PKN0289', ten: 'Tăng đơ phi 35x8 + Bulon 8x25, xi trắng', spec: '35×8 ly', dh: 7578, dm: 4, sl: 30312, gia: 1020, tt: 30_918_240 }, // prettier-ignore
  { code: 'NK-0336', ten: 'Nút vuông 40x40 cấy eru 6 (Thay đổi)', spec: '40x40', dh: 2126, dm: 4, sl: 8524, gia: 950, tt: 8_097_800 }, // prettier-ignore
]
const vn = (x: number) => x.toLocaleString('vi-VN')

async function main() {
  for (const d of DONG) {
    if (d.sl * d.gia !== d.tt) throw new Error(`${d.code}: SL × giá ≠ thành tiền tờ`)
    // Tờ dòng 3: 2.126 × 4 = 8.504 nhưng ghi 8.524 — điền ĐÚNG tờ, chị Nga soát.
    if (d.dh * d.dm !== d.sl) console.log(`  ! ${d.code}: SL ĐH × ĐM = ${vn(d.dh * d.dm)} ≠ SL đặt ${vn(d.sl)} (giữ theo tờ)`)
  }
  const hang = DONG.reduce((s, d) => s + d.tt, 0)
  const vat = Math.round(hang * 0.08)
  if (hang !== 92_062_040 || vat !== 7_364_963)
    throw new Error(`lệch tờ: ${hang} / ${vat}`)
  console.log(`Tờ: ${vn(hang)} + VAT ${vn(vat)} = ${vn(hang + vat)} — khớp`)

  const sb = db()
  const { data: da } = await sb.from('supply_purchase_orders').select('code, status').eq('supplier_id', NCC).eq('supplier_doc_no', SO_DH).neq('status', 'cancelled') // prettier-ignore
  if (da?.length) return console.log(`ĐÃ CÓ: ${da.map((x) => `${x.code} (${x.status})`).join(', ')} — dừng.`) // prettier-ignore
  const { data: lsx } = await sb.from('production_orders').select('id, code, status').eq('code', LSX).single() // prettier-ignore
  if (!lsx) throw new Error(`không thấy lệnh ${LSX}`)
  const { data: mats } = await sb.from('warehouse_materials').select('id, code, name').in('code', DONG.map((d) => d.code)) // prettier-ignore
  const idOf = new Map((mats ?? []).map((x) => [x.code, x.id]))
  for (const d of DONG) {
    const x = (mats ?? []).find((y) => y.code === d.code)
    if (!x) throw new Error(`thiếu mã ${d.code}`)
    console.log(
      `  ${d.code.padEnd(8)} ${x.name}  ←  "${d.ten}" · ${vn(d.sl)} × ${vn(d.gia)}`,
    )
  }
  const nga = await usersRepo.findByEmail('kehoach1@hoanggia.de')
  const gd = await usersRepo.findByEmail('dien@hoanggia.de')
  if (!nga || !gd) throw new Error('thiếu tài khoản chị Nga / GĐ Điền')
  console.log(`Lệnh ${lsx.code} (${lsx.status}) · lập ${nga.name} · duyệt (ghi hộ) ${gd.name} · đặt 22/09/2026 → 'ordered'`) // prettier-ignore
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
      terms_quality: 'Đúng mẫu, đúng chuẩn loại như trên đơn hàng',
      terms_delivery_place: 'CÔNG TY TNHH SX-TM HOÀNG GIA - Lô C3, Cụm CN Cát Nhơn, Xã Xuân An, Gia Lai', // prettier-ignore
      terms_payment: 'Thanh toán công nợ cuối tháng',
      terms_invoice: 'Hóa đơn GTGT',
      terms_lead_time: 'Giao hàng theo kế hoạch, thời gian thông báo cụ thể sau',
      signer_role: 'NGƯỜI LẬP',
      lines: DONG.map((d) => ({
        material_id: idOf.get(d.code)!,
        spec: d.spec,
        material_grade: 'Nhựa màu đen',
        qty_demand: d.dh,
        dm_per_sp: d.dm,
        qty_ordered: d.sl,
        unit_price: d.gia,
        note: GHI_CHU_DONG,
      })),
    }),
  )
  const tn = await db().from('doc_notes').insert({ doc_type: 'po', doc_id: po.id, author_id: nga.id, audience: 'internal', body: TRAO_DOI }) // prettier-ignore
  if (tn.error) throw new Error(`Trao đổi: ${tn.error.message}`)

  // Ghi hộ vòng duyệt đã làm trên giấy — đúng như app tự ghi (submit → approve → gửi NCC).
  const at = (hm: string) => `${NGAY}T${hm}:00+07:00`
  const ev = await sb.from('approval_events').insert([
    { entity_type: 'po', entity_id: po.id, entity_code: po.code, action: 'submitted', actor_id: nga.id, created_at: at('07:55'), reason: 'Ghi hộ 14/12/2026 — đơn đã trình ký trên giấy.' }, // prettier-ignore
    { entity_type: 'po', entity_id: po.id, entity_code: po.code, action: 'approved', actor_id: gd.id, created_at: at('08:00'), reason: 'GĐ ký duyệt TRÊN GIẤY, đặt hàng 22/09/2026 — ghi hộ lên hệ thống 14/12/2026; giấy không ghi giờ (08:00 là giờ quy ước).' }, // prettier-ignore
  ])
  if (ev.error) throw new Error(`nhật ký duyệt: ${ev.error.message}`)
  const up = await sb
    .from('supply_purchase_orders')
    .update({
      supplier_doc_no: SO_DH,
      status: 'ordered',
      approved_by: gd.id,
      approved_at: at('08:00'),
      ordered_at: at('08:05'),
    }) // prettier-ignore
    .eq('id', po.id)
    .eq('status', 'draft')
  if (up.error) throw new Error(`cập nhật đơn: ${up.error.message}`)

  const { data: chk } = await sb.from('supply_purchase_orders').select('code, status, ordered_at, supplier_doc_no').eq('id', po.id).single() // prettier-ignore
  const { data: ls } = await sb.from('supply_purchase_order_lines').select('qty_ordered, unit_price').eq('po_id', po.id) // prettier-ignore
  const sum = (ls ?? []).reduce(
    (s, l) => s + Number(l.qty_ordered) * Number(l.unit_price),
    0,
  )
  console.log(`✓ ${chk?.code} · ${chk?.status} · ${chk?.supplier_doc_no} · đặt ${chk?.ordered_at} · ${ls?.length} dòng · tiền hàng ${vn(sum)}`) // prettier-ignore
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e)
    process.exit(1)
  },
)
