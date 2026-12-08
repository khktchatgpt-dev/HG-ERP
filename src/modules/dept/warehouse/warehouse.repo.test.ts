import { beforeEach, describe, expect, it, vi } from 'vitest'

/*
 * CANH BẪY TRẦN 1.000 DÒNG của PostgREST ở `namesInGroup`.
 *
 * 08/12/2026: hàm gọi `.limit(2000)` một lượt, PostgREST vẫn chỉ trả 1.000 dòng
 * và không báo gì. Nhóm Nhôm (1.201 mã) và Sắt (1.276 mã) vượt trần nên chặn
 * trùng tên của `materialsService.create` chỉ so được 1.000 mã đầu — 8 tên nhôm
 * đã bị tạo hai lần. Nguồn giả `test/postgrest-gia` cắt Y NHƯ THẬT (xin bao
 * nhiêu cũng tối đa 1.000 dòng một lượt), nên bản cũ chạy vào là test đỏ.
 */
type Row = {
  id: string
  code: string
  name: string
  spec: string | null
  group_name: string | null
}
const nguon = vi.hoisted(() => ({ bang: {}, luot: [], loi: null }) as NguonGia)

vi.mock('@/server/db', async () => {
  const { dbGia } = await import('@/test/postgrest-gia')
  return { db: () => dbGia(nguon) }
})

import { sureKey } from '@/lib/material-key'
import type { NguonGia } from '@/test/postgrest-gia'
import { materialsRepo } from './warehouse.repo'

/** Nạp bảng vật tư cho nguồn giả. */
const nap = (rows: Row[]) => {
  nguon.bang = { warehouse_materials: rows }
}

const so = (i: number) => String(i).padStart(4, '0')
/** `n` mã của một nhóm; id tăng dần theo thứ tự tạo — mã tạo sau đứng cuối. */
const nhom = (ten: string | null, tienTo: string, n: number): Row[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `${tienTo}-id-${so(i + 1)}`,
    code: `${tienTo}-${so(i + 1)}`,
    name: `${tienTo} thanh ${i + 1}x${i + 2} dài ${5 + (i % 10) / 10}m`,
    spec: null,
    group_name: ten,
  }))

beforeEach(() => {
  nguon.bang = {}
  nguon.loi = null
  nguon.luot = []
})

describe('materialsRepo.namesInGroup — đọc HẾT nhóm, không dừng ở 1.000 dòng', () => {
  it('nhóm 1.201 mã: trả đủ 1.201, có cả mã đứng cuối', async () => {
    nap([...nhom('Nhôm', 'NH', 1201), ...nhom('Inox', 'IX', 154)])

    const kq = await materialsRepo.namesInGroup('Nhôm')

    expect(kq).toHaveLength(1201)
    expect(kq.map((m) => m.code)).toContain('NH-1201')
    expect(new Set(kq.map((m) => m.id)).size).toBe(1201) // không trang nào chồng nhau
    expect(kq.some((m) => m.code.startsWith('IX-'))).toBe(false)
  })

  it('mã trùng nằm ở dòng thứ 1.001 trở đi vẫn lọt vào danh sách so trùng', async () => {
    // Đúng ca 08/12: mã vừa tạo mang id mới nhất nên nằm ngoài 1.000 dòng đầu.
    const cu = nhom('Nhôm', 'NH', 1200)
    const vuaTao: Row = {
      id: 'NH-id-9999',
      code: 'NH-1024',
      name: 'Nhôm TD-B56 dài 5.71m',
      spec: 'dài 5.71m',
      group_name: 'Nhôm',
    }
    nap([...cu, vuaTao])

    const kq = await materialsRepo.namesInGroup('Nhôm')
    // Cùng phép so mà `materialsService.create` dùng để chặn (tên + quy cách).
    const trung = kq.find(
      (m) =>
        sureKey(m.name) === sureKey('nhôm td-b56 dài 5.71m') &&
        sureKey(m.spec ?? '') === sureKey('dài 5.71m'),
    )

    expect(trung?.code).toBe('NH-1024')
  })

  it('mỗi lượt xin 1.000 dòng, xếp theo id để các trang không chồng / sót nhau', async () => {
    nap(nhom('Sắt', 'ST', 1276))

    await materialsRepo.namesInGroup('Sắt')

    expect(nguon.luot.map((l) => l.range)).toEqual([
      [0, 999],
      [1000, 1999],
    ])
    expect(nguon.luot.every((l) => l.order.join() === 'id')).toBe(true)
  })

  it('nhóm ĐÚNG 1.000 mã: phải hỏi thêm một lượt mới biết là đã hết', async () => {
    nap(nhom('Vải', 'MA', 1000))

    const kq = await materialsRepo.namesInGroup('Vải')

    expect(kq).toHaveLength(1000)
    expect(nguon.luot).toHaveLength(2)
  })

  it('nhóm nhỏ: một lượt là xong', async () => {
    nap(nhom('Inox', 'IX', 154))

    const kq = await materialsRepo.namesInGroup('Inox')

    expect(kq).toHaveLength(154)
    expect(nguon.luot).toHaveLength(1)
  })

  it('nhóm trống (null): chỉ lấy mã chưa có nhóm, cũng đọc hết', async () => {
    nap([...nhom(null, 'VT', 1100), ...nhom('Nhôm', 'NH', 20)])

    const kq = await materialsRepo.namesInGroup(null)

    expect(kq).toHaveLength(1100)
    expect(kq.every((m) => m.code.startsWith('VT-'))).toBe(true)
  })

  it('DB lỗi thì ném — không trả một danh sách thiếu để chặn trùng tin nhầm', async () => {
    nap(nhom('Nhôm', 'NH', 10))
    nguon.loi = 'connection reset'

    await expect(materialsRepo.namesInGroup('Nhôm')).rejects.toThrow('connection reset')
  })
})
