import { describe, expect, it } from 'vitest'
import { apTheoHoSo, hangCuaLenh, soLech, soMaQua } from './lo-trinh-tong'
import type { DongLt } from './lo-trinh-sp'
import type { StageConfig } from './stage-config'

const st = (code: string, count_level: 'part' | 'cluster' | 'unit'): StageConfig => ({
  code,
  label: code,
  meta: { core: {}, input_from: null, count_level } as unknown as StageConfig['meta'],
})
const cfg = [
  st('phoi', 'part'),
  st('han', 'cluster'),
  st('son', 'cluster'),
  st('dan_giay', 'cluster'),
  st('lap_rap', 'unit'),
]
const dong = (
  key: string,
  kind: 'part' | 'assembly',
  stages: string[] | null,
): DongLt => ({
  key,
  id: key,
  production_order_line_id: 'L1',
  kind,
  cluster: 'Khung',
  group_code: 'FRAME',
  stages,
  first_stage: null,
  final_stage: null,
})
const lines = [
  {
    id: 'L1',
    product_id: 'P',
    product_code: 'TB1',
    product_name: 'Bàn',
    qty: 27,
    unit: 'bộ',
  },
]

describe('hangCuaLenh + apTheoHoSo', () => {
  const rows = [dong('a', 'assembly', ['han', 'son']), dong('p', 'part', ['phoi'])]
  const hoSo = new Set(['P|dan_giay', 'P|han'])

  it('◐ khi hồ sơ khai mà lệnh chưa có; lệnh có rồi thì không', () => {
    const [h] = hangCuaLenh(lines, rows, cfg, hoSo)
    expect(h.product_id).toBe('P')
    expect(h.o[3]).toBe('khong')
    expect(h.hs[3]).toBe(true)
    expect(soLech(h)).toBe(1)
  })

  it('áp theo hồ sơ thêm Dán giấy vào dòng cụm, xếp theo thứ tự', () => {
    const [h] = hangCuaLenh(lines, rows, cfg, hoSo)
    const r = apTheoHoSo([{ lineIds: ['L1'], hs: h.hs }], rows, cfg)
    expect(r.so).toBe(1)
    expect(r.doi.get('a')?.stages).toEqual(['han', 'son', 'dan_giay'])
    expect(r.doi.has('p')).toBe(false)
  })

  it('mã chưa có bảng chi tiết: không lệch, không áp', () => {
    const [h] = hangCuaLenh(lines, [], cfg, hoSo)
    expect(h.chuaBang).toBe(true)
    expect(soLech(h)).toBe(0)
    expect(apTheoHoSo([{ lineIds: ['L1'], hs: h.hs }], [], cfg).so).toBe(0)
  })
})

describe('soMaQua', () => {
  it('đếm dòng mã × lệnh đi qua từng cột, không tính ô ◐ / không qua', () => {
    const r = soMaQua(
      [
        {
          hangs: [
            { o: ['co', 'khong', 'khoa'] },
            { o: ['mot_phan', 'khong_ap', 'khoa'] },
          ],
        },
        { hangs: [{ o: ['khong', 'co', 'khoa'] }] },
      ],
      ['phoi', 'dan_giay', 'lap_rap'],
    )
    expect(r).toEqual({ theo: { phoi: 2, dan_giay: 1, lap_rap: 3 }, tong: 3 })
  })
})
