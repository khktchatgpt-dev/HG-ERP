import { describe, expect, it } from 'vitest'
import {
  dauDoi,
  dauGoc,
  dauProblem,
  dongDoi,
  dongProblem,
  dsPhieuHref,
  giaoVuong,
  soSau,
  vuotPhaiLam,
  xoaVuong,
  type TpLine,
} from './trang-phieu'

const doc = {
  entry_date: '2026-12-07',
  team_id: 't-phoi',
  shift: null,
  worker_count: 1,
  hours_per_worker: 2,
  note: null,
}
const tenTo = (id: string | null) =>
  ({ 't-phoi': 'Tổ Phôi', 't-son': 'Tổ Sơn Sắt' })[id ?? ''] ?? ''
const labelOf = (c: string) => ({ HAN_HO: 'Mối hàn hở' })[c]

const dong = (them: Partial<TpLine> = {}): TpLine => ({
  id: 'l1',
  component_id: 'c1',
  product_code: 'S0010HG-IR',
  product_name: 'IBIZA Sofa',
  name: 'Ống chân',
  cluster: null,
  sort: 1,
  needed: 3060,
  done: 3060,
  needed_ma: them.needed !== undefined ? them.needed : 3060,
  done_ma: them.done !== undefined ? them.done : 3060,
  shipped: 0,
  qty: 126,
  defect: 0,
  rework: 0,
  kg: 100,
  dm_kg: null,
  note: '',
  defect_code: null,
  defect_reason: '',
  ...them,
})

describe('đầu phiếu', () => {
  it('chưa đụng gì → không có thay đổi', () => {
    const r = dauDoi(doc, dauGoc(doc), tenTo)
    expect(r.gui).toEqual({})
    expect(r.doi).toEqual([])
  })

  it('đổi ngày → chỉ gửi ngày, câu đã đổi theo dd/mm/yyyy (như bản vẽ)', () => {
    const r = dauDoi(doc, { ...dauGoc(doc), date: '2026-12-05' }, tenTo)
    expect(r.gui).toEqual({ entry_date: '2026-12-05' })
    expect(r.doi).toEqual([
      { field: 'date', nhan: 'Ngày ghi sổ', truoc: '07/12/2026', sau: '05/12/2026' },
    ])
  })

  it('đổi tổ, giờ công, ghi chú — xoá trắng ô giờ là gửi null', () => {
    const r = dauDoi(
      doc,
      { ...dauGoc(doc), team: 't-son', workers: '', hours: '3,5', note: ' bù ca ' },
      tenTo,
    )
    expect(r.gui).toEqual({
      team_department_id: 't-son',
      worker_count: null,
      hours_per_worker: 3.5,
      note: 'bù ca',
    })
    expect(r.doi.map((d) => `${d.nhan}: ${d.truoc} → ${d.sau}`)).toEqual([
      'Tổ: Tổ Phôi → Tổ Sơn Sắt',
      'Số công nhân: 1 → —',
      'Giờ mỗi người: 2 → 3,5',
      'Ghi chú: — → bù ca',
    ])
  })

  it('gõ lại đúng giá trị cũ thì không tính là đổi', () => {
    const r = dauDoi(doc, { ...dauGoc(doc), hours: '2,0', note: '  ' }, tenTo)
    expect(r.gui).toEqual({})
  })

  it('giờ công TRỐNG không chặn; gõ sai mới chặn; ngày sau hôm nay chặn', () => {
    const goc = dauGoc(doc)
    expect(dauProblem({ ...goc, workers: '', hours: '' }, '2026-12-08')).toBeNull()
    expect(dauProblem({ ...goc, workers: 'ba' }, '2026-12-08')).toMatchObject({
      field: 'workers',
    })
    expect(dauProblem({ ...goc, date: '2026-12-09' }, '2026-12-08')).toEqual({
      field: 'date',
      msg: 'ngày ghi sổ không được sau hôm nay',
    })
    expect(dauProblem({ ...goc, team: '' }, '2026-12-08')).toMatchObject({
      field: 'team',
    })
  })
})

describe('dòng', () => {
  it('đổi Đạt → gửi đúng ô đã đổi, câu "tên · Đạt: trước → sau"', () => {
    const r = dongDoi(dong(), { qty: '130' }, labelOf)
    expect(r.gui).toEqual({ id: 'l1', qty: 130 })
    expect(r.doi).toEqual([{ nhan: 'Ống chân · Đạt', truoc: '126', sau: '130' }])
  })

  it('số kiểu VN "1.390" là 1390; gõ lại số cũ thì không đổi', () => {
    expect(dongDoi(dong(), { qty: '1.390' }, labelOf).gui).toEqual({
      id: 'l1',
      qty: 1390,
    })
    expect(dongDoi(dong(), { qty: '126' }, labelOf).gui).toBeNull()
  })

  it('ô gõ không ra số → vẫn là "đã đổi" để thanh đáy chỉ tới, câu chặn nói đúng ô', () => {
    const d = { qty: '12a' }
    expect(dongDoi(dong(), d, labelOf).doi[0]).toMatchObject({ sau: '?' })
    expect(dongProblem(dong(), d, labelOf)).toEqual({
      field: 'qty',
      msg: 'ô Đạt không phải số',
    })
  })

  it('có Lỗi / Sửa lại thì ô chữ là LÝ DO và bắt buộc', () => {
    expect(dongProblem(dong(), { rework: '2' }, labelOf)).toEqual({
      field: 'text',
      msg: 'có Lỗi / Sửa lại thì phải ghi lý do',
    })
    expect(dongProblem(dong(), { rework: '2', text: 'Lệch lỗ' }, labelOf)).toBeNull()
    const r = dongDoi(dong(), { rework: '2', text: 'Lệch lỗ' }, labelOf)
    expect(r.gui).toEqual({ id: 'l1', rework_qty: 2, text: 'Lệch lỗ' })
    expect(r.doi.map((x) => x.nhan)).toEqual([
      'Ống chân · Sửa lại',
      'Ống chân · Lý do lỗi',
    ])
  })

  it('dòng đang có mã lý do: sửa số Lỗi mà không gõ lại lý do vẫn lưu được', () => {
    const l = dong({ defect: 3, defect_code: 'HAN_HO' })
    expect(soSau(l, { defect: '4' }, labelOf).chu).toBe('Mối hàn hở')
    expect(dongProblem(l, { defect: '4' }, labelOf)).toBeNull()
  })

  it('hết lỗi → ô chữ quay về ghi chú, không tính là đổi chữ', () => {
    const l = dong({ defect: 3, defect_reason: 'Móp', note: 'ca đêm' })
    const r = dongDoi(l, { defect: '0' }, labelOf)
    expect(r.gui).toEqual({ id: 'l1', defect_qty: 0 })
    expect(r.doi).toEqual([{ nhan: 'Ống chân · Lỗi', truoc: '3', sau: '0' }])
  })

  it('về 0 hết → bảo bấm Xoá dòng; số âm → chặn', () => {
    expect(dongProblem(dong(), { qty: '0' }, labelOf)?.msg).toContain('Xoá dòng')
    expect(dongProblem(dong(), { defect: '-1' }, labelOf)?.msg).toBe(
      'ô Lỗi không được âm',
    )
  })
})

describe('vượt phải làm — không chặn, chỉ nói', () => {
  it('tính theo ô Đạt đang gõ', () => {
    expect(vuotPhaiLam(dong(), 126)).toBeNull()
    expect(vuotPhaiLam(dong(), 988)).toEqual({
      done: 3922,
      vuot: 862,
      text: 'Ống chân — đã làm 3.922 / phải làm 3.060, vượt 862',
    })
  })
  it('không biết phải làm (chi tiết ngoài bảng) → không nói gì', () => {
    expect(vuotPhaiLam(dong({ needed: null }), 9999)).toBeNull()
  })
})

describe('vượt phải làm — so trên tổng của chi tiết trên cả lệnh (10/12/2026)', () => {
  // Mã hai dòng lệnh: dòng sổ này rơi vào dòng lệnh đầu (cần 108, đã đủ 108); cả lệnh cần 3.728.
  const haiDong = { needed: 108, done: 108, qty: 108, needed_ma: 3728, done_ma: 120 }
  it('dòng lệnh đầu đã đủ nhưng cả lệnh còn thiếu → KHÔNG báo vượt', () => {
    expect(vuotPhaiLam(dong(haiDong), 108)).toBeNull()
    expect(vuotPhaiLam(dong(haiDong), 500)).toBeNull()
  })
  it('cả lệnh vượt mới báo, số trong câu là số cả lệnh', () => {
    expect(vuotPhaiLam(dong({ ...haiDong, done_ma: 3728 }), 208)).toEqual({
      done: 3828,
      vuot: 100,
      text: 'Ống chân — đã làm 3.828 / phải làm 3.728, vượt 100',
    })
  })
})

describe('vì sao chưa xoá được phiếu', () => {
  it('đã giao tổ sau nhiều hơn số còn lại sau khi xoá → vướng', () => {
    // xong 200, phiếu này 126, đã giao 100 → xoá thì còn 74 < 100.
    const g = giaoVuong([dong({ done: 200, shipped: 100 })])
    expect(g).toEqual([{ name: 'Ống chân', shipped: 100, con: 74 }])
    expect(giaoVuong([dong({ done: 300, shipped: 100 })])).toEqual([])
    expect(giaoVuong([dong({ done: 200, shipped: 0 })])).toEqual([])
  })

  it('hai dòng cùng chi tiết thì cộng lại rồi mới so', () => {
    const g = giaoVuong([
      dong({ id: 'a', qty: 60, done: 200, shipped: 100 }),
      dong({ id: 'b', qty: 60, done: 200, shipped: 100 }),
    ])
    expect(g).toEqual([{ name: 'Ống chân', shipped: 100, con: 80 }])
  })

  it('thứ tự câu: lệnh đóng → không phải người ghi → biên bản lỗi → đã giao', () => {
    const x = { closed: false, duocXoa: true, nguoiGhi: 'Kim Loan', ncr: null, giao: [] }
    expect(xoaVuong(x)).toBeNull()
    expect(xoaVuong({ ...x, closed: true })).toBe('lệnh đã đóng')
    expect(xoaVuong({ ...x, duocXoa: false })).toBe('chỉ Kim Loan và quản trị xoá được')
    expect(xoaVuong({ ...x, ncr: 'NCR-2026-0001' })).toBe(
      'có biên bản lỗi NCR-2026-0001 — huỷ biên bản trước',
    )
    expect(xoaVuong({ ...x, giao: [{ name: 'Ống chân', shipped: 100, con: 74 }] })).toBe(
      'đã giao tổ sau 100 Ống chân — đảo phiếu giao trước',
    )
  })
})

describe('lối về danh sách đúng tháng của phiếu', () => {
  it('tháng này → đường dẫn trần; tháng cũ → đủ tháng đó', () => {
    expect(dsPhieuHref('2026-12-05', '2026-12-08')).toBe('/thongke/phieu')
    expect(dsPhieuHref('2026-10-15', '2026-12-08')).toBe(
      '/thongke/phieu?tu=2026-10-01&den=2026-10-31',
    )
  })
})
