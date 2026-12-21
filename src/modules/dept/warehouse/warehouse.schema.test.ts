import { describe, it, expect } from 'vitest'
import { todayVn } from '@/lib/date-vn'
import {
  materialCreateSchema,
  materialUpdateSchema,
  materialActiveSchema,
  materialListQuerySchema,
  receiptSchema,
  issueSchema,
  stockListQuerySchema,
  movementListQuerySchema,
  receiptDocSchema,
  issueDocSchema,
} from './warehouse.schema'

const UUID = '11111111-1111-4111-8111-111111111111'

describe('materialCreateSchema', () => {
  const valid = {
    code: 'VT-001',
    name: 'Ốc vít M6',
    unit: 'con',
    group_name: 'Ngũ kim',
    min_stock: 100,
    shelf_location: 'A-01',
  }

  it('parse OK đầy đủ', () => {
    const p = materialCreateSchema.parse(valid)
    expect(p.code).toBe('VT-001')
    expect(p.min_stock).toBe(100)
  })

  it('ĐVT mặc định "cái" khi bỏ trống', () => {
    const p = materialCreateSchema.parse({ code: 'X', name: 'Tấm gỗ' })
    expect(p.unit).toBe('cái')
  })

  it('min_stock ép kiểu từ chuỗi, KHÔNG mặc định 0', () => {
    /*
     * Bỏ `.default(0)` ngày 10/08/2026. Zod sinh khoá cho cả trường không gửi,
     * nên chốt chặn chủ quyền (min_stock là của Kho) sẽ tưởng Cung ứng đang cố
     * ghi trường của Kho ở MỌI lần khai vật tư. Không gửi thì để undefined —
     * service ghi 0 xuống repo, DB cũng default 0, số cuối cùng không đổi.
     */
    const p = materialCreateSchema.parse({ code: 'X', name: 'Y', min_stock: '5' })
    expect(p.min_stock).toBe(5)
    const p2 = materialCreateSchema.parse({ code: 'X', name: 'Y' })
    expect(p2.min_stock).toBeUndefined()
  })

  /*
   * MÃ KHÔNG CÒN BẮT BUỘC (02/08) — bỏ trống thì service tự cấp `XX-0000` nối
   * tiếp theo nhóm. Gõ tay mã là một hạng lỗi không cần tồn tại: quy ước mã là
   * của danh mục, không phải thứ người soạn đơn đang vội phải nhớ.
   */
  it('thiếu mã vẫn parse được — server cấp sau', () => {
    expect(materialCreateSchema.parse({ name: 'Y' }).code).toBeUndefined()
  })

  it('mã rỗng cũng qua, service coi như chưa khai', () => {
    expect(materialCreateSchema.parse({ code: '', name: 'Y' }).code).toBe('')
  })

  it('reject tên rỗng', () => {
    expect(() => materialCreateSchema.parse({ code: 'X', name: '' })).toThrow()
  })

  it('reject min_stock âm', () => {
    expect(() =>
      materialCreateSchema.parse({ code: 'X', name: 'Y', min_stock: -1 }),
    ).toThrow()
  })

  it('trim khoảng trắng ở mã/tên', () => {
    const p = materialCreateSchema.parse({ code: '  VT-9  ', name: '  Sơn  ' })
    expect(p.code).toBe('VT-9')
    expect(p.name).toBe('Sơn')
  })
})

describe('materialUpdateSchema', () => {
  it('partial — cập nhật 1 trường', () => {
    const p = materialUpdateSchema.parse({ shelf_location: 'B-02' })
    expect(p.shelf_location).toBe('B-02')
  })

  it('cho phép is_active', () => {
    const p = materialUpdateSchema.parse({ is_active: false })
    expect(p.is_active).toBe(false)
  })

  /*
   * BẪY ZOD 4 — `.partial()` không gỡ `.default()`, nên trường có default tự
   * chui vào payload PATCH dù client không gửi. Hai hậu quả thật đã gặp:
   * Cung ứng bị chặn vì `min_stock` (không nằm trong PURCHASING_EDITABLE_FIELDS),
   * và người quyền Kho thì bị GHI ĐÈ IM LẶNG `unit` → 'cái', `min_stock` → 0.
   * Test này canh đúng chỗ đó; đừng đổi hai trường về `.default()`.
   */
  it('KHÔNG tự thêm khoá cho trường không gửi (min_stock, unit)', () => {
    const p = materialUpdateSchema.parse({ name: 'Thép vuông 16x16x0.8' })
    expect(Object.keys(p)).toEqual(['name'])
    expect('min_stock' in p).toBe(false)
    expect('unit' in p).toBe(false)
  })

  it('vẫn nhận min_stock / unit khi CÓ gửi', () => {
    const p = materialUpdateSchema.parse({ min_stock: 12, unit: 'Cây' })
    expect(p.min_stock).toBe(12)
    expect(p.unit).toBe('Cây')
  })
})

describe('materialListQuerySchema', () => {
  it('mặc định: active_only=false, page=1, page_size=500', () => {
    const p = materialListQuerySchema.parse({})
    expect(p.active_only).toBe(false)
    expect(p.page).toBe(1)
    expect(p.page_size).toBe(500)
  })

  it('ép kiểu page/page_size từ chuỗi (query string)', () => {
    const p = materialListQuerySchema.parse({ page: '3', page_size: '50' })
    expect(p.page).toBe(3)
    expect(p.page_size).toBe(50)
  })

  it('reject page_size vượt 1000', () => {
    expect(() => materialListQuerySchema.parse({ page_size: '5000' })).toThrow()
  })
})

describe('receiptSchema (nhập kho)', () => {
  it('parse OK: mặc định ref_type=external, qty_rejected=0', () => {
    const p = receiptSchema.parse({ material_id: UUID, qty: 50 })
    expect(p.ref_type).toBe('external')
    expect(p.qty_rejected).toBe(0)
  })

  it('cho QC không đạt + theo đơn đặt', () => {
    const p = receiptSchema.parse({
      material_id: UUID,
      qty: 80,
      qty_rejected: 20,
      qc_status: 'partial',
      ref_type: 'po',
      ref_no: 'PO-001',
    })
    expect(p.qty).toBe(80)
    expect(p.qty_rejected).toBe(20)
    expect(p.qc_status).toBe('partial')
  })

  it('reject qty ≤ 0', () => {
    expect(() => receiptSchema.parse({ material_id: UUID, qty: 0 })).toThrow()
  })

  it('reject qty_rejected âm', () => {
    expect(() =>
      receiptSchema.parse({ material_id: UUID, qty: 10, qty_rejected: -1 }),
    ).toThrow()
  })

  it('reject material_id không phải UUID', () => {
    expect(() => receiptSchema.parse({ material_id: 'x', qty: 5 })).toThrow()
  })

  it('reject ref_type lạ', () => {
    expect(() =>
      receiptSchema.parse({ material_id: UUID, qty: 5, ref_type: 'lsx' }),
    ).toThrow()
  })
})

describe('issueSchema (xuất kho)', () => {
  it('parse OK: mặc định ref_type=daily', () => {
    const p = issueSchema.parse({ material_id: UUID, qty: 5 })
    expect(p.ref_type).toBe('daily')
  })

  it('xuất theo LSX', () => {
    const p = issueSchema.parse({
      material_id: UUID,
      qty: 12,
      ref_type: 'lsx',
      ref_no: 'LSX-2026-001',
    })
    expect(p.ref_type).toBe('lsx')
    expect(p.ref_no).toBe('LSX-2026-001')
  })

  it('reject qty ≤ 0', () => {
    expect(() => issueSchema.parse({ material_id: UUID, qty: 0 })).toThrow()
  })

  it('reject ref_type external (xuất không nhận external)', () => {
    expect(() =>
      issueSchema.parse({ material_id: UUID, qty: 5, ref_type: 'external' }),
    ).toThrow()
  })
})

describe('stockListQuerySchema & movementListQuerySchema', () => {
  it('stock: low_only mặc định false, ép từ chuỗi', () => {
    expect(stockListQuerySchema.parse({}).low_only).toBe(false)
    expect(stockListQuerySchema.parse({ low_only: 'true' }).low_only).toBe(true)
  })

  it('movement: mặc định page=1, page_size=50', () => {
    const p = movementListQuerySchema.parse({})
    expect(p.page).toBe(1)
    expect(p.page_size).toBe(50)
  })

  it('movement: direction chỉ nhận in/out', () => {
    expect(movementListQuerySchema.parse({ direction: 'in' }).direction).toBe('in')
    expect(() => movementListQuerySchema.parse({ direction: 'sideways' })).toThrow()
  })
})

describe('receiptDocSchema — phiếu nhập nhiều dòng', () => {
  it('parse OK: theo PO với QC', () => {
    const p = receiptDocSchema.parse({
      po_id: UUID,
      counterparty: 'Tài xế NCC Tiến Đạt',
      lines: [
        {
          material_id: UUID,
          qty: '60',
          qty_rejected: '5',
          qc_status: 'partial',
          po_line_id: UUID,
        },
      ],
    })
    expect(p.lines[0].qty).toBe(60)
    expect(p.lines[0].qty_rejected).toBe(5)
  })

  it('từ chối phiếu 0 dòng và qty ≤ 0', () => {
    expect(() => receiptDocSchema.parse({ lines: [] })).toThrow()
    expect(() =>
      receiptDocSchema.parse({ lines: [{ material_id: UUID, qty: 0 }] }),
    ).toThrow()
  })
})

describe('issueDocSchema — BR-09 ở tầng schema', () => {
  it('xuất theo LSX bắt buộc production_order_id', () => {
    expect(() =>
      issueDocSchema.parse({ kind: 'lsx', lines: [{ material_id: UUID, qty: 1 }] }),
    ).toThrow()
    const p = issueDocSchema.parse({
      kind: 'lsx',
      production_order_id: UUID,
      lines: [{ material_id: UUID, qty: 1 }],
    })
    expect(p.production_order_id).toBe(UUID)
  })

  it('xuất thường ngày không cần LSX', () => {
    const p = issueDocSchema.parse({
      kind: 'daily',
      lines: [{ material_id: UUID, qty: 2 }],
    })
    expect(p.kind).toBe('daily')
  })

  // 05/12/2026: refine cấp phiếu chỉ nhận bộ mã chữ cũ → "Mã lý do xuất không hợp lệ" với X6.
  it('nhận mã xuất X2/X6/X7 lẫn mã chữ đời trước; chặn mã nhập', () => {
    const base = { kind: 'daily', lines: [{ material_id: UUID, qty: 1 }] }
    for (const ma of ['X6', 'X2', 'sua-may'])
      expect(
        issueDocSchema.safeParse({ ...base, reason_code: ma, reason: 'x' }).success,
      ).toBe(true)
    expect(issueDocSchema.safeParse({ ...base, reason_code: 'N1' }).success).toBe(false)
  })

  // 09/12/2026: X8 "Cấp cho sản xuất" là lý do màn Xuất điền sẵn — đi qua mà không cần diễn giải.
  it('nhận X8 cấp cho sản xuất không kèm diễn giải; X7 thì vẫn bắt ghi', () => {
    const base = { kind: 'daily', lines: [{ material_id: UUID, qty: 1 }] }
    expect(issueDocSchema.safeParse({ ...base, reason_code: 'X8' }).success).toBe(true)
    expect(issueDocSchema.safeParse({ ...base, reason_code: 'X7' }).success).toBe(false)
  })
})

describe('receiptDocSchema — lùi ngày chứng từ (05/10/2026)', () => {
  // Ngày tương đối theo lịch VN của hôm nay — test không gãy theo ngày chạy.
  const lui = (n: number) => {
    const t = todayVn()
    return new Date(Date.UTC(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8, 10) - n))
      .toISOString()
      .slice(0, 10)
  }
  const phieu = (o: Record<string, unknown>) => ({
    po_id: UUID,
    lines: [{ material_id: UUID, qty: 1, po_line_id: UUID }],
    ...o,
  })
  const loi = (o: Record<string, unknown>) =>
    receiptDocSchema.safeParse(phieu(o)).error?.issues.map((i) => i.path.join('.'))

  it('lùi ≤ 7 ngày: không cần lý do', () => {
    expect(loi({ doc_date: lui(7) })).toBeUndefined()
  })
  it('lùi 8–60 ngày: thiếu lý do → lỗi ở backdate_reason; có lý do → qua', () => {
    expect(loi({ doc_date: lui(15) })).toEqual(['backdate_reason'])
    expect(
      loi({ doc_date: lui(60), backdate_reason: 'nhập bù hàng về trước' }),
    ).toBeUndefined()
  })
  it('lùi > 60 ngày hoặc tương lai → lỗi ở doc_date', () => {
    expect(loi({ doc_date: lui(61), backdate_reason: 'nhập bù' })).toEqual(['doc_date'])
    expect(loi({ doc_date: lui(-1) })).toEqual(['doc_date'])
  })
  it('phiếu lập lại (fix_of_doc_id) giữ ngày cũ — không giới hạn ở schema, service kiểm', () => {
    expect(loi({ doc_date: lui(120), fix_of_doc_id: UUID })).toBeUndefined()
  })
})

describe('materialActiveSchema — ngừng dùng bắt lý do', () => {
  it('ngừng dùng không lý do → lỗi ở ô reason', () => {
    const r = materialActiveSchema.safeParse({ active: false, reason: '  ' })
    expect(r.success).toBe(false)
    expect(r.error?.issues[0].path).toEqual(['reason'])
  })
  it('lý do một chữ ("không") → lỗi (18/12/2026)', () => {
    expect(
      materialActiveSchema.safeParse({ active: false, reason: 'không' }).success,
    ).toBe(false)
  })
  it('ngừng dùng có lý do / dùng lại không lý do → hợp lệ', () => {
    expect(
      materialActiveSchema.safeParse({ active: false, reason: 'NCC ngừng SX' }).success,
    ).toBe(true)
    expect(materialActiveSchema.safeParse({ active: true }).success).toBe(true)
  })
})

describe('receiptDocSchema — hoàn kho từ tổ (05/12/2026)', () => {
  const line = { material_id: UUID, qty: '5' }
  it('hoan_kho không gắn đơn mua / lệnh → hợp lệ', () => {
    expect(
      receiptDocSchema.safeParse({
        hoan_kho: true,
        counterparty: 'Tổ Hàn',
        lines: [line],
      }).success,
    ).toBe(true)
  })
  it('hoan_kho kèm po_id hoặc production_order_id → bị chặn', () => {
    expect(
      receiptDocSchema.safeParse({ hoan_kho: true, po_id: UUID, lines: [line] }).success,
    ).toBe(false)
    expect(
      receiptDocSchema.safeParse({
        hoan_kho: true,
        production_order_id: UUID,
        lines: [line],
      }).success,
    ).toBe(false)
  })
})
