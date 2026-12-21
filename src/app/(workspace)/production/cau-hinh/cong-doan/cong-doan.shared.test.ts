import { describe, expect, it } from 'vitest'
import type { StageMeta } from '@/lib/stage-config'
import {
  DAU,
  demOPhieu,
  doiBatBuoc,
  doiHien,
  lyDoChuaLuu,
  thayDoi,
  thuTuMoi,
  trongTab,
  type BanNhap,
} from './cong-doan.shared'

/**
 * CẤU HÌNH CÔNG ĐOẠN — B2 bản vẽ dựng lại 21/12/2026. Các hàm thuần mà danh sách,
 * trang công đoạn và nút "Lưu · N thay đổi" cùng dựa vào.
 */

const core = (c: Partial<StageMeta['core']> = {}): StageMeta['core'] => ({
  defect: 'on',
  rework: 'off',
  kg: 'on',
  worker: 'on',
  ...c,
})

/** Sơn như DB 12/2026: Lỗi · Kg · Người làm hiện; hai ô riêng Màu sơn, Loại sơn. */
const son = (): BanNhap => ({
  code: 'son',
  label: 'Sơn',
  meta: {
    count_level: 'cluster',
    core: core(),
    input_from: null,
    dm_ns: null,
    ap_cho: null,
  },
  team_ids: ['to-nhom', 'to-sat'],
  fields: [
    {
      id: 'f1',
      field_key: 'mau_son',
      label: 'Màu sơn',
      kind: 'text',
      options_text: '',
      required: false,
      min_value: '',
      max_value: '',
    },
    {
      id: 'f2',
      field_key: 'loai_son',
      label: 'Loại sơn',
      kind: 'text',
      options_text: '',
      required: false,
      min_value: '',
      max_value: '',
    },
  ],
  defect_codes: [{ id: 'l1', code: 'son_bong', label: 'Bong tróc' }],
})
const giuCho = { goc: 'mai', moi: 'mai' }
const ten = { to: (id: string) => (id === 'to-han' ? 'Tổ Hàn' : id) }

describe('Q4 — Hiện / Bắt buộc là hai ô tick trên một chế độ ô lõi', () => {
  it('tắt Hiện là ẩn hẳn, kể cả ô đang bắt buộc', () => {
    expect(doiHien('on', false)).toBe('off')
    expect(doiHien('required', false)).toBe('off')
  })
  it('bật Hiện giữ nguyên bắt buộc nếu có', () => {
    expect(doiHien('off', true)).toBe('on')
    expect(doiHien('required', true)).toBe('required')
  })
  it('tick Bắt buộc kéo theo hiện; bỏ tick thì còn hiện', () => {
    expect(doiBatBuoc('off', true)).toBe('required')
    expect(doiBatBuoc('required', false)).toBe('on')
    expect(doiBatBuoc('off', false)).toBe('off')
  })
})

describe('demOPhieu — một con số cho cột "Ô phiếu", dải trường, tiêu đề gập', () => {
  it('Sơn: SL đạt + 3 ô lõi hiện + 2 ô riêng = 6 ô, 1 bắt buộc (SL đạt)', () => {
    expect(demOPhieu(core(), son().fields)).toEqual({ hien: 6, batBuoc: 1 })
  })
  it('ô riêng bắt buộc và ô lõi bắt buộc cùng được đếm', () => {
    const f = son().fields.map((x, i) => ({ ...x, required: i === 0 }))
    expect(demOPhieu(core({ worker: 'required' }), f)).toEqual({ hien: 6, batBuoc: 3 })
  })
  it('tắt hết ô lõi, không ô riêng: còn mỗi SL đạt', () => {
    const tat = core({ defect: 'off', kg: 'off', worker: 'off' })
    expect(demOPhieu(tat, [])).toEqual({ hien: 1, batBuoc: 1 })
  })
})

describe('trongTab — tab và số trên tab đếm bằng cùng một vị từ', () => {
  const ds = [
    { is_active: true, team_ids: ['t'], doc_count: 127 },
    { is_active: true, team_ids: [], doc_count: 0 },
    { is_active: false, team_ids: [], doc_count: 0 },
  ]
  const dem = (t: Parameters<typeof trongTab>[1]) =>
    ds.filter((s) => trongTab(s, t)).length
  it('công đoạn ngừng dùng chỉ nằm ở tab Ngừng dùng', () => {
    expect(dem('dang')).toBe(2)
    expect(dem('chua_to')).toBe(1)
    expect(dem('chua_phieu')).toBe(1)
    expect(dem('ngung')).toBe(1)
  })
})

describe('thayDoi — "Lưu · N thay đổi" đếm từng việc, khoá để tô ô', () => {
  it('chưa đổi gì: rỗng', () => {
    expect(thayDoi(son(), son(), giuCho, ten)).toEqual([])
  })
  it('tick Bắt buộc ô Màu sơn: một thay đổi, khoá trỏ đúng ô', () => {
    const n = son()
    n.fields[0] = { ...n.fields[0], required: true }
    expect(thayDoi(son(), n, giuCho, ten)).toEqual([
      { k: 'f:f1:bb', txt: 'Bắt buộc ô Màu sơn' },
    ])
  })
  it('ẩn ô lõi đang bắt buộc chỉ tính một lần (Hiện)', () => {
    const g = son()
    g.meta.core.kg = 'required'
    const n = son()
    n.meta.core.kg = 'off'
    expect(thayDoi(g, n, giuCho, ten).map((x) => x.k)).toEqual(['core:kg:hien'])
  })
  it('thêm tổ, bỏ tổ, đổi chỗ đứng, thêm ô, bỏ mã lỗi: mỗi việc một dòng', () => {
    const n = son()
    n.team_ids = ['to-nhom', 'to-han']
    n.fields.push({ ...n.fields[0], id: null, field_key: 'do_day', label: 'Độ dày' })
    n.defect_codes = []
    const ks = thayDoi(son(), n, { goc: 'mai', moi: DAU }, ten).map((x) => x.txt)
    expect(ks).toEqual([
      'Đứng sau',
      'Thêm Tổ Hàn',
      'Bỏ to-sat',
      'Thêm ô Độ dày',
      'Bỏ mã lỗi Bong tróc',
    ])
  })
  it('áp cho về null (mặc định) khác với mảng rỗng (không nhóm nào)', () => {
    const n = son()
    n.meta.ap_cho = []
    expect(thayDoi(son(), n, giuCho, ten).map((x) => x.k)).toEqual(['ap'])
  })
})

describe('lyDoChuaLuu — câu chặn cạnh nút Lưu', () => {
  it('bản nháp hợp lệ: được lưu', () => {
    expect(lyDoChuaLuu(son())).toBeNull()
  })
  it('tên trống, ô riêng trùng tên, kiểu Chọn chưa có lựa chọn, mã lỗi chưa tên', () => {
    expect(lyDoChuaLuu({ ...son(), label: '  ' })).toMatch(/Tên công đoạn/)
    const trung = son()
    trung.fields.push({ ...trung.fields[0], id: null })
    expect(lyDoChuaLuu(trung)).toMatch(/trùng tên "Màu sơn"/)
    const chon = son()
    chon.fields[1] = { ...chon.fields[1], kind: 'select', options_text: ' ' }
    expect(lyDoChuaLuu(chon)).toMatch(/Loại sơn.*chưa có lựa chọn/)
    const loi = son()
    loi.defect_codes.push({ id: null, code: 'son_', label: '' })
    expect(lyDoChuaLuu(loi)).toMatch(/mã lỗi chưa đặt tên/)
  })
})

describe('thuTuMoi — "Đứng sau" ở trang công đoạn', () => {
  const ds = ['phoi', 'han', 'nguoi', 'mai', 'son', 'moc']
  it('đứng sau Nguội: chen giữa, các công đoạn khác giữ chỗ', () => {
    expect(thuTuMoi(ds, 'son', 'nguoi')).toEqual([
      'phoi',
      'han',
      'nguoi',
      'son',
      'mai',
      'moc',
    ])
  })
  it('đứng đầu danh mục', () => {
    expect(thuTuMoi(ds, 'mai', DAU)).toEqual([
      'mai',
      'phoi',
      'han',
      'nguoi',
      'son',
      'moc',
    ])
  })
  it('chọn lại đúng chỗ cũ: thứ tự không đổi', () => {
    expect(thuTuMoi(ds, 'son', 'mai')).toEqual(ds)
  })
})
