import { describe, expect, it } from 'vitest'
import { cumBoTrenLenh, type DongCum } from './cum-ho-so-di-theo'

const cum = (ten: string): DongCum => ({ kind: 'assembly', name: ten, cluster: ten })
const ct = (name: string, cluster: string | null, group_code = 'FRAME'): DongCum => ({
  kind: 'part',
  name,
  cluster,
  group_code,
})

// Ca thật 16/12/2026: BN0228HG, gán 3 chi tiết vào "Cụm thử" rồi gỡ ra.
const goc = [cum('Cụm tựa'), ct('Dọc tựa', 'Cụm tựa'), ct('Chống', null)]
const daGan = [...goc.slice(0, 2), cum('Cụm thử'), ct('Chống', 'Cụm thử')]

describe('cumBoTrenLenh — hồ sơ SP đi theo khi gỡ cụm trên lệnh', () => {
  it('gỡ chi tiết khỏi cụm + xoá dòng cụm → báo cả hai', () => {
    expect(cumBoTrenLenh(daGan, goc)).toEqual({
      roi: [{ name: 'Chống', group_code: 'FRAME', tu: 'Cụm thử' }],
      boCum: ['Cụm thử'],
    })
  })

  it('không đổi gì, hoặc chỉ THÊM cụm → không gỡ gì (lượt gán lo phần thêm)', () => {
    expect(cumBoTrenLenh(goc, goc)).toEqual({ roi: [], boCum: [] })
    expect(cumBoTrenLenh(goc, daGan)).toEqual({ roi: [], boCum: [] })
  })

  it('chuyển cụm X → Y: rời X; dòng cụm X còn thì không bỏ cụm', () => {
    const sau = [cum('Cụm tựa'), cum('Cụm mê'), ct('Dọc tựa', 'Cụm mê')]
    const truoc = [cum('Cụm tựa'), cum('Cụm mê'), ct('Dọc tựa', 'Cụm tựa')]
    expect(cumBoTrenLenh(truoc, sau)).toEqual({
      roi: [{ name: 'Dọc tựa', group_code: 'FRAME', tu: 'Cụm tựa' }],
      boCum: [],
    })
  })

  it('đổi hoa thường / khoảng trắng tên cụm không phải là gỡ', () => {
    const sau = [cum('cụm  tựa'), ct('Dọc tựa', 'cụm tựa')]
    expect(cumBoTrenLenh(goc.slice(0, 2), sau)).toEqual({ roi: [], boCum: [] })
  })

  it('cùng tên khác nhóm là chi tiết khác', () => {
    const truoc = [cum('Cụm tựa'), ct('Nan', 'Cụm tựa', 'WOOD'), ct('Nan', 'Cụm tựa')]
    const sau = [cum('Cụm tựa'), ct('Nan', null, 'WOOD'), ct('Nan', 'Cụm tựa')]
    expect(cumBoTrenLenh(truoc, sau).roi).toEqual([
      { name: 'Nan', group_code: 'WOOD', tu: 'Cụm tựa' },
    ])
  })

  it('mã nhiều đợt: còn ở một đợt là chưa gỡ; trùng ở nhiều đợt báo một lần', () => {
    const haiDot = [...goc.slice(0, 2), ...goc.slice(0, 2)]
    expect(cumBoTrenLenh(haiDot, [...goc.slice(0, 2), cum('Cụm tựa')])).toEqual({
      roi: [],
      boCum: [],
    })
    expect(cumBoTrenLenh(haiDot, [ct('Dọc tựa', null), ct('Dọc tựa', null)])).toEqual({
      roi: [{ name: 'Dọc tựa', group_code: 'FRAME', tu: 'Cụm tựa' }],
      boCum: ['Cụm tựa'],
    })
  })

  it('cụm mặc nhiên không bao giờ lên hồ sơ nên không gỡ', () => {
    const ten = 'Cụm khung (mặc nhiên)'
    expect(cumBoTrenLenh([cum(ten), ct('Chân', ten)], [ct('Chân', null)])).toEqual({
      roi: [],
      boCum: [],
    })
  })
})
