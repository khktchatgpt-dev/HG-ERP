import { describe, expect, it } from 'vitest'
import { DEFAULT_ASSEMBLY_NAME } from './default-assembly'
import {
  chenDongCum,
  chotCuoiTrongCum,
  cumThieuDong,
  vuongCumMacNhien,
  type DongCum,
} from './tao-cum'

const ct = (name: string, cluster: string, group = 'FRAME', line = 'l1'): DongCum => ({
  production_order_line_id: line,
  kind: 'part',
  cluster,
  name,
  group_code: group,
})
const cum = (name: string, line = 'l1', id?: string) => ({
  production_order_line_id: line,
  kind: 'assembly' as const,
  cluster: name,
  name,
  group_code: 'FRAME',
  ...(id ? { id } : {}),
})

describe('cumThieuDong — bản vẽ 12/12/2026 (CH0020HG-AL)', () => {
  it('gom theo tên cụm không phân biệt hoa thường, giữ cách viết dòng đầu, đếm chi tiết', () => {
    const rows = [
      ct('Chân trước', 'Cụm chân'),
      ct('Dọc ngồi', 'Cụm mê'),
      ct('Chân sau', ' cụm  chân '),
      ct('Ốc', ''),
    ]
    expect(cumThieuDong(rows)).toEqual([
      { production_order_line_id: 'l1', cluster: 'Cụm chân', n: 2, group_code: 'FRAME' },
      { production_order_line_id: 'l1', cluster: 'Cụm mê', n: 1, group_code: 'FRAME' },
    ])
  })
  it('cụm đã có dòng CỤM thì không thiếu; hai dòng lệnh tách nhau', () => {
    const rows = [ct('A', 'X'), cum('X'), ct('B', 'X', 'FRAME', 'l2')]
    expect(cumThieuDong(rows).map((c) => c.production_order_line_id)).toEqual(['l2'])
  })
  it('Q5: hàng mua gõ cụm không đẻ dòng CỤM', () => {
    expect(cumThieuDong([ct('Vít 4x18', 'Cụm chân', 'NGU_KIM')])).toEqual([])
  })
  it('nhóm của dòng CỤM = nhóm nhiều nhất trong chi tiết', () => {
    const rows = [ct('A', 'X', 'WOOD'), ct('B', 'X'), ct('C', 'X')]
    expect(cumThieuDong(rows)[0].group_code).toBe('FRAME')
  })
})

describe('chenDongCum', () => {
  const tao = (c: { production_order_line_id: string; cluster: string }) =>
    cum(c.cluster, c.production_order_line_id)
  it('dòng CỤM chèn ngay trước chi tiết đầu của cụm; trả dòng mới', () => {
    const rows = [ct('Ốc', ''), ct('Chân trước', 'Cụm chân'), ct('Chân sau', 'Cụm chân')]
    const r = chenDongCum(rows, tao)
    expect(r.rows.map((x) => x.kind + ':' + x.name)).toEqual([
      'part:Ốc',
      'assembly:Cụm chân',
      'part:Chân trước',
      'part:Chân sau',
    ])
    expect(r.moi).toHaveLength(1)
  })
  it('chỉ tạo cho dòng lệnh được chọn', () => {
    const rows = [ct('A', 'X'), ct('B', 'Y', 'FRAME', 'l2')]
    expect(chenDongCum(rows, tao, new Set(['l2'])).moi.map((x) => x.name)).toEqual(['Y'])
  })
  it('không thiếu gì → giữ nguyên', () => {
    const rows = [cum('X'), ct('A', 'X')]
    expect(chenDongCum(rows, tao).moi).toEqual([])
  })
})

describe('vuongCumMacNhien — Q6', () => {
  const mn = { ...cum(DEFAULT_ASSEMBLY_NAME), id: 'mn1' }
  it('cụm mặc nhiên đã có số + thêm cụm thật mới → vướng', () => {
    expect(vuongCumMacNhien([mn], [mn, cum('Cụm chân')], () => true)).toEqual(['l1'])
  })
  it('cụm mặc nhiên chưa có số → không vướng', () => {
    expect(vuongCumMacNhien([mn], [mn, cum('Cụm chân')], () => false)).toEqual([])
  })
  it('cụm thật đã có id (không phải mới) → không vướng', () => {
    expect(vuongCumMacNhien([mn], [cum('Cụm chân', 'l1', 'c9')], () => true)).toEqual([])
  })
})

describe('chotCuoiTrongCum — chi tiết trong cụm dừng trước Hàn', () => {
  const p = (name: string, cluster: string, extra = {}) => ({
    ...ct(name, cluster),
    ...extra,
  })
  it('cụm mới (bắt đầu Hàn) → chi tiết khung dừng ở Phôi; khai riêng giữ nguyên', () => {
    const rows = [
      { ...cum('X'), first_stage: 'han' },
      p('A', 'X'),
      p('B', 'X', { stages: ['phoi', 'son'] }),
      p('C', ''),
    ]
    const r = chotCuoiTrongCum(rows, () => true, 'han')
    expect(
      r.map((x) => (x as { final_stage?: string | null }).final_stage ?? null),
    ).toEqual([null, 'phoi', null, null])
  })
  it('rời cụm → bỏ mốc máy đặt; mốc người khai khác thì giữ', () => {
    const rows = [
      p('A', '', { final_stage: 'phoi' }),
      p('B', '', { final_stage: 'nguoi' }),
    ]
    expect(
      chotCuoiTrongCum(rows, () => true, 'han').map(
        (x) => (x as { final_stage?: string | null }).final_stage,
      ),
    ).toEqual([null, 'nguoi'])
  })
})
