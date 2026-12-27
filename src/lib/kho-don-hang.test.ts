import { describe, expect, it } from 'vitest'
import {
  demLenh,
  khopNhom,
  maCuaDon,
  phieuCuoi,
  roLenh,
  xepLenh,
  type DhKho,
  type DhLenh,
} from './kho-don-hang'
import type { KdDong, KdDonLenh, KdTinh } from './kho-don-theo-lenh'

const dong = (ma: string, dat: number, ve: number, p: Partial<KdDong> = {}): KdDong => ({
  id: `l-${ma}-${dat}`,
  ma,
  ten: `Tên ${ma}`,
  dvt: 'Cái',
  dat,
  ve,
  thieu: p.closed ? 0 : Math.max(dat - ve, 0),
  closed: false,
  chia: false,
  ...p,
})

const don = (
  po: string,
  tinh: KdTinh,
  ds: KdDong[],
  p: Partial<KdDonLenh> = {},
): KdDonLenh => ({
  key: `L1|${po}`,
  lsx_id: 'L1',
  po_id: `id-${po}`,
  po_code: po,
  status: tinh === 'chua_dat' ? 'draft' : 'confirmed',
  supplier: 'NCC',
  hen: null,
  tinh,
  tre: null,
  dong_du: 0,
  dong_tong: ds.length,
  chot_thieu: false,
  gop: [],
  lenh_chinh: null,
  phieu: [],
  dong: ds,
  ...p,
})

const kho = (code: string, ve: number, xuat: number, chia: number): DhKho => ({
  material_id: `m-${code}`,
  code,
  name: `Tên ${code}`,
  unit: 'Cái',
  ve,
  xuat,
  con: Math.max(0, ve - xuat),
  chia,
})

describe('maCuaDon — tình trạng từng mã của đơn hàng', () => {
  it('đã về, chưa cấp, tồn không còn chia cho đơn → da_ve (thông tin, không phải việc)', () => {
    const [m] = maCuaDon(
      [don('PO-1', 'du', [dong('VAI', 100, 100)])],
      [kho('VAI', 100, 0, 0)],
    )
    expect(m).toMatchObject({
      ma: 'VAI',
      dat: 100,
      ve: 100,
      cap: 0,
      con: 100,
      chia: 0,
      tinh: 'da_ve',
    })
  })

  it('còn trong kho cho đơn → trong_kho; cấp hết → xong', () => {
    const ds = maCuaDon(
      [don('PO-1', 'du', [dong('A', 10, 10), dong('B', 5, 5)])],
      [kho('A', 10, 0, 10), kho('B', 5, 5, 0)],
    )
    expect(ds.map((m) => [m.ma, m.tinh])).toEqual([
      ['A', 'trong_kho'],
      ['B', 'xong'],
    ])
  })

  it('còn chờ về: lấy số trễ LỚN NHẤT và hẹn SỚM NHẤT của các đơn còn chờ', () => {
    const [m] = maCuaDon(
      [
        don('PO-1', 'chua_ve', [dong('X', 50, 0)], { tre: 2, hen: '2026-11-29' }),
        don('PO-2', 'mot_phan', [dong('X', 30, 10)], { tre: 5, hen: '2026-11-26' }),
      ],
      [],
    )
    expect(m).toMatchObject({
      dat: 80,
      cho: 70,
      tre: 5,
      hen: '2026-11-26',
      tinh: 'cho_ve',
    })
    expect(m.dons.map((d) => d.po_code)).toEqual(['PO-1', 'PO-2'])
  })

  it('còn chờ về đứng TRƯỚC đã về: không để tồn hết phần che mất đơn trễ', () => {
    const [m] = maCuaDon(
      [don('PO-1', 'mot_phan', [dong('Y', 100, 40)], { tre: 3 })],
      [kho('Y', 40, 0, 0)],
    )
    expect(m).toMatchObject({ tinh: 'cho_ve', cho: 60, tre: 3 })
  })

  it('chỉ có trong đơn nháp → chua_dat; số nháp KHÔNG cộng vào Đặt', () => {
    const [m] = maCuaDon([don('PO-9', 'chua_dat', [dong('N', 400, 0)])], [])
    expect(m).toMatchObject({ dat: 0, nhap: 400, tinh: 'chua_dat' })
    expect(m.dons).toEqual([{ po_id: 'id-PO-9', po_code: 'PO-9', nhap: true }])
  })

  it('dòng đã chốt thiếu không còn chờ — về 0 thì là xong, có cờ chốt thiếu', () => {
    const [m] = maCuaDon([don('PO-1', 'du', [dong('Z', 20, 0, { closed: true })])], [])
    expect(m).toMatchObject({ cho: 0, chot_thieu: true, tinh: 'xong' })
  })

  it('đơn huỷ và dòng không mã không vào lưới', () => {
    const ds = maCuaDon(
      [
        don('PO-H', 'huy', [dong('H', 9, 9)]),
        don('PO-1', 'du', [dong('—', 1, 1), dong('A', 1, 1)]),
      ],
      [kho('A', 1, 1, 0)],
    )
    expect(ds.map((m) => m.ma)).toEqual(['A'])
  })

  it('Đã về lấy phía KHO khi có (một nguồn với phiếu xuất), không cộng hai lần', () => {
    const [m] = maCuaDon(
      [don('PO-1', 'du', [dong('A', 10, 10)]), don('PO-2', 'du', [dong('A', 5, 5)])],
      [kho('A', 15, 4, 11)],
    )
    expect(m).toMatchObject({
      dat: 15,
      ve: 15,
      cap: 4,
      con: 11,
      chia: 11,
      tinh: 'trong_kho',
    })
  })

  it('mã chỉ có phía Kho (đơn ngoài tập đang xem) vẫn hiện', () => {
    const [m] = maCuaDon([], [kho('K', 7, 0, 7)])
    expect(m).toMatchObject({ ma: 'K', ten: 'Tên K', dat: 0, ve: 7, tinh: 'trong_kho' })
  })

  it('xếp: chờ về (trễ lâu trước) → chưa đặt → trong kho → đã về → xong', () => {
    const ds = maCuaDon(
      [
        don('PO-1', 'du', [dong('E', 1, 1)]),
        don('PO-2', 'chua_ve', [dong('C1', 5, 0)], { tre: 1 }),
        don('PO-3', 'chua_ve', [dong('C2', 5, 0)], { tre: 9 }),
        don('PO-4', 'chua_dat', [dong('D', 5, 0)]),
        don('PO-5', 'du', [dong('B', 3, 3), dong('A', 2, 2)]),
      ],
      [kho('A', 2, 0, 0), kho('B', 3, 0, 3), kho('E', 1, 1, 0)],
    )
    expect(ds.map((m) => m.ma)).toEqual(['C2', 'C1', 'D', 'B', 'A', 'E'])
  })
})

describe('maCuaDon — nhóm vật tư', () => {
  it('gắn nhóm theo mã; mã không có trong bảng nhóm là null', () => {
    const ds = maCuaDon(
      [don('PO-1', 'du', [dong('A', 1, 1), dong('B', 1, 1)])],
      [],
      new Map([['A', 'Bao bì']]),
    )
    expect(ds.map((m) => [m.ma, m.nhom])).toEqual([
      ['A', 'Bao bì'],
      ['B', null],
    ])
  })
})

const dm = (
  po: string,
  tinh: DhLenh['dons'][number]['tinh'],
  nhoms: (string | null)[],
  p: Partial<DhLenh['dons'][number]> = {},
) => ({ po_id: po, po_code: po, supplier: `NCC ${po}`, tinh, tre: null, nhoms, ...p })

const LENH: DhLenh = {
  id: 'l1',
  code: '01/26-27 - ROSCO',
  ship_date: null,
  khach: 'ROSCO',
  chay: true,
  status: 'in_progress',
  phieu_cuoi: null,
  dons: [
    dm('PO-1', 'du', ['Bao bì']),
    dm('PO-2', 'chua_ve', ['Mút'], { tre: 3, supplier: 'Tân Hoàng Long' }),
    dm('PO-3', 'mot_phan', ['Bao bì'], { tre: 1, supplier: 'Tân Hoàng Long' }),
    dm('PO-4', 'chua_dat', ['Sơn']),
    dm('PO-5', 'huy', ['Bao bì']),
  ],
  ra: ['Vải', 'Bao bì', null],
}

describe('demLenh — đếm ĐƠN MUA của lệnh (bản 3)', () => {
  it('đã đặt bỏ nháp + huỷ; chờ = chưa về + một phần; NCC trễ không trùng', () => {
    expect(demLenh(LENH, null)).toEqual({
      dat: 3,
      du: 1,
      cho: 2,
      tre: 2,
      nhap: 1,
      ra: 3,
      ncc_tre: ['Tân Hoàng Long'],
    })
  })

  it('lọc nhóm: chỉ đơn có dòng thuộc nhóm, mã đã về đếm theo nhóm của mã', () => {
    expect(demLenh(LENH, { in: ['Bao bì'] })).toMatchObject({
      dat: 2,
      du: 1,
      cho: 1,
      tre: 1,
      nhap: 0,
      ra: 1,
    })
  })

  it('"trừ các nhóm" giữ mã chưa xếp nhóm', () => {
    expect(khopNhom(null, { notIn: ['Vải'] })).toBe(true)
    expect(khopNhom('Vải', { notIn: ['Vải'] })).toBe(false)
    expect(khopNhom(null, { in: ['Vải'] })).toBe(false)
  })

  it('đơn toàn mã chưa xếp nhóm vẫn hiện khi lọc "trừ các nhóm" (thuộc thủ kho)', () => {
    const l = { ...LENH, dons: [dm('PO-9', 'mot_phan', [null], { tre: 2 })], ra: [] }
    expect(demLenh(l, { notIn: ['Vải'] })).toMatchObject({ dat: 1, cho: 1, tre: 1 })
    expect(demLenh(l, { in: ['Vải'] }).dat).toBe(0)
  })

  it('nút lọc đếm bằng đúng demLenh', () => {
    expect(roLenh(demLenh(LENH, null))).toEqual({
      cho: true,
      tre: true,
      all: true,
    })
    expect(roLenh(demLenh(LENH, { in: ['Không có'] })).cho).toBe(false)
  })
})

describe('phieuCuoi, xepLenh', () => {
  it('phiếu nhập gần nhất bỏ đơn huỷ', () => {
    const p = phieuCuoi([
      don('PO-1', 'du', [], {
        phieu: [{ doc_id: 'a', code: 'PNK-1', date: '2026-11-01' }],
      }),
      don('PO-H', 'huy', [], {
        phieu: [{ doc_id: 'b', code: 'PNK-9', date: '2026-11-30' }],
      }),
      don('PO-2', 'du', [], {
        phieu: [{ doc_id: 'c', code: 'PNK-2', date: '2026-11-20' }],
      }),
    ])
    expect(p?.code).toBe('PNK-2')
  })

  it('lệnh có đơn trễ trước, rồi còn chờ, rồi còn lại; cùng nhóm theo mã lệnh', () => {
    const d = (cho: number, tre: number) => ({
      dat: 1,
      du: 0,
      cho,
      tre,
      nhap: 0,
      ra: 0,
      ncc_tre: [],
    })
    const ds = [
      { code: '09 - MX', d: d(0, 0) },
      { code: '06 - MX', d: d(1, 0) },
      { code: '02 - ROSCO', d: d(2, 1) },
      { code: '01 - ROSCO', d: d(1, 1) },
    ].sort(xepLenh)
    expect(ds.map((x) => x.code)).toEqual([
      '01 - ROSCO',
      '02 - ROSCO',
      '06 - MX',
      '09 - MX',
    ])
  })
})
