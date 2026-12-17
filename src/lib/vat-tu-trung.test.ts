import { describe, expect, it } from 'vitest'
import {
  canhBaoNhom,
  gomNhom,
  khoaCo,
  khoaTen,
  locNhom,
  nenGiu,
  neuBo,
  type MaTrungVao,
  type SoMa,
} from './vat-tu-trung'

const ma = (
  code: string,
  name: string,
  spec: string | null = null,
  extra: Partial<MaTrungVao> = {},
): MaTrungVao => ({
  id: code,
  code,
  name,
  spec,
  unit: 'Con',
  group_name: 'Bu lông - vít - đinh - liên kết',
  created_at: '2026-08-02T00:00:00Z',
  ...extra,
})

describe('khoaTen — tên + quy cách', () => {
  it('bỏ dấu, hoa thường, khoảng trắng, "*" và "×" thành "x"', () => {
    expect(khoaTen('Ắc phi 10*34 ren trong 6 inox 304', 'Φ10×34')).toBe(
      khoaTen('Ắc phi 10x34 ren trong 6 inox 304', 'Φ10×34'),
    )
    expect(khoaTen('Bì nhựa  bọc nệm ghế Relax', '75x190')).toBe(
      khoaTen('Bì nhựa bọc nệm Ghế Relax', '75x190'),
    )
    expect(khoaTen('Barcode 7.6 x 4.1 cm', null)).toBe(
      khoaTen('Barcode 7.6x4.1 cm', null),
    )
  })
  it('cùng luật sureKey của lúc tạo mã: 7M = 7 màu, XT = xi trắng', () => {
    expect(khoaTen('Vít 4x15, 7M', null)).toBe(khoaTen('Vít 4x15 7 màu', null))
    expect(khoaTen('Vít 6x30x13 XT', null)).toBe(khoaTen('Vít 6x30x13 xi trắng', null))
  })
  it('"Viít" gõ đúp coi như "Vít"', () => {
    expect(khoaTen('Viít 6x25 xi trắng', null)).toBe(khoaTen('Vít 6x25 xi trắng', null))
  })
  it('cùng tên KHÁC quy cách là hai mặt hàng (đo 17/12: Hộp chân 3L)', () => {
    expect(khoaTen('Hộp Chân 3L', '670x255x65')).not.toBe(
      khoaTen('Hộp chân 3L', '680x125x65'),
    )
  })
})

describe('khoaCo — cùng loại + cùng cỡ', () => {
  it('chữ đầu + cỡ đầu tiên; bulon / bulông / bu lông là một', () => {
    expect(khoaCo('Bulon 6x50 tai cale 10')).toBe('bulong|6x50')
    expect(khoaCo('Bu lông 6 x 50 đầu col')).toBe('bulong|6x50')
    expect(khoaCo('Vít 6x30 ren gỗ xi trắng')).toBe('vit|6x30')
    expect(khoaCo('Viít 6*30x13 XT')).toBe('vit|6x30x13')
  })
  it('tên không có cỡ, hay bắt đầu bằng số → không xếp nhóm', () => {
    expect(khoaCo('Keo chai 502')).toBeNull()
    expect(khoaCo('6x30 vít')).toBeNull()
  })
})

describe('gomNhom', () => {
  const ds = [
    ma('SAT1100', 'Ắc phi 10x34 ren trong 6 inox 304', 'Φ10×34'),
    ma('SAT0770', 'Ắc phi 10*34 ren trong 6 inox 304', 'Φ10×34', {
      created_at: '2026-08-01T00:00:00Z',
    }),
    ma('BB-0079', 'Hộp Chân 3L', '670x255x65'),
    ma('BB-0105', 'Hộp chân 3L', '680x125x65'),
    ma('VIT0073', 'Vít 6x30 xi trắng'),
  ]
  it('tầng tên: chỉ nhóm ≥ 2 mã, mã trong nhóm theo ngày tạo', () => {
    const g = gomNhom('ten', ds)
    expect(g).toHaveLength(1)
    expect(g[0].rows.map((m) => m.code)).toEqual(['SAT0770', 'SAT1100'])
    expect(g[0].ten).toBe('Ắc phi 10*34 ren trong 6 inox 304')
  })
  it('tầng cỡ: gom theo loại + cỡ', () => {
    const g = gomNhom('co', [
      ma('A', 'Vít 6x30 xi trắng'),
      ma('B', 'Vít 6x30 ren gỗ'),
      ma('C', 'Vít 6x25'),
    ])
    expect(g.map((x) => x.rows.map((m) => m.code))).toEqual([['A', 'B']])
  })
  it('locNhom tìm trên mọi mã của nhóm, không dấu', () => {
    const g = gomNhom('ten', ds)
    expect(locNhom(g, 'sat1100')).toHaveLength(1)
    expect(locNhom(g, 'ac phi')).toHaveLength(1)
    expect(locNhom(g, 'hop chan')).toHaveLength(0)
    expect(locNhom(g, '  ')).toHaveLength(1)
  })
})

describe('nenGiu / neuBo / canhBaoNhom', () => {
  const so: Record<string, SoMa> = {
    A: { ton: 0, po: 0, dung: 0 },
    B: { ton: 24, po: 0, dung: 3 },
    C: { ton: 0, po: 2, dung: 2 },
  }
  const f = (m: MaTrungVao) => so[m.code]
  it('nên giữ: tồn → đơn mua → tạo sớm → mã', () => {
    expect(nenGiu([ma('A', 'x'), ma('B', 'x'), ma('C', 'x')], f)).toBe('B')
    expect(nenGiu([ma('A', 'x'), ma('C', 'x')], f)).toBe('C')
    expect(
      nenGiu(
        [
          ma('A', 'x', null, { created_at: '2026-09-01' }),
          ma('A2', 'x', null, { created_at: '2026-08-01' }),
        ],
        () => ({ ton: 0, po: 0, dung: 0 }),
      ),
    ).toBe('A2')
  })
  it('nếu bỏ: chưa dùng = xoá; đã dùng = ngừng; còn tồn = kẹt; đếm hỏng = chưa rõ', () => {
    expect(neuBo({ ton: 0, po: 0, dung: 0 })).toBe('xoa')
    expect(neuBo({ ton: 0, po: 2, dung: 2 })).toBe('ngung')
    expect(neuBo({ ton: 24, po: 0, dung: 3 })).toBe('ket')
    expect(neuBo({ ton: null, po: 0, dung: null })).toBe('chua_ro')
  })
  it('cảnh báo ĐVT khác, nhóm khác, ≥ 2 mã còn tồn', () => {
    const rows = [
      ma('B', 'x', null, { unit: 'Cái' }),
      ma('D', 'x', null, { unit: 'Mũi', group_name: 'Dụng cụ' }),
    ]
    const w = canhBaoNhom(rows, () => ({ ton: 5, po: 0, dung: 1 }))
    expect(w[0]).toBe('ĐVT khác nhau: Cái / Mũi')
    expect(w[1]).toBe('khác nhóm vật tư')
    expect(w[2]).toContain('2 mã cùng còn tồn')
    expect(
      canhBaoNhom([ma('A', 'x'), ma('A2', 'x', null, { unit: 'con' })], () => so.A),
    ).toEqual([])
  })
})
