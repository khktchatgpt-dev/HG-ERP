import { describe, expect, it } from 'vitest'
import {
  demTab,
  gomNgay,
  gomPhieu,
  kyNhanh,
  kyXem,
  LOC_RONG,
  locPhieu,
  luaChon,
  PDG_TABS,
  tenNgan,
  theoTab,
  tongPhieu,
  type PdgDocIn,
  type PdgLineIn,
} from './phieu-da-ghi'
import type { CountLevel } from './stage-config'

const doc = (o: Partial<PdgDocIn> & { id: string }): PdgDocIn => ({
  doc_no: `PBS-2026-${o.id}`,
  entry_date: '2026-12-05',
  created_at: '2026-12-05T02:00:00Z',
  production_order_id: 'L1',
  lsx_code: '02/26-27 - ROSCO',
  stage: 'phoi',
  team_department_id: 'T-PHOI',
  team_name: 'Tổ Phôi',
  created_by: 'U-LOAN',
  created_by_name: 'Nguyễn Thị Kim Loan',
  labor_hours: null,
  nhap_bu: false,
  ...o,
})
let stt = 0
const line = (o: Partial<PdgLineIn> & { doc_id: string }): PdgLineIn => ({
  id: `E${++stt}`,
  qty: 100,
  kg: null,
  defect_qty: 0,
  rework_qty: 0,
  created_at: '2026-12-05T02:00:00Z',
  component_name: 'Ống chân',
  component_cluster: null,
  component_sort: 1,
  product_code: '2723876-A',
  ...o,
})

const LEVEL: Record<string, CountLevel> = { phoi: 'part', han: 'cluster', son: 'cluster' }
const levelOf = (s: string) => LEVEL[s] ?? 'unit'
const LABEL: Record<string, string> = { phoi: 'Phôi', han: 'Hàn', son: 'Sơn', dan: 'Đan' }
const labelOf = (s: string) => LABEL[s] ?? s

/** Bộ mẫu theo hình dữ liệu thật tuần 02–07/12/2026. */
function mau() {
  const docs = [
    doc({ id: '1127', labor_hours: 2 }),
    doc({
      id: '1126',
      stage: 'han',
      team_department_id: 'T-HAN',
      team_name: 'Tổ Hàn',
      created_at: '2026-12-05T01:00:00Z',
    }),
    doc({ id: '1125', entry_date: '2026-12-04', created_at: '2026-12-04T03:00:00Z' }),
    doc({
      id: '0900',
      entry_date: '2026-12-01',
      created_at: '2026-11-30T03:00:00Z',
      nhap_bu: true,
      created_by: 'U-ADMIN',
      created_by_name: 'Quản trị viên',
      production_order_id: 'L2',
      lsx_code: '13/26 - MERXX',
    }),
  ]
  const lines = [
    line({ doc_id: '1127', id: 'a2', component_sort: 7, qty: 131, kg: 85.8 }),
    line({
      doc_id: '1127',
      id: 'a1',
      component_sort: 2,
      qty: 300,
      kg: 300,
      component_name: 'Cụm chân giữa/ ống chân',
    }),
    line({
      doc_id: '1126',
      id: 'b1',
      qty: 431,
      component_name: 'Chân giữa',
      component_cluster: 'Cụm chân giữa',
    }),
    line({ doc_id: '1125', id: 'c1', qty: 2000, kg: 2000.5, product_code: '2722875' }),
    line({
      doc_id: '1125',
      id: 'c2',
      qty: 456,
      kg: 365.1,
      defect_qty: 3,
      rework_qty: 2,
      product_code: '2722875',
      component_name: 'Giằng chân',
      component_sort: 9,
    }),
    line({
      doc_id: '0900',
      id: 'd1',
      qty: 50,
      product_code: 'BN0229HG-IR',
      component_name: 'Thanh dọc mê',
    }),
    // Dòng lẻ trước thời phiếu (doc_id null) không thuộc phiếu nào.
    line({ doc_id: null as unknown as string, id: 'x1', qty: 9999 }),
  ]
  return gomPhieu(docs, lines, new Set(['c2']))
}

describe('gomPhieu', () => {
  it('một phiếu một hàng: cộng dòng, kg, lỗi; dòng đầu theo giờ ghi rồi thứ tự bảng chi tiết', () => {
    const rows = mau()
    const p = rows.find((r) => r.doc_no === 'PBS-2026-1127')!
    expect(p.n_lines).toBe(2)
    expect(p.qty).toBe(431)
    expect(p.kg).toBe(385.8)
    expect(p.first_name).toBe('Cụm chân giữa/ ống chân')
    expect(p.first_code).toBe('2723876-A')
    expect(p.edited).toBe(false)
  })

  it('phiếu không dòng nào có kg thì kg = null (bày "—", không phải 0)', () => {
    expect(mau().find((r) => r.doc_no === 'PBS-2026-1126')!.kg).toBeNull()
  })

  it('xếp ngày sổ mới trước, cùng ngày thì phiếu ghi sau đứng trên', () => {
    expect(mau().map((r) => r.doc_no)).toEqual([
      'PBS-2026-1127',
      'PBS-2026-1126',
      'PBS-2026-1125',
      'PBS-2026-0900',
    ])
  })

  it('đánh dấu "đã sửa" khi có dòng nằm trong nhật ký sửa', () => {
    expect(mau().find((r) => r.doc_no === 'PBS-2026-1125')!.edited).toBe(true)
  })

  it('phiếu không còn dòng nào vẫn ra một hàng 0 dòng', () => {
    const [r] = gomPhieu([doc({ id: '1' })], [], new Set())
    expect(r.n_lines).toBe(0)
    expect(r.qty).toBe(0)
    expect(r.first_name).toBeNull()
  })
})

describe('locPhieu + tab', () => {
  it('ô tìm soi số phiếu, MỌI mã hàng và tên chi tiết của phiếu, không phân biệt dấu', () => {
    const rows = mau()
    const tim = (s: string) =>
      locPhieu(rows, { ...LOC_RONG, tim: s }).map((r) => r.doc_no)
    expect(tim('1126')).toEqual(['PBS-2026-1126'])
    // "Giằng chân" là dòng THỨ HAI của 1125 — không nằm ở cột bày nhưng vẫn tìm ra.
    expect(tim('giang chan')).toEqual(['PBS-2026-1125'])
    expect(tim('bn0229')).toEqual(['PBS-2026-0900'])
    // Tên cụm của dòng hàn.
    expect(tim('cụm chân giữa')).toEqual(['PBS-2026-1127', 'PBS-2026-1126'])
    expect(tim('rosco 2722875')).toEqual(['PBS-2026-1125'])
    expect(tim('khongco')).toEqual([])
  })

  it('lọc lệnh · công đoạn · tổ · người ghi', () => {
    const rows = mau()
    expect(locPhieu(rows, { ...LOC_RONG, lsx: 'L2' })).toHaveLength(1)
    expect(locPhieu(rows, { ...LOC_RONG, stage: 'han' })).toHaveLength(1)
    expect(locPhieu(rows, { ...LOC_RONG, team: 'T-PHOI' })).toHaveLength(3)
    expect(locPhieu(rows, { ...LOC_RONG, actor: 'U-ADMIN' })).toHaveLength(1)
    expect(locPhieu(rows, { ...LOC_RONG, team: 'T-PHOI', actor: 'U-LOAN' })).toHaveLength(
      2,
    )
  })

  it('số trên tab = số hàng tab đó bày; phiếu nạp bù không tính thiếu giờ công', () => {
    const rows = mau()
    const n = demTab(rows)
    expect(n).toEqual({ all: 4, thieu_gio: 2, loi: 1, da_sua: 1 })
    for (const t of PDG_TABS) expect(theoTab(rows, t.key)).toHaveLength(n[t.key])
    expect(theoTab(rows, 'thieu_gio').map((r) => r.doc_no)).toEqual([
      'PBS-2026-1126',
      'PBS-2026-1125',
    ])
  })

  it('phiếu chỉ có sửa lại (không phế) vẫn vào tab Có lỗi / sửa lại', () => {
    const rows = gomPhieu(
      [doc({ id: '1' })],
      [line({ doc_id: '1', rework_qty: 4 })],
      new Set(),
    )
    expect(demTab(rows).loi).toBe(1)
  })
})

describe('gomNgay + tongPhieu', () => {
  it('gom theo ngày sổ kèm số phiếu, số dòng', () => {
    const g = gomNgay(mau())
    expect(g.map((x) => [x.date, x.rows.length, x.n_lines])).toEqual([
      ['2026-12-05', 2, 3],
      ['2026-12-04', 1, 2],
      ['2026-12-01', 1, 1],
    ])
  })

  it('khác bậc đếm thì Đạt KHÔNG cộng và nói vì sao bằng tên công đoạn', () => {
    const t = tongPhieu(mau(), levelOf, labelOf)
    expect(t.n).toBe(4)
    expect(t.lines).toBe(6)
    expect(t.qty).toBeNull()
    expect(t.qty_note).toBe('Phôi đếm chi tiết, Hàn đếm cụm nên Đạt không cộng')
    expect(t.loi).toBe(5)
    expect(t.kg).toBe(2751.4)
    expect(t.thieu_gio).toBe(2)
    expect(t.gio).toBe(2)
  })

  it('lọc còn một công đoạn thì Đạt cộng được', () => {
    const t = tongPhieu(locPhieu(mau(), { ...LOC_RONG, stage: 'phoi' }), levelOf, labelOf)
    expect(t.qty).toBe(431 + 2456 + 50)
    expect(t.qty_note).toBeNull()
  })

  it('hai công đoạn CÙNG bậc đếm (Hàn + Sơn đều đếm cụm) vẫn cộng được', () => {
    const rows = gomPhieu(
      [doc({ id: '1', stage: 'han' }), doc({ id: '2', stage: 'son' })],
      [line({ doc_id: '1', qty: 10 }), line({ doc_id: '2', qty: 5 })],
      new Set(),
    )
    expect(tongPhieu(rows, levelOf, labelOf).qty).toBe(15)
  })

  it('quá ba công đoạn thì câu chú nói theo bậc đếm cho gọn', () => {
    const rows = gomPhieu(
      ['phoi', 'han', 'son', 'dan'].map((s, i) => doc({ id: String(i), stage: s })),
      [],
      new Set(),
    )
    expect(tongPhieu(rows, levelOf, labelOf).qty_note).toBe(
      'có cả chi tiết, cụm, bộ (cái) nên Đạt không cộng',
    )
  })
})

describe('luaChon', () => {
  it('chỉ bày lệnh / công đoạn / tổ / người CÓ phiếu; công đoạn theo lộ trình', () => {
    const c = luaChon(mau(), labelOf, ['phoi', 'han', 'son'])
    expect(c.stage).toEqual([
      { id: 'phoi', label: 'Phôi' },
      { id: 'han', label: 'Hàn' },
    ])
    expect(c.lsx.map((x) => x.label)).toEqual(['02/26-27 - ROSCO', '13/26 - MERXX'])
    expect(c.actor.map((x) => x.label)).toEqual(['Nguyễn Thị Kim Loan', 'Quản trị viên'])
    expect(c.team.map((x) => x.id).sort()).toEqual(['T-HAN', 'T-PHOI'])
  })
})

describe('kyXem', () => {
  const today = '2026-12-08'
  it('mặc định từ mùng 1 tháng này tới hôm nay', () => {
    expect(kyXem({}, today)).toEqual({ tu: '2026-12-01', den: '2026-12-08', cat: false })
  })
  it('ngày chưa tới / sai dạng / ngày không có thật thì kéo về hợp lệ', () => {
    expect(kyXem({ tu: '2026-12-01', den: '2026-12-31' }, today).den).toBe(today)
    expect(kyXem({ tu: 'abc', den: '2026-11-15' }, today)).toEqual({
      tu: '2026-11-01',
      den: '2026-11-15',
      cat: false,
    })
    expect(kyXem({ tu: '2026-02-30', den: '2026-03-05' }, today).tu).toBe('2026-03-01')
  })
  it('từ > đến thì xem đúng ngày đến', () => {
    expect(kyXem({ tu: '2026-12-07', den: '2026-12-03' }, today)).toMatchObject({
      tu: '2026-12-03',
      den: '2026-12-03',
    })
  })
  it('dài quá 92 ngày thì cắt đầu và báo đã cắt', () => {
    const k = kyXem({ tu: '2026-01-01', den: '2026-12-08' }, today)
    expect(k).toEqual({ tu: '2026-09-08', den: '2026-12-08', cat: true })
  })
  it('kyNhanh nhận ra Hôm nay / Tháng này', () => {
    expect(kyNhanh(today, today, today)).toEqual({ hom_nay: true, thang_nay: false })
    expect(kyNhanh('2026-12-01', today, today)).toEqual({
      hom_nay: false,
      thang_nay: true,
    })
    expect(kyNhanh('2026-12-02', today, today)).toEqual({
      hom_nay: false,
      thang_nay: false,
    })
    // Mùng 1: hai nút là một kỳ.
    expect(kyNhanh('2026-12-01', '2026-12-01', '2026-12-01')).toEqual({
      hom_nay: true,
      thang_nay: true,
    })
  })
})

describe('tenNgan', () => {
  it('họ tên dài lấy hai chữ cuối, tên ngắn giữ nguyên', () => {
    expect(tenNgan('Nguyễn Thị Kim Loan')).toBe('Kim Loan')
    expect(tenNgan('Quản trị viên')).toBe('Quản trị viên')
    expect(tenNgan(null)).toBe('—')
  })
})
