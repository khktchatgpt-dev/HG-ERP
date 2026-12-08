import { describe, expect, it } from 'vitest'
import { ghiSanLuongHref } from './ghi-href'

const TODAY = '2026-12-07'
const TO = '174b248e-de4f-4ac9-ae75-5fc4e302c75e'

describe('ghiSanLuongHref — lối sang Ghi sản lượng mang NGÀY đang xem (07/12/2026)', () => {
  it('đang xem ngày cũ → mở màn ghi đúng ngày đó (PBS-2026-1127: xem 05/12, ghi rơi vào 07/12)', () => {
    expect(ghiSanLuongHref({ date: '2026-12-05', today: TODAY })).toBe(
      '/thongke/ghi?date=2026-12-05',
    )
  })

  it('đang lọc một tổ → mang cả tổ', () => {
    expect(ghiSanLuongHref({ date: '2026-12-05', today: TODAY, team: TO })).toBe(
      `/thongke/ghi?date=2026-12-05&team=${TO}`,
    )
  })

  it('đang xem hôm nay → đường dẫn trần, màn ghi tự lấy hôm nay', () => {
    expect(ghiSanLuongHref({ date: TODAY, today: TODAY })).toBe('/thongke/ghi')
    expect(ghiSanLuongHref({ today: TODAY, team: 'all' })).toBe('/thongke/ghi')
    expect(ghiSanLuongHref({ date: null, today: TODAY, team: null })).toBe('/thongke/ghi')
  })

  it('ngày chưa tới hoặc sai dạng → không mang ngày (không ghi sổ cho ngày chưa tới)', () => {
    expect(ghiSanLuongHref({ date: '2026-12-08', today: TODAY })).toBe('/thongke/ghi')
    expect(ghiSanLuongHref({ date: '05/12/2026', today: TODAY })).toBe('/thongke/ghi')
    expect(ghiSanLuongHref({ date: '', today: TODAY })).toBe('/thongke/ghi')
  })

  it('lệnh + công đoạn đi trước, ngày và tổ theo sau', () => {
    expect(
      ghiSanLuongHref({
        lsx: 'giga',
        stage: 'phoi',
        date: '2026-12-05',
        today: TODAY,
        team: TO,
      }),
    ).toBe(`/thongke/ghi?lsx=giga&stage=phoi&date=2026-12-05&team=${TO}`)
  })

  it('ca của phiếu đi theo (08/12/2026) — ca nằm trong khoá cộng phiếu; ca trống / lạ thì bỏ', () => {
    const o = { lsx: 'giga', stage: 'phoi', today: TODAY }
    expect(ghiSanLuongHref({ ...o, shift: 2 })).toBe(
      '/thongke/ghi?lsx=giga&stage=phoi&ca=2',
    )
    expect(ghiSanLuongHref({ ...o, shift: null })).toBe(
      '/thongke/ghi?lsx=giga&stage=phoi',
    )
    expect(ghiSanLuongHref({ ...o, shift: 7 })).toBe('/thongke/ghi?lsx=giga&stage=phoi')
  })
})
