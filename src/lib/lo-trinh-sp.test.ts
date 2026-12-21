import { describe, expect, it } from 'vitest'
import { resolveStageConfigs } from './stage-config'
import {
  bamO,
  dichCua,
  gomTheoMa,
  oDoi,
  trangThaiO,
  tuyenCua,
  type DongLt,
} from './lo-trinh-sp'

// Danh mục thật (đo DB 21/12/2026) + Dán giấy đếm cụm, đặt ngay sau Sơn (Q5).
const cfg = resolveStageConfigs([
  { code: 'phoi', label: 'Phôi', meta: { count_level: 'part' } },
  { code: 'han', label: 'Hàn', meta: { count_level: 'cluster' } },
  { code: 'nguoi', label: 'Nguội', meta: { count_level: 'cluster' } },
  { code: 'mai', label: 'Mài', meta: { count_level: 'cluster' } },
  { code: 'son', label: 'Sơn', meta: { count_level: 'cluster' } },
  { code: 'dan_giay', label: 'Dán giấy', meta: { count_level: 'cluster' } },
  { code: 'moc', label: 'Gỗ', meta: { count_level: 'part' } },
  { code: 'dan', label: 'Đan (mây/nhựa)', meta: { count_level: 'cluster' } },
  { code: 'may', label: 'May (nệm/bọc)', meta: { count_level: 'part' } },
  { code: 'lap_rap', label: 'Lắp ráp', meta: { count_level: 'unit' } },
  { code: 'bao_bi', label: 'Bao bì & tem nhãn', meta: { count_level: 'unit' } },
  { code: 'dong_goi', label: 'Đóng gói', meta: { count_level: 'unit' } },
  { code: 'hoan_thien', label: 'Hoàn thiện', meta: { count_level: 'unit' } },
])
const st = (code: string) => cfg.find((c) => c.code === code)!

let n = 0
const dong = (x: Partial<DongLt>): DongLt => ({
  key: `k${n++}`,
  id: `id${n}`,
  production_order_line_id: 'L1',
  kind: 'part',
  cluster: '',
  group_code: 'FRAME',
  stages: null,
  first_stage: null,
  final_stage: null,
  ...x,
})
// Cụm nạp từ BOM chưa khai: bắt đầu ở Hàn; chi tiết trong cụm dừng ở Phôi.
const cum = (ten: string, x: Partial<DongLt> = {}) =>
  dong({ kind: 'assembly', cluster: ten, first_stage: 'han', ...x })
const ctCum = (ten: string, x: Partial<DongLt> = {}) =>
  dong({ cluster: ten, final_stage: 'phoi', ...x })

/** Ghế khung: 2 cụm khung + chi tiết trong cụm + nệm rời + vít. */
const ghe = () => [
  cum('CỤM TỰA'),
  ctCum('CỤM TỰA'),
  cum('CỤM MÊ'),
  ctCum('CỤM MÊ'),
  dong({ group_code: 'CUSHION' }),
  dong({ group_code: 'NGU_KIM' }),
]

describe('trangThaiO — đọc một ô mã × công đoạn', () => {
  it('ghế khung theo nhóm vật tư: Phôi · Hàn · Nguội · Sơn có; May không; Gỗ không áp', () => {
    const rs = ghe()
    const tt = (c: string) => trangThaiO(st(c), rs, cfg)
    expect(tt('phoi')).toBe('co')
    expect(tt('han')).toBe('co')
    expect(tt('son')).toBe('co')
    expect(tt('mai')).toBe('khong')
    expect(tt('dan_giay')).toBe('khong')
    expect(tt('may')).toBe('khong')
    expect(tt('moc')).toBe('khong_ap')
    expect(tt('lap_rap')).toBe('khoa')
  })

  it('một trong hai cụm dán giấy → một phần', () => {
    const rs = ghe()
    rs[0] = { ...rs[0], stages: ['han', 'nguoi', 'son', 'dan_giay'] }
    expect(trangThaiO(st('dan_giay'), rs, cfg)).toBe('mot_phan')
  })

  it('mã chưa có bảng chi tiết: mọi ô không áp, trừ chặng thành phẩm', () => {
    expect(trangThaiO(st('son'), [], cfg)).toBe('khong_ap')
    expect(trangThaiO(st('hoan_thien'), [], cfg)).toBe('khoa')
  })
})

describe('dichCua — dòng nhận công đoạn khi cả mã được tick', () => {
  it('đếm cụm → dòng cụm, không vào chi tiết trong cụm hay nệm', () => {
    const rs = ghe()
    expect(dichCua(st('dan_giay'), rs, cfg).map((r) => r.cluster)).toEqual([
      'CỤM TỰA',
      'CỤM MÊ',
    ])
  })

  it('BOM phẳng: đếm cụm → chi tiết khung rời (cụm mặc nhiên lo), gỗ không nhận', () => {
    const rs = [dong({}), dong({}), dong({ group_code: 'WOOD' })]
    expect(dichCua(st('dan_giay'), rs, cfg)).toEqual([rs[0], rs[1]])
  })

  it('đếm chi tiết → nhóm "áp cho": May vào nệm, Gỗ vào gỗ / tấm', () => {
    const rs = [...ghe(), dong({ group_code: 'PANEL' })]
    expect(dichCua(st('may'), rs, cfg).map((r) => r.group_code)).toEqual(['CUSHION'])
    expect(dichCua(st('moc'), rs, cfg).map((r) => r.group_code)).toEqual(['PANEL'])
  })

  it('công đoạn đếm chi tiết chưa khai "áp cho" → chi tiết đang có công đoạn chi tiết', () => {
    const moi = resolveStageConfigs([
      ...cfg,
      { code: 'cat_laser', label: 'Cắt laser', meta: { count_level: 'part' } },
    ])
    const rs = ghe()
    const d = dichCua(moi.at(-1)!, rs, moi)
    expect(d.map((r) => r.cluster)).toEqual(['CỤM TỰA', 'CỤM MÊ'])
    expect(d.every((r) => r.kind === 'part')).toBe(true)
  })

  it('"Áp cho" khai ở Cấu hình công đoạn thắng mặc định (Q4)', () => {
    // May khai thêm Vải + Mây/đan; công đoạn mới khai Tấm.
    const khai = resolveStageConfigs([
      ...cfg.map((s) =>
        s.code === 'may'
          ? { ...s, meta: { ...s.meta, ap_cho: ['cushion', 'RATTAN'] } }
          : s,
      ),
      {
        code: 'dan_veneer',
        label: 'Dán veneer',
        meta: { count_level: 'part', ap_cho: ['PANEL'] },
      },
    ])
    const rs = [...ghe(), dong({ group_code: 'RATTAN' }), dong({ group_code: 'PANEL' })]
    const may = khai.find((s) => s.code === 'may')!
    expect(dichCua(may, rs, khai).map((r) => r.group_code)).toEqual(['CUSHION', 'RATTAN'])
    expect(dichCua(khai.at(-1)!, rs, khai).map((r) => r.group_code)).toEqual(['PANEL'])
  })
})

describe('bamO — bấm ô áp cho cả mã (Q2)', () => {
  it('tick Dán giấy: mọi cụm nhận, khai riêng theo đúng thứ tự danh mục', () => {
    const rs = ghe()
    const { doi, giu } = bamO(st('dan_giay'), rs, cfg)
    expect(giu).toEqual([])
    expect([...doi.keys()]).toEqual([rs[0].key, rs[2].key])
    expect(doi.get(rs[0].key)).toEqual({
      stages: ['han', 'nguoi', 'son', 'dan_giay'],
      first_stage: 'han',
      final_stage: 'dan_giay',
    })
  })

  it('tick rồi bỏ: dòng trả về NGUYÊN ba trường lúc mở (vẫn theo nhóm vật tư)', () => {
    const goc = ghe()
    const gocTheoKey = new Map(goc.map((r) => [r.key, r]))
    const ap = (rs: DongLt[], m: Map<string, Partial<DongLt>>) =>
      rs.map((r) => (m.has(r.key) ? { ...r, ...m.get(r.key) } : r))
    const sau1 = ap(goc, bamO(st('dan_giay'), goc, cfg).doi)
    expect(trangThaiO(st('dan_giay'), sau1, cfg)).toBe('co')
    const r2 = bamO(st('dan_giay'), sau1, cfg, { goc: (r) => gocTheoKey.get(r.key) })
    const sau2 = ap(sau1, r2.doi)
    expect(sau2[0]).toEqual(goc[0])
    expect(sau2[0].stages).toBeNull()
    expect(
      oDoi(
        [
          {
            ma: 'X',
            ten: '',
            sl: 1,
            unit: 'cái',
            lineIds: ['L1'],
            chuaBang: false,
            coDinhMuc: true,
          },
        ],
        cfg,
        goc,
        sau2,
      ).o.size,
    ).toBe(0)
  })

  it('ô một phần: chỉ thêm vào cụm còn thiếu', () => {
    const rs = ghe()
    rs[0] = {
      ...rs[0],
      stages: ['han', 'nguoi', 'son', 'dan_giay'],
      final_stage: 'dan_giay',
    }
    const { doi } = bamO(st('dan_giay'), rs, cfg)
    expect([...doi.keys()]).toEqual([rs[2].key])
  })

  it('bỏ Sơn: cụm đã có số ở Sơn giữ lại, cụm kia bỏ', () => {
    const rs = ghe()
    const { doi, giu } = bamO(st('son'), rs, cfg, {
      coSo: (r, s) => r.key === rs[0].key && s === 'son',
    })
    expect(giu).toEqual([{ key: rs[0].key, ly_do: 'co_so' }])
    expect(doi.get(rs[2].key)?.stages).toEqual(['han', 'nguoi'])
  })

  it('May: tick vào nệm; bỏ thì về theo nhóm (nệm vốn không qua công đoạn nào)', () => {
    const rs = ghe()
    const on = bamO(st('may'), rs, cfg).doi.get(rs[4].key)!
    expect(on.stages).toEqual(['may'])
    const sau = rs.map((r, i) => (i === 4 ? { ...r, ...on } : r))
    const off = bamO(st('may'), sau, cfg).doi.get(rs[4].key)!
    expect(off.stages).toBeNull()
    expect(tuyenCua({ ...sau[4], ...off })).toEqual([])
  })

  it('bỏ Phôi: chi tiết trong cụm chỉ còn Phôi thì không bỏ được (khung luôn qua một công đoạn)', () => {
    const rs = ghe()
    const { doi, giu } = bamO(st('phoi'), rs, cfg)
    expect(doi.size).toBe(0)
    expect(giu.map((g) => g.ly_do)).toEqual(['cuoi_cung', 'cuoi_cung'])
  })

  it('chặng thành phẩm và ô không áp: bấm không đổi gì', () => {
    expect(bamO(st('lap_rap'), ghe(), cfg).doi.size).toBe(0)
    expect(bamO(st('moc'), ghe(), cfg).doi.size).toBe(0)
  })
})

describe('gomTheoMa + oDoi — một hàng một mã (Q1)', () => {
  const lines = [
    {
      id: 'A1',
      product_code: 'BN0232',
      product_name: 'Ghế',
      qty: 20,
      unit: 'cái',
      has_profile: true,
    },
    {
      id: 'A2',
      product_code: 'BN0232',
      product_name: 'Ghế',
      qty: 26,
      unit: 'cái',
      has_profile: true,
    },
    {
      id: 'B1',
      product_code: 'TB0299',
      product_name: 'Bàn',
      qty: 108,
      unit: 'cái',
      has_profile: false,
    },
  ]

  it('gộp mọi đợt của mã, cộng SL, đánh dấu mã chưa có bảng', () => {
    const h = gomTheoMa(lines, [{ production_order_line_id: 'A2' }])
    expect(h.map((x) => [x.ma, x.sl, x.lineIds.length, x.chuaBang, x.coDinhMuc])).toEqual(
      [
        ['BN0232', 46, 2, false, true],
        ['TB0299', 108, 1, true, false],
      ],
    )
  })

  it('tick một mã nhiều đợt: cụm của MỌI đợt nhận; đếm một ô ở một mã', () => {
    const rs = [
      cum('CỤM KHUNG', { production_order_line_id: 'A1' }),
      cum('CỤM KHUNG', { production_order_line_id: 'A2' }),
    ]
    const h = gomTheoMa(lines, rs)
    const { doi } = bamO(st('dan_giay'), rs, cfg)
    expect(doi.size).toBe(2)
    const sau = rs.map((r) => ({ ...r, ...doi.get(r.key) }))
    const d = oDoi(h, cfg, rs, sau)
    expect([...d.o]).toEqual(['BN0232|dan_giay'])
    expect(d.ma).toBe(1)
  })
})
