import { describe, expect, it } from 'vitest'
import {
  cheDoBanDau,
  cheDoCua,
  chuPhanTram,
  chuXep,
  demDongVe,
  diemTre,
  dongVeCua,
  ghiChuMoiNhat,
  hangBay,
  hangVeBay,
  henCuaDon,
  muaGanNhat,
  nccGanNhat,
  nccGanNhatDon,
  phanTramThieu,
  tenNccGon,
  tongQuanVe,
  xemCuaCheDo,
  xepHieuLuc,
  xepHopLe,
  xepKe,
  type LocVe,
} from './che-do-vat-tu'
import { CHUA_AI } from './nguoi-mua-vat-tu'
import {
  demHang,
  hangCaLenh,
  hangCuaSp,
  LOC_TRONG,
  locHang,
  tonDuBu,
} from './vat-tu-san-pham'
import {
  tinhVatTuLenh,
  type VtlDongDon,
  type VtlGhiLenh,
  type VtlLink,
  type VtlNeed,
} from './vat-tu-theo-lenh'
import { chuLocVeXuat, toVeXuatVtl, toXuatVtl, yeuCauXuat } from './vat-tu-xuat'

const need = (p: Partial<VtlNeed> & { id: string; product_id: string }): VtlNeed => ({
  sort_order: 1,
  group_name: 'NGŨ KIM',
  name: p.id,
  spec: null,
  unit: 'cái',
  qty_per_product: 1,
  buy_unit: null,
  per_buy_unit: null,
  shared_name: null,
  no_compare: false,
  no_compare_reason: null,
  uncertain: false,
  source: 'file_bom',
  source_note: null,
  note: null,
  question: null,
  question_to: null,
  reviewed_at: null,
  reviewed_by_name: null,
  created_at: '2026-12-22T09:20:00+00:00',
  updated_at: '2026-12-22T09:20:00+00:00',
  ...p,
})
const link = (need_id: string, material_id: string): VtlLink => ({
  need_id,
  material_id,
  spec_match: null,
  is_suggestion: false,
})
const dd = (p: Partial<VtlDongDon> & { line_id: string }): VtlDongDon => ({
  po_id: 'po1',
  po_code: 'PO-2026-0086',
  status: 'confirmed',
  ngay: '2026-09-23',
  ncc: null,
  material_id: 'm1',
  ten: 'Bulon',
  dvt: 'Con',
  nhom: 'Bu lông',
  spec: null,
  qty: 0,
  ve: 0,
  closed: false,
  ...p,
})
const mat = (id: string) => ({
  id,
  code: id.toUpperCase(),
  name: id,
  unit: 'cái',
  nhom: null,
})
const ghi = (p: Partial<VtlGhiLenh> & { id: string; khoa: string }): VtlGhiLenh => ({
  loai: 'note',
  noiDung: '',
  tenVt: '',
  aiId: null,
  ai: 'A',
  luc: '2026-12-20T02:00:00+00:00',
  ...p,
})

const HOM_NAY = '2026-12-25'
const OC_VIT = 'CÔNG TY TNHH SX TM ỐC VÍT SÀI GÒN'
const VAI_VIET = 'Công ty Cổ phần Vải Việt'

/**
 * Lệnh hai sản phẩm (ghế 100 cái, bàn 50 cái):
 *   bulong — dùng CHUNG, cần 600, đặt 600 về 600                                → đủ
 *   tán    — ghế, HAI dòng bảng kê cùng mã (cần 200), đặt 40 về 0, Ốc Vít,
 *            hẹn 03/12 (quá 22 ngày)                                             → đặt thiếu 80%, TRỄ
 *   vải    — ghế, nhóm VẢI, cần 100, Vải Việt: đơn A đặt 60 về 30 không ghi hẹn,
 *            đơn B đặt 40 hẹn 31/12                                              → chờ về
 *   đệm    — ghế, nhóm VẢI, cần 100, chỉ có đơn NHÁP 100                         → đơn nháp, thiếu 100%
 *   xốp    — ghế, cần 100, chưa đặt, kho tồn 500                                 → kho có tồn, thiếu 100%
 *   thùng  — bàn, nhóm BAO BÌ, chưa gắn mã                                       → chưa gắn mã
 *   nẹp    — bàn, nhóm BAO BÌ, đánh dấu Không so                                 → không so
 *   dây    — bàn, nhóm BAO BÌ, cần 50, đặt 50 về 10, Ốc Vít, KHÔNG ghi ngày hẹn  → chờ về, chưa hẹn
 *   keo    — bàn, nhóm BAO BÌ, cần 50, đặt 45 về đủ 45                           → đặt thiếu 10%, không còn hàng chờ
 */
const kq = tinhVatTuLenh({
  sps: [
    { id: 'ghe', code: 'G1', ten: 'IBIZA Ghế', sl: 100, maKhach: null, dvt: 'Cái' },
    { id: 'ban', code: 'B1', ten: 'IBIZA Bàn', sl: 50, maKhach: null, dvt: 'Cái' },
  ],
  needs: [
    need({ id: 'g-bul', product_id: 'ghe', name: 'Bulong', qty_per_product: 4 }),
    need({
      id: 'g-vai',
      product_id: 'ghe',
      sort_order: 2,
      group_name: 'VẢI',
      name: 'Vải',
    }),
    need({ id: 'g-tan', product_id: 'ghe', sort_order: 3, name: 'Tán' }),
    need({
      id: 'g-dem',
      product_id: 'ghe',
      sort_order: 4,
      group_name: 'VẢI',
      name: 'Đệm',
    }),
    need({ id: 'g-tan2', product_id: 'ghe', sort_order: 5, name: 'Tán chân' }),
    need({ id: 'g-xop', product_id: 'ghe', sort_order: 6, name: 'Xốp' }),
    need({ id: 'b-bul', product_id: 'ban', name: 'Bulong', qty_per_product: 4 }),
    need({ id: 'b-thung', product_id: 'ban', sort_order: 2, group_name: 'BAO BÌ', name: 'Thùng' }), // prettier-ignore
    need({
      id: 'b-nep',
      product_id: 'ban',
      sort_order: 3,
      group_name: 'BAO BÌ',
      name: 'Nẹp',
      no_compare: true,
      no_compare_reason: 'Mua theo bộ',
    }),
    need({
      id: 'b-day',
      product_id: 'ban',
      sort_order: 4,
      group_name: 'BAO BÌ',
      name: 'Dây',
    }),
    need({
      id: 'b-keo',
      product_id: 'ban',
      sort_order: 5,
      group_name: 'BAO BÌ',
      name: 'Keo',
    }),
  ],
  links: [
    link('g-bul', 'bul'),
    link('b-bul', 'bul'),
    link('g-tan', 'tan'),
    link('g-tan2', 'tan'),
    link('g-vai', 'vai'),
    link('g-dem', 'dem'),
    link('g-xop', 'xop'),
    link('b-nep', 'nep'),
    link('b-day', 'day'),
    link('b-keo', 'keo'),
  ],
  mats: ['bul', 'tan', 'vai', 'dem', 'xop', 'nep', 'day', 'keo'].map(mat),
  dongDon: [
    dd({ line_id: 'l1', material_id: 'bul', qty: 600, ve: 600, hen: '2026-10-01' }),
    dd({ line_id: 'l2', po_id: 'po2', po_code: 'PO-2026-0100', ngay: '2026-11-10', ncc: OC_VIT, material_id: 'tan', qty: 40, hen: '2026-12-03' }), // prettier-ignore
    dd({ line_id: 'l3', po_id: 'poA', po_code: 'PO-2026-0048', ngay: '2026-10-05', ncc: VAI_VIET, material_id: 'vai', qty: 60, ve: 30 }), // prettier-ignore
    dd({ line_id: 'l4', po_id: 'poB', po_code: 'PO-2026-0050', ngay: '2026-10-20', ncc: VAI_VIET, material_id: 'vai', qty: 40, hen: '2026-12-31' }), // prettier-ignore
    dd({ line_id: 'l5', po_id: 'poN', po_code: 'PO-2026-0400', status: 'draft', ncc: 'Hộ kinh doanh Mút Ba', material_id: 'dem', qty: 100, hen: '2026-12-01' }), // prettier-ignore
    dd({ line_id: 'l6', po_id: 'poD', po_code: 'PO-2026-0222', ngay: '2026-11-25', ncc: OC_VIT, material_id: 'day', qty: 50, ve: 10 }), // prettier-ignore
    dd({ line_id: 'l7', po_id: 'poK', po_code: 'PO-2026-0300', ngay: '2026-10-10', ncc: OC_VIT, material_id: 'keo', qty: 45, ve: 45, hen: '2026-11-01' }), // prettier-ignore
  ],
  lanVe: [
    { line_id: 'l1', ngay: '2026-10-02', qty: 600, phieu: 'PNK-2026-0001' },
    { line_id: 'l3', ngay: '2026-11-11', qty: 30, phieu: 'PNK-2026-0024' },
    { line_id: 'l6', ngay: '2026-12-01', qty: 10 },
    { line_id: 'l7', ngay: '2026-10-30', qty: 45, phieu: 'PNK-2026-0030' },
  ],
  ton: new Map([['xop', 500]]),
  ghiLenh: [
    ghi({ id: 'n2', khoa: 'ma:day', noiDung: 'Gọi 22/12: hẹn giao 28/12', luc: '2026-12-22T03:00:00+00:00' }), // prettier-ignore
    ghi({ id: 'n1', khoa: 'ma:day', noiDung: 'Chưa liên lạc được', luc: '2026-12-18T03:00:00+00:00' }), // prettier-ignore
  ],
})
const vt = (ten: string) => kq.vatTu.find((v) => v.ten === ten)!
const caLenh = hangCaLenh(kq)
const ten = (ds: { v: { ten: string } }[]) => ds.map((h) => h.v.ten)
const VE_TRONG: LocVe = { nhom: '', q: '', hen: 'tat_ca' }

describe('dữ liệu mẫu', () => {
  it('hai dòng bảng kê cùng mã trong một sản phẩm là MỘT vật tư', () => {
    expect(kq.vatTu.filter((v) => v.ma[0]?.code === 'TAN')).toHaveLength(1)
    expect(vt('Tán').can).toBe(200)
    expect(hangCuaSp(kq, 'ghe').filter((h) => h.v.key === vt('Tán').key)).toHaveLength(2)
  })
  it('tình trạng đúng như đầu bài', () => {
    expect(vt('Tán').tt).toBe('dat_thieu')
    expect(vt('Vải').tt).toBe('cho_ve')
    expect(vt('Đệm').tt).toBe('don_nhap')
    expect(vt('Xốp').tt).toBe('chua_don_co_ton')
    expect(vt('Thùng').tt).toBe('chua_ma')
    expect(vt('Dây').tt).toBe('cho_ve')
    expect(vt('Keo').tt).toBe('dat_thieu')
  })
})

describe('chế độ xem', () => {
  it('suy từ ô tình trạng và cờ Hàng về', () => {
    expect(cheDoCua('con', false)).toBe('dat')
    expect(cheDoCua('chua_ma', false)).toBe('ma')
    expect(cheDoCua('tat_ca', false)).toBe('tat')
    expect(cheDoCua('du', false)).toBe('tat')
    expect(cheDoCua('con', true)).toBe('ve')
    expect(xemCuaCheDo('dat')).toBe('con')
    expect(xemCuaCheDo('ma')).toBe('chua_ma')
    expect(xemCuaCheDo('ve')).toBe('tat_ca')
    expect(xemCuaCheDo('tat')).toBe('tat_ca')
  })

  it('lúc mở: địa chỉ nói rõ thì theo địa chỉ, không dùng chế độ đã nhớ', () => {
    expect(cheDoBanDau({ xem: 'cho_ve', ve: false, coLoc: false }, 've')).toEqual({
      xem: 'cho_ve',
      ve: false,
    })
    expect(cheDoBanDau({ xem: 'con', ve: true, coLoc: false }, 'dat')).toEqual({
      xem: 'tat_ca',
      ve: true,
    })
  })

  it('lúc mở: địa chỉ mang bộ lọc khác (nhóm, ô tìm) mà không nói chế độ → Tất cả', () => {
    expect(cheDoBanDau({ xem: null, ve: false, coLoc: true }, 'dat')).toEqual({
      xem: 'tat_ca',
      ve: false,
    })
  })

  it('lúc mở: địa chỉ trần → chế độ đã nhớ; chưa nhớ hoặc nhớ sai → Tất cả', () => {
    expect(cheDoBanDau({ xem: null, ve: false, coLoc: false }, 've')).toEqual({
      xem: 'tat_ca',
      ve: true,
    })
    expect(cheDoBanDau({ xem: null, ve: false, coLoc: false }, 'dat')).toEqual({
      xem: 'con',
      ve: false,
    })
    for (const nho of [null, undefined, '', 'xyz'])
      expect(cheDoBanDau({ xem: null, ve: false, coLoc: false }, nho)).toEqual({
        xem: 'tat_ca',
        ve: false,
      })
  })
})

describe('cột của chế độ Cần đặt', () => {
  it('Thiếu % = Chưa đặt / Cần, đơn nháp không tính là đã đặt', () => {
    expect(phanTramThieu(vt('Tán'))).toBe(80)
    expect(phanTramThieu(vt('Keo'))).toBe(10)
    expect(phanTramThieu(vt('Đệm'))).toBe(100)
    expect(phanTramThieu(vt('Xốp'))).toBe(100)
    expect(phanTramThieu(vt('Bulong'))).toBe(0)
    expect(phanTramThieu(vt('Nẹp'))).toBeNull()
    expect(phanTramThieu({ can: 3, con: 1 })).toBe(33.3)
    expect(chuPhanTram(33.3)).toBe('33,3%')
    expect(chuPhanTram(100)).toBe('100%')
    expect(chuPhanTram(null)).toBe('')
  })

  it('nhà cung cấp gần nhất: đơn đã gửi trước, chỉ có đơn nháp thì lấy đơn nháp', () => {
    expect(nccGanNhat(vt('Tán'))).toEqual({
      ten: 'ỐC VÍT SÀI GÒN',
      day: OC_VIT,
      don: 'PO-2026-0100',
      nhap: false,
    })
    // Vải có hai đơn cùng nhà cung cấp: lấy đơn đặt sau (20/10).
    expect(nccGanNhat(vt('Vải'))?.don).toBe('PO-2026-0050')
    expect(nccGanNhat(vt('Đệm'))).toMatchObject({ ten: 'Mút Ba', nhap: true })
    expect(nccGanNhat(vt('Xốp'))).toBeNull()
    expect(nccGanNhat(vt('Thùng'))).toBeNull()
  })

  it('tên nhà cung cấp: bỏ loại hình, bỏ nốt phần ngành nghề còn sót sau chữ VÀ', () => {
    expect(tenNccGon('CÔNG TY TNHH SẢN XUẤT VÀ DỊCH VỤ TỔNG HỢP THANH THUÝ')).toBe(
      'THANH THUÝ',
    )
    expect(tenNccGon('Công ty TNHH Sản xuất và Thương mại Phúc Lâm')).toBe('Phúc Lâm')
    expect(tenNccGon('Công ty Cổ phần Vải Việt')).toBe('Vải Việt')
    expect(tenNccGon('Mút Xốp HÀ BẮC')).toBe('Mút Xốp HÀ BẮC')
    // Tên riêng mở đầu bằng "VÀ" mà không phải ngành nghề thì giữ nguyên.
    expect(tenNccGon('Công ty TNHH Và Cộng Sự')).toBe('Và Cộng Sự')
    // Chữ viết tắt ngành nghề chỉ bóc khi đứng thành TỪ riêng ("TMB" không phải "TM").
    expect(tenNccGon('Công ty TNHH Và TMB Việt')).toBe('Và TMB Việt')
    // Bóc hết thì giữ bản trước, không trả rỗng.
    expect(tenNccGon('Công ty TNHH Sản xuất và Thương mại')).not.toBe('')
    expect(tenNccGon(null)).toBe('')
  })

  it('ghi chú mới nhất của vật tư trong lệnh', () => {
    expect(ghiChuMoiNhat(vt('Dây'))?.noiDung).toBe('Gọi 22/12: hẹn giao 28/12')
    expect(ghiChuMoiNhat(vt('Tán'))).toBeNull()
  })
})

describe('bấm tiêu đề cột để xếp', () => {
  it('chế độ có thứ tự mặc định (Cần đặt: thiếu nhiều trước) — bấm đúng cột đó là đảo chiều rồi về mặc định', () => {
    expect(xepHieuLuc(null, 'dat')).toEqual({ cot: 'thieu', giam: true })
    const lan1 = xepKe(null, 'thieu', 'dat')
    expect(lan1).toEqual({ cot: 'thieu', giam: false })
    expect(xepKe(lan1, 'thieu', 'dat')).toBeNull()
  })

  it('cột khác: chiều đầu → chiều đảo → về mặc định', () => {
    const a = xepKe(null, 'ten', 'dat')
    expect(a).toEqual({ cot: 'ten', giam: false })
    const b = xepKe(a, 'ten', 'dat')
    expect(b).toEqual({ cot: 'ten', giam: true })
    expect(xepKe(b, 'ten', 'dat')).toBeNull()
    // Cột số: lần bấm đầu là lớn trước.
    expect(xepKe(null, 'con', 'tat')).toEqual({ cot: 'con', giam: true })
    // Ngày hẹn: lần bấm đầu là sớm (trễ nhất) trước.
    expect(xepKe(null, 'hen', 'tat')).toEqual({ cot: 'hen', giam: false })
  })

  it('đọc / viết trên địa chỉ; cột không có ở chế độ đang xem thì bỏ qua', () => {
    expect(chuXep({ cot: 'thieu', giam: true })).toBe('thieu.g')
    expect(xepHopLe('ten.t')).toEqual({ cot: 'ten', giam: false })
    expect(xepHopLe('ten')).toBeNull()
    expect(xepHopLe('abc.g')).toBeNull()
    expect(xepHopLe(undefined)).toBeNull()
    expect(chuXep(null)).toBeNull()
    // "tre" là cột của Hàng về — ở Cần đặt thì dùng mặc định của Cần đặt.
    expect(xepHieuLuc({ cot: 'tre', giam: true }, 'dat')).toEqual({
      cot: 'thieu',
      giam: true,
    })
    expect(xepHieuLuc({ cot: 'tre', giam: true }, 'tat')).toBeNull()
    expect(xepHieuLuc({ cot: 'ncc', giam: false }, 've')).toEqual({
      cot: 'tre',
      giam: true,
    })
  })
})

describe('hangBay — hàng vật tư đang bày', () => {
  it('Tất cả, không xếp: đúng thứ tự của tờ (còn hàng nhóm)', () => {
    const b = hangBay(caLenh, LOC_TRONG, null, HOM_NAY)
    expect(b.phang).toBe(false)
    expect(b.xep).toBeNull()
    expect(b.hang).toEqual(locHang(caLenh, LOC_TRONG, HOM_NAY))
  })

  it('Cần đặt: lưới phẳng, thiếu nhiều nhất trước; bằng nhau thì giữ thứ tự của tờ', () => {
    const b = hangBay(caLenh, { ...LOC_TRONG, xem: 'con' }, null, HOM_NAY)
    expect(b.phang).toBe(true)
    expect(b.xep).toEqual({ cot: 'thieu', giam: true })
    const tt = ten(b.hang)
    expect(tt.slice(2)).toEqual(['Tán', 'Keo'])
    expect([...tt.slice(0, 2)].sort()).toEqual(['Xốp', 'Đệm'].sort())
    const goc = ten(locHang(caLenh, { ...LOC_TRONG, xem: 'con' }, HOM_NAY))
    expect(tt.slice(0, 2)).toEqual(goc.filter((t) => t === 'Xốp' || t === 'Đệm'))
  })

  it('xếp theo tên, theo nhà cung cấp (ô trống đứng cuối ở cả hai chiều)', () => {
    const loc = { ...LOC_TRONG, xem: 'con' as const }
    expect(ten(hangBay(caLenh, loc, { cot: 'ten', giam: false }, HOM_NAY).hang)).toEqual([
      'Đệm',
      'Keo',
      'Tán',
      'Xốp',
    ])
    const tang = ten(hangBay(caLenh, loc, { cot: 'ncc', giam: false }, HOM_NAY).hang)
    const giam = ten(hangBay(caLenh, loc, { cot: 'ncc', giam: true }, HOM_NAY).hang)
    // Xốp chưa có đơn nào → không có nhà cung cấp → cuối ở cả hai chiều.
    expect(tang.at(-1)).toBe('Xốp')
    expect(giam.at(-1)).toBe('Xốp')
    expect(tang[0]).toBe('Đệm') // "Mút Ba" đứng trước "ỐC VÍT…"
    expect(giam.slice(0, 2).sort()).toEqual(['Keo', 'Tán'])
  })

  it('xếp theo hẹn về: có ngày (sớm trước) → chưa hẹn → không còn đơn chờ', () => {
    const b = hangBay(caLenh, LOC_TRONG, { cot: 'hen', giam: false }, HOM_NAY)
    expect(ten(b.hang).slice(0, 3)).toEqual(['Tán', 'Vải', 'Dây'])
    const nguoc = hangBay(caLenh, LOC_TRONG, { cot: 'hen', giam: true }, HOM_NAY)
    expect(ten(nguoc.hang).slice(0, 3)).toEqual(['Vải', 'Tán', 'Dây'])
  })

  it('mỗi hàng của tập lọc có mặt đúng một lần sau khi xếp', () => {
    const goc = locHang(caLenh, LOC_TRONG, HOM_NAY)
    const b = hangBay(caLenh, LOC_TRONG, { cot: 'con', giam: true }, HOM_NAY)
    expect(b.hang).toHaveLength(goc.length)
    expect(new Set(b.hang.map((h) => h.id))).toEqual(new Set(goc.map((h) => h.id)))
  })
})

describe('chế độ Hàng về', () => {
  const ve = dongVeCua(caLenh, HOM_NAY)

  it('hẹn của một đơn', () => {
    expect(henCuaDon({ hen: null }, HOM_NAY)).toEqual({ loai: 'chua_hen' })
    expect(henCuaDon({ hen: '2026-12-03' }, HOM_NAY)).toEqual({
      loai: 'tre',
      ngay: '2026-12-03',
      soNgay: 22,
    })
    expect(henCuaDon({ hen: HOM_NAY }, HOM_NAY)).toEqual({
      loai: 'con',
      ngay: HOM_NAY,
      soNgay: 0,
    })
  })

  it('mỗi vật tư trên mỗi đơn đã gửi còn chưa về đủ là một dòng', () => {
    expect(
      ve.map((r) => `${r.v.ten}|${r.don.po_code}|${r.chuaVe}|${r.hen.loai}`).sort(),
    ).toEqual(
      [
        'Dây|PO-2026-0222|40|chua_hen',
        'Tán|PO-2026-0100|40|tre',
        'Vải|PO-2026-0048|30|chua_hen',
        'Vải|PO-2026-0050|40|con',
      ].sort(),
    )
    // Đơn nháp (Đệm), đơn về đủ (Bulong, Keo) và vật tư chưa đặt không có dòng.
    expect(ve.some((r) => ['Đệm', 'Bulong', 'Keo', 'Xốp'].includes(r.v.ten))).toBe(false)
    expect(ve.find((r) => r.v.ten === 'Tán')).toMatchObject({
      ncc: 'ỐC VÍT SÀI GÒN',
      nccDay: OC_VIT,
    })
  })

  it('tờ sản phẩm: vật tư có hai dòng bảng kê chỉ tính một lần', () => {
    const ghe = dongVeCua(hangCuaSp(kq, 'ghe'), HOM_NAY)
    expect(ghe.map((r) => r.don.po_code).sort()).toEqual([
      'PO-2026-0048',
      'PO-2026-0050',
      'PO-2026-0100',
    ])
    // Tên bày là tên của dòng bảng kê ĐẦU của vật tư trên tờ đó.
    expect(ghe.find((r) => r.don.po_code === 'PO-2026-0100')?.ten).toBe('Tán')
    expect(dongVeCua(hangCuaSp(kq, 'ban'), HOM_NAY).map((r) => r.v.ten)).toEqual(['Dây'])
  })

  it('đếm: đơn theo mã đơn, vật tư theo vật tư', () => {
    expect(demDongVe(ve)).toEqual({
      dong: 4,
      vatTu: 3,
      vatTuTre: 1,
      don: 4,
      donTre: 1,
      donChuaHen: 2,
    })
    expect(demDongVe([])).toEqual({
      dong: 0,
      vatTu: 0,
      vatTuTre: 0,
      don: 0,
      donTre: 0,
      donChuaHen: 0,
    })
  })

  it('điểm trễ: quá hẹn → hẹn hôm nay → chưa ghi hẹn → còn hạn (gần trước)', () => {
    const d = [
      diemTre({ loai: 'tre', ngay: '', soNgay: 22 }),
      diemTre({ loai: 'tre', ngay: '', soNgay: 1 }),
      diemTre({ loai: 'con', ngay: '', soNgay: 0 }),
      diemTre({ loai: 'chua_hen' }),
      diemTre({ loai: 'con', ngay: '', soNgay: 1 }),
      diemTre({ loai: 'con', ngay: '', soNgay: 6 }),
    ]
    expect([...d].sort((a, b) => b - a)).toEqual(d)
  })

  it('mặc định: trễ nhiều nhất trước, gom theo nhà cung cấp, nhóm có dòng trễ nhất lên đầu', () => {
    const b = hangVeBay(ve, VE_TRONG, null)
    expect(b.nhom.map((g) => g.ncc)).toEqual(['ỐC VÍT SÀI GÒN', 'Vải Việt'])
    expect(b.nhom[0]).toMatchObject({ soDon: 2, treMax: 22, chuaHen: 1 })
    expect(b.nhom[0].ds.map((r) => r.v.ten)).toEqual(['Tán', 'Dây'])
    expect(b.nhom[1]).toMatchObject({ soDon: 2, treMax: 0, chuaHen: 1 })
    expect(b.nhom[1].ds.map((r) => r.don.po_code)).toEqual([
      'PO-2026-0048',
      'PO-2026-0050',
    ])
    // Thứ tự phẳng = thứ tự bày trên lưới (nút trước / sau của trang một vật tư đi theo).
    expect(b.dong.map((r) => r.don.po_code)).toEqual([
      'PO-2026-0100',
      'PO-2026-0222',
      'PO-2026-0048',
      'PO-2026-0050',
    ])
  })

  it('xếp theo số đơn: nhóm đi theo dòng đứng đầu', () => {
    const b = hangVeBay(ve, VE_TRONG, { cot: 'don', giam: false })
    expect(b.dong.map((r) => r.don.po_code)).toEqual([
      'PO-2026-0048',
      'PO-2026-0050',
      'PO-2026-0100',
      'PO-2026-0222',
    ])
    expect(b.nhom.map((g) => g.ncc)).toEqual(['Vải Việt', 'ỐC VÍT SÀI GÒN'])
  })

  it('lọc: đơn trễ hẹn, đơn chưa ghi hẹn, nhóm, ô tìm (số đơn, nhà cung cấp không dấu)', () => {
    const loc = (p: Partial<LocVe>) =>
      hangVeBay(ve, { ...VE_TRONG, ...p }, null).dong.map((r) => r.don.po_code)
    expect(loc({ hen: 'tre' })).toEqual(['PO-2026-0100'])
    expect(loc({ hen: 'chua_hen' }).sort()).toEqual(['PO-2026-0048', 'PO-2026-0222'])
    expect(loc({ nhom: 'VẢI' }).sort()).toEqual(['PO-2026-0048', 'PO-2026-0050'])
    expect(loc({ q: 'po-2026-0222' })).toEqual(['PO-2026-0222'])
    expect(loc({ q: 'oc vit' }).sort()).toEqual(['PO-2026-0100', 'PO-2026-0222'])
    // Tìm theo số đơn chỉ ra dòng của ĐƠN đó, không kéo theo đơn khác của cùng vật tư.
    expect(loc({ q: '0048' })).toEqual(['PO-2026-0048'])
    expect(loc({ q: 'khong co' })).toEqual([])
  })

  it('số của màn Tổng quan = số của chế độ Hàng về (cả lệnh và từng sản phẩm)', () => {
    const tq = tongQuanVe(kq, HOM_NAY)
    expect(tq.lenh).toEqual(demDongVe(ve))
    expect(tq.sp.ghe).toMatchObject({
      vatTu: 2,
      vatTuTre: 1,
      don: 3,
      donTre: 1,
      donChuaHen: 1,
    })
    expect(tq.sp.ban).toMatchObject({
      vatTu: 1,
      vatTuTre: 0,
      don: 1,
      donTre: 0,
      donChuaHen: 1,
    })
  })
})

describe('tồn kho đủ bù (bản rà 8 bước 6)', () => {
  it('chỉ vật tư CÒN PHẢI ĐẶT mà tồn kho ≥ phần chưa đặt', () => {
    expect(tonDuBu(vt('Xốp'))).toBe(true) // chưa đặt 100, kho tồn 500
    expect(tonDuBu(vt('Tán'))).toBe(false) // đặt thiếu, kho không có số tồn
    expect(tonDuBu(vt('Bulong'))).toBe(false) // đã đủ
    expect(tonDuBu({ tt: 'dat_thieu', ton: 99.99, con: 100 })).toBe(false)
    expect(tonDuBu({ tt: 'dat_thieu', ton: 100, con: 100 })).toBe(true)
    // Đang chờ hàng về thì không còn gì phải đặt — tồn nhiều cũng không tính.
    expect(tonDuBu({ tt: 'cho_ve', ton: 500, con: 0 })).toBe(false)
  })
  it('ô lọc và số trên ô đếm bằng cùng một vị từ', () => {
    const loc = locHang(caLenh, { ...LOC_TRONG, xem: 'con', duBu: true }, HOM_NAY)
    expect(ten(loc)).toEqual(['Xốp'])
    expect(demHang(caLenh, HOM_NAY).duBu).toBe(loc.length)
  })
})

describe('ô thông tin của trang Một vật tư (bản rà 8 bước 7)', () => {
  const don = (p: Record<string, unknown>) =>
    ({
      nhap: false,
      ngay: '2026-10-01',
      po_code: 'PO-1',
      ncc: 'A',
      gia: null,
      ...p,
    }) as never
  it('mua gần nhất: đơn ĐÃ GỬI mới nhất có ghi một đơn giá', () => {
    const v = {
      don: [
        don({ po_code: 'PO-1', ngay: '2026-10-01', gia: 1200 }),
        don({ po_code: 'PO-2', ngay: '2026-11-01', gia: null }), // đơn ghi nhiều giá
        don({ po_code: 'PO-3', ngay: '2026-12-01', gia: 900, nhap: true }), // đơn nháp
      ],
    }
    expect(muaGanNhat(v)?.po_code).toBe('PO-1')
    expect(muaGanNhat({ don: [] })).toBeNull()
  })
  it('đơn của nhà cung cấp gần nhất: đơn đã gửi trước, không có mới lấy đơn nháp', () => {
    expect(nccGanNhatDon(vt('Vải'))?.po_code).toBe('PO-2026-0050')
    expect(nccGanNhatDon(vt('Đệm'))?.po_code).toBe('PO-2026-0400')
    expect(nccGanNhatDon(vt('Xốp'))).toBeNull()
  })
})

describe('xuất theo chế độ xem (bản rà 8 bước 8)', () => {
  it('đọc bộ lọc từ địa chỉ theo đúng luật của màn', () => {
    expect(yeuCauXuat({}, kq.vatTu)).toMatchObject({
      ve: false,
      coLoc: false,
      mua: null,
      tenMua: '',
      loc: { xem: 'tat_ca', viec: null, tre: false, duBu: false },
    })
    // Việc và "tồn đủ bù" chỉ có nghĩa trong ô Còn phải đặt.
    expect(
      yeuCauXuat({ xem: 'con', viec: 'xem_ton', bu: '1' }, kq.vatTu).loc,
    ).toMatchObject({ xem: 'con', viec: 'xem_ton', duBu: true })
    expect(
      yeuCauXuat({ xem: 'cho_ve', viec: 'xem_ton', bu: '1' }, kq.vatTu).loc,
    ).toMatchObject({ xem: 'cho_ve', viec: null, duBu: false })
    // Hàng về: ô tình trạng và "trễ hẹn" theo vật tư không áp; lọc hẹn theo đơn.
    const ve = yeuCauXuat(
      { che: 've', xem: 'con', tre: '1', hen: 'tre', q: 'po' },
      kq.vatTu,
    )
    expect(ve).toMatchObject({
      ve: true,
      coLoc: true,
      loc: { xem: 'tat_ca', tre: false },
      locVe: { hen: 'tre', q: 'po' },
    })
    // Giá trị lạ trên địa chỉ bị bỏ qua, không làm hỏng bản xuất.
    expect(yeuCauXuat({ xem: 'la', hen: 'la', mua: 'la' }, kq.vatTu)).toMatchObject({
      mua: null,
      loc: { xem: 'tat_ca' },
      locVe: { hen: 'tat_ca' },
    })
    expect(yeuCauXuat({ mua: CHUA_AI }, kq.vatTu)).toMatchObject({
      mua: CHUA_AI,
      tenMua: 'chưa ai',
    })
  })

  it('tờ Hàng về: đúng dòng và thứ tự của màn, gom theo nhà cung cấp', () => {
    const t = toVeXuatVtl(kq, HOM_NAY, 'lenh', VE_TRONG)!
    expect(t).toMatchObject({ khoa: 'lenh', n: 4, tong: 4 })
    expect(t.dem).toEqual(demDongVe(dongVeCua(caLenh, HOM_NAY)))
    expect(t.nhom.map((g) => [g.ncc, g.soDon, g.hang.length])).toEqual([
      [OC_VIT, 2, 2],
      [VAI_VIET, 2, 2],
    ])
    expect(t.nhom[0].hang[0]).toMatchObject({
      don: 'PO-2026-0100',
      ma: 'TAN',
      ten: 'Tán',
      chuaVe: 40,
      ngayDat: '10/11/2026',
      hen: '03/12/2026',
      tre: 22,
    })
    // Đơn chưa ghi hẹn: ô hẹn trống, không có số ngày trễ; ghi chú mới nhất của lệnh đi kèm.
    expect(t.nhom[0].hang[1]).toMatchObject({ don: 'PO-2026-0222', hen: '', tre: null })
    expect(t.nhom[0].hang[1].ghiMoi).toContain('Gọi 22/12: hẹn giao 28/12')
  })

  it('bộ lọc, tờ sản phẩm và người mua đi theo', () => {
    const tre = toVeXuatVtl(kq, HOM_NAY, 'lenh', { ...VE_TRONG, hen: 'tre' })!
    expect([tre.n, tre.tong]).toEqual([1, 4])
    expect(chuLocVeXuat({ nhom: 'Bao bì', q: ' po ', hen: 'chua_hen' })).toBe(
      'đơn chưa ghi hẹn · nhóm Bao bì · tìm “po”',
    )
    expect(chuLocVeXuat(VE_TRONG)).toBe('')
    const ban = toVeXuatVtl(kq, HOM_NAY, 'ban', VE_TRONG)!
    expect(ban.nhom.flatMap((g) => g.hang.map((h) => h.ten))).toEqual(['Dây'])
    expect(toVeXuatVtl(kq, HOM_NAY, 'khong-co', VE_TRONG)).toBeNull()
    // Đơn mẫu không ghi người phụ trách: mọi dòng thuộc "Chưa ai".
    expect(toVeXuatVtl(kq, HOM_NAY, 'lenh', VE_TRONG, CHUA_AI)!.n).toBe(4)
    expect(
      toVeXuatVtl(kq, HOM_NAY, 'lenh', VE_TRONG, '11111111-1111-4111-8111-111111111111')!
        .n,
    ).toBe(0)
  })

  it('bảng vật tư mang ghi chú mới nhất, nhà cung cấp gần nhất', () => {
    const [lenh] = toXuatVtl(kq, HOM_NAY, 'lenh')
    const hang = lenh.nhom.flatMap((g) => g.hang)
    const day = hang.find((h) => h.ten === 'Dây')!
    expect(day.ghiMoi).toContain('Gọi 22/12: hẹn giao 28/12')
    expect(day.ncc).toBe(nccGanNhat(vt('Dây'))?.ten)
    expect(day.ncc).toBe('ỐC VÍT SÀI GÒN')
    expect(hang.find((h) => h.ten === 'Xốp')).toMatchObject({ ghiMoi: '', ncc: '' })
  })
})
