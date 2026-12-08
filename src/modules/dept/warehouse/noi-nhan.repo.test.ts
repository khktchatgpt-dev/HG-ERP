import { beforeEach, describe, expect, it, vi } from 'vitest'

/*
 * CANH TRẦN 1.000 DÒNG của PostgREST ở `noiNhanRepo.phieuTrongKy` (Sổ xuất theo
 * nơi nhận). Tới 08/12/2026 hàm đọc một lượt `.limit(5000)`, xếp mới nhất trước
 * — kỳ dài hơn 1.000 phiếu là mất phiếu ĐẦU KỲ mà không báo gì.
 */
const nguon = vi.hoisted(() => ({ bang: {}, luot: [], loi: null }) as NguonGia)

vi.mock('@/server/db', async () => {
  const { dbGia } = await import('@/test/postgrest-gia')
  return { db: () => dbGia(nguon) }
})

import type { NguonGia } from '@/test/postgrest-gia'
import { noiNhanRepo } from './noi-nhan.repo'

const so = (i: number) => String(i).padStart(4, '0')
const ngay = (d: number) =>
  new Date(Date.UTC(2026, 0, 1) + d * 86_400_000).toISOString().slice(0, 10)
/** Phiếu xuất đã ghi sổ; 10 phiếu một ngày, cũ trước. */
const phieu = (i: number, noi: string | null, them: Record<string, unknown> = {}) => ({
  id: `px-${so(i)}`,
  code: `PXK-${so(i)}`,
  kind: 'issue',
  doc_date: ngay(Math.floor((i - 1) / 10)),
  status: 'posted',
  reversal_of_doc_id: null,
  recipient_id: noi,
  ...them,
})
/** 1.300 phiếu trong kỳ: 1.100 của tổ Hàn, 200 của tổ Sơn. */
const trongKy = () =>
  Array.from({ length: 1300 }, (_, i) => phieu(i + 1, i < 1100 ? 'to-han' : 'to-son'))

beforeEach(() => {
  nguon.bang = {}
  nguon.loi = null
  nguon.luot = []
})

describe('noiNhanRepo.phieuTrongKy — đọc HẾT kỳ, không dừng ở 1.000 phiếu', () => {
  it('kỳ 1.300 phiếu: trả đủ, còn nguyên phiếu đầu kỳ', async () => {
    nguon.bang = {
      warehouse_docs: [
        ...trongKy(),
        phieu(2001, null), // không có nơi nhận
        phieu(2002, 'to-han', { status: 'pending' }), // chưa ghi sổ
        phieu(2003, 'to-han', { reversal_of_doc_id: 'px-0001' }), // phiếu đảo
        phieu(2004, 'to-han', { doc_date: '2027-01-02' }), // ngoài kỳ
      ],
    }

    const kq = await noiNhanRepo.phieuTrongKy('2026-01-01', '2026-12-31')

    expect(kq).toHaveLength(1300)
    expect(new Set(kq.map((p) => p.id)).size).toBe(1300) // không trang nào chồng nhau
    expect(kq.map((p) => p.id)).toContain('px-0001') // phiếu cũ nhất — nằm trang cuối
    expect(kq[0].doc_date >= kq[kq.length - 1].doc_date).toBe(true) // vẫn mới nhất trước
    expect(nguon.luot.map((l) => l.range)).toEqual([
      [0, 999],
      [1000, 1999],
    ])
    // `id` làm khoá phụ: 10 phiếu chung một ngày, chỉ xếp theo ngày là trang không ổn định.
    expect(nguon.luot.every((l) => l.order.join() === 'doc_date,id')).toBe(true)
  })

  it('lọc một nơi nhận: 1.100 phiếu của nơi đó, không lẫn nơi khác', async () => {
    nguon.bang = { warehouse_docs: trongKy() }

    const kq = await noiNhanRepo.phieuTrongKy('2026-01-01', '2026-12-31', 'to-han')

    expect(kq).toHaveLength(1100)
    expect(kq.every((p) => p.recipient_id === 'to-han')).toBe(true)
  })

  it('kỳ ngắn: một lượt là xong', async () => {
    nguon.bang = { warehouse_docs: trongKy() }

    const kq = await noiNhanRepo.phieuTrongKy('2026-01-01', '2026-01-03')

    expect(kq).toHaveLength(30)
    expect(nguon.luot).toHaveLength(1)
  })

  it('DB lỗi thì ném kèm tên việc', async () => {
    nguon.loi = 'timeout'

    await expect(noiNhanRepo.phieuTrongKy('2026-01-01', '2026-12-31')).rejects.toThrow(
      'noiNhanRepo.phieuTrongKy: timeout',
    )
  })
})
