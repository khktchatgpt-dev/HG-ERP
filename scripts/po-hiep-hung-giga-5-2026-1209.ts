/**
 * ĐƠN BAO BÌ — HIỆP HƯNG — LỆNH 01/26-27 - GIGA — nạp từ ảnh tờ đơn 09/12/2026.
 *
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/po-hiep-hung-giga-5-2026-1209.ts           # dò khô
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/po-hiep-hung-giga-5-2026-1209.ts --apply   # ghi
 *
 * Tờ: "Số ĐH 5-2026 HG/HH · LSX 1 - GiGa", đề ngày 09/12/2026, 20 dòng, VAT 8%,
 * tổng 122.338.161. SL ĐH khớp đúng lệnh: 270 bàn · 620 Bank I · 115 Bank II · 195 Bank III.
 *
 * Danh mục chưa có cỡ nào trên tờ → tạo mã theo nếp đơn Hiệp Hưng cũ của chị Nga
 * (PO-0089/0090): MỘT mã MỘT cỡ, tên = tên trên tờ + kích thước. Tấm lót cùng cỡ là một
 * mã dù tờ gọi "lót góc" / "lót cạnh" — vai trò ghi ở ghi chú dòng.
 * KTPB = phủ bì → không điền ô lọt lòng; m² thùng lấy THEO SỐ NCC (công thức Hiệp Hưng ≠
 * `cartonAreaM2`), m² tấm lót = D×R. Đơn giá ghi đúng tờ.
 * Đơn để NHÁP dưới tên chị Nga — chị soát rồi tự gửi duyệt.
 */
import { db } from '@/server/db'
import { posService } from '@/modules/dept/supply/pos.service'
import { poCreateSchema } from '@/modules/dept/supply/pos.schema'
import { materialsService } from '@/modules/dept/warehouse/warehouse.service'
import { usersRepo } from '@/modules/core/users/users.repo'

const APPLY = process.argv.includes('--apply')
const NCC = '16df80db-44c9-4766-b72b-cd85fd8a4f6b' // CÔNG TY TNHH HIỆP HƯNG
const LSX = '01/26-27 - GIGA'
const SO_DH = '5-2026 HG/HH'
const GROUP = 'Bao bì - đóng gói - tem nhãn'
const SUB_THUNG = 'Thùng carton'
const SUB_LOT = 'Tấm lót - chèn - góc bảo vệ'

type Mat = { key: string; name: string; unit: string; spec: string; sub: string }
const thung = (key: string, ten: string, kt: string, yc: string): Mat => ({
  key,
  name: `${ten} - KTPB ${kt}`,
  unit: 'Thùng',
  spec: `${kt} mm · ${yc} (phủ bì)`,
  sub: SUB_THUNG,
})
const lot = (kt: string): Mat => ({
  key: `lot${kt}`,
  name: `Tấm lót 3L ${kt}`,
  unit: 'Tấm',
  spec: `${kt} mm · B3-n1-b3`,
  sub: SUB_LOT,
})
const thanhV = (dai: number): Mat => ({
  key: `v${dai}`,
  name: `Thanh V5 50x50x${dai} dày 5mm`,
  unit: 'Thanh',
  spec: `50x50x${dai} mm · dày 5mm · ${String(dai / 1000).replace('.', ',')} m × 4.800 đ/m`,
  sub: SUB_LOT,
})

const MATS: Mat[] = [
  thung('ban', 'BB bàn GiGa', '960x660x220', '275LPS'),
  thung('chen', 'Hộp chèn 3 lớp', '575x140x140', 'B3-n1-b3'),
  thung('bank1', 'BB Ghế Bank 1 (20x80)', '775x735x400', '275LPS'),
  thung('bank2', 'BB Ghế Bank 2', '1340x805x400', '275LPS'),
  thung('bank3', 'BB Ghế Bank 3', '1275x790x505', '275LPS'),
  ...['400x250', '150x100', '700x200', '1300x200', '670x150', '1250x240', '1000x150', '920x150', '400x300'].map(lot), // prettier-ignore
  thanhV(390),
  thanhV(495),
]

// [STT tờ, mã khoá, cách mở, SL ĐH, SP/Crt, SL đặt, m², giá m², đơn giá, ghi chú]
type Dong = [number, string, string | null, number, number, number, number | null, number | null, number, string] // prettier-ignore
const DONG: Dong[] = [
  [1, 'ban', 'AD', 270, 1, 270, 3.2, 19800, 63360, '1/ 270 bàn GiGa'],
  [2, 'chen', 'NC', 270, 1, 270, 0.57, 8600, 4902, '1/ 270 bàn GiGa'],
  [3, 'bank1', 'ĐK', 620, 1, 620, 3.63, 19800, 71874, '1/ 620 ghế Bank 1'],
  [4, 'lot400x250', null, 620, 2, 1240, 0.1, 8600, 860, '1/ 620 ghế Bank 1'],
  [
    5,
    'lot150x100',
    null,
    620,
    14,
    8680,
    0.015,
    8600,
    129,
    'Tấm lót góc · 1/ 620 ghế Bank 1',
  ],
  [
    6,
    'lot700x200',
    null,
    620,
    4,
    2480,
    0.14,
    8600,
    1204,
    'Tấm lót cạnh · 1/ 620 ghế Bank 1',
  ],
  [7, 'v390', null, 620, 4, 2480, null, null, 1872, '1/ 620 ghế Bank 1'],
  [8, 'bank2', 'ĐK', 115, 1, 115, 5.4, 19800, 106920, '1/ 115 ghế Bank 2'],
  [9, 'lot1300x200', null, 115, 1, 115, 0.26, 8600, 2236, '1/ 115 ghế Bank 2'],
  [
    10,
    'lot150x100',
    null,
    115,
    4,
    460,
    0.015,
    8600,
    129,
    'Tấm lót góc · 1/ 115 ghế Bank 2',
  ],
  [11, 'lot670x150', null, 115, 6, 690, 0.1005, 8600, 864, '1/ 115 ghế Bank 2'],
  [12, 'v390', null, 115, 4, 460, null, null, 1872, '1/ 115 ghế Bank 2'],
  [13, 'bank3', 'ĐK', 195, 1, 195, 5.59, 19800, 110682, '1/ 195 ghế Bank 3'],
  [14, 'lot1250x240', null, 195, 1, 195, 0.3, 8600, 2580, '1/ 195 ghế Bank 3'],
  [
    15,
    'lot670x150',
    null,
    195,
    6,
    1170,
    0.1005,
    8600,
    864,
    'Tấm lót góc · 1/ 195 ghế Bank 3',
  ],
  [16, 'lot1000x150', null, 195, 2, 390, 0.15, 8600, 1290, '1/ 195 ghế Bank 3'],
  [17, 'lot920x150', null, 195, 3, 585, 0.138, 8600, 1187, '1/ 195 ghế Bank 3'],
  [18, 'lot150x100', null, 195, 2, 390, 0.015, 8600, 129, '1/ 195 ghế Bank 3'],
  [19, 'lot400x300', null, 195, 1, 195, 0.12, 8600, 1032, '1/ 195 ghế Bank 3'],
  [20, 'v495', null, 195, 4, 780, null, null, 2376, '1/ 195 ghế Bank 3'],
]

async function main() {
  for (const d of DONG) if (d[3] * d[4] !== d[5]) throw new Error(`STT ${d[0]}: SL ĐH × SP/Crt ≠ SL đặt`) // prettier-ignore
  const hang = DONG.reduce((s, d) => s + d[5] * d[8], 0)
  const vat = Math.round(hang * 0.08)
  if (hang !== 113_276_075 || vat !== 9_062_086 || hang + vat !== 122_338_161) throw new Error(`lệch tờ: ${hang} / ${vat}`) // prettier-ignore
  console.log(`Tiền hàng ${hang.toLocaleString('vi-VN')} + VAT 8% ${vat.toLocaleString('vi-VN')} = ${(hang + vat).toLocaleString('vi-VN')} — khớp tờ`) // prettier-ignore

  const sb = db()
  const { data: da } = await sb.from('supply_purchase_orders').select('code, status').eq('supplier_id', NCC).eq('supplier_doc_no', SO_DH).neq('status', 'cancelled') // prettier-ignore
  if (da?.length) return console.log(`ĐÃ CÓ: ${da.map((x) => `${x.code} (${x.status})`).join(', ')} — dừng.`) // prettier-ignore
  const { data: lsx } = await sb.from('production_orders').select('id, status').eq('code', LSX).single() // prettier-ignore
  if (!lsx) throw new Error(`không thấy lệnh ${LSX}`)
  const nga = await usersRepo.findByEmail('kehoach1@hoanggia.de')
  if (!nga) throw new Error('thiếu tài khoản chị Nga')

  // Mã đã có (lần chạy trước, hoặc ai đó vừa tạo) — khớp đúng tên trong nhóm.
  const { data: co } = await sb.from('warehouse_materials').select('id, code, name').eq('group_name', GROUP).in('name', MATS.map((m) => m.name)) // prettier-ignore
  const byName = new Map((co ?? []).map((m) => [m.name, m]))
  const idOf = new Map<string, string>()
  for (const m of MATS) {
    const old = byName.get(m.name)
    if (old) {
      idOf.set(m.key, old.id)
      console.log(`  dùng lại ${old.code.padEnd(8)} ${m.name}`)
    } else console.log(`  TẠO MỚI ${''.padEnd(8)} ${m.name} · ${m.unit} · ${m.spec}`)
  }
  console.log(`Lệnh ${LSX} (${lsx.status}) · NCC Hiệp Hưng · người lập ${nga.name}`)
  if (!APPLY) return console.log('Dò khô — thêm --apply để ghi.')

  for (const m of MATS) {
    if (idOf.has(m.key)) continue
    const c = await materialsService.create(nga, {
      name: m.name,
      unit: m.unit,
      spec: m.spec,
      group_name: GROUP,
      sub_group: m.sub,
    })
    idOf.set(m.key, c.id)
    console.log(`  + ${c.code} ${c.name}`)
  }

  const po = await posService.create(
    nga,
    poCreateSchema.parse({
      production_order_id: lsx.id,
      supplier_id: NCC,
      template: 'carton',
      currency: 'VND',
      vat_rate: 8,
      price_includes_vat: false,
      discount_amount: 0,
      terms_quality: 'Đúng định lượng, đúng quy cách, thùng không móp rách',
      terms_delivery_place: 'CÔNG TY TNHH SX-TM HOÀNG GIA - Lô C3, Cụm CN Cát Nhơn, Xã Xuân An, Gia Lai', // prettier-ignore
      terms_payment: 'Công nợ cuối tháng',
      terms_invoice: 'Hóa đơn GTGT',
      terms_lead_time: 'Từ 5 đến 7 ngày kể từ ngày nhận đơn',
      signer_role: 'NGƯỜI LẬP',
      note: 'Lập từ ảnh tờ đơn Excel "5-2026 HG/HH · LSX 1 - GiGa" (đề ngày 09/12/2026).',
      lines: DONG.map((d) => {
        const m = MATS.find((x) => x.key === d[1])!
        return {
          material_id: idOf.get(d[1])!,
          spec: m.spec,
          open_style: d[2],
          qty_demand: d[3],
          pcs_per_ctn: d[4],
          qty_ordered: d[5],
          area_m2: d[6],
          price_per_m2: d[7],
          carton_basis: 'ctn',
          unit_price: d[8],
          note: d[9],
        }
      }),
    }),
  )
  const e1 = await sb.from('supply_purchase_orders').update({ supplier_doc_no: SO_DH }).eq('id', po.id) // prettier-ignore
  if (e1.error) throw new Error(`số ĐH: ${e1.error.message}`)
  const { data: ls } = await sb.from('supply_purchase_order_lines').select('qty_ordered, unit_price').eq('po_id', po.id) // prettier-ignore
  const sum = (ls ?? []).reduce(
    (s, l) => s + Number(l.qty_ordered) * Number(l.unit_price),
    0,
  )
  console.log(
    `✓ ${po.code} (nháp) · ${ls?.length} dòng · tiền hàng ${sum.toLocaleString('vi-VN')}`,
  )
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e)
    process.exit(1)
  },
)
