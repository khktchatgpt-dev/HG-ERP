import { describe, expect, it } from 'vitest'
import { phanBot, soSanhSua, tomTatDoi, type DongSua } from './kho-sua-phieu'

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
