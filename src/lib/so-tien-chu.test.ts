import { describe, expect, it } from 'vitest'
import { docSo, soTienBangChu } from './so-tien-chu'

describe('docSo', () => {
  it('hàng đơn vị, chục', () => {
    expect(docSo(0)).toBe('không')
    expect(docSo(5)).toBe('năm')
    expect(docSo(10)).toBe('mười')
    expect(docSo(15)).toBe('mười lăm')
    expect(docSo(21)).toBe('hai mươi mốt')
    expect(docSo(25)).toBe('hai mươi lăm')
    expect(docSo(11)).toBe('mười một')
  })
  it('trăm, linh', () => {
    expect(docSo(105)).toBe('một trăm linh năm')
    expect(docSo(110)).toBe('một trăm mười')
    expect(docSo(300)).toBe('ba trăm')
  })
  it('nhóm giữa đọc đủ "không trăm"', () => {
    expect(docSo(1_005_000)).toBe('một triệu không trăm linh năm nghìn')
    expect(docSo(2_050)).toBe('hai nghìn không trăm năm mươi')
    expect(docSo(1_000_000)).toBe('một triệu')
  })
  it('tỷ', () => {
    expect(docSo(1_000_000_000)).toBe('một tỷ')
    expect(docSo(1_000_000_000_000)).toBe('một nghìn tỷ')
    expect(docSo(2_300_000_000)).toBe('hai tỷ ba trăm triệu')
  })
})

describe('soTienBangChu — hai phiếu của bản vẽ B0', () => {
  it('PXK-2026-0034', () => {
    expect(soTienBangChu(19_705_300)).toBe(
      'Mười chín triệu bảy trăm linh năm nghìn ba trăm đồng',
    )
  })
  it('PNK-2026-0268', () => {
    expect(soTienBangChu(139_168_000)).toBe(
      'Một trăm ba mươi chín triệu một trăm sáu mươi tám nghìn đồng',
    )
  })
  it('làm tròn, số 0, số âm', () => {
    expect(soTienBangChu(274_370.6)).toBe(
      'Hai trăm bảy mươi bốn nghìn ba trăm bảy mươi mốt đồng',
    )
    expect(soTienBangChu(0)).toBe('Không đồng')
    expect(soTienBangChu(-1000)).toBe('Âm một nghìn đồng')
  })
})
