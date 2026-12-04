import { describe, expect, it } from 'vitest'
import { catalogItems, kichThuocText, vatLieuText } from './catalog'
import type { ExistingSp } from './sp-excel'

const sp = (over: Partial<ExistingSp>): ExistingSp =>
  ({
    id: 'p1',
    code: 'CH0001HG-AL',
    name: 'Ghế',
    frame_material: 'AL',
    customer_name: 'GIGA',
    customer_item_code: 'N775',
    length_mm: 548,
    width_mm: 565,
    height_mm: 876,
    image_file_id: 'f1',
    // Trường nội bộ — phải KHÔNG lọt vào catalog:
    pk: { pk_qty: 3 },
    locked_at: '2026-01-01',
    ...over,
  }) as unknown as ExistingSp

describe('catalog gửi khách', () => {
  it('kích thước và vật liệu hiển thị được', () => {
    expect(kichThuocText(548, 565, 876)).toBe('548 × 565 × 876 mm')
    expect(kichThuocText(548, null, 876)).toBe('')
    expect(vatLieuText('IR')).toBe('Sắt')
    expect(vatLieuText(null)).toBe('')
  })

  it('chỉ giữ trường gửi khách, sắp theo mã, ảnh qua URL ổn định', () => {
    const rows = catalogItems(
      [
        sp({ id: 'b', code: 'TB0002HG-AL' }),
        sp({ id: 'a', code: 'CH0001HG-AL', image_file_id: null }),
      ],
      (f) => `/img/${f}`,
    )
    expect(rows.map((r) => r.code)).toEqual(['CH0001HG-AL', 'TB0002HG-AL'])
    expect(rows[0].imageUrl).toBeNull()
    expect(rows[1].imageUrl).toBe('/img/f1')
    expect(Object.keys(rows[1]).sort()).toEqual(
      [
        'code',
        'customer',
        'customerCode',
        'id',
        'imageUrl',
        'kichThuoc',
        'loai',
        'loaiTen',
        'name',
        'vatLieu',
      ].sort(),
    )
    expect(JSON.stringify(rows)).not.toContain('pk')
    expect(JSON.stringify(rows)).not.toContain('locked')
  })
})
