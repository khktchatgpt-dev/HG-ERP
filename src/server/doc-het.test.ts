import { describe, expect, it, vi } from 'vitest'
import { docHet, docHetTheoId, LO_ID } from './doc-het'

/** Máy chủ giả: mỗi lượt trả tối đa 1.000 dòng như PostgREST. */
const bang = (dong: { po_id: string; n: number }[]) =>
  vi.fn(async (lo: string[], from: number, to: number) => ({
    data: dong
      .filter((d) => lo.includes(d.po_id))
      .slice(from, Math.min(to + 1, from + 1000)),
    error: null,
  }))

describe('docHet', () => {
  it('đọc cả bảng vượt 1.000 dòng, giữ nguyên thứ tự', async () => {
    const dong = Array.from({ length: 1260 }, (_, n) => n)
    const r = await docHet(async (from, to) => ({
      data: dong.slice(from, Math.min(to + 1, from + 1000)),
      error: null,
    }))
    expect(r).toEqual(dong)
  })
})

describe('docHetTheoId', () => {
  it('đọc đủ khi vượt 1.000 dòng — đơn nằm cuối vẫn có dòng', async () => {
    const dong = Array.from({ length: 2300 }, (_, n) => ({
      po_id: n < 2290 ? 'a' : 'b',
      n,
    }))
    const r = await docHetTheoId(['a', 'b'], bang(dong))
    expect(r).toHaveLength(2300)
    expect(r.filter((x) => x.po_id === 'b')).toHaveLength(10)
  })

  it('đúng 1.000 dòng thì hỏi thêm một trang rồi dừng', async () => {
    const q = bang(Array.from({ length: 1000 }, (_, n) => ({ po_id: 'a', n })))
    expect(await docHetTheoId(['a'], q)).toHaveLength(1000)
    expect(q).toHaveBeenCalledTimes(2)
  })

  it('chia lô id, id trùng không đếm hai lần', async () => {
    const ids = Array.from({ length: LO_ID + 1 }, (_, i) => `p${i}`)
    const q = bang(ids.map((po_id, n) => ({ po_id, n })))
    expect(await docHetTheoId([...ids, 'p0'], q)).toHaveLength(LO_ID + 1)
    expect(q).toHaveBeenCalledTimes(2)
  })

  it('không id thì không hỏi DB; lỗi thì ném, không nuốt thành số 0', async () => {
    const q = bang([])
    expect(await docHetTheoId([], q)).toEqual([])
    expect(q).not.toHaveBeenCalled()
    await expect(
      docHetTheoId(['a'], async () => ({ data: null, error: { message: 'hỏng' } })),
    ).rejects.toThrow('hỏng')
  })
})
