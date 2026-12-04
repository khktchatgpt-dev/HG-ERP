import { describe, expect, it } from 'vitest'
import {
  dsTheoLenh,
  trongChipTL,
  type TheoLenhLsx,
  type TheoLenhPhieu,
  type TheoLenhTon,
} from './pgt-theo-lenh'

const T = '2026-12-04'
const L = (id: string, o: Partial<TheoLenhLsx> = {}): TheoLenhLsx => ({
  id,
  code: id.toUpperCase(),
  customer_name: 'K',
  ship_date: null,
  closed: false,
  ...o,
})
let n = 0
const P = (o: Partial<TheoLenhPhieu>): TheoLenhPhieu => ({
  id: `p${++n}`,
  doc_no: `PGT-${String(n).padStart(4, '0')}`,
  lsx_id: 'a',
  from_stage: 'phoi',
  to_stage: 'han',
  from_team_id: 'tp',
  to_team_id: 'th',
  status: 'da_nhan',
  reverses_doc_id: null,
  chenh_dong: 0,
  chenh: [],
  entry_date: T,
  ...o,
})
const TON = (o: Partial<TheoLenhTon>): TheoLenhTon => ({
  lsx_id: 'a',
  stage: 'phoi',
  ton: [['cái', 10]],
  ghi_cuoi: T,
  giao_cuoi: null,
  ...o,
})
const S = ['phoi', 'han', 'nguoi', 'son']

describe('dsTheoLenh — một câu vướng nặng nhất (Q3)', () => {
  it('nhận lệch thắng nhận trễ thắng tồn lâu; lệnh vướng nặng lên trước', () => {
    const rows = dsTheoLenh(
      [L('a'), L('b'), L('c'), L('d', { ship_date: '2026-12-10' })],
      [
        TON({ lsx_id: 'a', ghi_cuoi: '2026-11-01' }),
        TON({ lsx_id: 'c', stage: 'han', ghi_cuoi: '2026-11-20', ton: [['cụm', 5]] }),
        TON({
          lsx_id: 'c',
          stage: 'phoi',
          ghi_cuoi: '2026-12-01',
          giao_cuoi: '2026-12-03',
        }),
      ],
      [
        P({ lsx_id: 'a', status: 'da_giao', entry_date: '2026-12-01' }),
        P({ lsx_id: 'a', chenh_dong: 1, chenh: [['cụm', -4]] }),
        P({ lsx_id: 'b', status: 'da_giao', entry_date: '2026-11-30' }),
        P({ lsx_id: 'b', status: 'da_giao', entry_date: '2026-12-04' }),
        P({ lsx_id: 'd', status: 'da_huy' }),
      ],
      S,
      T,
    )
    expect(rows.map((r) => [r.lsx.id, r.vuong?.kind ?? null])).toEqual([
      ['a', 'chenh'],
      ['b', 'tre'],
      ['c', 'ton'],
      ['d', null],
    ])
    const b = rows[1]
    expect(b).toMatchObject({ phieu: 2, cho_nhan: 2, vuong: { ngay: 4 } })
    const c = rows[2]
    // Tồn ở Hàn nằm 14 ngày (Phôi mới giao hôm qua) → câu nói Hàn; tồn bày theo thứ tự công đoạn.
    expect(c.vuong).toMatchObject({ stage: 'han', ngay: 14, da_giao: false })
    expect(c.ton.map((t) => t.stage)).toEqual(['phoi', 'han'])
    // Phiếu đã huỷ không đếm.
    expect(rows[3]).toMatchObject({ phieu: 0, gan_nhat: null })
  })

  it('phiếu gần nhất = ngày mới nhất; lệnh xong không vào; chip đếm đúng vị từ', () => {
    const rows = dsTheoLenh(
      [L('a'), L('z', { closed: true })],
      [],
      [P({ entry_date: '2026-12-01' }), P({ entry_date: '2026-12-03' })],
      S,
      T,
    )
    expect(rows).toHaveLength(1)
    expect(rows[0].gan_nhat?.entry_date).toBe('2026-12-03')
    expect(trongChipTL(rows[0], 'deu')).toBe(true)
    expect(trongChipTL(rows[0], 'vuong')).toBe(false)
    expect(trongChipTL(rows[0], 'chua_phieu')).toBe(false)
  })
})
