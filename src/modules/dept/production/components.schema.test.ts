import { describe, expect, it } from 'vitest'
import { BANG_CHI_TIET_TOI_DA, componentsSaveSchema } from './components.schema'

const LINE = '22222222-2222-4222-8222-222222222222'
const dong = (i: number) => ({
  id: null,
  production_order_line_id: LINE,
  kind: 'part' as const,
  cluster: 'CỤM CHÂN',
  name: `Chi tiết ${i}`,
  group_code: 'FRAME',
  qty_per_unit: 2,
  dm_kg: 0.53,
  stages: null,
})
const bang = (n: number) => Array.from({ length: n }, (_, i) => dong(i))

/**
 * 07/12/2026: màn gửi TRỌN bảng của lệnh. Trần 500 dòng làm mọi lượt Lưu ở lệnh lớn
 * (02 ROSCO 1.498 dòng, 01 GIGA 1.053, 01 LAURA 607) bị 400 — thống kê sửa không ghi được.
 */
describe('componentsSaveSchema — trần số dòng một lượt Lưu', () => {
  it('nhận bảng của lệnh lớn nhất đang chạy (1.498 dòng) và còn dư', () => {
    for (const n of [501, 1498, 3000]) {
      const r = componentsSaveSchema.safeParse({ lines: bang(n) })
      expect(r.success, `${n} dòng`).toBe(true)
    }
  })

  it('trần phải cao hơn hẳn lệnh lớn nhất đã đo', () => {
    expect(BANG_CHI_TIET_TOI_DA).toBeGreaterThanOrEqual(1498 * 2)
  })

  it('vượt trần thì từ chối bằng câu tiếng Việt, không phải "Too big…"', () => {
    const r = componentsSaveSchema.safeParse({ lines: bang(BANG_CHI_TIET_TOI_DA + 1) })
    expect(r.success).toBe(false)
    if (!r.success) {
      expect(r.error.issues[0].message).toContain('Bảng chi tiết vượt')
      expect(r.error.issues[0].message).not.toMatch(/too big/i)
    }
  })

  it('số cụm khai nhận cùng trần với số dòng', () => {
    const r = componentsSaveSchema.safeParse({
      lines: bang(3),
      cluster_qty: Array.from({ length: 600 }, (_, i) => ({
        production_order_line_id: LINE,
        cluster: `Cụm ${i}`,
        qty: 1,
      })),
    })
    expect(r.success).toBe(true)
  })

  it('vẫn kiểm từng dòng: thiếu tên, CT/SP không dương', () => {
    expect(
      componentsSaveSchema.safeParse({ lines: [{ ...dong(1), name: '  ' }] }).success,
    ).toBe(false)
    expect(
      componentsSaveSchema.safeParse({ lines: [{ ...dong(1), qty_per_unit: 0 }] })
        .success,
    ).toBe(false)
  })
})
