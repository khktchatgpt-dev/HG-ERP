import { describe, expect, it } from 'vitest'
import { coDinhMucSanXuat } from './dinh-muc-san-xuat'

describe('coDinhMucSanXuat — hồ sơ SP đã có định mức để xưởng làm theo chưa', () => {
  it('hồ sơ chưa có dòng nào → chưa, kể cả khi cờ đã là done', () => {
    expect(coDinhMucSanXuat({ nhom: [], bomStatus: 'none' })).toBe(false)
    expect(coDinhMucSanXuat({ nhom: [], bomStatus: 'done' })).toBe(false)
  })

  it('chỉ có vật tư mua do Cung ứng ghi (cờ none / drawing) → chưa', () => {
    const nhom = ['NGU_KIM', 'PACKAGING', 'SON_HC', 'HARDWARE']
    expect(coDinhMucSanXuat({ nhom, bomStatus: 'drawing' })).toBe(false)
    expect(coDinhMucSanXuat({ nhom, bomStatus: 'none' })).toBe(false)
    expect(coDinhMucSanXuat({ nhom, bomStatus: null })).toBe(false)
  })

  it('dòng chưa xếp nhóm coi như vật tư mua — không đủ để gọi là có định mức', () => {
    expect(
      coDinhMucSanXuat({ nhom: [null, undefined, 'OTHER'], bomStatus: 'drawing' }),
    ).toBe(false)
  })

  it('có một dòng khung hoặc gỗ → có, dù cờ chưa done (bản xưởng khởi tạo là drawing)', () => {
    expect(coDinhMucSanXuat({ nhom: ['NGU_KIM', 'FRAME'], bomStatus: 'drawing' })).toBe(
      true,
    )
    expect(coDinhMucSanXuat({ nhom: ['WOOD'], bomStatus: 'none' })).toBe(true)
  })

  it('SP không có khung (nệm rời) do người có quyền định mức khai, cờ done → có', () => {
    expect(
      coDinhMucSanXuat({
        nhom: ['CUSHION', 'FABRIC', 'ZIPPER', 'LABEL'],
        bomStatus: 'done',
      }),
    ).toBe(true)
  })
})
