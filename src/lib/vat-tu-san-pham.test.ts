import { describe, expect, it } from 'vitest'
import {
  chuaVeVtl,
  chuHenDon,
  chuHenVe,
  datThemVtl,
  demHang,
  duongDatThem,
  hangCaLenh,
  hangCuaSp,
  henVeVtl,
  khoaTheoThuTu,
  LOC_TRONG,
  locHang,
  soNgayToi,
} from './vat-tu-san-pham'
import {
  demVtl,
  tinhVatTuLenh,
  type VtlDongDon,
  type VtlLink,
  type VtlNeed,
} from './vat-tu-theo-lenh'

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

const HOM_NAY = '2026-12-25'

/**
 * Lệnh hai sản phẩm (ghế 100 cái, bàn 50 cái):
 *   bulong — dùng CHUNG, cần 600, đặt 600 về 600                               → đủ
 *   tán    — ghế, cần 100, đặt 40 (về 0), đơn hẹn 03/12 (đã qua 22 ngày)         → đặt thiếu, TRỄ
 *   vải    — ghế, nhóm VẢI, cần 100: đơn A đặt 60 về 30 không ghi hẹn,
 *            đơn B đặt 40 hẹn 31/12                                             → chờ về, còn 6 ngày
 *   đệm    — ghế, nhóm VẢI, cần 100, chỉ có đơn NHÁP 100                        → đơn nháp
 *   thùng  — bàn, nhóm BAO BÌ, chưa gắn mã                                      → chưa đặt, không đặt thêm được
 *   nẹp    — bàn, nhóm BAO BÌ, đánh dấu Không so                                → không so
 *   dây    — bàn, nhóm BAO BÌ, cần 50, đặt 50 về 10, đơn KHÔNG ghi ngày hẹn     → chờ về, chưa hẹn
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
    need({ id: 'b-bul', product_id: 'ban', name: 'Bulong', qty_per_product: 4 }),
    need({
      id: 'b-thung',
      product_id: 'ban',
      sort_order: 2,
      group_name: 'BAO BÌ',
      name: 'Thùng',
    }),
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
  ],
  links: [
    link('g-bul', 'bul'),
    link('b-bul', 'bul'),
    link('g-tan', 'tan'),
    link('g-vai', 'vai'),
    link('g-dem', 'dem'),
    link('b-nep', 'nep'),
    link('b-day', 'day'),
  ],
  mats: ['bul', 'tan', 'vai', 'dem', 'nep', 'day'].map(mat),
  dongDon: [
    dd({ line_id: 'l1', material_id: 'bul', qty: 600, ve: 600, hen: '2026-10-01' }),
    dd({
      line_id: 'l2',
      po_id: 'po2',
      po_code: 'PO-2026-0100',
      ncc: 'Công ty Ốc Vít Sài Gòn',
      material_id: 'tan',
      qty: 40,
      hen: '2026-12-03',
      gia: 1200,
    }),
    dd({ line_id: 'l3', po_id: 'poA', po_code: 'PO-2026-0048', material_id: 'vai', qty: 60, ve: 30 }), // prettier-ignore
    dd({
      line_id: 'l4',
      po_id: 'poB',
      po_code: 'PO-2026-0050',
      material_id: 'vai',
      qty: 40,
      hen: '2026-12-31',
    }),
    dd({ line_id: 'l5', po_id: 'poN', po_code: 'PO-2026-0400', status: 'draft', material_id: 'dem', qty: 100, hen: '2026-12-01' }), // prettier-ignore
    dd({ line_id: 'l6', po_id: 'poD', po_code: 'PO-2026-0222', material_id: 'day', qty: 50, ve: 10 }), // prettier-ignore
  ],
  lanVe: [
    { line_id: 'l1', ngay: '2026-10-02', qty: 600, phieu: 'PNK-2026-0001' },
    { line_id: 'l3', ngay: '2026-11-11', qty: 20, phieu: 'PNK-2026-0024' },
    { line_id: 'l3', ngay: '2026-11-20', qty: 10, phieu: 'PNK-2026-0042' },
    { line_id: 'l6', ngay: '2026-12-01', qty: 10 },
  ],
  ton: new Map([['thung', 0]]),
})
const vt = (ten: string) => kq.vatTu.find((v) => v.ten === ten)!

describe('henVeVtl — hẹn về của một vật tư', () => {
  it('lấy ngày hẹn sớm nhất của đơn đã gửi còn chưa về đủ', () => {
    expect(henVeVtl(vt('Tán'), HOM_NAY)).toEqual({
      loai: 'tre',
      ngay: '2026-12-03',
      soNgay: 22,
      soDon: 1,
    })
    // Vải: đơn A không ghi hẹn, đơn B hẹn 31/12 → lấy ngày của đơn B, đếm cả hai đơn.
    expect(henVeVtl(vt('Vải'), HOM_NAY)).toEqual({
      loai: 'con',
      ngay: '2026-12-31',
      soNgay: 6,
      soDon: 2,
    })
  })

  it('đơn đang về mà không đơn nào ghi ngày hẹn → chưa hẹn', () => {
    expect(henVeVtl(vt('Dây'), HOM_NAY)).toEqual({ loai: 'chua_hen', soDon: 1 })
  })

  it('về đủ, chưa đặt, hay chỉ có đơn nháp → không có hẹn (kể cả khi đơn nháp ghi ngày)', () => {
    expect(henVeVtl(vt('Bulong'), HOM_NAY).loai).toBe('khong')
    expect(henVeVtl(vt('Thùng'), HOM_NAY).loai).toBe('khong')
    expect(henVeVtl(vt('Đệm'), HOM_NAY).loai).toBe('khong')
  })

  it('chữ của ô', () => {
    expect(chuHenVe(henVeVtl(vt('Tán'), HOM_NAY))).toBe('03/12 trễ 22 ngày')
    expect(chuHenVe(henVeVtl(vt('Vải'), HOM_NAY))).toBe('31/12 còn 6 ngày')
    expect(chuHenVe(henVeVtl(vt('Vải'), '2026-12-31'))).toBe('31/12 hôm nay')
    expect(chuHenVe(henVeVtl(vt('Dây'), HOM_NAY))).toBe('chưa hẹn')
    expect(chuHenVe(henVeVtl(vt('Bulong'), HOM_NAY))).toBe('')
  })

  it('hẹn của từng đơn: đơn về đủ chỉ ghi ngày, không gọi là trễ', () => {
    const bul = vt('Bulong').don[0]
    expect(chuHenDon(bul, HOM_NAY)).toEqual({ chu: '01/10', loai: 'khong' })
    const [a, b] = vt('Vải').don
    expect(chuHenDon(a, HOM_NAY)).toEqual({ chu: 'chưa hẹn', loai: 'chua_hen' })
    expect(chuHenDon(b, HOM_NAY)).toEqual({ chu: '31/12 còn 6 ngày', loai: 'con' })
  })

  it('soNgayToi qua tháng, qua năm', () => {
    expect(soNgayToi('2026-12-25', '2027-01-01')).toBe(7)
    expect(soNgayToi('2026-12-25', '2026-11-30')).toBe(-25)
  })
})

describe('chuaVeVtl + phiếu nhập + đơn giá', () => {
  it('Chưa về = Đã đặt − Đã về; cùng Chưa đặt và Đã về cộng lại bằng Cần', () => {
    const v = vt('Vải')
    expect(v.dat).toBe(100)
    expect(v.ve).toBe(30)
    expect(chuaVeVtl(v)).toBe(70)
    expect(v.ve + chuaVeVtl(v) + (v.con ?? 0)).toBe(v.can)
    // Đơn nháp không nằm trong Đã đặt nên cũng không nằm trong Chưa về.
    expect(chuaVeVtl(vt('Đệm'))).toBe(0)
  })

  it('phiếu nhập của vật tư: mỗi phiếu một dòng, cộng lại bằng Đã về', () => {
    const v = vt('Vải')
    expect(v.phieu).toEqual([
      { code: 'PNK-2026-0024', ngay: '2026-11-11', po_id: 'poA', po_code: 'PO-2026-0048', qty: 20 }, // prettier-ignore
      { code: 'PNK-2026-0042', ngay: '2026-11-20', po_id: 'poA', po_code: 'PO-2026-0048', qty: 10 }, // prettier-ignore
    ])
    expect(v.phieu.reduce((a, p) => a + p.qty, 0)).toBe(v.ve)
    // Dòng sổ không gắn phiếu vẫn kể, số phiếu để trống.
    expect(vt('Dây').phieu).toEqual([
      { code: null, ngay: '2026-12-01', po_id: 'poD', po_code: 'PO-2026-0222', qty: 10 },
    ])
  })

  it('đơn của vật tư mang ngày hẹn và đơn giá', () => {
    expect(vt('Tán').don[0]).toMatchObject({ hen: '2026-12-03', gia: 1200 })
    expect(vt('Dây').don[0]).toMatchObject({ hen: null, gia: null })
  })
})

describe('hàng của lưới', () => {
  it('tờ sản phẩm: mỗi dòng bảng kê một hàng, gom theo nhóm, giữ thứ tự bảng kê', () => {
    const ds = hangCuaSp(kq, 'ghe')
    expect(ds.map((h) => h.r!.ten)).toEqual(['Bulong', 'Tán', 'Vải', 'Đệm'])
    expect(ds.map((h) => h.nhom)).toEqual(['NGŨ KIM', 'NGŨ KIM', 'VẢI', 'VẢI'])
    // Số hàng = số dòng của sản phẩm trên màn Tổng quan.
    expect(ds.length).toBe(kq.sp.find((s) => s.id === 'ghe')!.soDong)
  })

  it('tờ Cả lệnh: mỗi vật tư một hàng, trong nhóm việc phải làm đứng trước', () => {
    const ds = hangCaLenh(kq)
    expect(ds.length).toBe(kq.vatTu.length)
    expect(ds.every((h) => h.r === null)).toBe(true)
    // NGŨ KIM: Tán (đặt thiếu) trước Bulong (đủ).
    expect(ds.filter((h) => h.nhom === 'NGŨ KIM').map((h) => h.v.ten)).toEqual(['Tán', 'Bulong']) // prettier-ignore
    // BAO BÌ: Thùng (chưa gắn mã) → Dây (chờ về) → Nẹp (không so).
    expect(ds.filter((h) => h.nhom === 'BAO BÌ').map((h) => h.v.ten)).toEqual(['Thùng', 'Dây', 'Nẹp']) // prettier-ignore
  })

  it('số trên ô lọc = cùng số với demVtl và với tóm tắt của sản phẩm', () => {
    const ghe = hangCuaSp(kq, 'ghe')
    expect(demHang(ghe, HOM_NAY).loc).toEqual(kq.sp.find((s) => s.id === 'ghe')!.loc)
    const lenh = hangCaLenh(kq)
    expect(demHang(lenh, HOM_NAY).loc).toEqual(demVtl(kq.vatTu).loc)
    expect(demHang(lenh, HOM_NAY)).toMatchObject({ tre: 1, chuaHen: 1 })
    // Ba việc cộng lại bằng ô Còn phải đặt: Tán (đặt thiếu) + Đệm (đơn nháp).
    const d = demHang(lenh, HOM_NAY)
    expect(d.viec).toEqual({ dat_them: 1, gui_nhap: 1, xem_ton: 0 })
    expect(d.viec.dat_them + d.viec.gui_nhap + d.viec.xem_ton).toBe(d.loc.con)
    // Thùng chưa gắn mã: ô riêng, không nằm trong Còn phải đặt.
    expect(d.loc.chua_ma).toBe(1)
  })

  it('lọc theo ô tình trạng, nhóm, trễ hẹn, ô tìm (mã, tên, số đơn, nhà cung cấp)', () => {
    const lenh = hangCaLenh(kq)
    const ten = (ds: typeof lenh) => ds.map((h) => h.v.ten)
    const loc = (p: Partial<typeof LOC_TRONG>) => ten(locHang(lenh, { ...LOC_TRONG, ...p }, HOM_NAY)) // prettier-ignore
    expect(loc({ xem: 'con' })).toEqual(['Tán', 'Đệm'])
    expect(loc({ xem: 'chua_ma' })).toEqual(['Thùng'])
    // Việc trong ô Còn phải đặt — số hàng bằng đúng số trên ô việc.
    expect(loc({ xem: 'con', viec: 'dat_them' })).toEqual(['Tán'])
    expect(loc({ xem: 'con', viec: 'gui_nhap' })).toEqual(['Đệm'])
    expect(loc({ xem: 'con', viec: 'xem_ton' })).toEqual([])
    // Ở ô khác thì việc không có nghĩa: bỏ qua, không lọc rỗng.
    expect(loc({ xem: 'cho_ve', viec: 'dat_them' })).toEqual(['Vải', 'Dây'])
    expect(loc({ xem: 'cho_ve' })).toEqual(['Vải', 'Dây'])
    expect(loc({ nhom: 'VẢI' })).toEqual(['Đệm', 'Vải'])
    expect(loc({ tre: true })).toEqual(['Tán'])
    expect(loc({ q: 'po-2026-0050' })).toEqual(['Vải'])
    expect(loc({ q: 'oc vit' })).toEqual(['Tán'])
    expect(loc({ q: 'BULONG' })).toEqual(['Bulong'])
    expect(loc({ xem: 'chua_ma', nhom: 'BAO BÌ', q: 'thung' })).toEqual(['Thùng'])
    expect(loc({})).toHaveLength(lenh.length)
  })

  it('khoá theo thứ tự: mỗi vật tư một lần', () => {
    const ghe = hangCuaSp(kq, 'ghe')
    expect(khoaTheoThuTu([...ghe, ...ghe])).toEqual(ghe.map((h) => h.v.key))
  })
})

describe('đặt thêm', () => {
  it('số đặt thêm = Chưa đặt, bằng mã đã chọn', () => {
    expect(datThemVtl(vt('Tán'))).toEqual({ duoc: true, ma: 'TAN', sl: 60, dvt: 'cái' })
  })

  it('nói lý do khi không đặt thêm được', () => {
    expect(datThemVtl(vt('Bulong'))).toEqual({ duoc: false, lyDo: 'Đã đặt đủ số cần' })
    expect(datThemVtl(vt('Nẹp'))).toEqual({ duoc: false, lyDo: 'Mua theo bộ' })
    expect(datThemVtl(vt('Thùng'))).toMatchObject({ duoc: false })
    expect((datThemVtl(vt('Thùng')) as { lyDo: string }).lyDo).toContain(
      'Chưa gắn mã kho',
    )
    // Đơn nháp đã giữ đủ phần còn thiếu: việc là gửi đơn nháp, không lập thêm.
    expect((datThemVtl(vt('Đệm')) as { lyDo: string }).lyDo).toContain(
      'Đơn nháp đã có 100',
    )
  })

  it('đã đánh dấu không phải đặt thì không đặt thêm, không vào đơn', () => {
    const v = { ...vt('Tán'), tt: 'khong_dat' as const }
    expect((datThemVtl(v) as { lyDo: string }).lyDo).toContain('không phải đặt')
    expect(duongDatThem('lsx-1', [v])).toBeNull()
  })

  it('đường sang Soạn đơn: lệnh + mã + số lượng, bỏ vật tư không đặt được', () => {
    const u = duongDatThem('lsx-1', [vt('Tán'), vt('Bulong'), vt('Thùng')])
    expect(u).toBe('/mua-hang/don/moi?lsx=lsx-1&vt=TAN&sl=60')
    expect(duongDatThem('lsx-1', [vt('Bulong')])).toBeNull()
    // Vải đặt đủ (100/100) nên không vào đơn; Tán vẫn vào.
    const hai = new URL('http://x' + duongDatThem('lsx-1', [vt('Vải'), vt('Tán')])!)
    expect(hai.searchParams.get('vt')).toBe('TAN')
  })
})
