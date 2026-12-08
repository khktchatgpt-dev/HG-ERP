import { beforeEach, describe, expect, it, vi } from 'vitest'

/*
 * CANH HAI TRẦN của `hangVeRepo` (Kho › Nhận hàng, trang Hôm nay): PostgREST cắt
 * im lặng ở 1.000 dòng, và `.in()` cả tập đơn làm URL quá dài. Tới 08/12/2026
 * bốn truy vấn đều `.in(…, mọi đơn đang về).limit(5000 / 10000)` một lượt.
 */
const nguon = vi.hoisted(() => ({ bang: {}, luot: [], loi: null }) as NguonGia)

vi.mock('@/server/db', async () => {
  const { dbGia } = await import('@/test/postgrest-gia')
  return { db: () => dbGia(nguon) }
})

import { luotCua, type NguonGia } from '@/test/postgrest-gia'
import { hangVeRepo } from './hang-ve.repo'

const so = (i: number) => String(i).padStart(4, '0')
const don = (n: number) => Array.from({ length: n }, (_, i) => `po-${so(i + 1)}`)
const dongCua = (po: string, k: number) => `${po}-d${k}`

beforeEach(() => {
  nguon.bang = {}
  nguon.loi = null
  nguon.luot = []
})

describe('hangVeRepo.dotMoTheoDon', () => {
  it('150 đợt mở × 8 dòng = 1.200 dòng đợt: đợt nào cũng đủ 8 dòng', async () => {
    const po = don(150)
    nguon.bang = {
      supply_po_shipments: po.map((p) => ({
        id: `dot-${p}`,
        po_id: p,
        seq: 1,
        expected_date: '2026-12-10',
        status: 'planned',
      })),
      supply_po_shipment_lines: po.flatMap((p) =>
        Array.from({ length: 8 }, (_, k) => ({
          id: `dl-${p}-${k}`,
          shipment_id: `dot-${p}`,
          po_line_id: dongCua(p, k),
        })),
      ),
    }

    const kq = await hangVeRepo.dotMoTheoDon(po)

    expect(kq.size).toBe(150)
    expect([...kq.values()].every((x) => x.dots[0].line_ids.length === 8)).toBe(true)
    expect(luotCua(nguon, 'supply_po_shipment_lines').map((l) => l.range)).toEqual([
      [0, 999],
      [1000, 1999],
    ])
  })

  it('300 đơn × 4 đợt = 1.200 đợt: đơn nào cũng đếm đủ 4 đợt, 1 đợt còn mở', async () => {
    const po = don(300)
    nguon.bang = {
      supply_po_shipments: po.flatMap((p) =>
        [1, 2, 3, 4, 5].map((seq) => ({
          id: `dot-${p}-${seq}`,
          po_id: p,
          seq,
          expected_date: `2026-12-0${seq}`,
          // 3 đợt đã nhận · 1 đợt còn hẹn · 1 đợt huỷ (không tính vào mẫu số).
          status: seq <= 3 ? 'received' : seq === 4 ? 'planned' : 'cancelled',
        })),
      ),
      supply_po_shipment_lines: [],
    }

    const kq = await hangVeRepo.dotMoTheoDon(po)

    expect(kq.size).toBe(300)
    expect([...kq.values()].every((x) => x.so_dot === 4 && x.dots.length === 1)).toBe(
      true,
    )
    // 300 đơn chia lô, không nhét cả vào một `.in()`.
    const lo = luotCua(nguon, 'supply_po_shipments').map((l) => l.in.po_id)
    expect(lo).toEqual([200, 100])
  })
})

describe('hangVeRepo.suCoMoTheoDon', () => {
  it('1.050 sự cố còn mở trên 3 đơn: đếm đủ, không tính sự cố đã đóng', async () => {
    const po = don(3)
    nguon.bang = {
      supply_po_issues: [
        ...po.flatMap((p) =>
          Array.from({ length: 350 }, (_, i) => ({
            id: `sc-${p}-${so(i)}`,
            po_id: p,
            status: 'mo',
          })),
        ),
        { id: 'sc-dong', po_id: po[0], status: 'dong' },
      ],
    }

    const kq = await hangVeRepo.suCoMoTheoDon(po)

    expect([...kq.values()]).toEqual([350, 350, 350])
  })
})

describe('hangVeRepo.lineOpenByPoIds', () => {
  it('150 đơn × 8 dòng = 1.200 dòng đơn: dòng nào cũng có số còn chờ', async () => {
    const po = don(150)
    const giu = dongCua(po[149], 7) // dòng cuối cùng — nằm ngoài 1.000 dòng đầu
    nguon.bang = {
      supply_po_line_status: po.flatMap((p) =>
        Array.from({ length: 8 }, (_, k) => ({
          id: dongCua(p, k),
          po_id: p,
          qty_ordered: 10,
          qty_received: 4,
          qty_open: 6,
          closed_short_at: null,
        })),
      ),
      // 2 trong 4 đã về của dòng `giu` đang nằm khu chờ → không tính là đã về.
      warehouse_movements: [
        {
          po_line_id: giu,
          ref_no: null,
          direction: 'in',
          qty: 2,
          stock_status: 'blocked',
        },
      ],
    }

    const kq = await hangVeRepo.lineOpenByPoIds(po)

    expect(kq.size).toBe(1200)
    expect(kq.get(dongCua(po[0], 0))).toBe(6)
    expect(kq.get(giu)).toBe(8) // 10 đặt − (4 − 2 khu chờ)
    expect(
      luotCua(nguon, 'supply_po_line_status').every((l) => l.order.join() === 'id'),
    ).toBe(true)
  })

  it('DB lỗi thì ném kèm tên việc', async () => {
    nguon.loi = 'mất kết nối'

    await expect(hangVeRepo.lineOpenByPoIds(don(2))).rejects.toThrow(
      'hangVeRepo.lineOpenByPoIds: mất kết nối',
    )
  })
})
