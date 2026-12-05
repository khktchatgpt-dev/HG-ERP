import { describe, expect, it } from 'vitest'
import {
  kiemTruocGhiSoHoan,
  themDongHoan,
  tinhTongHoan,
  type DauPhieuHoan,
  type DongHoan,
} from './kho-hoan-kho'

const vt = (n: number) => ({
  id: `m${n}`,
  code: `VT-000${n}`,
  name: `Vật tư ${n}`,
  unit: 'cây',
  ton: 10,
})
const dong = (n: number, p: Partial<DongHoan> = {}): DongHoan => ({
  ...vt(n),
  qty: 0,
  note: '',
  ...p,
})
const head: DauPhieuHoan = {
  to: 'Tổ Hàn',
  recipient_id: null,
  nguoi_tra: '',
  doc_date: '2026-12-05',
  note: '',
}

describe('themDongHoan', () => {
  it('thêm dòng mới số 0, mã trùng thì không thêm', () => {
    const a = themDongHoan([], vt(1))
    expect(a.rows).toHaveLength(1)
    expect(a.trung).toBe(false)
    const b = themDongHoan(a.rows, vt(1))
    expect(b.rows).toHaveLength(1)
    expect(b.trung).toBe(true)
    expect(b.index).toBe(0)
  })
})

describe('tinhTongHoan', () => {
  it('chỉ đếm dòng có số', () => {
    expect(tinhTongHoan([dong(1, { qty: 3 }), dong(2), dong(3, { qty: 2 })])).toEqual({
      so_dong: 2,
      tong: 5,
    })
  })
})

describe('kiemTruocGhiSoHoan', () => {
  it('thiếu tổ → focus to', () => {
    const r = kiemTruocGhiSoHoan({ ...head, to: ' ' }, [dong(1, { qty: 1 })])
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.focus).toBe('to')
  })
  it('lưới rỗng → focus ô tìm', () => {
    const r = kiemTruocGhiSoHoan(head, [])
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.focus).toBe('tim')
  })
  it('có dòng mà chưa có số → focus dòng đầu', () => {
    const r = kiemTruocGhiSoHoan(head, [dong(1)])
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.focus).toBe(0)
  })
  it('số âm bị chặn, không có trần theo lệnh', () => {
    const r = kiemTruocGhiSoHoan(head, [dong(1, { qty: -1 })])
    expect(r.ok).toBe(false)
    expect(kiemTruocGhiSoHoan(head, [dong(1, { qty: 99999 })]).ok).toBe(true)
  })
})
