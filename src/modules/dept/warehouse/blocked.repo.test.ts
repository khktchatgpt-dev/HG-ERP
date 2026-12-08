import { beforeEach, describe, expect, it, vi } from 'vitest'

/*
 * CANH TRẦN 1.000 DÒNG của PostgREST ở `blockedLots` (Hàng chờ xử lý). Tới
 * 08/12/2026 hàm đọc một lượt với `.limit(5000)` / `.limit(2000)` — không nới
 * được trần, và lỗi DB bị nuốt thành màn rỗng. Nguồn giả cắt y như thật.
 */
const nguon = vi.hoisted(() => ({ bang: {}, luot: [], loi: null }) as NguonGia)

vi.mock('@/server/db', async () => {
  const { dbGia } = await import('@/test/postgrest-gia')
  return { db: () => dbGia(nguon) }
})

import { luotCua, type NguonGia } from '@/test/postgrest-gia'
import { blockedLots } from './blocked.repo'

const so = (i: number) => String(i).padStart(4, '0')
const ton = (ma: string, trangThai = 'blocked') => ({
  material_id: ma,
  bin_id: 'khu-cho',
  bin_code: 'KC',
  stock_status: trangThai,
  qty: 5,
})
const vatTu = (ma: string) => ({
  id: ma,
  code: ma.toUpperCase(),
  name: `Vật tư ${ma}`,
  unit: 'Cây',
})
const nhapKhoa = (id: string, ma: string, luc: string, note: string) => ({
  id,
  material_id: ma,
  direction: 'in',
  stock_status: 'blocked',
  created_at: luc,
  note,
  doc_id: `doc-${id}`,
  po_line_id: null,
  doc: { code: `PNK-${id}` },
  po_line: null,
})

beforeEach(() => {
  nguon.bang = {}
  nguon.loi = null
  nguon.luot = []
})

describe('blockedLots — đọc HẾT, không dừng ở 1.000 dòng', () => {
  it('1.100 lô đang khoá: trả đủ 1.100, lô nào cũng có tên và lý do', async () => {
    const ma = Array.from({ length: 1100 }, (_, i) => `vt-${so(i + 1)}`)
    nguon.bang = {
      v_warehouse_stock_by_bin: [
        ...ma.map((m) => ton(m)),
        ton('vt-dung-duoc', 'available'),
      ],
      warehouse_materials: ma.map(vatTu),
      warehouse_movements: ma.map((m, i) =>
        nhapKhoa(`mv-${so(i + 1)}`, m, '2026-11-01T08:00:00Z', `Lý do ${m}`),
      ),
    }

    const lots = await blockedLots()

    expect(lots).toHaveLength(1100)
    expect(lots.some((l) => l.material_id === 'vt-dung-duoc')).toBe(false)
    expect(lots.every((l) => l.material_code && l.reason && l.doc_code)).toBe(true)
    const luotTon = luotCua(nguon, 'v_warehouse_stock_by_bin')
    expect(luotTon.map((l) => l.range)).toEqual([
      [0, 999],
      [1000, 1999],
    ])
    expect(luotTon.every((l) => l.order.join() === 'material_id,bin_id')).toBe(true)
    // 1.100 mã không được nhét cả vào một `.in()` — bẫy độ dài URL (theo-lo.ts).
    const loLon = nguon.luot.flatMap((l) => Object.values(l.in)).filter((n) => n > 200)
    expect(loLon).toEqual([])
  })

  it('lô nằm lâu không mất lý do vì mã khác có hơn 1.000 dòng khoá mới hơn', async () => {
    // Dòng xếp mới nhất trước → cắt 1.000 dòng là cắt đúng dòng CŨ nhất.
    const hayHong = Array.from({ length: 1200 }, (_, i) =>
      nhapKhoa(
        `mv-moi-${so(i + 1)}`,
        'vt-hay-hong',
        new Date(Date.UTC(2026, 5, 1) + i * 60_000).toISOString(),
        `Móp lần ${i + 1}`,
      ),
    )
    nguon.bang = {
      v_warehouse_stock_by_bin: [ton('vt-nam-lau'), ton('vt-hay-hong')],
      warehouse_materials: [vatTu('vt-nam-lau'), vatTu('vt-hay-hong')],
      warehouse_movements: [
        nhapKhoa('mv-cu', 'vt-nam-lau', '2026-01-05T08:00:00.000Z', 'Sai hợp kim'),
        ...hayHong,
      ],
    }

    const lots = await blockedLots()
    const namLau = lots.find((l) => l.material_id === 'vt-nam-lau')
    const hong = lots.find((l) => l.material_id === 'vt-hay-hong')

    expect(namLau).toMatchObject({
      reason: 'Sai hợp kim',
      blocked_at: '2026-01-05T08:00:00.000Z',
      doc_code: 'PNK-mv-cu',
    })
    expect(hong?.reason).toBe('Móp lần 1200') // dòng khoá GẦN NHẤT của mã đó
    expect(
      luotCua(nguon, 'warehouse_movements').every(
        (l) => l.order.join() === 'created_at,id',
      ),
    ).toBe(true)
  })

  it('DB lỗi thì ném — không trả màn "không có hàng chờ" khi thật ra đọc hỏng', async () => {
    nguon.bang = { v_warehouse_stock_by_bin: [ton('vt-0001')] }
    nguon.loi = 'connection reset'

    await expect(blockedLots()).rejects.toThrow('connection reset')
  })
})
