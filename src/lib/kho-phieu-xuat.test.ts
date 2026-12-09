import { describe, expect, it } from 'vitest'
import {
  LY_DO_XUAT_CHON,
  LY_DO_XUAT_LE,
  LY_DO_XUAT_MAC_DINH,
  canDienGiai,
  ghiChuDongXuat,
  apDvQuen,
  doanLoaiLyDo,
  dsLyDo,
  locLyDo,
  lyDoGhiSo,
  lyDoHien,
  nhoLyDo,
  tachLyDo,
  kiemTruocGhiSoXuat,
  type DauPhieuXuat,
  lyDoCanLenh,
  themDong,
  themTuLenh,
  thieuTon,
  tinhTongXuat,
  tongTheoDvt,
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
  it('chỉ X8, X2, X6, X7: không X1 (theo lệnh), X3 (trả NCC), X4 (cần duyệt), X5 (kiểm kê)', () => {
    expect(LY_DO_XUAT_LE.map((x) => x.ma)).toEqual(['X8', 'X2', 'X6', 'X7'])
  })
  it('ô chọn của màn Xuất: mặc định đứng đầu, không mã đòi lệnh', () => {
    expect(LY_DO_XUAT_CHON.map((x) => x.ma)).toEqual(['X8', 'X6', 'X7'])
    expect(LY_DO_XUAT_CHON[0].ma).toBe(LY_DO_XUAT_MAC_DINH)
    expect(LY_DO_XUAT_CHON.some((x) => lyDoCanLenh(x.ma))).toBe(false)
  })
  it('lý do điền sẵn ghi sổ được ngay: không đòi lệnh, không đòi diễn giải', () => {
    expect(lyDoCanLenh(LY_DO_XUAT_MAC_DINH)).toBe(false)
    expect(canDienGiai(LY_DO_XUAT_MAC_DINH)).toBe(false)
    expect(
      kiemTruocGhiSoXuat(
        head({ loai: 'daily', lsx_id: '', ly_do: LY_DO_XUAT_MAC_DINH, to: 'Tổ Phôi' }),
        [row('a', 1)],
      ),
    ).toEqual({ ok: true })
    expect(lyDoGhiSo(LY_DO_XUAT_MAC_DINH, '')).toBe('X8 · Cấp cho sản xuất')
    expect(lyDoGhiSo(LY_DO_XUAT_MAC_DINH, ' Cấp bù hao hụt ')).toBe(
      'X8 · Cấp cho sản xuất — Cấp bù hao hụt',
    )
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

describe('tongTheoDvt — tổng TÁCH theo ĐVT kho (bản vẽ 09/12/2026)', () => {
  it('cộng theo từng đơn vị, không gộp Kg với Cái; bỏ dòng số 0', () => {
    const r = (u: string, qty: number): DongXuat => ({ ...row(u + qty, qty), unit: u })
    expect(
      tongTheoDvt([r('Kg', 0.25), r('Bì', 2), r('kg', 1), r('Cái', 0), r('Đôi', 4)]),
    ).toEqual([
      { unit: 'Kg', qty: 1.25 },
      { unit: 'Bì', qty: 2 },
      { unit: 'Đôi', qty: 4 },
    ])
  })
  it('dòng đang khai đơn vị chưa tính (số gõ chưa biết theo đơn vị nào)', () => {
    expect(tongTheoDvt([{ ...row('a', 400), unit: 'Kg', khai: true }])).toEqual([])
    expect(thieuTon({ qty: 400, qty_ok: 2, khai: true })).toBeNull()
  })
  it('cộng số lẻ 6 chữ số không trôi (1/3 kg ba lần = 1)', () => {
    const r = (q: number): DongXuat => ({ ...row('x' + Math.random(), q), unit: 'Kg' })
    expect(tongTheoDvt([r(0.333333), r(0.333333), r(0.333334)])).toEqual([
      { unit: 'Kg', qty: 1 },
    ])
  })
})

describe('kiemTruocGhiSoXuat — dòng đang khai đơn vị (Q5)', () => {
  it('chặn, chỉ tới đúng dòng, trước cả lỗi số', () => {
    const h = head({
      loai: 'daily',
      lsx_id: '',
      ly_do: LY_DO_XUAT_MAC_DINH,
      to: 'Tổ Phôi',
    })
    expect(
      kiemTruocGhiSoXuat(h, [row('a', 1), { ...row('b', 400), khai: true }]),
    ).toEqual({
      ok: false,
      reason: 'dang_khai_dv',
      message: 'VT-b đang khai đơn vị — bấm Lưu đơn vị hoặc Thôi',
      focus: 1,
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
  it('chữ ghi sổ giữ mã + nhãn, nối diễn giải', () => {
    expect(lyDoGhiSo('X6', '')).toBe('X6 · Xuất dùng chung · sửa chữa')
    expect(lyDoGhiSo('X6', ' thay nhám ')).toBe(
      'X6 · Xuất dùng chung · sửa chữa — thay nhám',
    )
  })
})

describe('ô Lý do gộp một (09/12/2026) — gõ thẳng hoặc chọn, loại đi theo câu', () => {
  const cau = (ds: { cau: string }[]) => ds.map((x) => x.cau)

  it('danh sách: câu gần đây trước, rồi từng loại; "Xuất khác" không đứng một mình', () => {
    const ds = dsLyDo([{ cau: 'thay nhám máy chà 3', ma: 'X6' }])
    expect(cau(ds).slice(0, 4)).toEqual([
      'thay nhám máy chà 3',
      'Cấp cho sản xuất',
      'Cấp bù hao hụt',
      'Cấp đổi hàng lỗi',
    ])
    expect(cau(ds)).toContain('Xuất dùng chung · sửa chữa')
    expect(cau(ds)).not.toContain('Xuất khác')
    expect(ds.find((x) => x.cau === 'Làm mẫu')?.ma).toBe('X7')
  })
  it('một câu một dòng: câu gần đây trùng câu soạn sẵn thì thắng, không phân biệt hoa thường', () => {
    const ds = dsLyDo([{ cau: 'sửa chữa máy', ma: 'X6' }])
    expect(ds[0]).toEqual({ cau: 'sửa chữa máy', ma: 'X6' })
    expect(ds.filter((x) => x.cau.toLowerCase() === 'sửa chữa máy')).toHaveLength(1)
  })
  it('câu gần đây mang mã lạ (không có ở ô chọn) thì bỏ', () => {
    expect(cau(dsLyDo([{ cau: 'trả hàng', ma: 'X3' }]))).not.toContain('trả hàng')
  })

  it('chưa gõ gì: cả danh sách, câu ĐANG CHỌN đứng đầu — Enter ngang qua không đổi lý do', () => {
    const gan = [{ cau: 'thay nhám', ma: 'X6' }]
    expect(locLyDo('', gan, lyDoHien('X8', ''))[0]).toEqual({
      cau: 'Cấp cho sản xuất',
      ma: 'X8',
    })
    expect(locLyDo('', gan, lyDoHien('X6', 'Sửa chữa máy'))[0].cau).toBe('Sửa chữa máy')
    // câu gõ tay chưa ghi sổ (chưa vào "gần đây") vẫn đứng đầu
    expect(locLyDo('', gan, { cau: 'cấp sơn bù', ma: 'X8' })[0].cau).toBe('cấp sơn bù')
    expect(locLyDo('', gan)[0].cau).toBe('thay nhám')
  })
  it('gõ không dấu vẫn ra câu có dấu; kèm ba dòng "ghi câu này" khi chưa có câu y hệt', () => {
    const r = locLyDo('sua', [])
    expect(cau(r.filter((x) => !x.moi))).toEqual([
      'Xuất dùng chung · sửa chữa',
      'Sửa chữa máy',
      'Sửa nhà xưởng',
    ])
    expect(r.filter((x) => x.moi).map((x) => x.ma)).toEqual(['X8', 'X6', 'X7'])
  })
  it('gõ đúng một câu có sẵn → câu đó đứng đầu, không đẻ dòng "ghi câu này"', () => {
    const r = locLyDo('  làm MẪU ', [])
    expect(r[0]).toEqual({ cau: 'Làm mẫu', ma: 'X7' })
    expect(r.some((x) => x.moi)).toBe(false)
  })
  it('câu chưa có: dòng đầu là chính câu gõ, loại ĐOÁN theo chữ đứng trước', () => {
    expect(locLyDo('cấp sơn bù ghế Ibiza đợt 2', [])[0]).toEqual({
      cau: 'cấp sơn bù ghế Ibiza đợt 2',
      ma: 'X8',
      moi: true,
    })
    expect(locLyDo('sửa chữa máy cắt số 2', [])[0]).toMatchObject({ ma: 'X6', moi: true })
    expect(locLyDo('gửi khách xem mẫu vải', []).filter((x) => x.moi)[0].ma).toBe('X7')
  })
  it('đoán loại theo chữ CÓ DẤU: "màu" không phải "mẫu"; không khớp gì → sản xuất', () => {
    expect(doanLoaiLyDo('Thay nhám, vệ sinh máy')).toBe('X6')
    expect(doanLoaiLyDo('cho mượn')).toBe('X7')
    expect(doanLoaiLyDo('cấp sơn màu đen')).toBe('X8')
    expect(doanLoaiLyDo('sua may')).toBe('X8')
  })
  it('câu dài quá 300 ký tự bị cắt — chữ ghi sổ không vượt trần 500 của máy chủ', () => {
    const r = locLyDo('a'.repeat(400), [])[0]
    expect(r.cau).toHaveLength(300)
    expect(lyDoGhiSo(r.ma, tachLyDo(r).dien_giai)!.length).toBeLessThan(500)
  })

  it('câu chọn → hai trường của phiếu; chọn đúng tên loại thì diễn giải trống', () => {
    expect(tachLyDo({ cau: 'Cấp cho sản xuất', ma: 'X8' })).toEqual({
      ly_do: 'X8',
      dien_giai: '',
    })
    expect(tachLyDo({ cau: 'Sửa chữa máy', ma: 'X6' })).toEqual({
      ly_do: 'X6',
      dien_giai: 'Sửa chữa máy',
    })
    expect(tachLyDo({ cau: '  cấp  sơn bù ', ma: 'X8', moi: true })).toEqual({
      ly_do: 'X8',
      dien_giai: 'cấp sơn bù',
    })
  })
  it('mọi câu chọn được đều ghi sổ được — không câu nào rơi vào "thiếu diễn giải"', () => {
    for (const c of [...dsLyDo([]), ...locLyDo('việc lạ chưa có', [])]) {
      const h = head({ loai: 'daily', lsx_id: '', ...tachLyDo(c) })
      expect(kiemTruocGhiSoXuat(h, [row('a', 1)]), c.cau + ' ' + c.ma).toEqual({
        ok: true,
      })
    }
  })
  it('ô hiện diễn giải nếu có, không thì tên loại; mã trống → không có gì', () => {
    expect(lyDoHien('X6', ' thay nhám ')).toEqual({ cau: 'thay nhám', ma: 'X6' })
    expect(lyDoHien('X8', '')).toEqual({ cau: 'Cấp cho sản xuất', ma: 'X8' })
    expect(lyDoHien('', '')).toBeNull()
  })
  it('nhớ câu kèm loại: lên đầu, bỏ trùng, cắt theo max; câu trống thì thôi', () => {
    const gan = [
      { cau: 'a', ma: 'X8' },
      { cau: 'B', ma: 'X6' },
      { cau: 'c', ma: 'X7' },
    ]
    expect(nhoLyDo(gan, { cau: 'b', ma: 'X7' }, 3)).toEqual([
      { cau: 'b', ma: 'X7' },
      { cau: 'a', ma: 'X8' },
      { cau: 'c', ma: 'X7' },
    ])
    expect(nhoLyDo(gan, { cau: '  ', ma: 'X8' })).toEqual(gan)
  })
})

describe('ghiChuDongXuat — chỉ ghi chú; "300 Con" ở cột riêng của sổ (0316)', () => {
  const r = {
    id: 'm',
    code: 'NK-0042',
    name: 'LĐN',
    unit: 'Kg',
    qty_ok: 1,
    qty: 0.25,
    note: '',
  }
  it('không đơn vị khác: chỉ ghi chú', () => {
    expect(ghiChuDongXuat({ ...r, note: ' cho ghế ' })).toBe('cho ghế')
    expect(ghiChuDongXuat(r)).toBeNull()
  })
  it('có đơn vị khác: KHÔNG nhét số vào ghi chú nữa (in hai lần)', () => {
    expect(ghiChuDongXuat({ ...r, dv: 'Con', so_dv: 300 })).toBeNull()
    expect(ghiChuDongXuat({ ...r, dv: 'Con', so_dv: 1200, note: 'ghế bank' })).toBe('ghế bank') // prettier-ignore
  })
})

describe('apDvQuen — nhớ đơn vị lần xuất trước (Q2)', () => {
  const ds = { m: [{ unit: 'Con', factor: 1 / 650 }] }
  const r = {
    id: 'm',
    code: 'NK-0234',
    name: 'LĐN',
    unit: 'Kg',
    qty_ok: 2,
    qty: 0,
    note: '',
  }
  it('dòng mới của mã lần trước xuất theo Con → chọn sẵn Con', () => {
    expect(apDvQuen([r], { m: 'Con' }, ds)[0]).toMatchObject({ dv: 'Con', so_dv: 0 })
  })
  it('dòng đã gõ số / đã chọn đơn vị → không đụng', () => {
    expect(apDvQuen([{ ...r, qty: 1 }], { m: 'Con' }, ds)[0].dv).toBeUndefined()
    expect(apDvQuen([{ ...r, dv: 'Con', so_dv: 5 }], { m: 'Con' }, ds)[0].so_dv).toBe(5)
  })
  it('đơn vị nhớ đã bị gỡ khỏi danh mục → về ĐVT kho', () => {
    expect(apDvQuen([r], { m: 'Thùng' }, ds)[0].dv).toBeUndefined()
  })
})
