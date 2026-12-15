import { describe, expect, it } from 'vitest'
import {
  cuoiTruocCum,
  datCuoiChoChiTietMoi,
  type DongTrongBang,
} from './chi-tiet-trong-cum'

const L1 = 'line-1'
const L2 = 'line-2'
const cum = (x: Partial<DongTrongBang> = {}): DongTrongBang => ({
  id: 'cum-me',
  production_order_line_id: L1,
  kind: 'assembly',
  cluster: 'Cụm mê',
  name: 'Cụm mê',
  group_code: 'FRAME',
  first_stage: 'han',
  ...x,
})
const ct = (x: Partial<DongTrongBang> = {}): DongTrongBang => ({
  production_order_line_id: L1,
  kind: 'part',
  cluster: 'Cụm mê',
  name: 'Pat LK mê chân sau',
  group_code: 'FRAME',
  first_stage: null,
  final_stage: null,
  stages: null,
  ...x,
})
const cuoi = (bang: DongTrongBang[]) =>
  datCuoiChoChiTietMoi(bang).map((r) => r.final_stage)

describe('cuoiTruocCum', () => {
  it('cụm bắt đầu ở hàn → chi tiết khung dừng ở phôi', () => {
    expect(cuoiTruocCum('han', 'FRAME')).toBe('phoi')
    expect(cuoiTruocCum('nguoi', 'frame')).toBe('han')
  })

  it('không định vị được thì trả null (để đi theo lộ trình nhóm như cũ)', () => {
    expect(cuoiTruocCum(null, 'FRAME')).toBeNull()
    expect(cuoiTruocCum('phoi', 'FRAME')).toBeNull() // cụm bắt đầu ngay đầu lộ trình
    expect(cuoiTruocCum('han', 'NGU_KIM')).toBeNull() // hàng mua không qua công đoạn nào
    expect(cuoiTruocCum('han', null)).toBeNull()
  })
})

describe('datCuoiChoChiTietMoi', () => {
  it('chi tiết gõ tay vào cụm đã có dòng cụm: dừng ở phôi, không hiện lẻ ở hàn', () => {
    expect(cuoi([cum(), ct()])).toEqual([undefined, 'phoi'])
  })

  it('so tên cụm không phân biệt hoa thường, khoảng trắng thừa', () => {
    expect(cuoi([cum(), ct({ cluster: '  cụm   MÊ ' })])).toEqual([undefined, 'phoi'])
  })

  it('dòng cụm đặt tên khác nhãn cụm: khớp theo cả hai', () => {
    const bang = [cum({ cluster: 'Mê', name: 'Cụm mê ngồi' }), ct({ cluster: 'Mê' })]
    expect(cuoi(bang)).toEqual([undefined, 'phoi'])
    expect(cuoi([bang[0], ct({ cluster: 'Cụm mê ngồi' })])).toEqual([undefined, 'phoi'])
  })

  it('dòng đang có trên lệnh (có id) giữ nguyên — không tự bỏ công đoạn đã có số', () => {
    expect(cuoi([cum(), ct({ id: 'cu' })])).toEqual([undefined, null])
  })

  it('đã khai khoảng hoặc lộ trình riêng thì tôn trọng', () => {
    expect(cuoi([cum(), ct({ final_stage: 'nguoi' })])).toEqual([undefined, 'nguoi'])
    expect(cuoi([cum(), ct({ first_stage: 'han' })])).toEqual([undefined, null])
    expect(cuoi([cum(), ct({ stages: ['phoi', 'son'] })])).toEqual([undefined, null])
  })

  it('không có dòng cụm trên CÙNG dòng lệnh thì để nguyên', () => {
    expect(cuoi([ct()])).toEqual([null])
    expect(cuoi([cum({ production_order_line_id: L2 }), ct()])).toEqual([undefined, null])
    expect(cuoi([cum(), ct({ cluster: 'Cụm chân' })])).toEqual([undefined, null])
    expect(cuoi([cum(), ct({ cluster: null })])).toEqual([undefined, null])
  })

  it('mã nhiều đợt: bản chép của dòng mới sang từng đợt đều được đặt như nhau', () => {
    const bang = [
      cum(),
      cum({ id: 'cum-me-2', production_order_line_id: L2 }),
      ct(),
      ct({ production_order_line_id: L2 }),
    ]
    expect(cuoi(bang)).toEqual([undefined, undefined, 'phoi', 'phoi'])
  })

  it('chi tiết không thuộc nhóm khung (không qua hàn) và dòng cụm: không đổi', () => {
    expect(cuoi([cum(), ct({ group_code: 'NGU_KIM' })])).toEqual([undefined, null])
    expect(cuoi([cum(), ct({ group_code: null })])).toEqual([undefined, null])
    const haiCum = [cum(), cum({ id: null, name: 'Cụm mê', cluster: 'Cụm mê' })]
    expect(datCuoiChoChiTietMoi(haiCum)).toEqual(haiCum)
  })

  it('dòng đang có VỪA vào cụm (lệnh 01 GIGA, dán tên cụm) → dừng ở phôi', () => {
    const bang = [cum(), ct({ id: 'p1' }), ct({ id: 'p2' })]
    const cu = [
      { id: 'p1', cluster: null },
      { id: 'p2', cluster: 'Cụm mê' }, // đã trong cụm từ trước → người thắng máy
    ]
    expect(datCuoiChoChiTietMoi(bang, cu).map((r) => r.final_stage)).toEqual([
      undefined,
      'phoi',
      null,
    ])
    // Không truyền `cu` → hành vi cũ: dòng có id không đụng.
    expect(cuoi(bang)).toEqual([undefined, null, null])
  })

  it('dòng vừa vào cụm mà đã có số sau phôi thì để nguyên', () => {
    const bang = [cum(), ct({ id: 'p1' }), ct({ id: 'p2' })]
    const cu = [
      { id: 'p1', cluster: '' },
      { id: 'p2', cluster: '' },
    ]
    const daDung = new Map([
      ['p1', new Set(['phoi', 'han'])],
      ['p2', new Set(['phoi'])],
    ])
    expect(datCuoiChoChiTietMoi(bang, cu, daDung).map((r) => r.final_stage)).toEqual([
      undefined,
      null,
      'phoi',
    ])
  })

  it('không sửa mảng gốc', () => {
    const goc = [cum(), ct()]
    const ban = JSON.stringify(goc)
    datCuoiChoChiTietMoi(goc)
    expect(JSON.stringify(goc)).toBe(ban)
  })
})
