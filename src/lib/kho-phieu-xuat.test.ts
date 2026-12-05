import { describe, expect, it } from 'vitest'
import {
  LY_DO_XUAT_LE,
  goiYDienGiai,
  lyDoGhiSo,
  nhoDienGiai,
  kiemTruocGhiSoXuat,
  type DauPhieuXuat,
  lyDoCanLenh,
  themDong,
  themTuLenh,
  thieuTon,
  tinhTongXuat,
  type DongXuat,
} from './kho-phieu-xuat'

const vt = (id: string) => ({ id, code: 'VT-' + id, name: 'Vật tư ' + id, unit: 'cây' })
const row = (id: string, qty = 0, qty_ok: number | null = 100): DongXuat => ({
  ...vt(id),
  qty_ok,
  qty,
  note: '',
})

describe('LY_DO_XUAT_LE — mã cho xuất lẻ', () => {
  it('chỉ X2, X6, X7: không X1 (theo lệnh), X3 (trả NCC), X4 (cần duyệt), X5 (kiểm kê)', () => {
    expect(LY_DO_XUAT_LE.map((x) => x.ma)).toEqual(['X2', 'X6', 'X7'])
  })
  it('X2 đòi gắn lệnh, X6/X7 không', () => {
    expect(lyDoCanLenh('X2')).toBe(true)
    expect(lyDoCanLenh('X6')).toBe(false)
    expect(lyDoCanLenh(null)).toBe(false)
  })
})

describe('themDong — một mã một dòng', () => {
  it('mã mới → thêm cuối, qty 0, giữ tồn tra được', () => {
    const r = themDong([row('a', 5)], vt('b'), 42)
    expect(r.trung).toBe(false)
    expect(r.index).toBe(1)
    expect(r.rows[1]).toMatchObject({ id: 'b', qty: 0, qty_ok: 42, note: '' })
  })
  it('mã đã có → không đẻ dòng, trả chỉ số dòng cũ', () => {
    const rows = [row('a', 5), row('b')]
    const r = themDong(rows, vt('a'), 99)
    expect(r.trung).toBe(true)
    expect(r.index).toBe(0)
    expect(r.rows).toBe(rows)
  })
})

describe('tinhTongXuat', () => {
  it('chỉ đếm dòng có số', () => {
    expect(tinhTongXuat([row('a', 10), row('b', 0), row('c', 2.5)])).toEqual({
      so_dong: 2,
      tong: 12.5,
    })
  })
})

describe('thieuTon', () => {
  it('quá tồn → phần thiếu; đủ → null; chưa tra được → null', () => {
    expect(thieuTon({ qty: 150, qty_ok: 120 })).toBe(30)
    expect(thieuTon({ qty: 120, qty_ok: 120 })).toBeNull()
    expect(thieuTon({ qty: 150, qty_ok: null })).toBeNull()
  })
})

const head = (p: Partial<DauPhieuXuat> = {}): DauPhieuXuat => ({
  loai: 'lsx',
  lsx_id: 'lsx-1',
  ly_do: '',
  to: 'Tổ Hàn',
  recipient_id: null,
  nguoi_lay: '',
  dien_giai: '',
  doc_date: '2026-09-16',
  ...p,
})

describe('kiemTruocGhiSoXuat — theo thứ tự câu hỏi của đầu phiếu', () => {
  it('cho lệnh mà chưa chọn lệnh → thieu_lenh', () =>
    expect(kiemTruocGhiSoXuat(head({ lsx_id: '' }), [row('a', 1)])).toMatchObject({
      reason: 'thieu_lenh',
      focus: 'lenh',
    }))
  it('xuất lẻ chưa chọn lý do → thieu_ly_do; X2 vẫn đòi lệnh', () => {
    expect(
      kiemTruocGhiSoXuat(head({ loai: 'daily', ly_do: '' }), [row('a', 1)]),
    ).toMatchObject({ reason: 'thieu_ly_do' })
    expect(
      kiemTruocGhiSoXuat(head({ loai: 'daily', ly_do: 'X2', lsx_id: '' }), [row('a', 1)]),
    ).toMatchObject({ reason: 'thieu_lenh' })
    expect(
      kiemTruocGhiSoXuat(head({ loai: 'daily', ly_do: 'X6', lsx_id: '' }), [row('a', 1)]),
    ).toEqual({ ok: true })
  })
  it('thiếu tổ → thieu_to, câu khác nhau cho lệnh / lẻ', () => {
    expect(kiemTruocGhiSoXuat(head({ to: ' ' }), [row('a', 1)])).toMatchObject({
      reason: 'thieu_to',
      message: 'Chưa chọn tổ lấy',
    })
    expect(
      kiemTruocGhiSoXuat(head({ loai: 'daily', ly_do: 'X6', to: '' }), [row('a', 1)]),
    ).toMatchObject({ message: 'Chưa chọn bộ phận nhận' })
  })
  it('chưa có dòng / chưa dòng nào có số → khong_dong', () => {
    expect(kiemTruocGhiSoXuat(head(), [])).toMatchObject({
      reason: 'khong_dong',
      focus: -1,
    })
    expect(kiemTruocGhiSoXuat(head(), [row('a', 0)])).toMatchObject({
      reason: 'khong_dong',
      focus: 0,
    })
  })
  it('vượt tồn → vuot_ton trỏ đúng dòng', () =>
    expect(kiemTruocGhiSoXuat(head(), [row('a', 5), row('b', 150, 120)])).toMatchObject({
      reason: 'vuot_ton',
      focus: 1,
    }))
  it('câu vượt tồn ghi số kiểu VN (chấm nghìn, phẩy lẻ)', () => {
    const k = kiemTruocGhiSoXuat(head(), [row('b', 999999, 753.5)])
    expect(k.ok === false && k.message).toMatch(/xuất 999\.999 nhưng tồn dùng được 753,5/)
  })
  it('đủ → ok', () =>
    expect(kiemTruocGhiSoXuat(head(), [row('a', 5)])).toEqual({ ok: true }))
})

describe('themTuLenh', () => {
  const vt = (id: string) => ({
    id,
    code: id.toUpperCase(),
    name: 'tên ' + id,
    unit: 'Con',
  })
  it('thêm nhiều mã kèm số gợi ý; mã đã có thì giữ dòng cũ và đếm trùng', () => {
    const co = themDong([], vt('a'), 10).rows.map((r) => ({ ...r, qty: 3 }))
    const r = themTuLenh(co, [
      { ...vt('a'), qty_ok: 10, qty: 10 },
      { ...vt('b'), qty_ok: 50, qty: 40 },
      { ...vt('c'), qty_ok: 7, qty: 7 },
    ])
    expect(r.them).toBe(2)
    expect(r.trung).toBe(1)
    expect(r.rows.map((x) => [x.id, x.qty, x.qty_ok])).toEqual([
      ['a', 3, 10],
      ['b', 40, 50],
      ['c', 7, 7],
    ])
  })
})

describe('diễn giải tự do + gợi ý (05/12/2026)', () => {
  it('X7 thiếu diễn giải → chặn tại ô diễn giải; X6 không bắt', () => {
    const d = { loai: 'daily' as const, lsx_id: '' }
    expect(kiemTruocGhiSoXuat(head({ ...d, ly_do: 'X7' }), [row('a', 1)])).toMatchObject({
      reason: 'thieu_dien_giai',
      focus: 'dien_giai',
    })
    expect(
      kiemTruocGhiSoXuat(head({ ...d, ly_do: 'X7', dien_giai: 'Làm mẫu' }), [row('a', 1)])
        .ok,
    ).toBe(true)
    expect(kiemTruocGhiSoXuat(head({ ...d, ly_do: 'X6' }), [row('a', 1)]).ok).toBe(true)
  })
  it('gợi ý: câu gần đây trước, không trùng (không phân biệt hoa thường)', () => {
    const g = goiYDienGiai('X6', ['thay nhám máy chà', 'sửa chữa máy'])
    expect(g[0]).toBe('thay nhám máy chà')
    expect(g.filter((c) => c.toLowerCase() === 'sửa chữa máy')).toHaveLength(1)
  })
  it('chữ ghi sổ giữ mã + nhãn, nối diễn giải', () => {
    expect(lyDoGhiSo('X6', '')).toBe('X6 · Xuất dùng chung · sửa chữa')
    expect(lyDoGhiSo('X6', ' thay nhám ')).toBe(
      'X6 · Xuất dùng chung · sửa chữa — thay nhám',
    )
  })
  it('nhớ câu: lên đầu, bỏ trùng, cắt theo max', () => {
    expect(nhoDienGiai(['a', 'B', 'c'], 'b', 3)).toEqual(['b', 'a', 'c'])
    expect(nhoDienGiai(['a'], '  ')).toEqual(['a'])
  })
})
