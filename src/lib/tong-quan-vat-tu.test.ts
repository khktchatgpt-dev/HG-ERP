import { describe, expect, it } from 'vitest'
import { demRa } from './bang-ke-mua-sua'
import {
  conNgayToi,
  demNhomSp,
  mucCuaO,
  tongPhaiLam,
  tongQuanVtl,
} from './tong-quan-vat-tu'
import {
  demVtl,
  NGUON_HO_SO,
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

/**
 * Lệnh hai sản phẩm (ghế 100 cái, bàn 50 cái):
 *   bulong  — dùng CHUNG hai sản phẩm, cần 400 + 200, đặt 600 về 600        → đủ
 *   tán     — ghế, cần 100, đặt 40                                           → đặt thiếu
 *   vải     — ghế, nhóm VẢI, cần 100, đặt 100 về 30                          → chờ về
 *   thùng   — bàn, nhóm BAO BÌ, chưa gắn mã, đánh dấu Không so                → không so
 *   nẹp     — bàn, nhóm BAO BÌ, cần 50, chưa có đơn                          → chưa đặt
 *   keo     — bàn, dòng dựng từ ĐỊNH MỨC HỒ SƠ, chưa có đơn                  → chưa đặt
 */
const kq = tinhVatTuLenh({
  sps: [
    { id: 'ghe', code: 'G1', ten: 'IBIZA Ghế', sl: 100, maKhach: null, dvt: 'Cái' },
    { id: 'ban', code: 'B1', ten: 'IBIZA Bàn', sl: 50, maKhach: null, dvt: 'Cái' },
  ],
  needs: [
    need({ id: 'g-bul', product_id: 'ghe', name: 'Bulong', qty_per_product: 4 }),
    need({ id: 'g-tan', product_id: 'ghe', sort_order: 2, name: 'Tán' }),
    need({
      id: 'g-vai',
      product_id: 'ghe',
      sort_order: 3,
      group_name: 'VẢI',
      name: 'Vải',
    }),
    need({ id: 'b-bul', product_id: 'ban', name: 'Bulong', qty_per_product: 4 }),
    need({
      id: 'b-thung',
      product_id: 'ban',
      sort_order: 2,
      group_name: 'BAO BÌ',
      name: 'Thùng',
      no_compare: true,
      no_compare_reason: 'Mua theo bộ',
    }),
    need({
      id: 'b-nep',
      product_id: 'ban',
      sort_order: 3,
      group_name: 'BAO BÌ',
      name: 'Nẹp',
    }),
    need({
      id: 'b-keo',
      product_id: 'ban',
      sort_order: 4,
      group_name: 'HOÁ CHẤT',
      name: 'Keo',
      source: NGUON_HO_SO,
    }),
  ],
  links: [
    link('g-bul', 'bul'),
    link('b-bul', 'bul'),
    link('g-tan', 'tan'),
    link('g-vai', 'vai'),
    link('b-nep', 'nep'),
    link('b-keo', 'keo'),
  ],
  mats: ['bul', 'tan', 'vai', 'nep', 'keo'].map(mat),
  dongDon: [
    dd({ line_id: 'l1', material_id: 'bul', qty: 600, ve: 600 }),
    dd({ line_id: 'l2', material_id: 'tan', qty: 40 }),
    dd({ line_id: 'l3', material_id: 'vai', qty: 100, ve: 30 }),
  ],
  lanVe: [],
  ton: new Map(),
})
const tq = tongQuanVtl(kq)
const hang = (id: string) => tq.hang.find((h) => h.id === id)!

describe('tongQuanVtl', () => {
  it('cột là các nhóm theo thứ tự gặp trên tờ sản phẩm', () => {
    expect(tq.nhom).toEqual(['NGŨ KIM', 'VẢI', 'BAO BÌ', 'HOÁ CHẤT'])
  })

  it('ô (sản phẩm × nhóm): còn phải đặt / tổng số vật tư của nhóm', () => {
    expect(hang('ghe').o['NGŨ KIM']).toMatchObject({
      n: 2,
      phaiDat: 1,
      chuaLo: 1,
      choVe: 0,
    })
    expect(hang('ghe').o['VẢI']).toMatchObject({ n: 1, phaiDat: 0, choVe: 1 })
    expect(hang('ban').o['BAO BÌ']).toMatchObject({ n: 2, phaiDat: 1, khongSo: 1 })
    expect(hang('ban').o['HOÁ CHẤT']).toMatchObject({ n: 1, phaiDat: 1, hs: 1 })
    // Nhóm sản phẩm không dùng: không có khoá — ô để trống, không phải "0/0".
    expect(hang('ban').o['VẢI']).toBeUndefined()
  })

  it('số của một sản phẩm lấy NGUYÊN từ ô lọc của tờ sản phẩm; các ô cộng lại bằng nó', () => {
    for (const s of kq.sp) {
      const h = hang(s.id)
      expect([h.soDong, h.con, h.chuaMa, h.choVe, h.khongSo]).toEqual([
        s.soDong,
        s.loc.con,
        s.loc.chua_ma,
        s.loc.cho_ve,
        s.loc.khong_so,
      ])
      const o = Object.values(h.o)
      expect(o.reduce((t, c) => t + c.n, 0)).toBe(s.soDong)
      expect(o.reduce((t, c) => t + c.phaiDat, 0)).toBe(s.loc.con)
      expect(o.reduce((t, c) => t + c.choVe, 0)).toBe(s.loc.cho_ve)
    }
    expect([hang('ghe').con, hang('ghe').soDong]).toEqual([1, 3])
    expect([hang('ban').con, hang('ban').soDong]).toEqual([2, 4])
  })

  it('hàng Cả lệnh đếm mỗi vật tư MỘT lần, bằng đúng ô lọc của tờ Cả lệnh', () => {
    const dem = demVtl(kq.vatTu)
    expect(tq.lenh.tong).toBe(kq.vatTu.length)
    expect(tq.lenh.con).toBe(dem.loc.con)
    expect(tq.lenh.chuaMa).toBe(dem.loc.chua_ma)
    // Ba ô việc cộng lại bằng ô Còn phải đặt: Tán (đặt thiếu) + Nẹp, Keo (có mã, chưa có đơn).
    expect(tq.lenh.viec).toEqual({ dat_them: 3, gui_nhap: 0, xem_ton: 0 })
    expect(tq.lenh.choVe).toBe(dem.loc.cho_ve)
    expect(tq.lenh.khongSo).toBe(dem.loc.khong_so)
    // Bulong dùng ở hai sản phẩm: hai dòng nhưng một vật tư.
    expect(tq.lenh.tong).toBe(6)
    expect(tq.lenh.o['NGŨ KIM']).toMatchObject({ n: 2, phaiDat: 1 })
    expect(tq.hang.reduce((t, h) => t + h.soDong, 0)).toBe(7)
  })

  it('dòng bảng kê chưa có mã: cùng vị từ với ô lọc của trang Bảng kê mua, bỏ dòng hồ sơ', () => {
    expect(tq.dongChuaMa).toEqual({ tong: 1, sp: [{ id: 'ban', n: 1 }] })
    const cuaBan = kq.dong.filter((d) => d.sp_id === 'ban' && d.nguonLoai !== NGUON_HO_SO)
    expect(demRa(cuaBan).chua_ma).toBe(1)
  })

  it('lệnh chưa có số cần: bảng rỗng, không ném lỗi', () => {
    const rong = tongQuanVtl({ sp: [], dong: [], vatTu: [] })
    expect(rong).toEqual({
      nhom: [],
      hang: [],
      lenh: {
        tong: 0,
        con: 0,
        viec: { dat_them: 0, gui_nhap: 0, xem_ton: 0 },
        chuaMa: 0,
        choVe: 0,
        khongSo: 0,
        o: {},
      },
      dongChuaMa: { tong: 0, sp: [] },
    })
  })

  it('vật tư chưa gắn mã: đếm riêng, không vào Còn phải đặt; ô chỉ còn dòng chưa gắn mã là chấm rỗng', () => {
    // Một sản phẩm, ba dòng: Ốc (chưa gắn mã) · Đệm (chưa gắn mã, nhóm khác) · Bulong (đủ).
    const k = tinhVatTuLenh({
      sps: [{ id: 'ghe', code: 'G1', ten: 'Ghế', sl: 10, maKhach: null, dvt: 'Cái' }],
      needs: [
        need({ id: 'oc', product_id: 'ghe', name: 'Ốc' }),
        need({ id: 'bul', product_id: 'ghe', sort_order: 2, name: 'Bulong' }),
        need({
          id: 'dem',
          product_id: 'ghe',
          sort_order: 3,
          group_name: 'NỆM',
          name: 'Đệm',
        }),
      ],
      links: [link('bul', 'bul')],
      mats: [mat('bul')],
      dongDon: [dd({ line_id: 'l1', material_id: 'bul', qty: 10, ve: 10 })],
      lanVe: [],
      ton: new Map(),
    })
    const t = tongQuanVtl(k)
    expect([t.lenh.con, t.lenh.chuaMa]).toEqual([0, 2])
    expect(t.lenh.viec).toEqual({ dat_them: 0, gui_nhap: 0, xem_ton: 0 })
    expect([t.hang[0].con, t.hang[0].chuaMa]).toEqual([0, 2])
    // NGŨ KIM: một đủ + một chưa gắn mã → không đỏ, không vàng, mà cũng không được xanh.
    expect(t.hang[0].o['NGŨ KIM']).toMatchObject({ n: 2, phaiDat: 0, chuaMa: 1 })
    expect(mucCuaO(t.hang[0].o['NGŨ KIM'])).toBe('')
    expect(mucCuaO(t.hang[0].o['NỆM'])).toBe('')
    // Số dòng bảng kê chưa có mã là số của trang Bảng kê mua — ở đây trùng số vật tư.
    expect(t.dongChuaMa.tong).toBe(2)
  })
})

describe('demNhomSp', () => {
  it('bỏ qua dòng không tìm thấy vật tư mức lệnh', () => {
    const m = demNhomSp(kq.dong.slice(0, 1), new Map())
    expect(m.size).toBe(0)
  })
})

describe('mucCuaO', () => {
  const o = (
    p: Partial<{
      n: number
      phaiDat: number
      chuaLo: number
      choVe: number
      khongSo: number
      khongDat: number
    }>,
  ) => ({
    n: 0,
    phaiDat: 0,
    chuaLo: 0,
    chuaMa: 0,
    choVe: 0,
    khongSo: 0,
    khongDat: 0,
    hs: 0,
    ...p,
  })
  it('chưa đặt nặng hơn có tồn / đơn nháp, rồi tới chờ về, rồi đủ', () => {
    expect(mucCuaO(o({ n: 3, phaiDat: 2, chuaLo: 1, choVe: 1 }))).toBe('stop')
    expect(mucCuaO(o({ n: 3, phaiDat: 1, choVe: 1 }))).toBe('wait')
    expect(mucCuaO(o({ n: 3, choVe: 1 }))).toBe('run')
    expect(mucCuaO(o({ n: 3 }))).toBe('done')
    expect(mucCuaO(o({ n: 3, khongSo: 1 }))).toBe('done')
  })
  it('không so được dòng nào, hoặc không có dòng: không chấm', () => {
    expect(mucCuaO(o({ n: 2, khongSo: 2 }))).toBe('')
    expect(mucCuaO(undefined)).toBe('')
  })
  it('dòng đã đánh dấu không phải đặt: không tính là việc, không tính là đủ', () => {
    expect(mucCuaO(o({ n: 2, khongDat: 2 }))).toBe('')
    expect(mucCuaO(o({ n: 3, khongSo: 1, khongDat: 2 }))).toBe('')
    expect(mucCuaO(o({ n: 3, khongDat: 1 }))).toBe('done')
    expect(mucCuaO(o({ n: 3, khongDat: 1, phaiDat: 1 }))).toBe('wait')
  })
})

describe('tongPhaiLam, conNgayToi', () => {
  it('cộng riêng từng đơn vị, không phân biệt hoa thường', () => {
    expect(
      tongPhaiLam([
        { sl: 8960, dvt: 'Cái' },
        { sl: 2240, dvt: 'cái' },
        { sl: 350, dvt: 'Bộ' },
      ]),
    ).toBe('11.200 cái · 350 bộ')
    expect(tongPhaiLam([{ sl: 5, dvt: null }])).toBe('5')
  })
  it('số ngày tới ngày xuất; âm là đã qua', () => {
    expect(conNgayToi('2027-03-17', '2026-12-25')).toBe(82)
    expect(conNgayToi('2026-12-20T00:00:00+07:00', '2026-12-25')).toBe(-5)
    expect(conNgayToi(null, '2026-12-25')).toBeNull()
  })
})
