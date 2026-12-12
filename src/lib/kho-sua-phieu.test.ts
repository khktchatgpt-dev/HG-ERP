import { describe, expect, it } from 'vitest'
import {
  chieuCua,
  doiThongTinXuat,
  ghepBenNhan,
  ghepGhiChu,
  phanBot,
  phanLayRa,
  soSanhSua,
  tachBenNhan,
  tachGhiChu,
  tomTatDoi,
  tomTatThongTin,
  type DongSua,
  vuongSuaXuat,
} from './kho-sua-phieu'

const dong: DongSua[] = [
  { id: 'a', code: 'NK-0236', name: 'Ống', unit: 'Kg', qty: 2 },
  { id: 'b', code: 'NK-0042', name: 'Thép', unit: 'Cây', qty: 1 },
]

describe('sửa số lượng phiếu nhập tại chỗ', () => {
  it('ô trống = giữ số; số giống = không đổi → chặn "chưa đổi"', () => {
    expect(soSanhSua(dong, {}).chan).toBe('Chưa đổi số dòng nào')
    expect(soSanhSua(dong, { a: '2' }).chan).toBe('Chưa đổi số dòng nào')
  })

  it('đổi về 0 một dòng + số VN cho dòng kia → tóm tắt đủ trước → sau', () => {
    const r = soSanhSua(dong, { a: '0', b: '1,5' })
    expect(r.chan).toBeNull()
    expect(r.doi.map((d) => [d.id, d.truoc, d.sau])).toEqual([
      ['a', 2, 0],
      ['b', 1, 1.5],
    ])
    expect(r.tomTat).toBe('NK-0236: 2 → 0 Kg · NK-0042: 1 → 1,5 Cây')
  })

  it('mọi dòng về 0 → chặn, bảo dùng Đảo phiếu', () => {
    expect(soSanhSua(dong, { a: '0', b: '0' }).chan).toMatch(/Đảo phiếu/)
  })

  it('số âm / gõ sai / dòng QC loại → chặn', () => {
    expect(soSanhSua(dong, { a: '-1' }).chan).toMatch(/âm/)
    expect(soSanhSua(dong, { a: 'abc' }).chan).toMatch(/không đọc được/)
    const qc = [{ ...dong[0], qty_rejected: 1 }, dong[1]]
    expect(soSanhSua(qc, { a: '1' }).chan).toMatch(/QC loại/)
  })

  it('phần bớt cộng theo vật tư, phần tăng không tính', () => {
    const doi = [
      { id: 'a', code: '', name: '', unit: '', truoc: 5, sau: 2, material_id: 'm1' },
      { id: 'c', code: '', name: '', unit: '', truoc: 1, sau: 0, material_id: 'm1' },
      { id: 'b', code: '', name: '', unit: '', truoc: 1, sau: 4, material_id: 'm2' },
    ]
    expect([...phanBot(doi)]).toEqual([['m1', 4]])
    expect(tomTatDoi([])).toBe('')
  })
})

describe('sửa số lượng phiếu xuất tại chỗ (12/12/2026)', () => {
  it('phiếu xuất: phần TĂNG là lấy thêm khỏi kho, phần bớt (hàng về lại) không tính', () => {
    const doi = [
      { id: 'a', code: '', name: '', unit: '', truoc: 20, sau: 200, material_id: 'm1' },
      { id: 'c', code: '', name: '', unit: '', truoc: 1, sau: 1.5, material_id: 'm1' },
      { id: 'b', code: '', name: '', unit: '', truoc: 5, sau: 2, material_id: 'm2' },
    ]
    expect([...phanLayRa(doi, 'issue')]).toEqual([['m1', 180.5]])
    expect([...phanLayRa(doi, 'receipt')]).toEqual([['m2', 3]])
    expect(chieuCua('issue')).toBe('out')
    expect(chieuCua('receipt')).toBe('in')
  })

  const xuat = {
    direction: 'out',
    ref_type: 'daily',
    po_line_id: null,
    stock_status: 'ok',
  }

  it('phiếu người lập ở màn Xuất hàng (xuất lẻ / theo lệnh) → sửa được', () => {
    expect(vuongSuaXuat([xuat, { ...xuat, ref_type: 'lsx' }])).toBeNull()
    expect(vuongSuaXuat([{ direction: 'out', ref_type: 'daily' }])).toBeNull()
  })

  it('phiếu máy sinh / trả NCC / khu chờ / có dòng nhập / rỗng → chặn kèm đường gỡ', () => {
    expect(vuongSuaXuat([])).toMatch(/không có dòng/)
    expect(vuongSuaXuat([xuat, { ...xuat, direction: 'in' }])).toMatch(/Đảo phiếu/)
    expect(vuongSuaXuat([{ ...xuat, ref_type: 'po', po_line_id: 'pl1' }])).toMatch(/trả hàng NCC/) // prettier-ignore
    expect(vuongSuaXuat([{ ...xuat, stock_status: 'blocked' }])).toMatch(/Hàng chờ/)
    expect(vuongSuaXuat([xuat, { ...xuat, ref_type: 'adjust' }])).toMatch(/máy sinh/)
  })
})

describe('sửa thông tin phiếu xuất — tách / ghép đầu phiếu (12/12/2026)', () => {
  it('bên nhận = "Nơi · Người lấy" như màn Xuất hàng ghép; tách ngược lại được', () => {
    expect(ghepBenNhan('Khoán Thúy', ' Tô Thị Thanh Thúy ')).toBe(
      'Khoán Thúy · Tô Thị Thanh Thúy',
    )
    expect(ghepBenNhan('Tổ Phôi', '')).toBe('Tổ Phôi')
    expect(ghepBenNhan(null, '')).toBeNull()
    expect(tachBenNhan('Kho · Tô thị Thanh Thúy')).toEqual({
      noi: 'Kho',
      nguoi_lay: 'Tô thị Thanh Thúy',
    })
    expect(tachBenNhan('Tổ Phôi')).toEqual({ noi: 'Tổ Phôi', nguoi_lay: '' })
    expect(tachBenNhan(null)).toEqual({ noi: '', nguoi_lay: '' })
  })

  it('ghi chú: tách vết "[Vượt khả dụng] …" của máy ra khỏi phần người gõ, ghép lại y như cũ', () => {
    const cu = 'Lấy gấp · [Vượt khả dụng] lệnh 13 cần trước'
    expect(tachGhiChu(cu)).toEqual({
      tu_do: 'Lấy gấp',
      dau: '[Vượt khả dụng] lệnh 13 cần trước',
    })
    expect(ghepGhiChu('Lấy gấp', '[Vượt khả dụng] lệnh 13 cần trước')).toBe(cu)
    expect(tachGhiChu('[Vượt khả dụng] x')).toEqual({
      tu_do: '',
      dau: '[Vượt khả dụng] x',
    })
    expect(ghepGhiChu('', '[Vượt khả dụng] x')).toBe('[Vượt khả dụng] x')
    expect(tachGhiChu(null)).toEqual({ tu_do: '', dau: null })
    expect(ghepGhiChu('  ', null)).toBeNull()
  })

  it('so trước–sau: chỉ liệt kê ô đã đổi; chữ hoa/thường của nơi + người lấy không tính là đổi', () => {
    const truoc = {
      recipient_id: 'r1',
      noi: 'Kho',
      nguoi_lay: 'Tô thị Thanh Thúy',
      note: null,
    }
    expect(doiThongTinXuat(truoc, { ...truoc, nguoi_lay: 'TÔ THỊ THANH THÚY' })).toEqual(
      [],
    )
    const doi = doiThongTinXuat(truoc, {
      recipient_id: 'r2',
      noi: 'Khoán Thúy',
      nguoi_lay: 'Tô thị Thanh Thúy',
      note: 'giao tại xưởng 2',
    })
    expect(doi.map((d) => d.label)).toEqual(['Nơi nhận', 'Ghi chú'])
    expect(tomTatThongTin(doi)).toBe(
      'Nơi nhận: Kho → Khoán Thúy · Ghi chú: — → giao tại xưởng 2',
    )
  })
})
