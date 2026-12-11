import { describe, expect, it } from 'vitest'
import {
  CHON_DU_TRONG,
  docLyDoDu,
  duGui,
  ghiChuLyDoDu,
  ghiChuNhanVuot,
  kiemChonDu,
  lyDoChu,
  type ChonDu,
} from './kho-doi-chieu'

const du = [
  { po_line_id: 'l1', code: 'NK-0147', name: 'Vít 4x15' },
  { po_line_id: 'l2', code: 'BUL0230', name: 'Tán dù' },
]

describe('lyDoChu', () => {
  it('chưa chọn → rỗng; chọn sẵn → nhãn; Khác → chữ gõ', () => {
    expect(lyDoChu(CHON_DU_TRONG)).toBe('')
    expect(lyDoChu({ free: false, ly_do: 'dat_sai_so', khac: '' })).toBe('Đơn đặt sai số')
    expect(lyDoChu({ free: false, ly_do: 'khac', khac: '  NCC tặng  ' })).toBe('NCC tặng')
  })
})

describe('kiemChonDu — câu chặn nói đúng dòng và thiếu gì', () => {
  it('chưa chọn gì → dòng đầu, thiếu cả hai', () => {
    expect(kiemChonDu(du, {})).toEqual({
      po_line_id: 'l1',
      message: 'NK-0147 chưa chọn phần dư và lý do',
    })
  })
  it('dòng 1 đủ, dòng 2 thiếu tính tiền → trỏ dòng 2', () => {
    const chon: Record<string, ChonDu> = {
      l1: { free: false, ly_do: 'ncc_chay_du', khac: '' },
      l2: { free: null, ly_do: 'giao_bu', khac: '' },
    }
    expect(kiemChonDu(du, chon)).toEqual({
      po_line_id: 'l2',
      message: 'BUL0230 chưa chọn phần dư',
    })
  })
  it('Khác mà chưa gõ chữ → chặn', () => {
    const chon = { l1: { free: true, ly_do: 'khac', khac: ' ' } as ChonDu }
    expect(kiemChonDu(du.slice(0, 1), chon)?.message).toBe('NK-0147 chưa chọn chữ lý do')
  })
  it('đủ cả → null; không tính tiền là lựa chọn hợp lệ (false ≠ chưa chọn)', () => {
    const chon: Record<string, ChonDu> = {
      l1: { free: false, ly_do: 'dat_sai_so', khac: '' },
      l2: { free: true, ly_do: 'ncc_chay_du', khac: '' },
    }
    expect(kiemChonDu(du, chon)).toBeNull()
    expect(duGui(du, chon)).toEqual([
      { po_line_id: 'l1', free: false, reason: 'Đơn đặt sai số' },
      { po_line_id: 'l2', free: true, reason: 'NCC chạy dư' },
    ])
  })
})

describe('dấu lý do trên dòng sổ', () => {
  it('ghi rồi đọc lại được, giữ ghi chú người nhận ở trước', () => {
    const n = ghiChuLyDoDu('hàng hơi bẩn', 'Đơn đặt sai số')
    expect(n).toBe('hàng hơi bẩn · [Lý do dư] Đơn đặt sai số')
    expect(docLyDoDu(n)).toBe('Đơn đặt sai số')
  })
  it('đứng trước dấu dư không tính tiền vẫn đọc đúng', () => {
    expect(docLyDoDu('[Lý do dư] NCC chạy dư · [Dư không tính tiền]')).toBe('NCC chạy dư')
    expect(docLyDoDu('ghi chú thường')).toBeNull()
    expect(docLyDoDu(null)).toBeNull()
  })
})

describe('ghiChuNhanVuot', () => {
  it('liệt kê từng mã + lý do, đánh dấu phần không tính tiền', () => {
    expect(
      ghiChuNhanVuot([
        { ma: 'NK-0147', reason: 'Đơn đặt sai số', free: false },
        { ma: 'BUL0230', reason: 'NCC chạy dư', free: true },
      ]),
    ).toBe('[Nhận vượt] NK-0147: Đơn đặt sai số · BUL0230: NCC chạy dư (không tính tiền)')
    expect(ghiChuNhanVuot([])).toBeNull()
  })
})
