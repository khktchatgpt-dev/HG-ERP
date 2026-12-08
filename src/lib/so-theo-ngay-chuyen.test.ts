import { describe, expect, it } from 'vitest'
import { chuyenSoTheoNgay } from './so-theo-ngay-chuyen'

const T = '2026-12-08'
const c = (url: string) => {
  const [p, s = ''] = url.split('?')
  return chuyenSoTheoNgay(p, s ? `?${s}` : '', T)
}

describe('Sổ theo ngày / Sổ ngày cũ → Phiếu đã ghi', () => {
  it('?phieu= → trang của đúng phiếu đó, giữ lối tắt lập biên bản', () => {
    expect(c('/thongke/da-ghi?phieu=PBS-2026-1127')).toBe('/thongke/phieu/PBS-2026-1127')
    expect(c('/thongke/da-ghi?phieu=PBS-2026-1127&lap=1')).toBe(
      '/thongke/phieu/PBS-2026-1127?lap=1',
    )
    // Dán sổ từng gửi cả date lẫn phieu — phiếu thắng.
    expect(c('/thongke/da-ghi?date=2026-12-05&phieu=PBS-2026-1127')).toBe(
      '/thongke/phieu/PBS-2026-1127',
    )
    expect(c('/thongke/da-ghi?phieu=PBS%201')).toBe('/thongke/phieu/PBS%201')
  })

  it('?date= → danh sách phiếu của đúng ngày đó, mang theo tổ + công đoạn', () => {
    expect(c('/thongke/da-ghi?date=2026-12-05')).toBe(
      '/thongke/phieu?tu=2026-12-05&den=2026-12-05',
    )
    expect(c('/thongke/da-ghi?date=2026-09-08&to=to-han&cd=han')).toBe(
      '/thongke/phieu?tu=2026-09-08&den=2026-09-08&to=to-han&cd=han',
    )
  })

  it('to=all (mọi tổ) của màn cũ = không lọc tổ', () => {
    expect(c('/thongke/da-ghi?date=2026-09-09&to=all&cd=han')).toBe(
      '/thongke/phieu?tu=2026-09-09&den=2026-09-09&cd=han',
    )
  })

  it('không tham số / ngày sai dạng → hôm nay, như mặc định màn cũ', () => {
    expect(c('/thongke/da-ghi')).toBe('/thongke/phieu?tu=2026-12-08&den=2026-12-08')
    expect(c('/thongke/da-ghi?date=hom-qua')).toBe(
      '/thongke/phieu?tu=2026-12-08&den=2026-12-08',
    )
  })

  it('màn "Sổ ngày & chốt sổ" (gỡ ở Bước 2) cũng về đây', () => {
    expect(c('/thongke/ngay')).toBe('/thongke/phieu?tu=2026-12-08&den=2026-12-08')
    expect(c('/thongke/ngay?date=2026-12-05&to=t1')).toBe(
      '/thongke/phieu?tu=2026-12-05&den=2026-12-05&to=t1',
    )
  })

  it('trang khác của khu Thống kê không bị đụng', () => {
    expect(c('/thongke/phieu')).toBeNull()
    expect(c('/thongke/phieu/PBS-2026-1127')).toBeNull()
    expect(c('/thongke/da-ghi-khac')).toBeNull()
    expect(c('/thongke/ngay-nao')).toBeNull()
    expect(c('/thongke/ghi?date=2026-12-05')).toBeNull()
  })
})
