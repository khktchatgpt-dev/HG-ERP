import { describe, expect, it } from 'vitest'
import { LOC_TRONG } from './vat-tu-san-pham'
import type { VtlDong, VtlKetQua, VtlSpTom, VtlVatTu } from './vat-tu-theo-lenh'
import { chuLocXuat, ngoaiXuatVtl, toXuatVtl } from './vat-tu-xuat'

const vt = (o: Partial<VtlVatTu> & { key: string }): VtlVatTu =>
  ({
    ten: `Vật tư ${o.key}`,
    nhom: 'Ngũ kim',
    dvt: 'cái',
    dvtCan: 'cái',
    quyDoi: null,
    ma: [{ id: o.key, code: o.key.toUpperCase(), name: '', unit: 'cái', spec: null }],
    goiY: [],
    soSp: 1,
    can: 100,
    dat: 60,
    con: 40,
    ve: 20,
    ton: 5,
    tt: 'dat_thieu',
    khongSo: null,
    hoi: [],
    ghiChu: [],
    ghiLenh: [],
    khongDat: null,
    don: [],
    phieu: [],
    phepTinh: [],
    dong: [],
    ...o,
  }) as unknown as VtlVatTu

const dong = (o: Partial<VtlDong> & { id: string; sp_id: string; vt: string }): VtlDong =>
  ({
    ten: `Dòng ${o.id}`,
    quyCach: '',
    nhom: 'Ngũ kim',
    dvt: 'cái',
    dm: 2,
    canSp: 50,
    ...o,
  }) as unknown as VtlDong

const sp = (id: string, ten: string, soDong: number): VtlSpTom =>
  ({
    id,
    code: `HG-${id}`,
    ten,
    sl: 25,
    dvt: 'Cái',
    maKhach: null,
    soDong,
    soBk: soDong,
  }) as VtlSpTom

const kq = (): Pick<VtlKetQua, 'dong' | 'vatTu'> & { sp: VtlSpTom[] } => ({
  sp: [
    sp('a', 'IBIZA Ghế xoay', 2),
    sp('b', 'IBIZA Bàn tròn', 1),
    sp('c', 'IBIZA Sofa', 0),
  ],
  vatTu: [
    vt({ key: 'v1' }),
    vt({ key: 'v2', can: 10, dat: 10, con: 0, ve: 10, tt: 'du', nhom: 'Bao bì' }),
    vt({
      key: 'v3',
      can: null,
      con: null,
      dat: 0,
      ve: 0,
      tt: 'khong_so',
      khongSo: 'Chưa có định mức',
    }),
  ],
  dong: [
    dong({ id: 'd1', sp_id: 'a', vt: 'v1' }),
    dong({ id: 'd2', sp_id: 'a', vt: 'v2', nhom: 'Bao bì' }),
    dong({ id: 'd3', sp_id: 'b', vt: 'v3' }),
  ],
})

describe('toXuatVtl', () => {
  it('tat_ca = tờ Cả lệnh rồi mỗi sản phẩm CÓ số cần một tờ', () => {
    const to = toXuatVtl(kq(), '2026-12-25')
    expect(to.map((t) => t.khoa)).toEqual(['lenh', 'a', 'b'])
    expect(to[0].laSp).toBe(false)
    expect(to[0].n).toBe(3)
    // Tên tờ sản phẩm bỏ phần đầu chung "IBIZA".
    expect(to[1].ten).toBe('Ghế xoay')
    expect(to[1].tenDay).toBe('IBIZA Ghế xoay')
  })

  it('hàng mang đúng số của vật tư: chưa đặt = cần − đã đặt, chưa về = đã đặt − đã về', () => {
    const [, a] = toXuatVtl(kq(), '2026-12-25')
    const h = a.nhom.flatMap((g) => g.hang).find((x) => x.ma === 'V1')!
    expect([h.dm, h.canSp, h.can, h.dat, h.chuaDat, h.ve, h.chuaVe, h.ton]).toEqual([
      2, 50, 100, 60, 40, 20, 40, 5,
    ])
    expect(h.phaiDat).toBe(true)
    expect(a.phaiDat).toBe(1)
  })

  it('vật tư không so được: cần và chưa đặt để trống, ghi lý do vào ghi chú', () => {
    const [, , b] = toXuatVtl(kq(), '2026-12-25')
    const h = b.nhom[0].hang[0]
    expect(h.can).toBeNull()
    expect(h.chuaDat).toBeNull()
    expect(h.ghiChu).toContain('Chưa có định mức')
    expect(h.phaiDat).toBe(false)
  })

  it('vật tư đánh dấu không phải đặt: lý do và ghi chú của lệnh đứng đầu ô Ghi chú, không đếm là còn phải đặt', () => {
    const k = kq()
    const v = k.vatTu[0]
    v.tt = 'khong_dat'
    v.khongDat = {
      id: 'g1',
      khoa: 'ma:a',
      loai: 'skip',
      noiDung: 'Khách cấp',
      tenVt: v.ten,
      aiId: 'u1',
      ai: 'Nga',
      luc: '2026-12-25T03:00:00Z',
    }
    v.ghiLenh = [{ ...v.khongDat, id: 'g2', loai: 'note', noiDung: 'NCC hẹn lại 05/01' }]
    const truoc = toXuatVtl(kq(), '2026-12-25', 'lenh')[0]
    const [to] = toXuatVtl(k, '2026-12-25', 'lenh')
    const h = to.nhom.flatMap((g) => g.hang).find((r) => r.tt === 'khong_dat')!
    expect(h.ttChu).toBe('Không đặt')
    expect(h.phaiDat).toBe(false)
    expect(
      h.ghiChu.startsWith('Không phải đặt: Khách cấp · 25/12 NCC hẹn lại 05/01'),
    ).toBe(true)
    expect(to.phaiDat).toBe(truoc.phaiDat - 1)
  })

  it('vật tư chưa gắn mã: đếm riêng, không tô đỏ ô Chưa đặt, không tính là còn phải đặt', () => {
    const k = kq()
    k.vatTu[0] = vt({
      key: 'v1',
      ma: [],
      dat: 0,
      con: 100,
      ve: 0,
      ton: null,
      tt: 'chua_ma',
    })
    const [to] = toXuatVtl(k, '2026-12-25', 'lenh')
    const h = to.nhom.flatMap((g) => g.hang).find((r) => r.tt === 'chua_ma')!
    expect([h.ma, h.ttChu, h.phaiDat]).toEqual(['', 'Chưa gắn mã', false])
    expect([to.phaiDat, to.chuaMa]).toEqual([0, 1])
    // Lọc theo ô Chưa gắn mã ra đúng hàng đó.
    const [loc] = toXuatVtl(k, '2026-12-25', 'lenh', { ...LOC_TRONG, xem: 'chua_ma' })
    expect([loc.n, loc.chuaMa]).toEqual([1, 1])
  })

  it('lọc theo việc trong ô Còn phải đặt: in đúng hàng của việc, đầu trang nói tên việc', () => {
    const loc = { ...LOC_TRONG, xem: 'con' as const, viec: 'dat_them' as const }
    const [to] = toXuatVtl(kq(), '2026-12-25', 'lenh', loc)
    expect([to.n, to.phaiDat]).toEqual([1, 1])
    expect(toXuatVtl(kq(), '2026-12-25', 'lenh', { ...loc, viec: 'gui_nhap' })[0].n).toBe(
      0,
    )
    expect(chuLocXuat(loc, { con: 'Còn phải đặt' })).toBe('Còn phải đặt · việc đặt thêm')
    // Việc chỉ có nghĩa ở ô Còn phải đặt.
    expect(chuLocXuat({ ...loc, xem: 'du' }, { du: 'Đủ' })).toBe('Đủ')
  })

  it('chọn một sản phẩm / tờ cả lệnh / chỉ các tờ sản phẩm', () => {
    expect(toXuatVtl(kq(), '2026-12-25', 'b').map((t) => t.khoa)).toEqual(['b'])
    expect(toXuatVtl(kq(), '2026-12-25', 'lenh').map((t) => t.khoa)).toEqual(['lenh'])
    expect(toXuatVtl(kq(), '2026-12-25', 'sp').map((t) => t.khoa)).toEqual(['a', 'b'])
    // Sản phẩm chưa có số cần không có tờ.
    expect(toXuatVtl(kq(), '2026-12-25', 'c')).toEqual([])
  })

  it('bộ lọc của màn đi theo: số hàng bày khác tổng', () => {
    const [a] = toXuatVtl(kq(), '2026-12-25', 'a', { ...LOC_TRONG, xem: 'con' })
    expect(a.n).toBe(1)
    expect(a.tong).toBe(2)
    expect(a.nhom.map((g) => g.ten)).toEqual(['Ngũ kim'])
  })

  it('gom hàng liền nhau cùng nhóm thành một khối', () => {
    const [lenh] = toXuatVtl(kq(), '2026-12-25', 'lenh')
    expect(lenh.nhom.reduce((s, g) => s + g.hang.length, 0)).toBe(3)
    expect(new Set(lenh.nhom.map((g) => g.ten)).size).toBe(lenh.nhom.length)
  })
})

describe('ngoaiXuatVtl / chuLocXuat', () => {
  it('đơn ngoài bảng kê: nối mã đơn', () => {
    const [x] = ngoaiXuatVtl([
      { key: 'k', ma: 'THE0001', ten: 'Thép', dvt: 'kg', nhom: 'Sắt', dat: 5, nhap: 0, ve: 2, ton: null, don: ['PO-1', 'PO-2'] }, // prettier-ignore
    ])
    expect(x.don).toBe('PO-1, PO-2')
  })

  it('câu mô tả bộ lọc: rỗng khi không lọc', () => {
    const nhan = { con: 'Còn phải đặt' }
    expect(chuLocXuat(LOC_TRONG, nhan)).toBe('')
    expect(chuLocXuat({ xem: 'con', nhom: 'Vải', q: ' po-48 ', tre: true }, nhan)).toBe(
      'Còn phải đặt · nhóm Vải · chỉ đơn trễ hẹn · tìm “po-48”',
    )
  })
})
