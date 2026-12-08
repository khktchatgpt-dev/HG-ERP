import { beforeEach, describe, expect, it, vi } from 'vitest'

/*
 * CANH TRẦN 1.000 DÒNG của PostgREST ở `soPhieuRepo` — rổ / badge "Thiếu số phiếu
 * NCC" và ô lọc Người lập. Tới 08/12/2026 hai hàm đọc một lượt với `.limit(5000)`
 * / `.limit(20000)`; không nới được trần, và `thieuSoNcc` không xếp thứ tự nên
 * 1.000 dòng nào về là tuỳ ý.
 */
const nguon = vi.hoisted(() => ({ bang: {}, luot: [], loi: null }) as NguonGia)

vi.mock('@/server/db', async () => {
  const { dbGia } = await import('@/test/postgrest-gia')
  return { db: () => dbGia(nguon) }
})

import { luotCua, type NguonGia } from '@/test/postgrest-gia'
import { soPhieuRepo } from './so-phieu.repo'

const so = (i: number) => String(i).padStart(4, '0')
const pnk = (i: number, ngay: string, them: Record<string, unknown> = {}) => ({
  id: `pnk-${so(i)}`,
  kind: 'receipt',
  status: 'posted',
  doc_date: ngay,
  supplier_doc_no: null,
  reversal_of_doc_id: null,
  created_by: 'u-kho',
  ...them,
})

beforeEach(() => {
  nguon.bang = {}
  nguon.loi = null
  nguon.luot = []
})

describe('soPhieuRepo.thieuSoNcc — đọc HẾT phiếu nhập thiếu số NCC', () => {
  /**
   * 1.230 phiếu nhập còn thiếu số NCC, id tăng theo thứ tự lập:
   *   · 1 … 1.180   theo đơn mua, nhập từ tháng 6
   *   · 1.181 … 1.200 theo đơn mua, nhập 05/12 — trong 14 ngày, nằm NGOÀI 1.000 dòng đầu
   *   · 1.201 … 1.230 nhập ngoài đơn (không có NCC — loại)
   * 5 phiếu đầu đã bị đảo (loại).
   */
  const nap = () => {
    const theoDon = Array.from({ length: 1200 }, (_, i) =>
      pnk(i + 1, i < 1180 ? '2026-06-01' : '2026-12-05'),
    )
    const ngoaiDon = Array.from({ length: 30 }, (_, i) => pnk(1201 + i, '2026-12-06'))
    const phieuDao = [1, 2, 3, 4, 5].map((i) =>
      pnk(9000 + i, '2026-06-02', { reversal_of_doc_id: `pnk-${so(i)}` }),
    )
    nguon.bang = {
      warehouse_docs: [
        ...theoDon,
        ...ngoaiDon,
        ...phieuDao,
        { ...pnk(9100, '2026-12-06'), kind: 'issue' }, // phiếu xuất — không thuộc rổ
      ],
      warehouse_movements: [
        ...theoDon.map((d) => ({ doc_id: d.id, po_line_id: `dong-${d.id}` })),
        ...ngoaiDon.map((d) => ({ doc_id: d.id, po_line_id: null })),
      ],
    }
  }

  it('1.230 phiếu thiếu số: còn đủ 1.195 phiếu theo đơn chưa đảo', async () => {
    nap()

    const kq = await soPhieuRepo.thieuSoNcc('2026-12-08')

    expect(kq.ids).toHaveLength(1195)
    expect(kq.ids).toContain('pnk-1200') // phiếu lập sau cùng
    expect(kq.ids).not.toContain('pnk-0001') // đã bị đảo
    expect(kq.ids).not.toContain('pnk-1201') // nhập ngoài đơn
  })

  it('badge 14 ngày đếm đủ 20 phiếu mới — không rơi vì nằm sau dòng thứ 1.000', async () => {
    nap()

    const kq = await soPhieuRepo.thieuSoNcc('2026-12-08')

    expect(kq.ganDay).toBe(20)
  })

  it('đọc theo trang, xếp theo id', async () => {
    nap()

    await soPhieuRepo.thieuSoNcc('2026-12-08')

    // Lượt đầu tiên trên bảng phiếu là truy vấn rổ; các lượt sau là tra phiếu đảo.
    const ro = luotCua(nguon, 'warehouse_docs').filter((l) => !l.in.reversal_of_doc_id)
    expect(ro.map((l) => l.range)).toEqual([
      [0, 999],
      [1000, 1999],
    ])
    expect(ro.every((l) => l.order.join() === 'id')).toBe(true)
  })
})

describe('soPhieuRepo.nguoiLap — đếm trên MỌI phiếu kho', () => {
  it('1.500 phiếu của hai người: 900 và 600, bỏ phiếu không rõ người lập', async () => {
    const cua = (i: number, ai: string | null, ten: string | null) => ({
      id: `p-${so(i)}`,
      created_by: ai,
      actor: ten ? { name: ten } : null,
    })
    nguon.bang = {
      warehouse_docs: [
        ...Array.from({ length: 900 }, (_, i) => cua(i + 1, 'u-a', 'Thủ kho A')),
        ...Array.from({ length: 600 }, (_, i) => cua(901 + i, 'u-b', 'Thủ kho B')),
        ...Array.from({ length: 10 }, (_, i) => cua(1501 + i, null, null)),
      ],
    }

    const kq = await soPhieuRepo.nguoiLap()

    expect(kq).toEqual([
      { id: 'u-a', name: 'Thủ kho A', n: 900 },
      { id: 'u-b', name: 'Thủ kho B', n: 600 },
    ])
  })
})
