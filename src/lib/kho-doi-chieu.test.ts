import { describe, expect, it } from 'vitest'
import {
  CHON_DU_TRONG,
  chenhLechPhieu,
  dongChenhLech,
  lyDoDuPhieuCu,
  docLyDoDu,
  duGui,
  ghiChuLyDoDu,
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

describe('khối chênh lệch trên phiếu in', () => {
  it('dòng không dư không thiếu → không có hàng', () => {
    expect(dongChenhLech({ ma: 'A', dvt: 'Con', con: 10, nhan: 10, khong_tien: false, don_gia: 5, ly_do: null })).toBeNull() // prettier-ignore
  })
  it('thiếu: còn chờ, không phần dư, không lý do', () => {
    expect(dongChenhLech({ ma: 'A', dvt: 'Con', con: 720, nhan: 700, khong_tien: false, don_gia: 5, ly_do: 'x' })).toMatchObject({ du: 0, thieu: 20, tinh_tien: null, tien: null, ly_do: null }) // prettier-ignore
  })
  it('lý do phiếu cũ đọc từ ghi chú phiếu', () => {
    expect(lyDoDuPhieuCu('Giao đợt 2 · [Nhận vượt] NCC chạy dư · phần dư NCC không tính tiền')).toBe('NCC chạy dư') // prettier-ignore
    expect(lyDoDuPhieuCu('ghi chú')).toBeNull()
  })
  it('phiếu đã ghi: gộp dòng tách dư không tiền, giá lấy dòng tính tiền, lý do từ dấu dòng', () => {
    const lines = [
      { id: 'a1', po_line_id: 'p1', material_code: 'NK-0030', material_unit: 'Con', qty: 416, note: '[Lý do dư] NCC chạy dư' }, // prettier-ignore
      { id: 'a2', po_line_id: 'p1', material_code: 'NK-0030', material_unit: 'Con', qty: 84, note: '[Lý do dư] NCC chạy dư · [Dư không tính tiền]' }, // prettier-ignore
      { id: 'b1', po_line_id: 'p2', material_code: 'BUL0230', material_unit: 'Con', qty: 700, note: '[Lý do dư] Đơn đặt sai số' }, // prettier-ignore
      { id: 'c1', po_line_id: 'p3', material_code: 'NK-0062', material_unit: 'Con', qty: 700, note: null }, // prettier-ignore
      { id: 'd1', po_line_id: 'p4', material_code: 'NK-0013', material_unit: 'Con', qty: 5, note: null }, // prettier-ignore
    ]
    const con: Record<string, { con: number | null; khong_tien: boolean; la_du_khong_tien: boolean }> = {
      a1: { con: 416, khong_tien: true, la_du_khong_tien: false },
      a2: { con: null, khong_tien: true, la_du_khong_tien: true },
      b1: { con: 620, khong_tien: false, la_du_khong_tien: false },
      c1: { con: 720, khong_tien: false, la_du_khong_tien: false },
      d1: { con: 5, khong_tien: false, la_du_khong_tien: false },
    }
    const gia: Record<string, number> = { a1: 40, a2: 0, b1: 1950, c1: 5600, d1: 1 }
    const r = chenhLechPhieu(lines, (id) => con[id], (id) => gia[id] ?? null)
    expect(r).toEqual([
      { ma: 'NK-0030', dvt: 'Con', con: 416, nhan: 500, du: 84, thieu: 0, tinh_tien: false, tien: null, ly_do: 'NCC chạy dư' }, // prettier-ignore
      { ma: 'BUL0230', dvt: 'Con', con: 620, nhan: 700, du: 80, thieu: 0, tinh_tien: true, tien: 156_000, ly_do: 'Đơn đặt sai số' }, // prettier-ignore
      { ma: 'NK-0062', dvt: 'Con', con: 720, nhan: 700, du: 0, thieu: 20, tinh_tien: null, tien: null, ly_do: null }, // prettier-ignore
    ])
  })
})
