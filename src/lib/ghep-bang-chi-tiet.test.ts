import { describe, expect, it } from 'vitest'
import { ghepBangChiTiet, type DongCu } from './ghep-bang-chi-tiet'

const L1 = 'line-1'
const L2 = 'line-2'
const cu: DongCu[] = [
  {
    id: 'a',
    production_order_line_id: L1,
    kind: 'part',
    cluster: 'CỤM CHÂN',
    name: 'Chân',
  },
  {
    id: 'b',
    production_order_line_id: L1,
    kind: 'part',
    cluster: 'CỤM CHÂN',
    name: 'Giằng',
  },
  {
    id: 'c',
    production_order_line_id: L1,
    kind: 'assembly',
    cluster: 'CỤM CHÂN',
    name: 'CỤM CHÂN',
  },
  {
    id: 'd',
    production_order_line_id: L2,
    kind: 'part',
    cluster: 'CỤM CHÂN',
    name: 'Chân',
  },
]
const nguyen = () => cu.map((c) => ({ ...c }))

describe('ghepBangChiTiet', () => {
  it('bảng không đổi → chỉ cập nhật tại chỗ, không thêm không xoá', () => {
    const k = ghepBangChiTiet(cu, nguyen(), new Set(['a', 'c', 'd']))
    expect(k.sua.map((s) => s.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(k.them).toEqual([])
    expect(k.xoa).toEqual([])
    expect(k.chan).toEqual([])
  })

  it('thêm chi tiết và cụm mới khi lệnh đã có sổ', () => {
    const moi = [
      ...nguyen(),
      {
        production_order_line_id: L1,
        kind: 'part' as const,
        cluster: 'CỤM TỰA',
        name: 'Dọc tựa',
      },
      {
        production_order_line_id: L1,
        kind: 'assembly' as const,
        cluster: 'CỤM TỰA',
        name: 'CỤM TỰA',
      },
    ]
    const k = ghepBangChiTiet(cu, moi, new Set(['a', 'b', 'c', 'd']))
    expect(k.them.map((t) => t.row.name)).toEqual(['Dọc tựa', 'CỤM TỰA'])
    expect(k.chan).toEqual([])
  })

  it('đổi tên dòng có sổ theo id → giữ id (sổ không mất)', () => {
    const moi = nguyen().map((r) => (r.id === 'a' ? { ...r, name: 'Chân trước' } : r))
    const k = ghepBangChiTiet(cu, moi, new Set(['a']))
    expect(k.sua.find((s) => s.id === 'a')?.row.name).toBe('Chân trước')
    expect(k.xoa).toEqual([])
    expect(k.chan).toEqual([])
  })

  it('không có id thì khớp theo tên + cụm, không phân biệt hoa thường / khoảng trắng', () => {
    const moi = nguyen()
      .map((c) => ({ ...c, id: null }))
      .map((r) => (r.name === 'Giằng' ? { ...r, name: ' giằng ' } : r))
    const k = ghepBangChiTiet(cu, moi, new Set())
    expect(k.sua.map((s) => s.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(k.them).toEqual([])
  })

  it('id của dòng lệnh khác (chép sang đợt đi theo) bị bỏ, khớp lại theo tên', () => {
    const moi = [
      {
        id: 'a',
        production_order_line_id: L2,
        kind: 'part' as const,
        cluster: 'CỤM CHÂN',
        name: 'Chân',
      },
    ]
    const k = ghepBangChiTiet(
      cu.filter((c) => c.production_order_line_id === L2),
      moi,
      new Set(),
    )
    expect(k.sua).toEqual([
      { id: 'd', row: expect.objectContaining({ name: 'Chân' }), thuTu: 0 },
    ])
  })

  it('bỏ dòng chưa có sổ → xoá; bỏ dòng đã có sổ → chặn, nói tên', () => {
    const moi = nguyen().filter((r) => r.id !== 'b' && r.id !== 'a')
    const k = ghepBangChiTiet(cu, moi, new Set(['a']))
    expect(k.xoa).toEqual(['b'])
    expect(k.chan).toEqual([{ name: 'Chân', ly_do: expect.stringContaining('đã có số') }])
  })

  it('đổi loại chi tiết ↔ cụm trên dòng có sổ → chặn; dòng chưa có sổ thì được', () => {
    const moi = nguyen().map((r) =>
      r.id === 'a' || r.id === 'b' ? { ...r, kind: 'assembly' as const } : r,
    )
    const k = ghepBangChiTiet(cu, moi, new Set(['a']))
    expect(k.chan.map((c) => c.name)).toEqual(['Chân'])
  })

  it('tên trùng trong cùng cụm khớp lần lượt theo thứ tự', () => {
    const cu2: DongCu[] = [
      { id: 'x', production_order_line_id: L1, kind: 'part', cluster: null, name: 'Pát' },
      { id: 'y', production_order_line_id: L1, kind: 'part', cluster: null, name: 'Pát' },
    ]
    const moi = [
      { production_order_line_id: L1, name: 'Pát', cluster: null },
      { production_order_line_id: L1, name: 'Pát', cluster: null },
      { production_order_line_id: L1, name: 'Pát', cluster: null },
    ]
    const k = ghepBangChiTiet(cu2, moi, new Set(['x', 'y']))
    expect(k.sua.map((s) => s.id)).toEqual(['x', 'y'])
    expect(k.them).toHaveLength(1)
  })
})
