import { describe, expect, it } from 'vitest'
import {
  LY_DO_NGOAI_DON,
  docDanExcel,
  docSoDan,
  giaDong,
  lechGia,
  batGiaTheoNhan,
  lyDoTheoNhan,
  lyDoTuGo,
  donMoCuaNcc,
  kiemTruocGhiSoNgoai,
  themDongNhan,
  timLyDoNgoaiDon,
  tinhTongNhan,
  type DauPhieuNgoai,
  type DongNhanNgoai,
} from './kho-nhap-ngoai-don'

const vt = (n: number) => ({
  id: `m${n}`,
  code: `VT-000${n}`,
  name: `Vật tư ${n}`,
  unit: 'cái',
})

const dong = (n: number, p: Partial<DongNhanNgoai> = {}): DongNhanNgoai => ({
  ...vt(n),
  ton: 0,
  qty: 10,
  tinh_trang: 'ok',
  bin_id: '',
  note: '',
  // Mặc định CÓ giá: các ca cũ không bàn chuyện giá (lý do mua lẻ bắt giá từ 30/11).
  don_gia: 1000,
  tien_go: null,
  gia_truoc: null,
  ...p,
})

const head: DauPhieuNgoai = {
  nguoi_giao: 'Vạn Vi Thành',
  ly_do: 'mua_le',
  supplier_doc_no: '',
  doc_date: '2026-09-16',
  note: '',
}

describe('LY_DO_NGOAI_DON', () => {
  it('có đúng năm gợi ý, mã không trùng', () => {
    expect(LY_DO_NGOAI_DON).toHaveLength(5)
    expect(new Set(LY_DO_NGOAI_DON.map((x) => x.ma)).size).toBe(5)
  })

  it('mỗi lựa chọn nói được HỆ QUẢ, không chỉ có nhãn', () => {
    for (const x of LY_DO_NGOAI_DON) expect(x.heQua.length).toBeGreaterThan(25)
  })

  it('chỉ "Khác" bắt ghi chú', () => {
    expect(LY_DO_NGOAI_DON.filter((x) => x.batGhiChu).map((x) => x.ma)).toEqual(['khac'])
  })

  it('mã lạ trả null chứ không ném', () => {
    expect(timLyDoNgoaiDon('khong-co')).toBeNull()
  })
})

describe('themDongNhan', () => {
  it('thêm mã mới vào cuối lưới, mặc định đạt và số 0', () => {
    const r = themDongNhan([], vt(1), 824)
    expect(r.trung).toBe(false)
    expect(r.index).toBe(0)
    expect(r.rows[0]).toMatchObject({ qty: 0, tinh_trang: 'ok', ton: 824 })
  })

  it('MỘT MÃ MỘT DÒNG — chọn lại trả về dòng cũ, không đẻ dòng thứ hai', () => {
    const base = [dong(1), dong(2)]
    const r = themDongNhan(base, vt(1), 5)
    expect(r.trung).toBe(true)
    expect(r.index).toBe(0)
    expect(r.rows).toHaveLength(2)
    expect(r.rows).toBe(base)
  })

  it('tồn chưa tra được thì giữ null, không hoá 0', () => {
    const r = themDongNhan([], vt(3), null)
    expect(r.rows[0].ton).toBeNull()
  })
})

describe('tinhTongNhan', () => {
  it('tách dùng được và vào khoá', () => {
    const t = tinhTongNhan([
      dong(1, { qty: 500 }),
      dong(2, { qty: 200, tinh_trang: 'blocked', note: 'lệch màu' }),
      dong(3, { qty: 25 }),
    ])
    expect(t).toMatchObject({ so_dong: 3, tong: 725, dung_duoc: 525, vao_khoa: 200 })
  })

  it('dòng số 0 không tính là dòng', () => {
    expect(tinhTongNhan([dong(1, { qty: 0 }), dong(2, { qty: 4 })])).toMatchObject({
      so_dong: 1,
      tong: 4,
      dung_duoc: 4,
      vao_khoa: 0,
    })
  })

  it('lưới rỗng ra số 0 chứ không NaN', () => {
    expect(tinhTongNhan([])).toMatchObject({
      so_dong: 0,
      tong: 0,
      dung_duoc: 0,
      vao_khoa: 0,
    })
  })
})

describe('kiemTruocGhiSoNgoai', () => {
  it('đủ thì cho ghi sổ', () => {
    expect(kiemTruocGhiSoNgoai(head, [dong(1)])).toEqual({ ok: true })
  })

  it('người giao để trống vẫn ghi được — mua trên sàn không có người giao (30/11)', () => {
    expect(kiemTruocGhiSoNgoai({ ...head, nguoi_giao: '  ' }, [dong(1)])).toEqual({
      ok: true,
    })
  })

  it('lý do GÕ TỰ DO: không bắt ghi chú, nhưng bắt giá', () => {
    const tuGo = { ...head, ly_do: 'Đặt Shopee giao tận xưởng' }
    expect(kiemTruocGhiSoNgoai(tuGo, [dong(1)])).toEqual({ ok: true })
    expect(kiemTruocGhiSoNgoai(tuGo, [dong(1, { don_gia: null })])).toMatchObject({
      ok: false,
      reason: 'thieu_gia',
    })
  })

  it('chưa chọn vì sao không có đơn thì chặn', () => {
    const r = kiemTruocGhiSoNgoai({ ...head, ly_do: '' }, [dong(1)])
    expect(r).toMatchObject({ ok: false, reason: 'thieu_ly_do', focus: 'ly_do' })
  })

  it('lý do "Khác" mà ghi chú trống thì chặn, và nói tên lý do', () => {
    const r = kiemTruocGhiSoNgoai({ ...head, ly_do: 'khac' }, [dong(1)])
    expect(r).toMatchObject({ ok: false, reason: 'thieu_ghi_chu', focus: 'ghi_chu' })
    if (!r.ok) expect(r.message).toContain('Khác')
  })

  it('lý do "Khác" có ghi chú thì qua', () => {
    const r = kiemTruocGhiSoNgoai(
      { ...head, ly_do: 'khac', note: 'hàng thu hồi từ kho cũ' },
      [dong(1)],
    )
    expect(r.ok).toBe(true)
  })

  it('lưới rỗng nói chỗ thêm dòng', () => {
    const r = kiemTruocGhiSoNgoai(head, [])
    expect(r).toMatchObject({ ok: false, reason: 'khong_dong', focus: -1 })
    if (!r.ok) expect(r.message).toMatch(/ô cuối lưới/)
  })

  it('có dòng nhưng chưa dòng nào có số', () => {
    const r = kiemTruocGhiSoNgoai(head, [dong(1, { qty: 0 })])
    expect(r).toMatchObject({ ok: false, reason: 'khong_dong', focus: 0 })
  })

  it('số âm hoặc NaN chặn và chỉ đúng dòng', () => {
    const r = kiemTruocGhiSoNgoai(head, [dong(1), dong(2, { qty: Number.NaN })])
    expect(r).toMatchObject({ ok: false, reason: 'so_khong_hop_le', focus: 1 })
    if (!r.ok) expect(r.message).toContain('VT-0002')
  })

  it('dòng khoá thiếu lý do chặn và chỉ đúng dòng', () => {
    const r = kiemTruocGhiSoNgoai(head, [
      dong(1),
      dong(2, { tinh_trang: 'blocked', note: '   ' }),
    ])
    expect(r).toMatchObject({ ok: false, reason: 'khoa_thieu_ly_do', focus: 1 })
  })

  it('dòng khoá số 0 không bị đòi lý do — nó không vào sổ', () => {
    const r = kiemTruocGhiSoNgoai(head, [
      dong(1),
      dong(2, { qty: 0, tinh_trang: 'blocked' }),
    ])
    expect(r.ok).toBe(true)
  })
})

describe('donMoCuaNcc', () => {
  const pos = [
    { code: 'PO-2026-0044', supplier_name: 'Vạn Vi Thành' },
    { code: 'PO-2026-0051', supplier_name: '  vạn vi  thành ' },
    { code: 'PO-2026-0060', supplier_name: 'Thép Hoà Phát' },
  ]

  it('khớp bỏ hoa thường và gọn khoảng trắng', () => {
    expect(donMoCuaNcc('Vạn Vi Thành', pos).map((p) => p.code)).toEqual([
      'PO-2026-0044',
      'PO-2026-0051',
    ])
  })

  it('người giao trống thì không cảnh báo', () => {
    expect(donMoCuaNcc('   ', pos)).toEqual([])
  })

  it('KHÔNG so gần đúng — cảnh báo nhầm NCC thì người dùng học cách bỏ qua', () => {
    expect(donMoCuaNcc('Vạn Vi', pos)).toEqual([])
    expect(donMoCuaNcc('Thép Hoà Phát Miền Nam', pos)).toEqual([])
  })
})

describe('đơn giá (30/11/2026 — phiếu nhập phải có giá)', () => {
  it('chỉ mua lẻ và "Khác" bắt giá; giao kèm / mượn thì không', () => {
    expect(LY_DO_NGOAI_DON.filter((x) => x.batGia).map((x) => x.ma)).toEqual([
      'mua_le',
      'san_tmdt',
      'khac',
    ])
    expect(lyDoTheoNhan('Mua lẻ tiền mặt')?.batGia).toBe(true)
    expect(lyDoTheoNhan(' NCC giao kèm, không tính tiền ')?.batGia).toBe(false)
    expect(lyDoTheoNhan('lạ')).toBeNull()
  })

  it('lyDoTuGo: trùng nhãn (không phân biệt hoa thường) hoặc mã → lý do sẵn; câu khác → tự ghi', () => {
    expect(lyDoTuGo('  mua lẻ tiền mặt ')?.ma).toBe('mua_le')
    expect(lyDoTuGo('giao_kem')?.ma).toBe('giao_kem')
    expect(lyDoTuGo('Đặt Lazada')).toMatchObject({
      ma: 'tu_ghi',
      nhan: 'Đặt Lazada',
      batGia: true,
      batGhiChu: false,
    })
    expect(lyDoTuGo('   ')).toBeNull()
  })

  it('batGiaTheoNhan (máy chủ): chỉ giao kèm / mượn / không lý do là được trống giá', () => {
    expect(batGiaTheoNhan('Mua trên sàn TMĐT')).toBe(true)
    expect(batGiaTheoNhan('Đặt Shopee')).toBe(true)
    expect(batGiaTheoNhan('NCC giao kèm, không tính tiền')).toBe(false)
    expect(batGiaTheoNhan('Hàng mượn hoặc nhận lại')).toBe(false)
    expect(batGiaTheoNhan(null)).toBe(false)
  })

  it('thêm dòng TỰ ĐIỀN giá lần trước; mã chưa có giá thì trống', () => {
    expect(themDongNhan([], vt(1), 0, 5000).rows[0]).toMatchObject({
      don_gia: 5000,
      gia_truoc: 5000,
      tien_go: null,
    })
    expect(themDongNhan([], vt(1), 0).rows[0]).toMatchObject({
      don_gia: null,
      gia_truoc: null,
    })
  })

  it('gõ thành tiền thì đơn giá tự chia; đổi SL vẫn giữ tổng tiền', () => {
    expect(giaDong({ qty: 10, don_gia: null, tien_go: 180_000 })).toEqual({
      don_gia: 18_000,
      thanh_tien: 180_000,
      tu_chia: true,
    })
    expect(giaDong({ qty: 12, don_gia: null, tien_go: 180_000 }).don_gia).toBe(15_000)
    expect(giaDong({ qty: 0, don_gia: null, tien_go: 180_000 }).don_gia).toBeNull()
    expect(giaDong({ qty: 20, don_gia: 5000, tien_go: null })).toEqual({
      don_gia: 5000,
      thanh_tien: 100_000,
      tu_chia: false,
    })
  })

  it('lệch từ 3 lần trở lên mới nhắc, hai chiều', () => {
    expect(lechGia(85_000, 850)).toBe(100)
    expect(lechGia(850, 85_000)).toBeCloseTo(0.01)
    expect(lechGia(12_000, 10_000)).toBeNull()
    expect(lechGia(5000, null)).toBeNull()
  })

  it('mua lẻ: dòng có SL mà chưa có giá chặn ghi sổ, câu chỉ tới đúng dòng', () => {
    const k = kiemTruocGhiSoNgoai(head, [dong(1), dong(2, { don_gia: null })])
    expect(k).toMatchObject({ ok: false, reason: 'thieu_gia', focus: 1 })
    if (!k.ok) expect(k.message).toBe('Còn 1 dòng chưa có giá: dòng 2 · Vật tư 2')
    // giá 0 cũng là chưa có giá (mua lẻ là có trả tiền)
    expect(kiemTruocGhiSoNgoai(head, [dong(1, { don_gia: 0 })])).toMatchObject({
      ok: false,
      reason: 'thieu_gia',
    })
    // dòng SL 0 không vào sổ nên không bị đòi giá
    expect(
      kiemTruocGhiSoNgoai(head, [dong(1), dong(2, { qty: 0, don_gia: null })]).ok,
    ).toBe(true)
  })

  it('giao kèm: không giá vẫn ghi sổ được', () => {
    expect(
      kiemTruocGhiSoNgoai({ ...head, ly_do: 'giao_kem' }, [dong(1, { don_gia: null })])
        .ok,
    ).toBe(true)
  })

  it('tổng tiền chỉ cộng dòng có giá, và đếm số dòng có giá', () => {
    const t = tinhTongNhan([
      dong(1, { qty: 20, don_gia: 5000 }),
      dong(2, { qty: 10, don_gia: null, tien_go: 180_000 }),
      dong(3, { don_gia: null }),
    ])
    expect([t.tien, t.co_gia, t.so_dong]).toEqual([280_000, 2, 3])
  })
})

describe('docDanExcel / docSoDan', () => {
  it('số kiểu VN', () => {
    expect([
      docSoDan('1.390'),
      docSoDan('12,5'),
      docSoDan('5.000,50'),
      docSoDan('18000'),
      docSoDan(''),
    ]).toEqual([1390, 12.5, 5000.5, 18000, null])
    expect(docSoDan('abc')).toBeNaN()
  })

  it('bỏ dòng tiêu đề, giá tuỳ chọn, dòng hỏng báo kèm số dòng', () => {
    const r = docDanExcel(
      ['Mã\tSL\tĐơn giá', 'BAO0630\t20\t5.000', 'CN1200\t10', '', 'DCC0018\tx\t850'].join(
        '\n',
      ),
    )
    expect(r.rows).toEqual([
      { code: 'BAO0630', qty: 20, gia: 5000 },
      { code: 'CN1200', qty: 10, gia: null },
    ])
    expect(r.loi).toEqual(['Dòng 5 DCC0018: SL "x" không đọc được'])
  })
})
