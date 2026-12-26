import { describe, expect, it } from 'vitest'
import { luuDongSchema } from '@/modules/dept/supply/bang-ke-mua.schema'
import {
  bodyGanMa,
  bodyGoLai,
  cauDaGan,
  dichGanMa,
  GAN_MA_AP_TOI_DA,
  lechDvtGanMa,
  LY_DO_DA_CO_MA,
  LY_DO_HO_SO,
  phamViGanMa,
  vatTuCuaDong,
  type LuotGan,
} from './gan-ma-luoi'
import {
  NGUON_HO_SO,
  type VtlDong,
  type VtlMaDong,
  type VtlVatTu,
} from './vat-tu-theo-lenh'

const dong = (
  id: string,
  sp: string,
  vt: string,
  them: Partial<VtlDong> = {},
): VtlDong => ({
  id,
  sp_id: sp,
  sort_order: 0,
  nhom: 'NGŨ KIM',
  ten: 'Tán rút M6x15',
  quyCach: null,
  dvt: 'cái',
  dm: 4,
  canSp: 400,
  vt,
  daRa: false,
  raLuc: null,
  raBoi: null,
  nguon: null,
  nguonLoai: 'file_bom',
  taoLuc: '2026-12-22T01:00:00.000Z',
  phienBan: `pb-${id}`,
  ma: [],
  coHoi: false,
  khongSo: null,
  ghiChu: null,
  quyDoi: null,
  dvtMua: null,
  ...them,
})

const goiY = (id: string, code: string): VtlMaDong => ({
  id,
  code,
  ten: `Tên ${code}`,
  dvt: 'cái',
  spec: null,
  goiY: true,
  ton: 0,
  dat: 0,
})

const vt = (key: string, ma: VtlVatTu['ma'] = []) => ({ key, ma })

describe('dichGanMa — vật tư nào gắn được, ghi vào dòng nào', () => {
  const ds = [
    dong('d1', 'sp1', 'd1'),
    dong('d2', 'sp2', 'd1'),
    dong('d3', 'sp3', 'd1'),
    dong('x1', 'sp1', 'x1'),
  ]

  it('gắn cho MỌI dòng bảng kê của vật tư; dòng chính là dòng của sản phẩm đang xem', () => {
    const k = dichGanMa(vt('d1'), ds, 'sp2')
    expect(k.duoc).toBe(true)
    if (!k.duoc) return
    expect(k.chinh.id).toBe('d2')
    expect(k.khac.map((d) => d.id)).toEqual(['d1', 'd3'])
    expect(k.soSp).toBe(3)
    expect(phamViGanMa(k)).toBe('3 dòng của 3 sản phẩm')
  })

  it('tờ Cả lệnh (không có sản phẩm đang xem): dòng chính là dòng đầu', () => {
    const k = dichGanMa(vt('d1'), ds, null)
    expect(k.duoc && k.chinh.id).toBe('d1')
  })

  it('sản phẩm đang xem không dùng vật tư này: vẫn lấy dòng đầu', () => {
    const k = dichGanMa(vt('x1'), ds, 'sp9')
    expect(k.duoc && k.chinh.id).toBe('x1')
    expect(k.duoc && phamViGanMa(k)).toBe('1 dòng')
  })

  it('hai dòng cùng một sản phẩm thì không nói "của n sản phẩm"', () => {
    const k = dichGanMa(vt('a'), [dong('a', 'sp1', 'a'), dong('b', 'sp1', 'a')], 'sp1')
    expect(k.duoc && phamViGanMa(k)).toBe('2 dòng')
  })

  it('vật tư đã có mã: không gắn ở lưới', () => {
    const k = dichGanMa(vt('d1', [{ id: 'm1', code: 'NK-0001', spec: null }]), ds, null)
    expect(k).toEqual({ duoc: false, lyDo: LY_DO_DA_CO_MA })
  })

  it('số cần lấy từ định mức hồ sơ: không có dòng bảng kê để ghi', () => {
    const hs = [dong('h1', 'sp1', 'h1', { nguonLoai: NGUON_HO_SO })]
    expect(dichGanMa(vt('h1'), hs, 'sp1')).toEqual({ duoc: false, lyDo: LY_DO_HO_SO })
  })

  it('vật tư vừa có dòng bảng kê vừa có dòng hồ sơ: chỉ ghi dòng bảng kê', () => {
    const tron = [
      dong('h1', 'sp1', 'k', { nguonLoai: NGUON_HO_SO }),
      dong('b1', 'sp2', 'k'),
    ]
    const k = dichGanMa(vt('k'), tron, 'sp1')
    expect(k.duoc && k.chinh.id).toBe('b1')
    expect(k.duoc && k.khac).toEqual([])
  })

  it('quá trần một lượt gắn của máy chủ thì chặn, nói rõ số dòng', () => {
    const nhieu = Array.from({ length: GAN_MA_AP_TOI_DA + 2 }, (_, i) =>
      dong(`n${i}`, `sp${i}`, 'n0'),
    )
    const k = dichGanMa(vt('n0'), nhieu, null)
    expect(k.duoc).toBe(false)
    expect(!k.duoc && k.lyDo).toContain(`${GAN_MA_AP_TOI_DA + 2} dòng`)
  })

  it('mã máy gợi ý của các dòng: gom lại, mỗi mã một lần', () => {
    const co = [
      dong('d1', 'sp1', 'd1', { ma: [goiY('m4', 'NK-0004')] }),
      dong('d2', 'sp2', 'd1', { ma: [goiY('m4', 'NK-0004'), goiY('m5', 'NK-0005')] }),
    ]
    const k = dichGanMa(vt('d1'), co, null)
    expect(k.duoc && k.goiY.map((m) => m.code)).toEqual(['NK-0004', 'NK-0005'])
  })
})

describe('bodyGanMa / bodyGoLai — thân lời gọi đường lưu của Bảng kê mua', () => {
  const ds = [dong('d1', 'sp1', 'd1'), dong('d2', 'sp2', 'd1')]
  const k = dichGanMa(vt('d1'), ds, 'sp2')

  it('gắn: mốc của dòng chính, áp cho dòng còn lại, không đụng dấu đã rà', () => {
    if (!k.duoc) throw new Error('phải gắn được')
    expect(bodyGanMa(k, 'm1')).toEqual({
      phien_ban: 'pb-d2',
      them: ['m1'],
      bo: [],
      ap_cho: ['d1'],
      da_ra: null,
    })
  })

  it('gỡ lại: đúng các dòng đã gắn, mốc MỚI của dòng chính', () => {
    const luot: LuotGan = {
      dongId: 'd2',
      dongIds: ['d2', 'd1'],
      ma: { id: 'm1', code: 'NK-0001' },
      ten: 'Tán rút M6x15',
    }
    expect(bodyGoLai(luot, 'pb-moi')).toEqual({
      phien_ban: 'pb-moi',
      them: [],
      bo: ['m1'],
      ap_cho: ['d1'],
      da_ra: null,
    })
  })

  // Dải gắn mã KHÔNG có đường ghi riêng: thân lời gọi phải qua đúng schema của route
  // PATCH bang-ke-mua/[id]. Schema đổi (thêm trường bắt buộc, siết trần) thì test này đỏ.
  it('cả hai thân lời gọi qua được schema của đường lưu Bảng kê mua', () => {
    const [a, b, m] = [
      '11111111-1111-4111-8111-111111111111',
      '22222222-2222-4222-8222-222222222222',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    ]
    const moc = '2026-12-22T08:15:08.387133+00:00'
    const dsThat = [
      dong(a, 'sp1', a, { phienBan: moc }),
      dong(b, 'sp2', a, { phienBan: moc }),
    ]
    const dich = dichGanMa(vt(a), dsThat, null)
    if (!dich.duoc) throw new Error('phải gắn được')
    const gan = luuDongSchema.parse(bodyGanMa(dich, m))
    expect(gan).toMatchObject({ them: [m], bo: [], ap_cho: [b], da_ra: null })
    expect(gan.truong).toBeUndefined()

    const luot: LuotGan = {
      dongId: a,
      dongIds: [a, b],
      ma: { id: m, code: 'NK-0001' },
      ten: 'Tán rút M6x15',
    }
    const go = luuDongSchema.parse(bodyGoLai(luot, '2026-12-25T08:34:30.819813+00:00'))
    expect(go).toMatchObject({ them: [], bo: [m], ap_cho: [b], da_ra: null })
  })
})

describe('lechDvtGanMa — mã khác đơn vị với dòng', () => {
  it('cùng đơn vị (không kể hoa thường, khoảng trắng): không có gì để nói', () => {
    expect(lechDvtGanMa({ dvt: ' Cái ' }, [dong('d1', 'sp1', 'd1')])).toEqual([])
  })

  it('khác đơn vị, dòng chưa có quy đổi: máy so một đổi một', () => {
    expect(lechDvtGanMa({ dvt: 'Con' }, [dong('d1', 'sp1', 'd1')])).toEqual([
      '1 Con = 1 cái',
    ])
  })

  it('dòng đã có quy đổi thì bỏ qua; các dòng khác đơn vị nhau ra từng câu một lần', () => {
    const ds = [
      dong('d1', 'sp1', 'd1', { quyDoi: 104, dvtMua: 'Bì' }),
      dong('d2', 'sp2', 'd1'),
      dong('d3', 'sp3', 'd1'),
      dong('d4', 'sp4', 'd1', { dvt: 'sợi' }),
    ]
    expect(lechDvtGanMa({ dvt: 'Bì' }, ds)).toEqual(['1 Bì = 1 cái', '1 Bì = 1 sợi'])
  })
})

describe('sau khi gắn — vật tư nay ở đâu', () => {
  const luot: LuotGan = {
    dongId: 'd2',
    dongIds: ['d1', 'd2'],
    ma: { id: 'm4', code: 'NK-0004' },
    ten: 'Tán rút M6x15',
  }

  it('tìm vật tư theo DÒNG vừa gắn — khoá vật tư có thể đã đổi vì gom chung mã', () => {
    const vatTu = [
      { key: 'a0', tt: 'cho_ve' },
      { key: 'd1', tt: 'chua_don' },
    ] as VtlVatTu[]
    const ds = [
      { id: 'd1', vt: 'a0' },
      { id: 'd2', vt: 'a0' },
    ]
    expect(vatTuCuaDong(vatTu, ds, 'd2')?.key).toBe('a0')
    expect(vatTuCuaDong(vatTu, ds, 'khong-co')).toBeNull()
  })

  it('câu báo nói mã, tên và tình trạng mới', () => {
    expect(cauDaGan(luot, { tt: 'chua_don' })).toBe(
      'Đã gắn NK-0004 cho Tán rút M6x15 · nay: Chưa đặt',
    )
    expect(cauDaGan(luot, null)).toBe('Đã gắn NK-0004 cho Tán rút M6x15')
  })
})
