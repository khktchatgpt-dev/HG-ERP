import { describe, expect, it } from 'vitest'
import { duocHenLai, ghiChuHenLai, ngayHenMoi, type ToiHenLai } from './hen-lai-don'

const NV: ToiHenLai = { id: 'u1', duoc: true, moiDon: false }
const don = (p: Partial<Parameters<typeof duocHenLai>[0]> = {}) => ({
  status: 'ordered',
  nhap: false,
  nguoiId: 'u1',
  nguoi: 'Nguyễn Thị Nga',
  ...p,
})

describe('ai ghi hẹn lại được — nói trước, máy chủ vẫn kiểm lại', () => {
  it('người phụ trách đơn đang chạy thì được', () => {
    for (const status of ['approved', 'ordered', 'confirmed', 'in_transit', 'partial'])
      expect(duocHenLai(don({ status }), NV)).toEqual({ ok: true })
  })
  it('người không soạn được đơn mua thì không', () => {
    const g = duocHenLai(don(), { ...NV, duoc: false })
    expect(g.ok === false && g.lyDo).toContain('Cung ứng')
  })
  it('đơn nháp: sửa thẳng trên đơn', () => {
    const g = duocHenLai(don({ status: 'draft', nhap: true }), NV)
    expect(g.ok === false && g.lyDo).toContain('nháp')
  })
  it('đơn đã về đủ / đã huỷ / chưa duyệt: lý do của trang đơn', () => {
    for (const status of ['received', 'cancelled', 'pending_approval']) {
      const g = duocHenLai(don({ status }), NV)
      expect(g.ok).toBe(false)
    }
  })
  it('đơn của người khác: nói tên người phụ trách', () => {
    const g = duocHenLai(don({ nguoiId: 'u2', nguoi: 'Trần Văn Huy' }), NV)
    expect(g.ok === false && g.lyDo).toContain('Trần Văn Huy')
  })
  it('trưởng phòng / quản trị dời được đơn của người khác', () => {
    expect(duocHenLai(don({ nguoiId: 'u2' }), { ...NV, moiDon: true })).toEqual({
      ok: true,
    })
  })
  it('đơn không ghi người phụ trách: để máy chủ quyết, không chặn trước', () => {
    expect(duocHenLai(don({ nguoiId: null }), NV)).toEqual({ ok: true })
  })
})

describe('ô Hẹn mới', () => {
  const HOM_NAY = '2026-12-26'
  it('nhận ngày từ hôm nay trở đi, trả ISO', () => {
    expect(ngayHenMoi('10/01/2027', HOM_NAY, '2026-12-01')).toEqual({
      iso: '2027-01-10',
    })
    expect(ngayHenMoi('26/12/2026', HOM_NAY, null)).toEqual({ iso: '2026-12-26' })
  })
  it('chặn ô trống, ngày gõ dở, ngày không có thật', () => {
    for (const s of ['', '  ', '10/01', '31/02/2027', 'mai'])
      expect('loi' in ngayHenMoi(s, HOM_NAY, null)).toBe(true)
  })
  it('chặn ngày đã qua và ngày trùng hẹn đang ghi', () => {
    const qua = ngayHenMoi('25/12/2026', HOM_NAY, null)
    expect('loi' in qua && qua.loi).toContain('26/12/2026')
    const trung = ngayHenMoi('10/01/2027', HOM_NAY, '2027-01-10')
    expect('loi' in trung && trung.loi).toContain('đang là ngày hẹn')
  })
})

describe('dòng ghi vào Ghi chú của lệnh', () => {
  it('số đơn, hẹn cũ → hẹn mới, lý do', () => {
    expect(
      ghiChuHenLai('PO-2026-0053', '2026-12-12', '2027-01-10', ' NCC chờ nguyên liệu '),
    ).toBe('Hẹn lại PO-2026-0053: 12/12/2026 → 10/01/2027 · NCC chờ nguyên liệu')
  })
  it('đơn chưa từng ghi hẹn', () => {
    expect(ghiChuHenLai('PO-2026-0222', null, '2027-01-05', 'gọi 26/12')).toBe(
      'Hẹn lại PO-2026-0222: chưa hẹn → 05/01/2027 · gọi 26/12',
    )
  })
  it('không dài quá giới hạn của một ghi chú', () => {
    expect(
      ghiChuHenLai('PO-1', null, '2027-01-05', 'x'.repeat(2000)).length,
    ).toBeLessThanOrEqual(1000)
  })
})
