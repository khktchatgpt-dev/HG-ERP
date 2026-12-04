import { describe, expect, it } from 'vitest'
import { theoLenh, type TheoLenhLsx, type TheoLenhPhieu } from './pgt-theo-lenh'

const T = '2026-12-03'
const L = (id: string, o: Partial<TheoLenhLsx> = {}): TheoLenhLsx => ({
  id,
  code: id.toUpperCase(),
  customer_name: 'K',
  ship_date: null,
  closed: false,
  ...o,
})
const P = (o: Partial<TheoLenhPhieu>): TheoLenhPhieu => ({
  lsx_id: 'a',
  from_stage: 'phoi',
  status: 'da_nhan',
  reverses_doc_id: null,
  chenh_dong: 0,
  entry_date: T,
  ...o,
})

describe('theoLenh', () => {
  it('ô gom tồn + chờ nhận + chênh; ✓ khi đã có phiếu mà không còn gì', () => {
    const r = theoLenh(
      [L('a'), L('b', { ship_date: '2026-12-10' })],
      [
        {
          lsx_id: 'a',
          stage: 'han',
          ton: [['cụm', 12]],
          ghi_cuoi: '2026-11-28',
          giao_cuoi: null,
        },
        { lsx_id: 'b', stage: 'phoi', ton: [['cái', 5]], ghi_cuoi: T, giao_cuoi: null },
      ],
      [
        P({}),
        P({ from_stage: 'han', status: 'da_giao', entry_date: '2026-12-01' }),
        P({ from_stage: 'han', status: 'da_giao' }),
        P({ from_stage: 'nguoi', chenh_dong: 2 }),
        P({ from_stage: 'son', status: 'da_huy' }),
        P({ from_stage: 'son', reverses_doc_id: 'x' }),
      ],
      ['phoi', 'han', 'nguoi', 'son'],
      T,
    )
    expect(r.cols).toEqual(['phoi', 'han', 'nguoi'])
    const a = r.rows.find((x) => x.lsx.id === 'a')!
    expect(a.o.phoi.xong).toBe(true)
    expect(a.o.han).toMatchObject({ ton: [['cụm', 12]], lau: true, cho: 2, tre: 1 })
    expect(a.o.nguoi).toMatchObject({ chenh: 1, xong: false })
    expect(a.o.son).toBeUndefined()
    // a kẹt 3 ô (tồn lâu, nhận trễ, chênh) → lên trước b dù b có hạn xuất.
    expect(r.rows.map((x) => x.lsx.id)).toEqual(['a', 'b'])
    expect(r.rows[1].o.phoi.lau).toBe(false)
  })

  it('lệnh đã xong không vào bảng', () => {
    const r = theoLenh([L('a', { closed: true })], [], [P({})], ['phoi'], T)
    expect(r.rows).toEqual([])
    expect(r.cols).toEqual([])
  })
})
