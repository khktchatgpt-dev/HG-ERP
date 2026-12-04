import { describe, expect, it } from 'vitest'
import { congDv, dsChang, type ChangNguon, type LenhPhieu } from './pgt-lenh'

const T = '2026-12-04'
let n = 0
const P = (o: Partial<LenhPhieu>): LenhPhieu => ({
  id: `p${++n}`,
  doc_no: `PGT-${String(n).padStart(4, '0')}`,
  lsx_id: 'a',
  from_stage: 'phoi',
  to_stage: 'han',
  from_team_id: 'tp',
  to_team_id: 'th',
  status: 'da_nhan',
  reverses_doc_id: null,
  reversed_by_no: null,
  chenh_dong: 0,
  chenh: [],
  nhan: [['cái', 10]],
  entry_date: T,
  ...o,
})
const N = (o: Partial<ChangNguon>): ChangNguon => ({
  stage: 'phoi',
  next_stage: 'han',
  xong: [['cái', 100]],
  giao: [['cái', 60]],
  con: [['cái', 40]],
  ghi_cuoi: T,
  giao_cuoi: T,
  ...o,
})
const S = ['phoi', 'han', 'nguoi', 'son']

describe('dsChang — dải đường đi của một lệnh', () => {
  it('chặng theo thứ tự công đoạn; trạng thái vướng / đều / chưa phiếu / chưa tới', () => {
    const cs = dsChang(
      [
        N({ stage: 'nguoi', xong: [['cụm', 5]], giao: [], con: [['cụm', 5]] }),
        N({ stage: 'phoi', giao_cuoi: '2026-11-01' }),
        N({ stage: 'han', xong: [['cụm', 20]], giao: [['cụm', 20]], con: [] }),
        N({ stage: 'son', xong: [], giao: [], con: [] }),
      ],
      [
        P({ from_stage: 'han', to_stage: 'nguoi', nhan: [['cụm', 20]] }),
        P({ from_stage: 'phoi', nhan: [['cái', 60]] }),
      ],
      S,
      T,
    )
    expect(cs.map((c) => [c.stage, c.trang])).toEqual([
      ['phoi', 'vuong'],
      ['han', 'deu'],
      ['nguoi', 'chua_phieu'],
      ['son', 'chua_toi'],
    ])
    expect(cs[0].vuong).toMatchObject({ kind: 'ton', ngay: 33, da_giao: true })
    expect(cs[1]).toMatchObject({ to_stage: 'nguoi', nhan: [['cụm', 20]] })
    expect(cs[2].to_stage).toBe('han') // chưa phiếu → gợi ý nguồn
  })

  it('nhận bỏ phiếu huỷ, phiếu đảo và phiếu đã bị đảo; bảng vẫn bày đủ', () => {
    const cs = dsChang(
      [N({})],
      [
        P({ nhan: [['cái', 30]] }),
        P({ nhan: [['cái', 7]], reversed_by_no: 'PGT-9' }),
        P({ nhan: [['cái', -7]], reverses_doc_id: 'x' }),
        P({ status: 'da_huy', nhan: null }),
        P({ status: 'da_giao', nhan: null, entry_date: '2026-12-01' }),
      ],
      S,
      T,
    )
    expect(cs[0]).toMatchObject({
      nhan: [['cái', 30]],
      hieu_luc: 2,
      cho_nhan: 1,
      vuong: { kind: 'tre', ngay: 3 },
    })
    expect(cs[0].phieu).toHaveLength(5)
  })

  it('congDv cộng theo đơn vị, không cộng dọc khác đơn vị', () => {
    expect(
      congDv([
        [['cái', 1.1]],
        [
          ['cái', 2.2],
          ['cụm', 1],
        ],
      ]),
    ).toEqual([
      ['cái', 3.3],
      ['cụm', 1],
    ])
  })
})
