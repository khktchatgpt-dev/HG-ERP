import { describe, it, expect } from 'vitest'
import {
  entriesRecordSchema,
  entryDocSubmitSchema,
  entryLineSchema,
} from './entries.schema'

/**
 * Luật dòng sổ (0173): dòng phải có SL đạt HOẶC phế (không dòng rỗng);
 * phế > 0 bắt buộc lý do. qty = 0 hợp lệ khi CHỈ báo phế lô cũ.
 */
describe('entryLineSchema', () => {
  const base = { component_id: '5f0e8db4-6f65-4f5e-9c8b-1a2b3c4d5e6f' }

  it('dòng thường: qty > 0 → hợp lệ', () => {
    const r = entryLineSchema.safeParse({ ...base, qty: 30 })
    expect(r.success).toBe(true)
  })

  it('dòng CHỈ CÓ PHẾ: qty 0 + defect + lý do → hợp lệ', () => {
    const r = entryLineSchema.safeParse({
      ...base,
      qty: 0,
      defect_qty: 3,
      defect_reason: 'móp cạnh',
    })
    expect(r.success).toBe(true)
  })

  it('dòng rỗng (qty 0, phế 0) → từ chối', () => {
    const r = entryLineSchema.safeParse({ ...base, qty: 0, defect_qty: 0 })
    expect(r.success).toBe(false)
  })

  it('qty âm → từ chối', () => {
    const r = entryLineSchema.safeParse({ ...base, qty: -1, defect_qty: 2 })
    expect(r.success).toBe(false)
  })

  it('phế > 0 mà thiếu lý do → từ chối', () => {
    const r = entryLineSchema.safeParse({ ...base, qty: 10, defect_qty: 2 })
    expect(r.success).toBe(false)
  })

  it('id ảo cụm mặc nhiên default-asm:<uuid> → hợp lệ (27/08)', () => {
    const r = entryLineSchema.safeParse({
      component_id: 'default-asm:5f0e8db4-6f65-4f5e-9c8b-1a2b3c4d5e6f',
      qty: 12,
    })
    expect(r.success).toBe(true)
  })

  it('id ảo bộ thành phẩm finish:<uuid> → hợp lệ (18/09)', () => {
    const r = entryLineSchema.safeParse({
      component_id: 'finish:5f0e8db4-6f65-4f5e-9c8b-1a2b3c4d5e6f',
      qty: 12,
    })
    expect(r.success).toBe(true)
  })

  it('id không phải uuid / tiền tố lạ → từ chối', () => {
    expect(entryLineSchema.safeParse({ component_id: 'abc', qty: 1 }).success).toBe(false)
    expect(
      entryLineSchema.safeParse({
        component_id: 'khac:5f0e8db4-6f65-4f5e-9c8b-1a2b3c4d5e6f',
        qty: 1,
      }).success,
    ).toBe(false)
  })

  /** Ô thứ ba (0206) — hỏng nhưng cứu được. */
  describe('sửa lại', () => {
    it('dòng CHỈ CÓ sửa lại → hợp lệ (món chưa mất, chỉ chờ sửa)', () => {
      const r = entryLineSchema.safeParse({
        ...base,
        qty: 0,
        rework_qty: 3,
        defect_code: 'han_lech',
      })
      expect(r.success).toBe(true)
    })

    it('ba ô cùng lúc → hợp lệ', () => {
      const r = entryLineSchema.safeParse({
        ...base,
        qty: 10,
        defect_qty: 2,
        rework_qty: 3,
        defect_code: 'han_nut',
      })
      expect(r.success).toBe(true)
    })

    it('sửa lại > 0 mà không nêu lý do → từ chối', () => {
      const r = entryLineSchema.safeParse({ ...base, qty: 0, rework_qty: 3 })
      expect(r.success).toBe(false)
    })

    it('ba ô đều 0 → từ chối (không có dòng rỗng)', () => {
      const r = entryLineSchema.safeParse({
        ...base,
        qty: 0,
        defect_qty: 0,
        rework_qty: 0,
      })
      expect(r.success).toBe(false)
    })
  })

  /** Lý do: mã HOẶC chữ, không ép chọn mã (danh mục từng bị bỏ 07/2026). */
  describe('lý do lỗi', () => {
    it('chỉ có mã, không có chữ → hợp lệ', () => {
      const r = entryLineSchema.safeParse({
        ...base,
        qty: 5,
        defect_qty: 1,
        defect_code: 'tray_xuoc',
      })
      expect(r.success).toBe(true)
    })

    it('chỉ có chữ, không có mã → vẫn hợp lệ (đường cũ không bị chặn)', () => {
      const r = entryLineSchema.safeParse({
        ...base,
        qty: 5,
        defect_qty: 1,
        defect_reason: 'ống bị bẹp lúc vận chuyển',
      })
      expect(r.success).toBe(true)
    })

    it('chọn “khác” mà không ghi rõ → từ chối', () => {
      const r = entryLineSchema.safeParse({
        ...base,
        qty: 5,
        defect_qty: 1,
        defect_code: 'khac',
      })
      expect(r.success).toBe(false)
    })
  })
})

describe('entriesRecordSchema — giờ công đầu phiếu (0296)', () => {
  const base = {
    stage: 'son',
    entry_date: '2026-10-16',
    team_department_id: null,
    entries: [{ component_id: '11111111-1111-1111-1111-111111111111', qty: 416 }],
  }
  it('giờ công KHÔNG bắt buộc (chốt 08/12/2026): thiếu vẫn qua, có thì giữ', () => {
    expect(entriesRecordSchema.safeParse(base).success).toBe(true)
    const r = entriesRecordSchema.safeParse({
      ...base,
      worker_count: 6,
      hours_per_worker: 8,
    })
    expect(r.success).toBe(true)
    expect(r.data).toMatchObject({ worker_count: 6, hours_per_worker: 8 })
  })
  it('null không bị ép thành 0; cờ `submit` của client cũ bị bỏ, không làm vỡ', () => {
    expect(entriesRecordSchema.safeParse({ ...base, worker_count: null }).success).toBe(
      true,
    )
    const r = entriesRecordSchema.safeParse({ ...base, submit: false })
    expect(r.success).toBe(true)
    expect(r.data).not.toHaveProperty('submit')
  })
  it('chặn số người lẻ, giờ quá 24, ca ngoài 1–3', () => {
    expect(entriesRecordSchema.safeParse({ ...base, worker_count: 2.5 }).success).toBe(
      false,
    )
    expect(entriesRecordSchema.safeParse({ ...base, hours_per_worker: 25 }).success).toBe(
      false,
    )
    expect(entriesRecordSchema.safeParse({ ...base, shift: 4 }).success).toBe(false)
  })
  it('PATCH đưa phiếu nháp đời cũ vào sổ nhận body rỗng hoặc giờ công', () => {
    expect(entryDocSubmitSchema.safeParse({}).success).toBe(true)
    expect(
      entryDocSubmitSchema.safeParse({ worker_count: 4, hours_per_worker: 3.5 }).success,
    ).toBe(true)
  })
})
