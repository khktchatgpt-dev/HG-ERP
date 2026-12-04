import { describe, expect, it } from 'vitest'
import { spExcelExportIdsSchema } from './sp-excel.schema'

const U1 = '6f1c2b8e-3a4d-4e5f-8a9b-0c1d2e3f4a5b'
const U2 = '7a2d3c9f-4b5e-4f60-9b0c-1d2e3f4a5b6c'

describe('xuất SP theo id đã chọn', () => {
  it('nhận danh sách uuid hợp lệ', () => {
    expect(spExcelExportIdsSchema.safeParse({ ids: [U1, U2] }).success).toBe(true)
  })
  it('từ chối rỗng, id không phải uuid, và quá 500', () => {
    expect(spExcelExportIdsSchema.safeParse({ ids: [] }).success).toBe(false)
    expect(spExcelExportIdsSchema.safeParse({ ids: ['abc'] }).success).toBe(false)
    const nhieu = Array.from({ length: 501 }, () => U1)
    expect(spExcelExportIdsSchema.safeParse({ ids: nhieu }).success).toBe(false)
  })
})
