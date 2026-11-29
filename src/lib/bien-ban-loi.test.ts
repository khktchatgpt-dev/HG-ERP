import { describe, expect, it } from 'vitest'
import {
  coLoi,
  loaiLoi,
  pct,
  soDaDoi,
  soKiemTra,
  tongNcr,
  tyLeLoi,
  khopTim,
  NCR_CHIPS,
  soTabBienBan,
  xepBaoCao,
  type NcrBaoCaoRow,
  type NcrLine,
} from './bien-ban-loi'

const d = (p: Partial<NcrLine> & { entry_id: string }): NcrLine => ({
  product_code: '2722239',
  product_name: 'IBIZA Bàn Chữ nhật',
  name: 'Khung viền bàn dọc',
  cluster: null,
  qty: 600,
  defect: 0,
  rework: 0,
  reason: '',
  ...p,
})

describe('biên bản lỗi — số', () => {
  it('có lỗi = phế hoặc sửa lại > 0', () => {
    expect(coLoi({ defect: 0, rework: 0 })).toBe(false)
    expect(coLoi({ defect: 0, rework: 8 })).toBe(true)
    expect(coLoi({ defect: 12 })).toBe(true)
  })

  it('SL kiểm tra = đạt + lỗi + sửa; tỷ lệ = (lỗi + sửa) / kiểm tra', () => {
    const a = d({ entry_id: 'a', defect: 12 })
    expect(soKiemTra(a)).toBe(612)
    expect(pct(tyLeLoi(a))).toBe('2,0%')
    expect(tyLeLoi({ qty: 0, defect: 0, rework: 0 })).toBeNull()
    expect(pct(null)).toBe('—')
  })

  it('cộng biên bản và gộp loại lỗi không trùng', () => {
    const ls = [
      d({ entry_id: 'a', defect: 12, reason: 'Cắt sai kích thước' }),
      d({ entry_id: 'b', qty: 600, rework: 8, reason: 'Ba via / cạnh sắc' }),
      d({ entry_id: 'c', defect: 1, reason: 'Cắt sai kích thước' }),
    ]
    const t = tongNcr(ls)
    expect(t).toMatchObject({ qty: 1800, defect: 13, rework: 8, kiemTra: 1821 })
    expect(loaiLoi(ls)).toBe('Cắt sai kích thước; Ba via / cạnh sắc')
  })
})

describe('soDaDoi', () => {
  const chup = [d({ entry_id: 'a', defect: 12 }), d({ entry_id: 'b', rework: 8 })]
  it('khớp → null', () => {
    expect(
      soDaDoi(chup, [
        { id: 'a', defect: 12, rework: 0 },
        { id: 'b', defect: 0, rework: 8 },
      ]),
    ).toBeNull()
  })
  it('sửa số lỗi → trước / sau', () => {
    expect(
      soDaDoi(chup, [
        { id: 'a', defect: 6, rework: 0 },
        { id: 'b', defect: 0, rework: 8 },
      ]),
    ).toEqual({ truoc: 20, sau: 14 })
  })
  it('dòng bị xoá tính 0; dòng mới có lỗi cộng vào', () => {
    expect(
      soDaDoi(chup, [
        { id: 'a', defect: 12, rework: 0 },
        { id: 'z', defect: 3, rework: 0 },
      ]),
    ).toEqual({ truoc: 20, sau: 15 })
  })
  it('dòng mới không lỗi không làm đổi', () => {
    expect(
      soDaDoi(chup, [
        { id: 'a', defect: 12, rework: 0 },
        { id: 'b', defect: 0, rework: 8 },
        { id: 'y', defect: 0, rework: 0 },
      ]),
    ).toBeNull()
  })
})

describe('tab Biên bản lỗi — lọc, xếp, đếm (bản vẽ 3vDLL5jp…)', () => {
  const r = (o: Partial<NcrBaoCaoRow>): NcrBaoCaoRow => ({
    kind: 'ncr',
    key: 'k',
    ncr_id: 'n',
    code: 'NCR-2026-0001',
    doc_no: 'PBS-1',
    entry_date: '2026-11-21',
    lsx_code: '02/26-27 - ROSCO',
    product_codes: '2722239',
    stage_label: 'Phôi',
    team_name: 'Tổ Phôi',
    defect: 1,
    rework: 0,
    ty_le: 0.01,
    severity: null,
    detector: null,
    trang_thai: 'hieu_luc',
    doi: null,
    cancel_reason: null,
    ...o,
  })
  const rows = [
    r({ key: 'a', code: 'NCR-2026-0001', entry_date: '2026-11-19', trang_thai: 'huy' }),
    r({
      key: 'c',
      kind: 'chua',
      code: null,
      doc_no: 'PBS-9',
      entry_date: '2026-11-28',
      trang_thai: 'chua',
    }),
    r({ key: 'b', code: 'NCR-2026-0002', entry_date: '2026-11-21', trang_thai: 'doi' }),
    r({ key: 'd', code: 'NCR-2026-0003', entry_date: '2026-11-27' }),
  ]
  it('biên bản mới nhất trên, phiếu chưa lập đứng cuối dù mới hơn', () => {
    expect(xepBaoCao(rows).map((x) => x.key)).toEqual(['d', 'b', 'a', 'c'])
  })
  it('số trên tab = còn hiệu lực + sổ đã đổi (không đã huỷ, không chưa lập)', () => {
    expect(soTabBienBan(rows)).toBe(2)
  })
  it('chip đếm bằng đúng hàm lọc', () => {
    const n = Object.fromEntries(NCR_CHIPS.map((c) => [c.id, rows.filter(c.test).length]))
    expect(n).toEqual({ all: 4, hieu_luc: 1, doi: 1, huy: 1, chua: 1 })
  })
  it('ô tìm theo mã NCR / phiếu / lệnh / mã hàng, không phân biệt hoa thường', () => {
    expect(khopTim(rows[1], 'pbs-9')).toBe(true)
    expect(khopTim(rows[0], 'ncr-2026-0001')).toBe(true)
    expect(khopTim(rows[0], 'rosco')).toBe(true)
    expect(khopTim(rows[0], 'laura')).toBe(false)
  })
})
