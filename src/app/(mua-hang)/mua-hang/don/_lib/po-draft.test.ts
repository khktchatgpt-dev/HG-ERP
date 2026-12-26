import { describe, expect, it } from 'vitest'
import { PO_TEMPLATES, poTemplateMeta } from '@/lib/po-template'
import {
  buildPoPayload,
  conThieu,
  draftProblem,
  poTotals,
  templateDefaults,
  type PoHeader,
} from './po-draft'
import { lineFromPo, type Line } from './po-line'

const line = (over: Partial<Line> = {}): Line => ({
  price_per: '',
  lsx_split: {},
  material_id: 'm1',
  code: 'NK-0001',
  name: 'Vít 4x15, 7 màu',
  unit: 'con',
  on_hand: 0,
  spec: '',
  note: '',
  qty: 100,
  price: 1000,
  material_grade: '',
  dm_per_sp: '',
  qty_demand: '',
  qty_on_hand: '',
  die_code: '',
  weight_per_m: '',
  bar_length_m: '',
  dimension_text: '',
  finish: '',
  weight_per_unit: '',
  m3_per_unit: '',
  warranty_text: '',
  print_spec: '',
  open_style: '',
  pcs_per_ctn: '',
  inner_l_mm: '',
  inner_w_mm: '',
  inner_h_mm: '',
  area_m2: '',
  price_per_m2: '',
  print_fee: '',
  carton_basis: 'ctn',
  pack_size: null,
  pack_unit: '',
  unit2_per_unit: '',
  unit2_label: '',
  catalog_kg_m: null,
  catalog_kg_unit: null,
  ...over,
})

const header = (over: Partial<PoHeader> = {}): PoHeader => ({
  template: 'accessory',
  poType: 'lsx',
  lsxId: 'lsx-1',
  extraLsxIds: [],
  projectId: '',
  supplierId: 'ncc-1',
  expectedAt: '',
  contractNo: '',
  currency: 'VND',
  note: '',
  discount: '',
  discountUnit: 'vnd',
  discountAfterVat: false,
  discountNote: '',
  vat: 8,
  inclVat: false,
  terms: poTemplateMeta('accessory').terms,
  signerRole: 'NGƯỜI LẬP',
  ...over,
})

describe('templateDefaults — đổi mẫu kéo theo VAT / điều khoản / chữ ký', () => {
  it('phụ kiện: VAT 8% chưa gồm, ký "NGƯỜI LẬP"', () => {
    const d = templateDefaults('accessory')
    expect(d.vat).toBe(8)
    expect(d.inclVat).toBe(false)
    expect(d.signerRole).toBe('NGƯỜI LẬP')
  })

  it('nhôm: VAT 10% chưa gồm — chữ ký giữa cũng là NGƯỜI LẬP (form mới)', () => {
    const d = templateDefaults('aluminium')
    expect(d.vat).toBe(10)
    expect(d.inclVat).toBe(false)
    expect(d.signerRole).toBe('NGƯỜI LẬP')
  })

  it('inox/sắt: giá ĐÃ gồm VAT — khác hẳn hai mẫu trên', () => {
    expect(templateDefaults('metal_kg').inclVat).toBe(true)
  })
})

describe('poTotals — thứ tự cộng tiền của phiếu thật', () => {
  it('hàng → trừ chiết khấu → VAT trên phần còn lại', () => {
    const t = poTotals(header({ discount: 100_000, vat: 10, inclVat: false }), [
      line({ qty: 1000, price: 1000 }), // 1.000.000
    ])
    expect(t.subtotal).toBe(1_000_000)
    expect(t.vatAmount).toBe(90_000) // 10% của 900.000, không phải của 1.000.000
    expect(t.grandTotal).toBe(990_000)
  })

  it('giá ĐÃ gồm VAT thì tách ngược, không cộng thêm', () => {
    const t = poTotals(header({ vat: 10, inclVat: true }), [
      line({ qty: 1, price: 1_100_000 }),
    ])
    expect(t.vatAmount).toBe(100_000)
    expect(t.grandTotal).toBe(1_100_000) // giữ nguyên tiền hàng
  })

  it('làm tròn về đồng ngay ở tiền hàng — phiếu in không có số lẻ', () => {
    // Nhôm: 0,248 kg/m × 5,65 m × 273 cây × 102.000 = 39.017.815,2
    const t = poTotals(header({ template: 'aluminium', vat: '', inclVat: false }), [
      line({ qty: 273, price: 102_000, weight_per_m: 0.248, bar_length_m: 5.65 }),
    ])
    expect(Number.isInteger(t.subtotal)).toBe(true)
    expect(t.subtotal).toBe(39_017_815)
  })

  it('chiết khấu lớn hơn tiền hàng không làm âm', () => {
    const t = poTotals(header({ discount: 5_000_000, vat: 10 }), [
      line({ qty: 1, price: 1000 }),
    ])
    expect(t.grandTotal).toBe(0)
  })
})

describe('draftProblem — chặn gửi khi đơn chưa đủ', () => {
  it('đơn theo LSX mà chưa chọn LSX', () => {
    expect(draftProblem(header({ lsxId: '' }), [line()])).toBe('chưa chọn LSX')
  })

  it('đơn ngoài LSX thì không đòi LSX', () => {
    expect(draftProblem(header({ poType: 'standalone', lsxId: '' }), [line()])).toBeNull()
  })

  it('thiếu NCC / thiếu dòng', () => {
    expect(draftProblem(header({ supplierId: '' }), [line()])).toMatch(/nhà cung cấp/)
    expect(draftProblem(header(), [])).toMatch(/chưa có dòng/)
  })

  /*
   * Lý do phải CHỈ ĐÍCH DANH: đơn 20 dòng mà chỉ báo "2 dòng còn thiếu số" thì
   * người dùng phải tự dò từng dòng, trong khi `lineProblem` đã biết chính xác.
   */
  it('dòng thiếu số → nói rõ DÒNG NÀO và THIẾU GÌ', () => {
    expect(draftProblem(header(), [line(), line({ material_id: 'm2', qty: '' })])).toBe(
      'dòng 2 thiếu SL đặt',
    )
    expect(
      draftProblem(header(), [line({ price: '' }), line({ material_id: 'm2', qty: '' })]),
    ).toBe('dòng 1 thiếu đơn giá (và 1 dòng nữa)')
  })
})

describe('lưu nháp chỉ cần việc và NCC (27/12/2026)', () => {
  it('chưa có dòng, chưa có giá → lưu nháp được; thiếu SL thì vẫn chặn', () => {
    expect(draftProblem(header(), [], true)).toBeNull()
    expect(draftProblem(header(), [line({ price: '' })], true)).toBeNull()
    expect(draftProblem(header(), [line({ price: '' }), line({ qty: '' })], true)).toBe(
      'dòng 2 thiếu SL đặt',
    )
    expect(draftProblem(header({ supplierId: '' }), [], true)).toMatch(/nhà cung cấp/)
  })

  it('conThieu: xếp theo thứ tự điền, tách cái chặn lưu với cái chỉ chặn gửi duyệt', () => {
    const x = { mauDaChon: false, san: true, coDotGiao: false }
    const trong = conThieu(header({ lsxId: '', supplierId: '', expectedAt: '' }), [], x)
    expect(trong.map((t) => [t.o, !!t.chanLuu])).toEqual([
      ['Cho việc', true],
      ['Nhà cung cấp', true],
      ['Mẫu đơn', false],
      ['Hạn giao', false],
      ['dong', false],
    ])
    const san = conThieu(header({ expectedAt: '' }), [line({ price: '' })], { mauDaChon: true, san: true, coDotGiao: true }) // prettier-ignore
    expect(san.map((t) => t.ten)).toEqual(['tên shop', 'đơn giá 1 dòng'])
    expect(san.some((t) => t.chanLuu)).toBe(false)
  })
})

describe('buildPoPayload', () => {
  it('đơn ngoài LSX gửi production_order_id = null', () => {
    const p = buildPoPayload(header({ poType: 'standalone', lsxId: 'lsx-1' }), [line()])
    expect(p.production_order_id).toBeNull()
  })

  it('hạng mục (0230): đơn ngoài lệnh gửi project_id, đơn theo lệnh luôn null', () => {
    const ngoai = buildPoPayload(header({ poType: 'standalone', projectId: 'hm-1' }), [
      line(),
    ])
    expect(ngoai.project_id).toBe('hm-1')
    const lenh = buildPoPayload(
      header({ poType: 'lsx', lsxId: 'l', projectId: 'hm-1' }),
      [line()],
    )
    expect(lenh.project_id).toBeNull()
  })

  it('cơ sở tính tiền chỉ gửi ở mẫu bao bì', () => {
    expect(
      buildPoPayload(header(), [line({ carton_basis: 'm2' })]).lines[0].carton_basis,
    ).toBeNull()
    expect(
      buildPoPayload(header({ template: 'carton' }), [line({ carton_basis: 'm2' })])
        .lines[0].carton_basis,
    ).toBe('m2')
  })

  it('ô trống gửi null, không gửi 0 — "chưa nhập" khác "nhập 0"', () => {
    const l = buildPoPayload(header(), [line({ price: '' })]).lines[0]
    expect(l.unit_price).toBeNull()
  })

  /*
   * Hai lựa chọn NGƯỜI DÙNG chốt trên dòng phải tới được server. Tới 26/09/2026
   * payload bỏ sót cả hai: chọn "giá theo cây" cho đơn thép tính theo kg thì
   * lưu xong server dẫn xuất lại theo mẫu (kg) — tiền dòng đổi vài lần mà không
   * ai bấm gì; chia SL cho hai lệnh thì phần chia biến mất. Điều chỉnh đơn đã
   * gửi (0210) còn tệ hơn: đẻ ra "phát sinh" ma.
   */
  it('gửi kèm "giá theo đơn vị nào" và phần chia SL theo lệnh', () => {
    const l = buildPoPayload(header(), [
      line({ price_per: 'unit', qty: 100, lsx_split: { a: 60, b: 40 } }),
    ]).lines[0]
    expect(l.price_per).toBe('unit')
    expect(l.lsx_split).toEqual([
      { production_order_id: 'a', qty: 60 },
      { production_order_id: 'b', qty: 40 },
    ])
    expect(buildPoPayload(header(), [line()]).lines[0]).toMatchObject({
      price_per: null,
      lsx_split: null,
    })
  })

  it('chiết khấu 0 gửi null cho sạch chứng từ', () => {
    expect(buildPoPayload(header({ discount: '' }), [line()]).discount_amount).toBeNull()
    expect(buildPoPayload(header({ discount: 50_000 }), [line()]).discount_amount).toBe(
      50_000,
    )
  })

  it('KHÔNG gửi qty2 / price_basis — server tự dẫn xuất', () => {
    /*
     * Client chỉ gửi thông số gốc (kg/m, dài cây, kg/đv, m²); `pos.service` dẫn
     * xuất lại tổng kg và cơ sở tính tiền. Gửi kèm là mở đường cho một request
     * thủ công ghi tổng kg không khớp thông số của chính nó rồi đi thẳng qua bàn
     * duyệt của Giám đốc.
     */
    const l = buildPoPayload(header({ template: 'aluminium' }), [
      line({ qty: 273, weight_per_m: 0.248, bar_length_m: 5.65 }),
    ]).lines[0]
    expect(l).not.toHaveProperty('qty2')
    expect(l).not.toHaveProperty('price_basis')
    expect(l.weight_per_m).toBe(0.248)
    expect(l.qty_ordered).toBe(273)
  })
})

describe('chiết khấu % · trừ sau VAT (0292, PO-2026-0242)', () => {
  // 458 kg keo Epoxy × 100.000 đã gồm VAT 8% — NCC trừ 3% tiền vỏ lon trên tổng.
  const keo = () => [line({ qty: 458, price: 100_000 })]
  const h = () =>
    header({
      template: 'chemical',
      vat: 8,
      inclVat: true,
      discount: 3,
      discountUnit: 'pct',
      discountAfterVat: true,
      discountNote: ' tiền vỏ lon hỗ trợ ',
    })

  it('tổng khớp phiếu NCC: 45.800.000 − 1.374.000 = 44.426.000', () => {
    const t = poTotals(h(), keo())
    expect(t.discountAmount).toBe(1_374_000)
    expect(t.grandTotal).toBe(44_426_000)
  })

  it('gửi lên máy chủ đủ %, kiểu trừ, lý do và số tiền đã tính', () => {
    const p = buildPoPayload(h(), keo())
    expect(p.discount_percent).toBe(3)
    expect(p.discount_after_vat).toBe(true)
    expect(p.discount_note).toBe('tiền vỏ lon hỗ trợ')
    expect(p.discount_amount).toBe(1_374_000)
  })

  it('gõ số tiền: không gửi %, cách cũ giữ nguyên', () => {
    const p = buildPoPayload(header({ discount: 50_000, vat: 10 }), [line({ qty: 10, price: 100_000 })]) // prettier-ignore
    expect(p.discount_percent).toBeNull()
    expect(p.discount_after_vat).toBe(false)
    expect(p.discount_amount).toBe(50_000)
  })
})

describe('cột phòng tự tạo (0334) — không đụng cách tính của mẫu nào', () => {
  it.each(PO_TEMPLATES)('%s: thân gửi lên và tổng tiền y nguyên, chỉ thêm extra', (t) => {
    const l = line({ qty: 12, price: 5000, weight_per_m: 0.5, bar_length_m: 6, weight_per_unit: 2.5, m3_per_unit: 0.02, inner_l_mm: 600, inner_w_mm: 400, inner_h_mm: 300, area_m2: 1.2 }) // prettier-ignore
    const cot = [{ key: 'u_aaaa', label: 'Số PO', kind: 'text' as const }]
    const hMoi = header({ template: t, mau: { id: null, name: '', cols: cot } })
    const co = { ...l, extra: { u_aaaa: '999' } }
    const cu = buildPoPayload(header({ template: t }), [l])
    const moi = buildPoPayload(hMoi, [co])
    expect(cu.lines[0].extra).toBeNull()
    expect(moi.lines[0].extra).toEqual({ u_aaaa: '999' })
    expect({ ...moi, lines: [{ ...moi.lines[0], extra: null }] }).toEqual(cu)
    expect(poTotals(hMoi, [co])).toEqual(poTotals(header({ template: t }), [l]))
    expect(lineFromPo({ ...moi.lines[0], extra: moi.lines[0].extra } as never).extra).toEqual({ u_aaaa: '999' }) // prettier-ignore
  })
})
