import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { User } from '@/modules/core/users/users.repo'

/**
 * DÁN SỔ THEO TỔNG ĐƠN HÀNG, KHÔNG CHIA ĐỢT (chủ dự án 10/12/2026: "thống kê không thể
 * chia đợt … chỉ cần thống kê sản lượng theo tổng đơn hàng").
 *
 * Lệnh lưu mỗi mã × đợt giao một dòng. Màn Dán sổ làm việc theo MÃ: ô "Mã hàng" liệt kê
 * mỗi mã một lần, số dán vào máy tự lấp qua các dòng lệnh theo thứ tự, câu báo và bảng
 * kết quả không nhắc đợt. Dựng đúng hình lệnh 02/26-27 - ROSCO: mã 2723876-A hai dòng.
 */
const db = vi.hoisted(() => {
  const line = (id: string, sort: number, qty: number, nhan: string) => ({
    id,
    production_order_id: 'L1',
    product_code: '2723876-A',
    customer_item_code: null,
    name_vi: 'IBIZA Sofa',
    name_foreign: null,
    ship_label: nhan,
    ship_date: null,
    sort_order: sort,
    qty,
  })
  const comp = (id: string, lineId: string) => ({
    id,
    production_order_id: 'L1',
    production_order_line_id: lineId,
    kind: 'part',
    cluster: 'Chân giữa',
    name: 'Ống chân',
    group_code: 'FRAME',
    unit: 'cái',
    qty_per_unit: 2,
    qty_per_assembly: null,
    dm_kg: 0.895,
    pcs_per_bar: null,
    first_stage: null,
    final_stage: null,
    stages: null,
    sort_order: 1,
  })
  return {
    // Đợt 11.11: 54 bộ (cần 108 ống) · đợt 15.01: 1.810 bộ (cần 3.620 ống).
    lines: [line('D1', 0, 54, 'Xuất 11.11'), line('D2', 1, 1810, 'Xuất 15.01')],
    comps: [comp('ong-1', 'D1'), comp('ong-2', 'D2')],
    comp,
    ghi: [] as { entry_date: string; entries: { component_id: string; qty: number }[] }[],
    /** Dòng `insertMany` nhận — chi tiết thêm vào bảng chi tiết. */
    them: [] as Record<string, unknown>[],
  }
})

vi.mock('@/modules/core/rbac/rbac.repo', () => ({
  rbacRepo: {
    permissionKeysForUser: vi.fn(async () => [
      'production.member',
      'production.output.record',
      'production.components.edit',
    ]),
    roleKeysForUser: vi.fn(async () => ['production_staff', 'production_stat']),
  },
  rbacAuditRepo: { insert: vi.fn(), listRecent: vi.fn() },
}))
vi.mock('@/modules/core/departments/departments.repo', () => ({
  departmentsRepo: {
    list: vi.fn(async () => [{ id: 't1', name: 'Tổ Phôi', workspace_id: 'production' }]),
  },
}))
vi.mock('@/events/bus', () => ({ emit: vi.fn() }))
vi.mock('./entries.service', () => ({
  entriesService: {
    record: vi.fn(
      async (
        _u: unknown,
        _lsx: string,
        body: { entry_date: string; entries: { component_id: string; qty: number }[] },
      ) => {
        db.ghi.push({ entry_date: body.entry_date, entries: body.entries })
        return { doc_no: `PBS-${db.ghi.length}`, warnings: [] }
      },
    ),
  },
}))
vi.mock('./components.repo', () => ({
  componentsRepo: {
    listByLsx: vi.fn(async () => db.comps),
    insertMany: vi.fn(async (rows: Record<string, unknown>[]) => {
      const ids = rows.map((_, i) => `moi-${db.them.length + i + 1}`)
      db.them.push(...rows)
      return ids
    }),
    insertOne: vi.fn(),
  },
}))
vi.mock('./jobs.repo', () => ({ jobsRepo: { listByLsx: vi.fn(async () => []) } }))
vi.mock('./entries.repo', () => ({ entriesRepo: { listByLsx: vi.fn(async () => []) } }))
vi.mock('./lsx-lines.repo', () => ({
  lsxLinesRepo: {
    listLines: vi.fn(async () => db.lines),
    listLinesBulk: vi.fn(async () => db.lines),
  },
}))
vi.mock('./production.repo', () => ({
  productionRepo: {
    findById: vi.fn(async () => ({
      id: 'L1',
      code: '02/26-27 - ROSCO',
      status: 'approved',
    })),
    listActive: vi.fn(async () => [{ id: 'L1', code: '02/26-27 - ROSCO' }]),
    listStages: vi.fn(async () => [
      { code: 'phoi', label: 'Phôi', meta: null },
      { code: 'han', label: 'Hàn', meta: null },
    ]),
  },
}))

import { danSoService } from './dan-so.service'

const thongKe = {
  id: 'u-tk',
  role: 'employee',
  department_id: 't1',
  name: 'Thống kê',
} as unknown as User

/** Một hàng của sổ Excel: "Ống chân" làm 120 cái ngày 10/11. */
const hang = (soLuong: number, maSp: string | null) => ({
  hang: 1,
  cum: 'Chân giữa',
  ten: 'Ống chân',
  ma_sp: maSp,
  ct_sp: 2,
  o: { '2026-11-10': soLuong },
  sai: [],
})
const input = (rows: unknown[], lineId: string | null = null) =>
  ({
    lsx_id: 'L1',
    line_id: lineId,
    stage: 'phoi',
    team_id: 't1',
    cot: ['2026-11-10'],
    rows,
  }) as never

beforeEach(() => {
  db.ghi.length = 0
  db.them.length = 0
  db.comps.length = 2
})

describe('Dán sổ — theo mã, không chia đợt', () => {
  it('ô "Mã hàng": mỗi mã MỘT dòng với số lượng cả lệnh, không mang nhãn đợt', async () => {
    const o = await danSoService.tuyChon(thongKe)
    expect(o.lenh[0].dong).toEqual([
      { id: 'D1', ma: '2723876-A', ten: 'IBIZA Sofa', qty: 1864 },
    ])
  })

  it('file không có cột Mã SP, lệnh một mã hai dòng: không bắt chọn gì, số lấp qua hai dòng lệnh', async () => {
    const r = await danSoService.xem(thongKe, input([hang(120, null)]))
    expect(r.dong[0].van_de).toEqual([])
    expect(r.dong[0].kieu).toBe('khop')
    // Cần / đã làm bày theo tổng của chi tiết trên cả lệnh.
    expect(r.dong[0]).toMatchObject({ can: 3728, da_lam: 0, tong_ghi: 120 })
    expect(r.dong[0].phan).toEqual([
      { comp_id: 'ong-1', theo_ngay: { '2026-11-10': 108 } },
      { comp_id: 'ong-2', theo_ngay: { '2026-11-10': 12 } },
    ])
  })

  it('chọn mã hàng mặc định KHÔNG ghim số vào một dòng lệnh: vẫn lấp theo thứ tự', async () => {
    // Trước 10/12: chọn dòng "Xuất 15.01" là cả 120 rơi vào ong-2.
    const r = await danSoService.xem(thongKe, input([hang(120, '2723876-A')], 'D2'))
    expect(r.dong[0].phan?.map((p) => p.comp_id)).toEqual(['ong-1', 'ong-2'])
  })

  it('vượt nói theo TỔNG của chi tiết trên cả lệnh; không câu nào nhắc "đợt"', async () => {
    const vua = await danSoService.xem(thongKe, input([hang(3728, '2723876-A')]))
    expect(vua.canh_bao).toEqual([])
    const vuot = await danSoService.xem(thongKe, input([hang(3800, '2723876-A')]))
    expect(vuot.canh_bao).toEqual([
      'Ống chân: sẽ có 3800 so với cần 3728 — vượt 72 (vẫn ghi được)',
    ])
    expect(JSON.stringify(vuot)).not.toMatch(/đợt/i)
  })

  it('ghi: kết quả MỘT dòng cho mã — một chi tiết ở hai dòng lệnh đếm một, số lượng là tổng', async () => {
    const k = await danSoService.ghi(thongKe, input([hang(120, '2723876-A')]))
    expect(db.ghi).toEqual([
      {
        entry_date: '2026-11-10',
        entries: [
          { component_id: 'ong-1', qty: 108 },
          { component_id: 'ong-2', qty: 12 },
        ],
      },
    ])
    expect(k.theo_ma).toEqual([
      {
        ma: '2723876-A',
        ten: 'IBIZA Sofa',
        so_ct: 1,
        ct_ids: ['part|chân giữa|ống chân'],
        tong: 120,
        moi: 0,
      },
    ])
    expect(JSON.stringify(k)).not.toMatch(/đợt/i)
  })
})

/**
 * CHI TIẾT MỚI THÊM VÀO MỌI DÒNG LỆNH CỦA MÃ (11/12/2026). Trước đó chỉ dòng lệnh nào nhận
 * số mới có dòng mới: số chưa lấp tới đợt sau thì đợt sau thiếu dòng — lệnh 02 ROSCO lệch
 * 28 dòng giữa các đợt, Ghi sản lượng bày "Phải làm" thiếu phần của đợt chưa có dòng.
 */
describe('Dán sổ — chi tiết mới vào mọi dòng lệnh của mã', () => {
  const hangMoi = (soLuong: number) => ({
    hang: 7,
    cum: '',
    ten: 'La bịt chân',
    ma_sp: '2723876-A',
    ct_sp: 4,
    dm: 0.12,
    o: { '2026-11-10': soLuong },
    sai: [],
  })

  it('chưa có ở đợt nào, số chỉ đủ lấp đợt đầu: vẫn thêm vào CẢ HAI dòng lệnh', async () => {
    // Đợt đầu cần 4 × 54 = 216; dán 50 → cả 50 nằm ở đợt đầu, đợt sau chưa nhận số nào.
    const k = await danSoService.ghi(thongKe, input([hangMoi(50)]))
    expect(db.them.map((t) => t.production_order_line_id)).toEqual(['D1', 'D2'])
    expect(db.them).toEqual([
      expect.objectContaining({ name: 'La bịt chân', qty_per_unit: 4, dm_kg: 0.12 }),
      expect.objectContaining({ name: 'La bịt chân', qty_per_unit: 4, dm_kg: 0.12 }),
    ])
    expect(db.ghi).toEqual([
      { entry_date: '2026-11-10', entries: [{ component_id: 'moi-1', qty: 50 }] },
    ])
    // Màn báo theo CHI TIẾT: một chi tiết mới, không phải hai dòng.
    expect(k.moi_tao).toBe(1)
    expect(k.theo_ma).toEqual([
      expect.objectContaining({ ma: '2723876-A', so_ct: 1, tong: 50, moi: 1 }),
    ])
    expect(JSON.stringify(k)).not.toMatch(/đợt/i)
  })

  it('đã có ở đợt đầu, thiếu ở đợt sau: thêm vào đợt thiếu bằng BẢN CHÉP của dòng đang có', async () => {
    // Dòng đang có nằm trong cụm, 6 cái / SP, dừng ở phôi; file không có cột Cụm và ghi
    // CT/SP = 4. Đợt thiếu phải ra đúng dòng đang có, không ra một dòng khác cụm, khác số.
    db.comps.push({
      ...db.comp('la-1', 'D1'),
      cluster: 'Khung mặt bàn',
      name: 'La bịt chân',
      qty_per_unit: 6,
      qty_per_assembly: 3,
      dm_kg: 0.2,
      final_stage: 'phoi',
      sort_order: 5,
    } as never)
    const xem = await danSoService.xem(thongKe, input([hangMoi(30)]))
    // Cần của cả mã tính theo dòng đang có: 6 × (54 + 1.810), không theo CT/SP của file.
    expect(xem.dong[0]).toMatchObject({ kieu: 'moi', van_de: [], can: 11184 })
    expect(xem.tom_tat.moi).toBe(1)

    await danSoService.ghi(thongKe, input([hangMoi(30)]))
    expect(db.them).toEqual([
      expect.objectContaining({
        production_order_line_id: 'D2',
        kind: 'part',
        cluster: 'Khung mặt bàn',
        name: 'La bịt chân',
        group_code: 'FRAME',
        qty_per_unit: 6,
        qty_per_assembly: 3,
        dm_kg: 0.2,
        final_stage: 'phoi',
      }),
    ])
    // Số vẫn vào dòng đang có ở đợt đầu (còn chỗ: cần 324), đợt sau chỉ nhận dòng.
    expect(db.ghi).toEqual([
      { entry_date: '2026-11-10', entries: [{ component_id: 'la-1', qty: 30 }] },
    ])
  })

  it('đã có ở mọi dòng lệnh thì không thêm gì', async () => {
    await danSoService.ghi(thongKe, input([hang(120, '2723876-A')]))
    expect(db.them).toEqual([])
  })
})
