import { describe, expect, it } from 'vitest'
import {
  coTinh,
  demTheoThang,
  doiKy,
  gomTheoNgay,
  khoangKy,
  khopTim,
  locSoPhieu,
  moTaLoc,
  type SoPhieuDongVt,
  kyTuThamSo,
  laGhiHo,
  lyDoPhieu,
  nhanKy,
  nhomXuat,
  thuNgay,
  tongSo,
  type SoPhieuDong,
} from './kho-so-phieu'

const p = (o: Partial<SoPhieuDong> & { id: string }): SoPhieuDong => ({
  code: `PNK-${o.id}`,
  kind: 'receipt',
  doc_date: '2026-11-21',
  status: 'posted',
  counterparty: null,
  team_name: null,
  dien_giai: null,
  dao_cua: null,
  dao_boi: null,
  ma: ['N1'],
  so_dong: 1,
  don: null,
  lenh: [],
  supplier_doc_no: null,
  thieu_ncc: false,
  created_by: null,
  created_by_name: null,
  ...o,
})

describe('kỳ', () => {
  it('mặc định tháng của hôm nay, nhận tat-ca, bỏ chuỗi sai', () => {
    expect(kyTuThamSo(undefined, '2026-11-23')).toBe('2026-11')
    expect(kyTuThamSo('2026-13', '2026-11-23')).toBe('2026-11')
    expect(kyTuThamSo('2026-09', '2026-11-23')).toBe('2026-09')
    expect(kyTuThamSo('tat-ca', '2026-11-23')).toBe('tat-ca')
  })
  it('đổi kỳ qua năm, khoảng ngày nửa mở', () => {
    expect(doiKy('2026-12', 1)).toBe('2027-01')
    expect(doiKy('2026-01', -1)).toBe('2025-12')
    expect(khoangKy('2026-12')).toEqual({ tu: '2026-12-01', den: '2027-01-01' })
    expect(khoangKy('tat-ca')).toBeNull()
    expect(nhanKy('2026-11')).toBe('Tháng 11/2026')
  })
  it('đếm theo tháng', () => {
    expect(demTheoThang(['2026-10-01', '2026-10-31', '2026-09-15'])).toEqual({
      '2026-10': 2,
      '2026-09': 1,
    })
  })
})

describe('lý do bằng chữ', () => {
  it('mã → nhãn ngắn; phiếu đảo theo chiều; thiếu mã nói thẳng', () => {
    expect(lyDoPhieu(p({ id: '1' })).nhan).toBe('Mua theo đơn')
    expect(lyDoPhieu(p({ id: '1', ma: ['X1', 'X2'], kind: 'issue' }))).toMatchObject({
      nhan: 'Cấp cho lệnh',
      them: 1,
    })
    const dao = p({ id: '2', kind: 'issue', ma: ['X3'], dao_cua: { id: 'g', code: 'PNK-g' } }) // prettier-ignore
    expect(lyDoPhieu(dao)).toMatchObject({ nhan: 'Đảo phiếu nhập', dao: true })
    expect(lyDoPhieu(p({ id: '3', ma: [] })).nhan).toBe('Chưa rõ lý do')
    expect(lyDoPhieu(p({ id: '4', ma: ['C1'] })).nhan).toBe('Chuyển vị trí')
  })
  it('nhóm xuất: lệnh / đảo / trả / khác', () => {
    expect(nhomXuat(p({ id: '1', ma: ['X1'] }))).toBe('lenh')
    expect(nhomXuat(p({ id: '1', ma: ['X3'] }))).toBe('tra')
    expect(nhomXuat(p({ id: '1', ma: ['X3'], dao_cua: { id: 'g', code: 'g' } }))).toBe('dao') // prettier-ignore
    expect(nhomXuat(p({ id: '1', ma: [] }))).toBe('khac')
  })
  it('ghi hộ đọc từ diễn giải', () => {
    expect(laGhiHo(p({ id: '1', dien_giai: 'Ghi hộ 02/10/2026: vật tư' }))).toBe(true)
    expect(laGhiHo(p({ id: '1', dien_giai: 'Nhận đủ' }))).toBe(false)
  })
})

describe('đếm + gom theo ngày', () => {
  const ds = [
    p({ id: 'a', doc_date: '2026-11-19', so_dong: 6 }),
    p({ id: 'b', doc_date: '2026-11-21', so_dong: 3, thieu_ncc: true }),
    p({ id: 'c', doc_date: '2026-11-21', so_dong: 5, dao_boi: { id: 'x', code: 'PXK-x' } }), // prettier-ignore
    p({ id: 'd', doc_date: '2026-11-21', so_dong: 2, status: 'rejected' }),
  ]
  it('phiếu đã bị đảo và bị từ chối không cộng', () => {
    expect(coTinh(ds[2])).toBe(false)
    expect(coTinh(ds[3])).toBe(false)
    expect(tongSo(ds)).toEqual({ soPhieu: 2, soDong: 9, dao: 0, daBiDao: 1, thieuNcc: 1 })
  })
  it('ngày mới trước, số của ngày chỉ đếm phiếu có cộng', () => {
    const g = gomTheoNgay(ds)
    expect(g.map((x) => x.ngay)).toEqual(['2026-11-21', '2026-11-19'])
    expect(g[0]).toMatchObject({ soPhieu: 1, soDong: 3 })
    expect(g[0].ds.map((x) => x.id)).toEqual(['b', 'c', 'd'])
  })
  it('thứ trong tuần, năm khác thì ghi năm', () => {
    expect(thuNgay('2026-11-21', '2026-11-23')).toBe('Thứ Bảy 21/11')
    expect(thuNgay('2026-11-22', '2026-11-23')).toBe('Chủ nhật 22/11')
    expect(thuNgay('2025-12-31', '2026-11-23')).toBe('Thứ Tư 31/12/2025')
  })
})

describe('tìm', () => {
  it('không phân biệt dấu, khớp đơn / NCC / phiếu gốc', () => {
    const d = p({
      id: '1',
      counterparty: 'TÂN PHÁT',
      don: { po_id: 'x', po_code: 'PO-2026-0086' },
      dao_boi: { id: 'y', code: 'PXK-2026-0029' },
    })
    expect(khopTim(d, 'tan phat')).toBe(true)
    expect(khopTim(d, '0086')).toBe(true)
    expect(khopTim(d, 'pxk-2026-0029')).toBe(true)
    expect(khopTim(d, 'kimpack')).toBe(false)
    expect(khopTim(d, '  ')).toBe(true)
  })
  it('khớp mã / tên vật tư trên dòng (B3)', () => {
    const d = p({ id: '2', vt: 'PKN0395 Nệm mê Ghế xoay · OC0450 Ốc lục giác' })
    expect(khopTim(d, 'pkn0395')).toBe(true)
    expect(khopTim(d, 'nem me ghe xoay')).toBe(true)
    expect(khopTim(d, 'luc giac')).toBe(true)
    expect(khopTim(d, 'son0112')).toBe(false)
  })
})

describe('locSoPhieu — một hàm cho màn và Excel (15/12/2026)', () => {
  const vt = (o: Partial<SoPhieuDongVt> & { id: string; doc_id: string }): SoPhieuDongVt => ({
    doc_code: `PNK-${o.doc_id}`, doc_date: '2026-11-21', dao_cua: false, dao_boi: false,
    tu_choi: false, ma: 'N1', code: 'VT', name: 'Vật tư', unit: 'Cái', qty: 1,
    don_gia: null, thanh_tien: null, ben: null, lenh: [], ...o,
  }) // prettier-ignore
  const rows = [
    p({ id: '1', created_by: 'u1', giu: ['u1'], thieu_ncc: true }),
    p({ id: '2', created_by: 'u2', giu: ['u2'], dao_boi: { id: '9', code: 'PNK-9' } }),
    p({ id: '3', created_by: 'u1', giu: ['u2'], dien_giai: 'hàng mẫu' }),
  ]
  const dong = [
    vt({ id: 'a', doc_id: '1', code: 'NH-1070', name: 'Nhôm phi 6' }),
    vt({ id: 'b', doc_id: '1', code: 'OC-01', name: 'Ốc' }),
    vt({ id: 'c', doc_id: '3', code: 'OC-02', name: 'Ốc' }),
  ]
  const L = { q: '', ro: 'all', lyDo: '', nguoi: '', noi: '', giu: 'tat_ca', me: 'u1' }
  const ids = (xs: { id: string }[]) => xs.map((x) => x.id)

  it('không lọc → đủ phiếu, đủ dòng', () => {
    const r = locSoPhieu('receipt', rows, dong, L)
    expect(ids(r.ds)).toEqual(['1', '2', '3'])
    expect(ids(r.dsDong)).toEqual(['a', 'b', 'c'])
  })
  it('rổ lọc SAU, truocRo giữ để đếm rổ', () => {
    const r = locSoPhieu('receipt', rows, dong, { ...L, ro: 'thieu', nguoi: 'u1' })
    expect(ids(r.truocRo)).toEqual(['1', '3'])
    expect(ids(r.ds)).toEqual(['1'])
    expect(ids(r.dsDong)).toEqual(['a', 'b'])
  })
  it('"Của tôi" theo người giữ', () => {
    expect(ids(locSoPhieu('receipt', rows, dong, { ...L, giu: 'toi', me: 'u2' }).ds)).toEqual(['2', '3']) // prettier-ignore
  })
  it('tìm khớp mã vật tư → chỉ giữ dòng khớp; khớp diễn giải → giữ mọi dòng', () => {
    const r = locSoPhieu('receipt', [{ ...rows[0], vt: 'NH-1070 Nhôm phi 6' }, rows[2]], dong, { ...L, q: 'nh-1070' }) // prettier-ignore
    expect(ids(r.ds)).toEqual(['1'])
    expect(ids(r.dsDong)).toEqual(['a'])
    expect(ids(locSoPhieu('receipt', rows, dong, { ...L, q: 'hang mau' }).dsDong)).toEqual(['c']) // prettier-ignore
  })
  it('phiếu nhập bỏ qua nơi nhận', () => {
    expect(locSoPhieu('receipt', rows, dong, { ...L, noi: 'Tổ Hàn' }).ds).toHaveLength(3)
  })
  it('moTaLoc nói đúng đang lọc gì', () => {
    expect(moTaLoc('receipt', L, (id) => id)).toBe('')
    expect(
      moTaLoc('receipt', { ...L, ro: 'thieu', nguoi: 'u1', q: ' ốc ' }, () => 'Chị Nữ'),
    ).toBe('tìm “ốc” · rổ: Thiếu số NCC · người lập: Chị Nữ')
  })
})
