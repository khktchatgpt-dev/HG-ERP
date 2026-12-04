import { describe, expect, it } from 'vitest'
import {
  chanChon,
  chanGhi,
  chuanKyHieu,
  chuanSoHd,
  khoaHd,
  nhacDang,
  nhanHd,
  phieuDoiHd,
  type PhieuChon,
} from './hoa-don-ncc'

const p = (o: Partial<PhieuChon> & { doc_code: string }): PhieuChon => ({
  doc_id: o.doc_code,
  supplier_id: 'mt',
  supplier_name: 'MINH THẮNG',
  kind: 'in',
  invoice: null,
  ...o,
})

describe('chuẩn hoá', () => {
  it('đệm số hoá đơn toàn chữ số tới 8', () => {
    expect(chuanSoHd(' 418 ')).toBe('00000418')
    expect(chuanSoHd('00001207')).toBe('00001207')
    expect(chuanSoHd('123456789')).toBe('123456789')
    expect(chuanSoHd('AB-12')).toBe('AB-12')
    expect(chuanSoHd('  ')).toBeNull()
  })
  it('ký hiệu viết hoa, bỏ khoảng trắng', () => {
    expect(chuanKyHieu(' 1c26 tmt ')).toBe('1C26TMT')
    expect(chuanKyHieu('')).toBeNull()
  })
  it('khoá và nhãn', () => {
    expect(khoaHd({ symbol: null, no: '1' })).toBe('|1')
    expect(nhanHd({ symbol: '1C26TMT', no: '00001207' })).toBe('1C26TMT 00001207')
    expect(nhanHd({ symbol: null, no: '00001207' })).toBe('00001207')
  })
})

describe('nhắc dạng (không chặn)', () => {
  it('đúng dạng TT 78 thì im', () => {
    expect(nhacDang('1C26TMT', '00001207')).toBeNull()
    expect(nhacDang('C26TMT', '00001207')).toBeNull()
  })
  it('ký hiệu lạ, số không phải chữ số, thiếu ký hiệu', () => {
    expect(nhacDang('TDL', '00000418')).toMatch(/Ký hiệu/)
    expect(nhacDang('1C26TMT', 'AB-12')).toMatch(/1–8 chữ số/)
    expect(nhacDang(null, '00000418')).toMatch(/Chưa có ký hiệu/)
  })
})

describe('chặn lượt chọn', () => {
  it('một NCC, có phiếu nhập → được', () => {
    expect(chanChon([p({ doc_code: 'PNK-1' }), p({ doc_code: 'PNK-2' })])).toBeNull()
  })
  it('chỉ phiếu đảo → chặn', () => {
    expect(chanChon([p({ doc_code: 'PXK-5', kind: 'reversal' })])).toMatch(
      /Chưa chọn phiếu nhập/,
    )
  })
  it('lẫn hai NCC → chặn, nói tên', () => {
    const msg = chanChon([
      p({ doc_code: 'PNK-1' }),
      p({ doc_code: 'PNK-2', supplier_id: 'hp', supplier_name: 'HỒNG PHÁT' }),
    ])
    expect(msg).toMatch(/2 NCC/)
    expect(msg).toMatch(/HỒNG PHÁT/)
  })
  it('phiếu đảo đi kèm không tính là NCC thứ hai', () => {
    expect(
      chanChon([
        p({ doc_code: 'PNK-1' }),
        p({ doc_code: 'PXK-5', kind: 'reversal', supplier_id: 'khac' }),
      ]),
    ).toBeNull()
  })
})

describe('chặn form ghi', () => {
  const ds = [p({ doc_code: 'PNK-1' })]
  it('thiếu số / thiếu ngày', () => {
    expect(chanGhi({ ds, symbol: '1C26TMT', no: null, date: null })).toMatch(/số hoá đơn/)
    expect(chanGhi({ ds, symbol: '1C26TMT', no: '00000001', date: null })).toMatch(/ngày/)
  })
  it('đủ thì null', () => {
    expect(
      chanGhi({ ds, symbol: '1C26TMT', no: '00000001', date: '2026-10-31' }),
    ).toBeNull()
  })
})

describe('phiếu sẽ đổi hoá đơn', () => {
  it('chỉ phiếu đang mang hoá đơn KHÁC', () => {
    const cu = { symbol: '1C26TMT', no: '00000988', date: '2026-09-30' }
    const moi = { symbol: '1C26TMT', no: '00001207' }
    const ds = [
      p({ doc_code: 'PNK-1', invoice: cu }),
      p({ doc_code: 'PNK-2', invoice: { ...moi, date: '2026-10-31' } }),
      p({ doc_code: 'PNK-3' }),
    ]
    expect(phieuDoiHd(ds, moi).map((d) => d.doc_code)).toEqual(['PNK-1'])
  })
})
