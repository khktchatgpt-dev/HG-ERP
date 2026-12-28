import { describe, expect, it } from 'vitest'
import {
  chiaCot,
  chiaNhom,
  demDonTre,
  dungDong,
  GDSX_LOC,
  khopLoc,
  khopTim,
  oCua,
  soNgay,
  type GdsxLenh,
} from './gd-san-xuat'

const HOM_NAY = '2026-12-28'

const lenh = (x: Partial<GdsxLenh> = {}): GdsxLenh => ({
  id: x.code ?? 'x',
  code: 'A',
  khach: 'MERXX',
  status: 'in_progress',
  han: '2027-02-01',
  so_dong: 10,
  co_bang: 10,
  cd: {},
  ghi_cuoi: '2026-12-27',
  don_tre: 0,
  o_gia_cong: { cum: 0, bo: 0 },
  ...x,
})
const mot = (x: Partial<GdsxLenh>) => dungDong([lenh(x)], HOM_NAY)[0]
const vuong = (x: Partial<GdsxLenh>) => mot(x).vuong.map((v) => `${v.text} · ${v.phong}`)

describe('soNgay', () => {
  it('đếm theo lịch, qua năm, bỏ phần giờ', () => {
    expect(soNgay('2026-12-28', '2027-01-01')).toBe(4)
    expect(soNgay('2026-12-28T17:00:00Z', '2026-12-27')).toBe(-1)
  })
})

describe('demDonTre', () => {
  const don = (status: string, expected_at: string | null, ...lsx_ids: string[]) => ({
    id: `${status}${expected_at}`,
    status,
    expected_at,
    lsx_ids,
  })
  it('chỉ đơn đã gửi NCC và đã qua ngày hẹn; hẹn đúng hôm nay chưa trễ', () => {
    const m = demDonTre(
      [
        don('ordered', '2026-12-27', 'a'),
        don('partial', '2026-11-01', 'a'),
        don('confirmed', HOM_NAY, 'a'),
        don('draft', '2026-11-01', 'a'),
        don('received', '2026-11-01', 'a'),
        don('ordered', null, 'a'),
      ],
      HOM_NAY,
    )
    expect(m.get('a')).toBe(2)
  })
  it('đơn gộp tính cho mọi lệnh nó mua hộ, mỗi lệnh một lần', () => {
    const m = demDonTre([don('ordered', '2026-12-01', 'a', 'b', 'a')], HOM_NAY)
    expect([...m]).toEqual([
      ['a', 1],
      ['b', 1],
    ])
  })
})

describe('vướng gì', () => {
  it('lệnh chạy đều: không vướng', () => expect(vuong({})).toEqual([]))
  it('chưa có bảng chi tiết đứng trước đơn mua trễ, không báo thêm "chưa có sổ"', () => {
    expect(vuong({ co_bang: 0, ghi_cuoi: null, don_tre: 2 })).toEqual([
      'Thiếu bảng chi tiết · Kỹ thuật',
      '2 đơn mua trễ · Cung ứng',
    ])
  })
  it('chưa có sổ: vật tư trễ đứng trước', () => {
    expect(vuong({ status: 'approved', ghi_cuoi: null, don_tre: 1 })).toEqual([
      '1 đơn mua trễ · Cung ứng',
      'Chưa có sổ · Sản xuất',
    ])
  })
  it('đang làm: ngừng ghi, rồi đơn trễ, rồi dòng thiếu bảng', () => {
    expect(vuong({ ghi_cuoi: '2026-11-25', don_tre: 3, co_bang: 7 })).toEqual([
      'Ngừng ghi 33 ngày · Sản xuất',
      '3 đơn mua trễ · Cung ứng',
      '3 dòng chưa có bảng chi tiết · Kỹ thuật',
    ])
  })
  it('đúng 7 ngày chưa phải ngừng ghi; lệnh chưa vào sản xuất không tính', () => {
    expect(vuong({ ghi_cuoi: '2026-12-21' })).toEqual([])
    expect(vuong({ ghi_cuoi: '2026-12-20' })).toEqual(['Ngừng ghi 8 ngày · Sản xuất'])
    expect(vuong({ ghi_cuoi: '2026-11-01', status: 'approved' })).toEqual([])
  })
})

describe('lọc và nhóm', () => {
  const ds = dungDong(
    [
      lenh({ code: 'xa', han: '2027-01-12' }),
      lenh({ code: 'khong-han', han: null }),
      lenh({ code: 'moc', han: '2027-01-11' }),
      lenh({ code: 'nay', han: HOM_NAY }),
      lenh({ code: 'qua', han: '2026-12-27', don_tre: 1 }),
    ],
    HOM_NAY,
  )
  it('xếp theo hạn, chưa có hạn xuống cuối', () => {
    expect(ds.map((d) => d.code)).toEqual(['qua', 'nay', 'moc', 'xa', 'khong-han'])
  })
  it('mốc 14 ngày tính cả ngày thứ 14; mỗi lệnh đúng một nhóm', () => {
    const n = chiaNhom(ds)
    expect(n.map((x) => [x.ten, x.dong.map((d) => d.code)])).toEqual([
      ['Quá hạn xuất', ['qua']],
      ['Tới hạn trong 14 ngày', ['nay', 'moc']],
      ['Còn thời gian', ['xa']],
      ['Chưa có hạn xuất', ['khong-han']],
    ])
  })
  it('ô đếm', () => {
    expect(GDSX_LOC.map((k) => ds.filter((d) => khopLoc(d, k)).length)).toEqual([
      1, 2, 0, 1,
    ])
  })
  it('tìm theo mã hoặc khách', () => {
    expect(ds.filter((d) => khopTim(d, ' QUA '))).toHaveLength(1)
    expect(ds.filter((d) => khopTim(d, 'merxx'))).toHaveLength(5)
  })
})

describe('ô công đoạn', () => {
  it('phân biệt chưa có bảng, không đi qua, chưa có sổ, phần trăm', () => {
    const cd = { phoi: { done: 996, needed: 1000 }, han: { done: 0, needed: 5 } }
    expect(oCua(lenh({ co_bang: 0 }), 'phoi')).toEqual({ loai: 'chua_bang' })
    expect(oCua(lenh({ cd }), 'son')).toEqual({ loai: 'khong_qua' })
    expect(oCua(lenh({ cd }), 'han')).toEqual({ loai: 'chua_so' })
    expect(oCua(lenh({ cd }), 'phoi')).toEqual({ loai: 'pt', pt: 99 })
  })
  it('công đoạn khác thành cột khi có số; chưa có thì kể ra', () => {
    const thuTu = ['phoi', 'han', 'nguoi', 'son', 'lap_rap', 'dong_goi', 'may']
    const cd = { lap_rap: { done: 0, needed: 5 }, dong_goi: { done: 1, needed: 5 } }
    expect(chiaCot([lenh({ cd })], thuTu)).toEqual({
      cot: ['phoi', 'han', 'nguoi', 'son', 'dong_goi'],
      chua_co_so: ['lap_rap'],
    })
  })
})
