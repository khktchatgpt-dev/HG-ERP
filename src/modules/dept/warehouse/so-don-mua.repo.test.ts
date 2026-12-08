import { beforeEach, describe, expect, it, vi } from 'vitest'

/*
 * CANH TRẦN 1.000 DÒNG của PostgREST ở `soDonMuaRepo.suCoMo` (cột sự cố của Sổ
 * đơn mua). Tới 08/12/2026 hàm đọc một lượt `.limit(5000)` — không nới được trần.
 */
const nguon = vi.hoisted(() => ({ bang: {}, luot: [], loi: null }) as NguonGia)

vi.mock('@/server/db', async () => {
  const { dbGia } = await import('@/test/postgrest-gia')
  return { db: () => dbGia(nguon) }
})

import type { NguonGia } from '@/test/postgrest-gia'
import { soDonMuaRepo } from './so-don-mua.repo'

const suCo = (po: string, n: number, status = 'mo') =>
  Array.from({ length: n }, (_, i) => ({
    id: `sc-${po}-${status}-${String(i).padStart(4, '0')}`,
    po_id: po,
    status,
  }))

beforeEach(() => {
  nguon.bang = {}
  nguon.loi = null
  nguon.luot = []
})

describe('soDonMuaRepo.suCoMo — đọc HẾT sự cố còn mở', () => {
  it('1.050 sự cố còn mở: đếm đủ theo đơn, bỏ sự cố đã đóng', async () => {
    nguon.bang = {
      supply_po_issues: [
        ...suCo('po-a', 350),
        ...suCo('po-b', 350),
        ...suCo('po-c', 350),
        ...suCo('po-a', 10, 'dong'),
      ],
    }

    const kq = await soDonMuaRepo.suCoMo()

    expect(Object.fromEntries(kq)).toEqual({ 'po-a': 350, 'po-b': 350, 'po-c': 350 })
    expect(nguon.luot.map((l) => l.range)).toEqual([
      [0, 999],
      [1000, 1999],
    ])
    expect(nguon.luot.every((l) => l.order.join() === 'id')).toBe(true)
  })

  it('vài chục sự cố (ca thường ngày): một lượt là xong', async () => {
    nguon.bang = { supply_po_issues: suCo('po-a', 24) }

    const kq = await soDonMuaRepo.suCoMo()

    expect(kq.get('po-a')).toBe(24)
    expect(nguon.luot).toHaveLength(1)
  })
})
