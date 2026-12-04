import { describe, expect, it } from 'vitest'
import { lyDoKhoaNhan } from './don-hang.shared'

/** Kho nhận từ khi đơn ĐÃ DUYỆT (03/12/2026) — không chờ Cung ứng bấm "NCC xác nhận". */
describe('lyDoKhoaNhan', () => {
  const d = (
    status: string,
    tinh: 'chua_ve' | 'chua_dat' | 'du' | 'huy' | 'mot_phan' = 'chua_ve',
  ) => ({
    po_code: 'PO-1',
    status,
    tinh,
  })
  it('đã duyệt / NCC xác nhận / về một phần: nhận được', () => {
    for (const s of ['approved', 'ordered', 'confirmed', 'in_transit', 'partial'])
      expect(lyDoKhoaNhan(d(s), true)).toBeNull()
  })
  it('nháp, về đủ, huỷ, không quyền: khoá kèm lý do', () => {
    expect(lyDoKhoaNhan(d('draft', 'chua_dat'), true)).toMatch(/chưa được duyệt/)
    expect(lyDoKhoaNhan(d('received', 'du'), true)).toMatch(/nhận đủ/)
    expect(lyDoKhoaNhan(d('cancelled', 'huy'), true)).toMatch(/huỷ/)
    expect(lyDoKhoaNhan(d('approved'), false)).toMatch(/Chỉ phòng Kho/)
  })
})
