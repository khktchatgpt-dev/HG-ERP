import { describe, expect, it } from 'vitest'
import { dongVeCua } from './che-do-vat-tu'
import {
  CHUA_AI,
  demNguoiMua,
  demNguoiMuaVe,
  kqTheoNguoiMua,
  khoaMuaVt,
  locNguoiMua,
  locNguoiMuaVe,
  muaHopLe,
  nguoiMuaCua,
  nguoiTrenDon,
  tenGoiNguoiMua,
} from './nguoi-mua-vat-tu'
import { tongQuanVtl } from './tong-quan-vat-tu'
import { demHang, hangCaLenh, hangCuaSp, LOC_TRONG, locHang } from './vat-tu-san-pham'
import {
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
const NGA = { nguoi_id: 'u-nga', nguoi: 'Nguyễn Thị Nga' }
const HUY = { nguoi_id: 'u-huy', nguoi: 'Trần Văn Huy' }
const dd = (p: Partial<VtlDongDon> & { line_id: string }): VtlDongDon => ({
  po_id: 'po1',
  po_code: 'PO-2026-0001',
  status: 'confirmed',
  ngay: '2026-09-01',
  ncc: 'Công ty A',
  material_id: 'a',
  ten: 'A',
  dvt: 'cái',
  nhom: 'NGŨ KIM',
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
const HOM_NAY = '2026-12-26'

/**
 * Một sản phẩm ghế (100 cái) + một sản phẩm bàn (10 cái), cần 100 mỗi vật tư của ghế:
 *   a — đơn 1 (Nga, 01/09) đặt 50 chưa về + đơn 2 (Huy, 01/10) đặt 10 chưa về → của HUY
 *       (đơn gần nhất), nhưng dòng Hàng về của đơn 1 vẫn là của Nga
 *   b — đơn nháp 3 (Nga, 01/12) + đơn đã gửi 4 (Huy, 01/08) đặt 10               → của HUY
 *       (đơn đã gửi đứng trước đơn nháp dù cũ hơn)
 *   c — chỉ có đơn nháp 5 (Nga)                                                    → của NGA
 *   d — có mã, chưa có đơn                                                         → CHƯA AI
 *   e — chưa gắn mã                                                                → CHƯA AI
 *   f — bàn: đơn 6 không ghi người phụ trách, đặt đủ về đủ                         → CHƯA AI
 */
const kq = tinhVatTuLenh({
  sps: [
    { id: 'ghe', code: 'G1', ten: 'Ghế', sl: 100, maKhach: null, dvt: 'Cái' },
    { id: 'ban', code: 'B1', ten: 'Bàn', sl: 10, maKhach: null, dvt: 'Cái' },
  ],
  needs: [
    need({ id: 'n-a', product_id: 'ghe', name: 'A' }),
    need({ id: 'n-b', product_id: 'ghe', sort_order: 2, name: 'B' }),
    need({ id: 'n-c', product_id: 'ghe', sort_order: 3, name: 'C' }),
    need({ id: 'n-d', product_id: 'ghe', sort_order: 4, name: 'D' }),
    need({ id: 'n-e', product_id: 'ghe', sort_order: 5, name: 'E' }),
    need({ id: 'n-f', product_id: 'ban', name: 'F' }),
  ],
  links: [
    link('n-a', 'a'),
    link('n-b', 'b'),
    link('n-c', 'c'),
    link('n-d', 'd'),
    link('n-f', 'f'),
  ],
  mats: ['a', 'b', 'c', 'd', 'f'].map(mat),
  dongDon: [
    dd({ line_id: 'l1', qty: 50, hen: '2026-12-01', ...NGA }),
    dd({ line_id: 'l2', po_id: 'po2', po_code: 'PO-2026-0002', ngay: '2026-10-01', qty: 10, ...HUY }), // prettier-ignore
    dd({ line_id: 'l3', po_id: 'po3', po_code: 'PO-2026-0003', status: 'draft', ngay: '2026-12-01', material_id: 'b', qty: 100, ...NGA }), // prettier-ignore
    dd({ line_id: 'l4', po_id: 'po4', po_code: 'PO-2026-0004', ngay: '2026-08-01', material_id: 'b', qty: 10, ...HUY }), // prettier-ignore
    dd({ line_id: 'l5', po_id: 'po5', po_code: 'PO-2026-0005', status: 'draft', material_id: 'c', qty: 100, ...NGA }), // prettier-ignore
    dd({ line_id: 'l6', po_id: 'po6', po_code: 'PO-2026-0006', material_id: 'f', qty: 10, ve: 10 }), // prettier-ignore
  ],
  lanVe: [{ line_id: 'l6', ngay: '2026-10-02', qty: 10 }],
  ton: new Map([['d', 500]]),
  ghiLenh: [],
})
const vt = (ten: string) => kq.vatTu.find((v) => v.ten === ten)!
const caLenh = hangCaLenh(kq)
const tongN = (ds: { n: number }[]) => ds.reduce((s, x) => s + x.n, 0)

describe('tham số ?mua=', () => {
  it('nhận id người hoặc chua_ai, còn lại coi như không lọc', () => {
    expect(muaHopLe('0a1b2c3d-0000-4000-8000-000000000001')).toBe(
      '0a1b2c3d-0000-4000-8000-000000000001',
    )
    expect(muaHopLe(CHUA_AI)).toBe(CHUA_AI)
    expect(muaHopLe('abc')).toBeNull()
    expect(muaHopLe('')).toBeNull()
    expect(muaHopLe(undefined)).toBeNull()
  })
})

describe('người mua của một vật tư', () => {
  it('là người phụ trách đơn đã gửi gần nhất', () => {
    expect(nguoiMuaCua(vt('A'))).toEqual({ id: 'u-huy', ten: 'Trần Văn Huy' })
  })
  it('đơn đã gửi đứng trước đơn nháp, dù đơn nháp mới hơn', () => {
    expect(nguoiMuaCua(vt('B'))?.id).toBe('u-huy')
  })
  it('chỉ có đơn nháp thì lấy người phụ trách đơn nháp', () => {
    expect(nguoiMuaCua(vt('C'))?.id).toBe('u-nga')
  })
  it('chưa có đơn, chưa gắn mã, đơn không ghi người → chưa ai', () => {
    expect(nguoiMuaCua(vt('D'))).toBeNull()
    expect(nguoiMuaCua(vt('E'))).toBeNull()
    expect(nguoiMuaCua(vt('F'))).toBeNull()
    expect(khoaMuaVt(vt('D'))).toBe(CHUA_AI)
  })
})

describe('đếm theo người mua', () => {
  it('số của từng người cộng "Chưa ai" bằng tổng — tờ Cả lệnh', () => {
    const ds = demNguoiMua(caLenh)
    expect(ds).toEqual([
      { khoa: 'u-huy', ten: 'Trần Văn Huy', n: 2 },
      { khoa: 'u-nga', ten: 'Nguyễn Thị Nga', n: 1 },
      { khoa: CHUA_AI, ten: 'Chưa ai', n: 3 },
    ])
    expect(tongN(ds)).toBe(caLenh.length)
  })
  it('cũng bằng tổng trên tờ của một sản phẩm', () => {
    const ghe = hangCuaSp(kq, 'ghe')
    expect(tongN(demNguoiMua(ghe))).toBe(ghe.length)
    expect(tongN(demNguoiMua(hangCuaSp(kq, 'ban')))).toBe(1)
  })
  it('"Chưa ai" không hiện khi không còn hàng nào chưa có người', () => {
    const ds = demNguoiMua(caLenh.filter((h) => nguoiMuaCua(h.v)))
    expect(ds.map((x) => x.khoa)).toEqual(['u-huy', 'u-nga'])
  })
  it('lọc theo người rồi đếm ô tình trạng: các phần cộng lại bằng bản không lọc', () => {
    const tat = demHang(caLenh, HOM_NAY).loc
    const phan = ['u-huy', 'u-nga', CHUA_AI].map(
      (m) => demHang(locNguoiMua(caLenh, m), HOM_NAY).loc,
    )
    for (const k of Object.keys(tat) as (keyof typeof tat)[])
      expect(phan.reduce((s, p) => s + p[k], 0)).toBe(tat[k])
  })
  it('không lọc thì trả nguyên danh sách', () => {
    expect(locNguoiMua(caLenh, null)).toBe(caLenh)
  })
})

describe('Hàng về theo người phụ trách đơn', () => {
  const ve = dongVeCua(caLenh, HOM_NAY)
  it('mỗi dòng là của người phụ trách ĐƠN ĐÓ, không phải người mua của vật tư', () => {
    expect(ve.map((r) => [r.v.ten, r.don.po_code, r.don.nguoi])).toEqual([
      ['A', 'PO-2026-0001', 'Nguyễn Thị Nga'],
      ['A', 'PO-2026-0002', 'Trần Văn Huy'],
      ['B', 'PO-2026-0004', 'Trần Văn Huy'],
    ])
  })
  it('số của từng người cộng lại bằng tổng số dòng', () => {
    const ds = demNguoiMuaVe(ve)
    expect(ds).toEqual([
      { khoa: 'u-huy', ten: 'Trần Văn Huy', n: 2 },
      { khoa: 'u-nga', ten: 'Nguyễn Thị Nga', n: 1 },
    ])
    expect(tongN(ds)).toBe(ve.length)
  })
  it('lọc theo người', () => {
    expect(locNguoiMuaVe(ve, 'u-nga').map((r) => r.don.po_code)).toEqual(['PO-2026-0001'])
    expect(locNguoiMuaVe(ve, CHUA_AI)).toEqual([])
    expect(locNguoiMuaVe(ve, null)).toBe(ve)
  })
})

describe('tên gọi', () => {
  it('lấy chữ cuối; trùng tên gọi thì cả hai bày họ tên đầy đủ', () => {
    const ten = tenGoiNguoiMua(nguoiTrenDon(kq.vatTu))
    expect(ten.get('u-nga')).toBe('Nga')
    expect(ten.get('u-huy')).toBe('Huy')
    const trung = tenGoiNguoiMua([
      { id: '1', ten: 'Nguyễn Thị Nga' },
      { id: '2', ten: 'Lê Nga' },
    ])
    expect(trung.get('1')).toBe('Nguyễn Thị Nga')
    expect(trung.get('2')).toBe('Lê Nga')
  })
})

describe('kết quả của lệnh thu về phần của một người — màn Tổng quan', () => {
  it('không lọc thì trả nguyên', () => {
    expect(kqTheoNguoiMua(kq, null)).toBe(kq)
  })
  it('chỉ còn vật tư, dòng của người đó; số từng sản phẩm đếm lại', () => {
    const k = kqTheoNguoiMua(kq, 'u-huy')
    expect(k.vatTu.map((v) => v.ten).sort()).toEqual(['A', 'B'])
    expect(k.dong.map((d) => d.ten).sort()).toEqual(['A', 'B'])
    const ghe = k.sp.find((s) => s.id === 'ghe')!
    expect(ghe.soDong).toBe(2)
    expect(ghe.soDongGoc).toBe(5)
    expect(Object.values(ghe.loc).reduce((s, x) => s + x, 0)).toBe(2)
  })
  it('các phần cộng lại bằng bản không lọc ở ô Còn phải đặt của màn Tổng quan', () => {
    const tat = tongQuanVtl(kq).lenh
    const phan = ['u-huy', 'u-nga', CHUA_AI].map(
      (m) => tongQuanVtl(kqTheoNguoiMua(kq, m)).lenh,
    )
    expect(phan.reduce((s, p) => s + p.tong, 0)).toBe(tat.tong)
    expect(phan.reduce((s, p) => s + p.con, 0)).toBe(tat.con)
    expect(phan.reduce((s, p) => s + p.chuaMa, 0)).toBe(tat.chuaMa)
  })
  it('sản phẩm người đó không có vật tư nào: locRong, không phải "chưa có số cần"', () => {
    const tq = tongQuanVtl(kqTheoNguoiMua(kq, 'u-nga'))
    const ban = tq.hang.find((h) => h.id === 'ban')!
    expect(ban.soDong).toBe(0)
    expect(ban.locRong).toBe(true)
    expect(tongQuanVtl(kq).hang.every((h) => !h.locRong)).toBe(true)
  })
  it('số trên màn Tổng quan bằng số của tờ Cả lệnh đã lọc cùng người', () => {
    const k = kqTheoNguoiMua(kq, 'u-huy')
    const o = locNguoiMua(caLenh, 'u-huy')
    expect(tongQuanVtl(k).lenh.con).toBe(
      locHang(o, { ...LOC_TRONG, xem: 'con' }, HOM_NAY).length,
    )
  })
})
