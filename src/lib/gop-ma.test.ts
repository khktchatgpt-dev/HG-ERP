import { describe, expect, it } from 'vitest'
import {
  cauDaGop,
  khongGiuDuoc,
  soDongChuyen,
  tenLuaChon,
  type GopChuyen,
  type GopMa,
} from './gop-ma'

const u0 = { po: 0, stock: 0, bom: 0, prices: 0, other: 0, de_nghi: 0 }
const ma = (o: Partial<GopMa> & Pick<GopMa, 'id' | 'code'>): GopMa => ({
  name: o.code,
  unit: 'Con',
  is_active: true,
  ton: 0,
  usage: u0,
  refs: { parts: 0, boms: 0 },
  dung: 0,
  ...o,
})

// Số đo thật 21/12/2026 (bản vẽ, bảng 6): SAT0193 Con 7.360 · SAT0194 Kg chưa dùng.
const sat0193 = ma({ id: 'a', code: 'SAT0193', unit: 'Con', ton: 7360, dung: 2 })
const sat0194 = ma({ id: 'b', code: 'SAT0194', unit: 'Kg', ton: 0, dung: 0 })

describe('khongGiuDuoc — luật ĐVT Q5', () => {
  it('giữ mã đã có số, mã khác ĐVT chưa dùng → được', () => {
    expect(khongGiuDuoc([sat0193, sat0194], 'a')).toBeNull()
  })
  it('giữ mã chưa dùng khác ĐVT → không, nói số nào đổi ĐVT', () => {
    expect(khongGiuDuoc([sat0193, sat0194], 'b')).toBe(
      'giữ SAT0194 (Kg) thì 7.360 Con của SAT0193 thành Kg',
    )
  })
  it('ĐVT chỉ khác hoa thường / khoảng trắng là cùng ĐVT', () => {
    const x = ma({ id: 'c', code: 'X', unit: ' con ', dung: 5, ton: 3 })
    expect(khongGiuDuoc([sat0193, x], 'c')).toBeNull()
  })
  it('mã đang ngừng dùng không làm mã giữ', () => {
    const x = ma({ id: 'c', code: 'X', is_active: false })
    expect(khongGiuDuoc([sat0193, x], 'c')).toBe('X đang ở Ngừng dùng')
  })
})

describe('tenLuaChon — Q1 tên trên đơn mua đứng đầu', () => {
  const bul0058 = ma({ id: 'k', code: 'BUL0058', name: 'Bulon 6x30x15' })
  const nk0039 = ma({ id: 'd', code: 'NK-0039', name: 'Bulon 6x30x15, 7 màu' })
  it('tên đơn đứng đầu, tên trùng không lặp', () => {
    const ds = tenLuaChon({
      ma: [bul0058, nk0039],
      keep: 'k',
      ten_don: { ten: 'Bulon 6x30x15', don: 'PO-2026-0290', ma: 'BUL0058' },
    })
    expect(ds.map((t) => [t.key, t.ten])).toEqual([
      ['don', 'Bulon 6x30x15'],
      ['d', 'Bulon 6x30x15, 7 màu'],
    ])
    expect(ds[0].ghi).toBe('tên đang in trên đơn mua PO-2026-0290')
  })
  it('chưa mã nào lên đơn → tên mã giữ đứng đầu', () => {
    const ds = tenLuaChon({ ma: [nk0039, bul0058], keep: 'k', ten_don: null })
    expect(ds[0]).toEqual({
      key: 'k',
      ten: 'Bulon 6x30x15',
      ghi: 'tên của BUL0058 (mã giữ)',
    })
  })
})

describe('soDongChuyen + cauDaGop', () => {
  // Đo 21/12: NK-0039 → 1 phiếu kho, 1 đợt kiểm, 2 định mức SP, 3 BOM lệnh = 7 (hàm gộp trả moved 7).
  const c: GopChuyen = {
    don_mua: { n: 0, ma: [] },
    so_kho: { n: 1, ma: [] },
    dot_kiem: { n: 1, ma: [] },
    dinh_muc_sp: { n: 2, ma: [] },
    bom_lenh: { n: 3, ma: [] },
    khac: {
      gia_ncc: 0,
      de_nghi: 0,
      lenh: 0,
      dinh_muc_khac: 0,
      lich_su_gia: 0,
      dvt_phu: 0,
    },
  }
  it('cộng đúng 7 dòng', () => expect(soDongChuyen(c)).toBe(7))
  it('câu báo xong', () => {
    expect(
      cauDaGop(
        {
          keep_code: 'BUL0058',
          drop_codes: ['NK-0039'],
          moved: 7,
          ton_chuyen: 94,
          name: 'Bulon 6x30x15',
        },
        714,
        'Con',
      ),
    ).toBe(
      'Đã gộp NK-0039 vào BUL0058 · 7 dòng chuyển sang · tồn 714 Con · tên giữ “Bulon 6x30x15”.',
    )
  })
})
