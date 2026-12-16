/**
 * ĐƠN BAO BÌ — KIMPACK — LỆNH 01 + 02/26-27 - LAURA — nạp từ file Kimpack.xlsx (14/12/2026).
 *
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/po-kimpack-laura-4-2026-1214.ts           # dò khô
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/po-kimpack-laura-4-2026-1214.ts --apply   # ghi
 *
 * Tờ: "Số ĐH 4-2026 HG/KP · LSX 1 + 2 (Laura)", ngày 10/12/2026, 42 dòng (A16:A57), VAT 8%,
 * tiền hàng tờ 175.434.768 — THIẾU dòng thùng Imani T2 (ô SP/Crt trống nên SL đặt = 0, thành tiền 0);
 * đơn ERP đặt 40 thùng × 89.039,76 → tiền hàng 178.996.359. Giao hàng 20–25/12/2026 (chủ dự án nhắn 14/12 —
 * tờ ghi 18/12).
 *
 * Thay bản 12/12 dựng từ ảnh (chưa từng chạy --apply): file Excel là bản sau — bỏ Ghế Halli
 * lùn, bàn Halli 235 lên 1.450 bộ, thanh V tính theo mét (dài m × 4.200 / 4.800 đ/m).
 * Điền ĐÚNG tờ (giá + SL), chỗ nghi ngờ để chị Nga soát (xem nap-don-theo-to-excel).
 *
 * Nếp như đơn Hiệp Hưng GIGA (PO-0337): MỘT mã MỘT cỡ, tên = tên trên tờ + kích thước,
 * KTPB = phủ bì. Đơn giá = ô ĐƠN GIÁ của tờ giữ 2 số lẻ (cột DB numeric(18,2)).
 * Đơn để NHÁP dưới tên chị Nga — chị soát rồi tự gửi duyệt.
 *
 * 14/12 chiều: PO-0347 bị xoá → lập lại thành PO-2026-0352. Rồi chị Nga cập nhật file
 * "Kim pack 14-12.2026.xlsx": 62 dòng (A16:A77) — thêm 20 dòng (Bàn Syrid 100x60, Chân bàn
 * Amelia, Halson T1/T2, bàn Halli 175 T1/T2, ghế Halli lùn), ô Imani T2 điền 1/40, giao
 * 22–26/12/2026. Tiền hàng tờ 354.850.606.
 *   ... --apply --sua PO-2026-0352   # sửa đơn nháp đã có (thay trọn dòng), không lập đơn mới
 */
import { db } from '@/server/db'
import { posService } from '@/modules/dept/supply/pos.service'
import { poCreateSchema, poUpdateSchema } from '@/modules/dept/supply/pos.schema'
import { materialsService } from '@/modules/dept/warehouse/warehouse.service'
import { usersRepo } from '@/modules/core/users/users.repo'

const APPLY = process.argv.includes('--apply')
const SUA = process.argv.includes('--sua')
  ? process.argv[process.argv.indexOf('--sua') + 1]
  : null
/** Ghi chú NỘI BỘ → Trao đổi (doc_notes), KHÔNG vào po.note: po.note in lên phiếu gửi NCC. */
const TRAO_DOI =
  'Lập từ file Excel "Kimpack.xlsx" — Số ĐH 4-2026 HG/KP · LSX 1 + 2 (Laura), ngày 10/12/2026. Giao 20–25/12/2026 (tờ ghi 18/12).'
const TRAO_DOI_SUA =
  'Cập nhật theo file "Kim pack 14-12.2026.xlsx" (chị Nga sửa 14/12): thêm 20 dòng (Bàn Syrid 100x60, Chân bàn Amelia, Halson T1/T2, bàn Halli 175 T1/T2, ghế Halli lùn) → 62 dòng; giao 22–26/12/2026.'
const NCC = 'dff9cc95-e14d-4cdf-ad14-1fbc2ab33b71' // KIMPACK (bản đang dùng: PO-0185, 0337, 0344)
const LSX1 = '01/26-27 - LAURA'
const LSX2 = '02/26-27 - LAURA'
const SO_DH = '4-2026 HG/KP'
const GROUP = 'Bao bì - đóng gói - tem nhãn'
const SUB_THUNG = 'Thùng carton'
const SUB_LOT = 'Tấm lót - chèn - góc bảo vệ'

type Mat = { key: string; name: string; unit: string; spec: string; sub: string }
const thung = (key: string, ten: string, kt: string, yc = '175LBS'): Mat => ({
  key,
  name: `${ten} - KTPB ${kt}`,
  unit: 'Thùng',
  spec: yc ? `${kt} mm · ${yc} (phủ bì)` : `${kt} mm (phủ bì)`,
  sub: SUB_THUNG,
})
const lot = (lop: 3 | 5, kt: string): Mat => ({
  key: `l${lop}-${kt}`,
  name: `Tấm lót ${lop}L ${kt}`,
  unit: 'Tấm',
  spec: `${kt} mm · ${lop} lớp`,
  sub: SUB_LOT,
})
const thanh = (v: 3 | 5, dai: number, day: number): Mat => ({
  key: `v${v}-${dai}-${day}`,
  name: `Thanh V${v} ${v}0x${v}0x${dai} dày ${day}mm`,
  unit: 'Thanh',
  spec: `${v}0x${v}0x${dai} mm · dày ${day}mm`,
  sub: SUB_LOT,
})

/** Một dòng tờ: [mã khoá, cách mở, SL ĐH, SP/Crt, SL đặt, ô L (m² hoặc m), ô M (giá), ô N (đơn giá), sản phẩm, là thanh] */
type Dong = {
  k: string
  mo: string | null
  dh: number
  crt: number
  sl: number
  L: number
  M: number
  N: number
  sp: string
  thanh: boolean
}
const D: Dong[] = []
const MATS: Mat[] = []
const m = (x: Mat) => (MATS.some((y) => y.key === x.key) ? x.key : (MATS.push(x), x.key))
let sp = ''
const T = (key: string, ten: string, kt: string, mo: string, dh: number, crt: number, sl: number, L: number, N: number, yc = '175LBS') => { sp = ten.replace(/^BB /, ''); D.push({ k: m(thung(key, ten, kt, yc)), mo, dh, crt, sl, L, M: 14800, N, sp, thanh: false }) } // prettier-ignore
const Lt = (lop: 3 | 5, kt: string, dh: number, crt: number, sl: number, L: number, M: number, N: number) => D.push({ k: m(lot(lop, kt)), mo: null, dh, crt, sl, L, M, N, sp, thanh: false }) // prettier-ignore
const V = (v: 3 | 5, dai: number, day: number, dh: number, crt: number, sl: number, M: number, N: number) => D.push({ k: m(thanh(v, dai, day)), mo: null, dh, crt, sl, L: dai / 1000, M, N, sp, thanh: true }) // prettier-ignore

// Dòng 16–57 của sheet BB, đúng thứ tự tờ.
T('arm', 'BB Arm Chair', '1330x800x305', 'ĐK', 85, 1, 85, 4.9259, 72903.32)
V(5, 280, 3, 85, 4, 340, 4200, 1176)
Lt(3, '600x100', 85, 2, 170, 0.06, 8600, 516)
T('syrid', 'BB Syrid Middle', '1220x800x260', 'ĐK', 36, 1, 36, 4.4908, 66463.84)
V(3, 250, 3, 36, 4, 144, 4200, 1050)
Lt(3, '660x100', 36, 3, 108, 0.066, 8600, 567.6)
T('stool', 'BB ghế Halli Stool', '770x690x800', 'ĐK', 520, 4, 130, 4.56, 67488)
V(3, 670, 3, 520, 4, 2080, 4200, 2814)
V(3, 750, 3, 520, 4, 2080, 4200, 3150)
Lt(5, '300x100', 520, 2, 1040, 0.03, 12212, 366.36)
Lt(5, '300x120', 520, 2, 1040, 0.036, 12212, 439.632)
Lt(5, '180x140', 520, 1, 520, 0.0252, 12212, 307.7424)
Lt(3, '310x90', 520, 1, 520, 0.0279, 8600, 239.94)
Lt(3, '200x90', 520, 24, 12480, 0.018, 8600, 154.8)
Lt(3, '800x260', 520, 3, 1560, 0.208, 8600, 1788.8)
T('imani1', 'BB Imani - T1', '1930x780x360', 'ĐK', 40, 1, 40, 6.435, 95238)
V(5, 330, 5, 40, 4, 160, 4800, 1584)
Lt(5, '730x160', 40, 3, 120, 0.1168, 12212, 1426.3616)
Lt(3, '1500x130', 40, 2, 80, 0.195, 8600, 1677)
// Tờ để trống SP/Crt dòng này → SL đặt 0, tổng tờ không cộng dòng. Đặt 40 (1 thùng/bộ như mọi thùng ĐK, bản ảnh 12/12 cũng 40).
T('imani2', 'BB Imani - T2', '1880x790x290', 'ĐK', 40, 1, 40, 6.0162, 89039.76)
Lt(5, '1600x100', 40, 2, 80, 0.16, 12212, 1953.92)
V(5, 280, 5, 40, 4, 160, 4800, 1344)
D.push({ k: m({ key: 'chen5', name: 'Hộp chèn 5L - KTPB 600x60x60', unit: 'Thùng', spec: '600x60x60 mm · 5 lớp (phủ bì)', sub: SUB_THUNG }), mo: null, dh: 40, crt: 2, sl: 80, L: 0.2304, M: 12212, N: 2813.6448, sp, thanh: false }) // prettier-ignore
Lt(5, '230x180', 40, 2, 80, 0.0414, 12212, 505.5768)
T(
  'sy1',
  'BB Sygrid corner Sofa - T1',
  '1450x800x440',
  'ĐK',
  103,
  1,
  103,
  5.8166,
  86085.68,
)
V(5, 400, 3, 103, 4, 412, 4200, 1680)
Lt(3, '850x100', 103, 2, 206, 0.085, 8600, 731)
Lt(3, '250x100', 103, 3, 309, 0.025, 8600, 215)
Lt(3, '80x800', 103, 1, 103, 0.064, 8600, 550.4)
T('sy2', 'BB Sygrid corner Sofa - T2', '1610x810x585', 'ĐK', 103, 1, 103, 7.011, 103762.8)
V(5, 550, 3, 103, 4, 412, 4200, 2310)
Lt(5, '600x300', 103, 1, 103, 0.18, 12212, 2198.16)
Lt(3, '300x100', 103, 2, 206, 0.03, 8600, 258)
Lt(3, '1050x100', 103, 1, 103, 0.105, 8600, 903)
Lt(3, '800x100', 103, 2, 206, 0.08, 8600, 688)
T('b1', 'BB bàn Halli 235 - T1', '1230x960x110', 'AD', 1450, 1, 1450, 1.77, 26196)
Lt(5, '200x200', 1450, 4, 5800, 0.04, 12212, 488.48)
Lt(5, '250x100', 1450, 4, 5800, 0.025, 12212, 305.3)
V(5, 100, 5, 1450, 4, 5800, 4800, 480)
T('b2', 'BB bàn Halli 235 - T2', '810x810x100', 'AD', 1450, 1, 1450, 1.9292, 28552.16)
Lt(5, '500x100', 1450, 4, 5800, 0.05, 12212, 610.6)
Lt(3, '880x700', 1450, 2, 2900, 0.616, 12212, 7522.592)

// Dòng 58–77 — thêm ở file "Kim pack 14-12.2026.xlsx". SL ĐẶT + ĐƠN GIÁ đúng tờ.
// Chỗ tờ tự mâu thuẫn (ghi lại ở báo cáo cho chị Nga soát):
//   • dòng 69, 70, 76, 77: ô SP/Crt ghi 1 nhưng SL đặt gõ tay = SL ĐH × 4 (× 2) → lấy SL đặt, SP/Crt suy ngược.
//   • dòng 69: KTPB ghi 200x100 nhưng Dài × Rộng 200x200 và m² 0,04 → theo 200x200 (khớp giá).
//   • dòng 71: thanh V5 dưới bàn Halli 175 nhưng SL ĐH 1450 (của Halli 235) → đặt 5.800 như tờ.
//   • dòng 67: KTPB 760x750x360, ô Cao 290.
T('sy100', 'BB Bàn Syrid 100x60', '1120x640x115', 'AD', 131, 1, 131, 2.114, 31287.2, '')
D.push({ k: m({ key: 'chen5-520', name: 'Hộp chèn 5L - KTPB 520x60x60', unit: 'Thùng', spec: '520x60x60 mm · 5 lớp (phủ bì)', sub: SUB_THUNG }), mo: null, dh: 131, crt: 2, sl: 262, L: 0.2048, M: 12212, N: 2501.0176, sp, thanh: false }) // prettier-ignore
Lt(3, '200x100', 131, 4, 524, 0.02, 8600, 172)
Lt(5, '200x200', 131, 4, 524, 0.04, 12212, 488.48)
T('amelia', 'BB Chân bàn Amelia', '1520x280x110', 'AD', 200, 1, 200, 1.3962, 20663.76)
Lt(3, '1300x60', 200, 3, 600, 0.078, 8600, 670.8)
Lt(3, '650x100', 200, 3, 600, 0.065, 8600, 559)
Lt(3, '400x270', 200, 2, 400, 0.108, 8600, 928.8)
T('halson1', 'BB Halson - T1', '1425x700x360', 'AD', 185, 1, 185, 4.6534, 68870.32)
T('halson2', 'BB Halson - T2', '760x750x360', 'AD', 185, 1, 185, 2.8912, 42789.76)
T('h175-1', 'BB bàn Halli 175 - T1', '920x870x110', 'AD', 915, 1, 915, 2.3324, 34519.52)
Lt(5, '200x200', 915, 4, 3660, 0.04, 12212, 488.48)
Lt(5, '200x100', 915, 4, 3660, 0.02, 12212, 244.24)
V(5, 100, 5, 1450, 4, 5800, 4800, 480)
T('h175-2', 'BB bàn Halli 175 - T2', '790x750x100', 'AD', 915, 1, 915, 1.768, 26166.4)
Lt(3, '800x700', 915, 2, 1830, 0.56, 8600, 4816)
Lt(3, '450x100', 915, 4, 3660, 0.045, 8600, 387)
T('lun', 'BB Ghế Halli lùn', '560x560x460', 'AD', 1360, 1, 1360, 3.1212, 46193.76)
D.push({ k: m({ key: 'chen3-550', name: 'Hộp chèn 3L - KTPB 550x110x40', unit: 'Thùng', spec: '550x110x40 mm · 3 lớp (phủ bì)', sub: SUB_THUNG }), mo: null, dh: 1360, crt: 2, sl: 2720, L: 0.2394, M: 8600, N: 2058.84, sp, thanh: false }) // prettier-ignore
D.push({ k: m({ key: 'goc5-200x200x40', name: 'Lót góc vuông 5L 200x200x40', unit: 'Tấm', spec: '200x200x40 mm · 5 lớp', sub: SUB_LOT }), mo: null, dh: 1360, crt: 2, sl: 2720, L: 0.1568, M: 12212, N: 1914.8416, sp, thanh: false }) // prettier-ignore

/** Mã lập 12/12 dưới tên chưa ghi độ dày — dùng lại, không tạo trùng. */
const TEN_CU: Record<string, string> = { 'v5-100-5': 'Thanh V5 50x50x100' } // BB-0191
const vn = (x: number) => x.toLocaleString('vi-VN')

async function main() {
  if (D.length !== 62) throw new Error(`đếm ${D.length} dòng, tờ có 62`)
  for (const d of D) {
    const sl = d.k === 'stool' ? d.dh / d.crt : d.dh * d.crt
    if (sl !== d.sl) throw new Error(`${d.k}: SL đặt ${d.sl} ≠ ${sl}`)
  }
  const hang = D.reduce((s, d) => s + d.N * d.sl, 0)
  const vat = Math.round(hang * 0.08)
  // O78 = SUM(O16:O77) của "Kim pack 14-12.2026.xlsx".
  if (Math.abs(hang - 354_850_606.4912) > 0.01) throw new Error(`lệch tờ: ${hang} / ${vat}`) // prettier-ignore
  const gia = D.map((d) => Math.round(d.N * 100) / 100)
  const hangDb = D.reduce((s, d, i) => s + Math.round(d.sl * gia[i]), 0)
  console.log(`Tờ: tiền hàng ${vn(Math.round(hang))} + VAT 8% ${vn(vat)} = ${vn(Math.round(hang) + vat)} — khớp`) // prettier-ignore
  console.log(
    `Đơn ERP (SL × đơn giá 2 số lẻ): ${vn(hangDb)} · lệch ${hangDb - Math.round(hang)}`,
  )

  const sb = db()
  const { data: da } = await sb.from('supply_purchase_orders').select('id, code, status').eq('supplier_id', NCC).eq('supplier_doc_no', SO_DH).neq('status', 'cancelled') // prettier-ignore
  let suaId: string | null = null
  if (SUA) {
    const cu = da?.find((x) => x.code === SUA)
    if (!cu) throw new Error(`không thấy ${SUA} (Kimpack, số ĐH ${SO_DH})`)
    if (cu.status !== 'draft') throw new Error(`${SUA} đang ${cu.status} — chỉ sửa được đơn nháp`)
    suaId = cu.id
  } else if (da?.length) {
    return console.log(`ĐÃ CÓ: ${da.map((x) => `${x.code} (${x.status})`).join(', ')} — dừng (dùng --sua <mã> để sửa).`) // prettier-ignore
  }
  const { data: lsx } = await sb.from('production_orders').select('id, code, status').in('code', [LSX1, LSX2]) // prettier-ignore
  const l1 = lsx?.find((x) => x.code === LSX1)
  const l2 = lsx?.find((x) => x.code === LSX2)
  if (!l1 || !l2) throw new Error('không thấy đủ hai lệnh LAURA')
  const nga = await usersRepo.findByEmail('kehoach1@hoanggia.de')
  if (!nga) throw new Error('thiếu tài khoản chị Nga')

  const { data: co } = await sb.from('warehouse_materials').select('id, code, name').eq('group_name', GROUP).in('name', [...MATS.map((x) => x.name), ...Object.values(TEN_CU)]) // prettier-ignore
  const idOf = new Map<string, string>()
  let moi = 0
  for (const x of MATS) {
    const old = (co ?? []).find((c) => c.name === x.name || c.name === TEN_CU[x.key])
    if (old) {
      idOf.set(x.key, old.id)
    } else {
      moi++
      console.log(`  TẠO MỚI ${x.name} · ${x.unit} · ${x.spec}`)
    }
  }
  console.log(`${MATS.length} mã (${moi} mới) · ${D.length} dòng · lệnh ${l1.code} (${l1.status}) + ${l2.code} (${l2.status}) · người lập ${nga.name}${SUA ? ` · SỬA ${SUA}` : ''}`) // prettier-ignore
  if (!APPLY) return console.log('Dò khô — thêm --apply để ghi.')

  for (const x of MATS) {
    if (idOf.has(x.key)) continue
    const c = await materialsService.create(nga, { name: x.name, unit: x.unit, spec: x.spec, group_name: GROUP, sub_group: x.sub }) // prettier-ignore
    idOf.set(x.key, c.id)
    console.log(`  + ${c.code} ${c.name}`)
  }

  const payload = {
    production_order_id: l1.id,
    extra_lsx_ids: [l2.id],
    supplier_id: NCC,
    template: 'carton',
    currency: 'VND',
    vat_rate: 8,
    price_includes_vat: false,
    discount_amount: 0,
    expected_at: '2026-12-22',
    terms_quality: 'Đúng định lượng, đúng quy cách và kích thước; thùng vuông góc, in rõ, đúng nội dung. Hàng đại trà đúng 100% theo mẫu đã ký xác nhận; không rách, móp, ẩm mốc, lệch màu.', // prettier-ignore
    terms_delivery_place: 'CÔNG TY TNHH SX-TM HOÀNG GIA - Lô C3, Cụm CN Cát Nhơn, Xã Xuân An, Gia Lai', // prettier-ignore
    terms_payment: 'Công nợ cuối tháng',
    terms_invoice: 'Hóa đơn GTGT, phiếu xuất kho/phiếu giao hàng có xác nhận của hai bên',
    terms_lead_time: 'Giao hàng từ ngày 22/12 đến 26/12/2026',
    signer_role: 'NGƯỜI LẬP',
    lines: D.map((d, i) => {
      const x = MATS.find((y) => y.key === d.k)!
      return {
        material_id: idOf.get(d.k)!,
        spec: x.spec,
        open_style: d.mo,
        qty_demand: d.dh,
        pcs_per_ctn: d.crt,
        qty_ordered: d.sl,
        area_m2: d.thanh ? null : d.L,
        price_per_m2: d.thanh ? null : d.M,
        carton_basis: 'ctn',
        unit_price: gia[i],
        // Thuộc SP — phiếu in gom dòng thành nhóm theo tên này (lib/po-nhom-sp, 14/12).
        for_product: d.sp.replace(/^./, (c) => c.toUpperCase()),
      }
    }),
  }
  const po = suaId
    ? await posService.update(nga, suaId, poUpdateSchema.parse(payload))
    : await posService.create(nga, poCreateSchema.parse(payload))
  const tn = await db().from('doc_notes').insert({ doc_type: 'po', doc_id: po.id, author_id: nga.id, audience: 'internal', body: suaId ? TRAO_DOI_SUA : TRAO_DOI }) // prettier-ignore
  if (tn.error) throw new Error(`Trao đổi: ${tn.error.message}`)
  const e1 = await sb.from('supply_purchase_orders').update({ supplier_doc_no: SO_DH }).eq('id', po.id) // prettier-ignore
  if (e1.error) throw new Error(`số ĐH: ${e1.error.message}`)
  const { data: ls } = await sb.from('supply_purchase_order_lines').select('qty_ordered, unit_price').eq('po_id', po.id) // prettier-ignore
  const sum = (ls ?? []).reduce((s, l) => s + Math.round(Number(l.qty_ordered) * Number(l.unit_price)), 0) // prettier-ignore
  console.log(`✓ ${po.code} (nháp${suaId ? ', đã sửa' : ''}) · ${ls?.length} dòng · tiền hàng ${vn(sum)}`)
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e)
    process.exit(1)
  },
)
