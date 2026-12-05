import { describe, it, expect } from 'vitest'
import {
  currencyDecimals,
  fmtMoney,
  poLineAmount,
  poMoney,
  poMoneyOf,
  priceUnitLabel,
  qtyTotals,
  tongM3Don,
  roundMoney,
} from './po-line'

describe('poLineAmount — giá đơn vị kép (0053)', () => {
  it("basis 'unit' (mặc định): SL đặt × đơn giá — vật tư nhóm A", () => {
    expect(poLineAmount({ qty_ordered: 30, unit_price: 380_000 })).toBe(11_400_000)
    expect(
      poLineAmount({ qty_ordered: 30, unit_price: 380_000, price_basis: 'unit' }),
    ).toBe(11_400_000)
    // dòng cũ trước migration: price_basis null → như 'unit'
    expect(
      poLineAmount({ qty_ordered: 30, unit_price: 380_000, price_basis: null }),
    ).toBe(11_400_000)
  })

  it("basis 'unit2': tổng kg × đơn giá/kg — sắt hộp 10 cây = 54 kg × 18.500", () => {
    expect(
      poLineAmount({
        qty_ordered: 10,
        unit_price: 18_500,
        price_basis: 'unit2',
        qty2: 54,
      }),
    ).toBe(999_000)
  })

  it("basis 'unit2' thiếu qty2 → 0, KHÔNG rơi về SL đặt (tránh in tổng sai)", () => {
    expect(
      poLineAmount({ qty_ordered: 10, unit_price: 18_500, price_basis: 'unit2' }),
    ).toBe(0)
    expect(
      poLineAmount({
        qty_ordered: 10,
        unit_price: 18_500,
        price_basis: 'unit2',
        qty2: null,
      }),
    ).toBe(0)
  })

  it('chưa có đơn giá → 0 (đơn nháp chưa hỏi giá)', () => {
    expect(poLineAmount({ qty_ordered: 10, unit_price: null })).toBe(0)
    expect(
      poLineAmount({ qty_ordered: 10, unit_price: null, price_basis: 'unit2', qty2: 54 }),
    ).toBe(0)
  })
})

describe('qtyTotals — dòng "Tổng số …" dưới bảng hàng (0128)', () => {
  const line = (unit: string, qty: number, qty2: number | null = null) => ({
    material_unit: unit,
    qty_ordered: qty,
    qty2,
  })

  it('mẫu tính theo kg: đúng MỘT dòng, cộng cột tổng kg', () => {
    expect(
      qtyTotals(true, [line('Cây', 120, 141.636), line('Cây', 80, 69.7856)]),
    ).toEqual([{ label: 'Tổng số KG', value: 211.4216 }])
  })

  it('mẫu thường, mọi dòng cùng ĐVT: một dòng như cũ', () => {
    expect(qtyTotals(false, [line('Thùng', 300), line('Thùng', 200)])).toEqual([
      { label: 'Tổng số THÙNG', value: 500 },
    ])
  })

  it('đơn TRỘN ĐVT: mỗi đơn vị một dòng, KHÔNG cộng chung và không mất dòng tổng', () => {
    // Hồi quy: bản cũ trả null khi trộn đơn vị nên phiếu phụ kiện (gần như luôn
    // trộn Con/Bộ/Mét) mất hẳn dòng tổng, im lặng.
    expect(
      qtyTotals(false, [
        line('Con', 540),
        line('Bộ', 12),
        line('Con', 1_000),
        line('Mét', 45),
      ]),
    ).toEqual([
      { label: 'Tổng số CON', value: 1_540 },
      { label: 'Tổng số BỘ', value: 12 },
      { label: 'Tổng số MÉT', value: 45 },
    ])
  })

  it('bỏ dòng tổng bằng 0 và không vỡ khi thiếu ĐVT', () => {
    expect(qtyTotals(true, [line('Cây', 10, 0)])).toEqual([])
    expect(qtyTotals(false, [line('', 7)])).toEqual([{ label: 'Tổng số', value: 7 }])
  })
})

/* `packCount` / `roundUpToPack` đã có bộ test riêng ở
   `app/(workspace)/planning/pos/new/po-line.test.ts` (theo ca thật của đơn Tân
   Hiệp Phát) — hai hàm chỉ DỜI sang đây ở 0128, không đổi hành vi. */

describe('priceUnitLabel', () => {
  it("unit2 + đơn vị → 'Đơn giá/kg'; còn lại 'Đơn giá'", () => {
    expect(priceUnitLabel('unit2', 'kg')).toBe('Đơn giá/kg')
    expect(priceUnitLabel('unit2', null)).toBe('Đơn giá')
    expect(priceUnitLabel('unit', 'kg')).toBe('Đơn giá')
    expect(priceUnitLabel(null, undefined)).toBe('Đơn giá')
  })
})

describe('poMoney — chiết khấu, VAT, tổng thanh toán', () => {
  it('VAT cộng thêm (giá chưa gồm VAT) — mẫu phụ kiện 8%', () => {
    const m = poMoney({ subtotalRaw: 10_000_000, vatRate: 8, priceIncludesVat: false })
    expect(m.subtotal).toBe(10_000_000)
    expect(m.vatAmount).toBe(800_000)
    expect(m.grandTotal).toBe(10_800_000)
  })

  it('giá ĐÃ gồm VAT: tách ngược ra, KHÔNG cộng thêm lần nữa', () => {
    const m = poMoney({ subtotalRaw: 10_800_000, vatRate: 8, priceIncludesVat: true })
    expect(m.vatAmount).toBe(800_000)
    // Tổng thanh toán = chính tiền hàng, vì VAT đã nằm trong đó.
    expect(m.grandTotal).toBe(10_800_000)
  })

  it('chiết khấu trừ TRƯỚC khi tính VAT', () => {
    const m = poMoney({
      subtotalRaw: 10_000_000,
      discount: 1_000_000,
      vatRate: 10,
      priceIncludesVat: false,
    })
    expect(m.discountAmount).toBe(1_000_000)
    expect(m.vatAmount).toBe(900_000)
    expect(m.grandTotal).toBe(9_900_000)
  })

  it('chiết khấu lớn hơn tiền hàng không đẩy tổng xuống âm', () => {
    const m = poMoney({ subtotalRaw: 500_000, discount: 900_000, vatRate: 8 })
    expect(m.vatAmount).toBe(0)
    expect(m.grandTotal).toBe(0)
  })

  it('làm tròn về đồng ngay ở tiền hàng — phiếu in không có số lẻ', () => {
    // 301,5342 kg × 138.000 = 41.611.719,6 → phải ra số nguyên.
    const m = poMoney({ subtotalRaw: 41_611_719.6, vatRate: 10 })
    expect(m.subtotal).toBe(41_611_720)
    expect(Number.isInteger(m.grandTotal)).toBe(true)
  })

  it('không VAT / không chiết khấu: tổng = tiền hàng', () => {
    const m = poMoney({ subtotalRaw: 7_000_000 })
    expect(m).toEqual({
      subtotal: 7_000_000,
      discountAmount: 0,
      vatAmount: 0,
      grandTotal: 7_000_000,
      discountAfterVat: false,
    })
  })

  it('USD: tròn về CENT chứ không về đồng — đơn gỗ chốt $700.21 với NCC', () => {
    // 0.02537 m³ × $1.380/m³ × 20 cái = $700.212 → 700.21, không phải 700.
    const m = poMoney({ subtotalRaw: 700.212, currency: 'USD' })
    expect(m.subtotal).toBe(700.21)
    expect(m.grandTotal).toBe(700.21)
  })

  it('USD + VAT: từng bậc đều giữ 2 số lẻ', () => {
    const m = poMoney({ subtotalRaw: 86_743.5, vatRate: 10, currency: 'USD' })
    expect(m.subtotal).toBe(86_743.5)
    expect(m.vatAmount).toBe(8_674.35)
    expect(m.grandTotal).toBe(95_417.85)
  })

  it('VND (mặc định khi không truyền currency): số cũ không đổi một đồng', () => {
    const cu = poMoney({ subtotalRaw: 41_611_719.6, vatRate: 10, currency: 'VND' })
    const khong = poMoney({ subtotalRaw: 41_611_719.6, vatRate: 10 })
    expect(cu).toEqual(khong)
  })
})

describe('currencyDecimals / roundMoney / fmtMoney', () => {
  it('VND & JPY không có đơn vị lẻ; USD/EUR/CNY 2 số lẻ', () => {
    expect(currencyDecimals('VND')).toBe(0)
    expect(currencyDecimals('JPY')).toBe(0)
    expect(currencyDecimals(null)).toBe(0)
    expect(currencyDecimals('USD')).toBe(2)
    expect(currencyDecimals('cny')).toBe(2)
  })

  it('roundMoney theo tiền tệ', () => {
    expect(roundMoney(700.212, 'USD')).toBe(700.21)
    expect(roundMoney(700.215, 'USD')).toBe(700.22)
    expect(roundMoney(700.212, 'VND')).toBe(700)
  })

  it('fmtMoney: USD đủ 2 số lẻ để cột tiền thẳng hàng, VND như cũ', () => {
    expect(fmtMoney(1234.5, 'USD')).toBe('1.234,50')
    expect(fmtMoney(1_234_567, 'VND')).toBe('1.234.567')
  })
})

describe('poMoneyOf — tiền của đơn đọc từ đầu đơn (màn duyệt GĐ)', () => {
  it('cộng VAT vào tổng thanh toán — số thật PO-2026-0054', () => {
    const m = poMoneyOf(
      { currency: 'VND', vat_rate: 10, price_includes_vat: false, discount_amount: null },
      3_541_826_000,
    )
    expect(m.vatAmount).toBe(354_182_600)
    expect(m.grandTotal).toBe(3_896_008_600)
  })

  it('USD làm tròn về cent — số thật ĐH02HGTĐ', () => {
    const m = poMoneyOf(
      { currency: 'USD', vat_rate: 8, price_includes_vat: false, discount_amount: null },
      8864,
    )
    expect(m.vatAmount).toBe(709.12)
    expect(m.grandTotal).toBe(9573.12)
  })

  it('giá đã gồm VAT: không cộng thêm lần nữa', () => {
    const m = poMoneyOf(
      { currency: 'VND', vat_rate: 10, price_includes_vat: true, discount_amount: 0 },
      11_000_000,
    )
    expect(m.grandTotal).toBe(11_000_000)
    expect(m.vatAmount).toBe(1_000_000)
  })
})

import { feeLast, qtyTotals as qtyTotalsPhi } from './po-line'
import { deriveLine as deriveLinePhi, PO_TEMPLATES as TPL_PHI } from './po-template'

/*
 * DÒNG PHÍ / DỊCH VỤ (0234) — tờ Hiệp Hưng JAWOOL 12/10/2026: "Công dán + keo bồi"
 * 557 × 3.000 trên đơn bao bì. Không khai vật tư cho từng khoản phí.
 */
describe('dòng phí / dịch vụ (0234)', () => {
  it('mọi mẫu: luôn SL × đơn giá — không dẫn xuất kg / m² / m³ dù dòng mang thông số', () => {
    for (const t of TPL_PHI) {
      const d = deriveLinePhi(t, { line_kind: 'phi', qty_ordered: 557, weight_per_m: 1.2, bar_length_m: 6, area_m2: 2.97, m3_per_unit: 0.01, carton_basis: 'm2' }) // prettier-ignore
      expect(d, t).toEqual({ qty2: null, unit2: null, price_basis: 'unit' })
      expect(poLineAmount({ qty_ordered: 557, unit_price: 3_000, ...d }), t).toBe(
        1_671_000,
      )
    }
  })

  it('không cộng vào dòng "Tổng số …" — Lần / Chuyến không phải hàng', () => {
    const t = qtyTotalsPhi(false, [
      { material_unit: 'Thùng', qty_ordered: 557 },
      { material_unit: 'Tờ', qty_ordered: 557 },
      { material_unit: 'Lần', qty_ordered: 557, line_kind: 'phi' },
    ])
    expect(t.map((x) => x.label)).toEqual(['Tổng số THÙNG', 'Tổng số TỜ'])
  })

  it('phiếu in: dòng phí xuống cuối, giữ thứ tự trong từng nhóm', () => {
    const ds = [
      { id: 'phi1', line_kind: 'phi' },
      { id: 'a', line_kind: null },
      { id: 'phi2', line_kind: 'phi' },
      { id: 'b' },
    ]
    expect(feeLast(ds).map((l) => l.id)).toEqual(['a', 'b', 'phi1', 'phi2'])
  })
})

import { dongKhongMaLaPhi } from './po-template'

/*
 * 13/10/2026 — chị Nga sửa PO-2026-0176 bị chặn "chỉ mẫu gỗ": tab / nháp từ bản cũ
 * gửi dòng phí thiếu `line_kind`. Ngoài mẫu gỗ, dòng không mã CHỈ là phí.
 */
describe('dongKhongMaLaPhi — dòng không mã thiếu cờ', () => {
  const ds = [
    { material_id: 'vt-1', line_kind: null },
    { material_id: null, line_kind: null, line_name: 'Công dán + keo bồi' },
    { material_id: null, line_kind: 'phi' },
  ]
  it('mẫu khác gỗ: dòng không mã thành dòng phí; dòng hàng giữ nguyên', () => {
    expect(dongKhongMaLaPhi('carton', ds).map((l) => l.line_kind)).toEqual([
      null,
      'phi',
      'phi',
    ])
  })
  it('mẫu gỗ: dòng tự do là mã SP — không tự gắn phí', () => {
    expect(dongKhongMaLaPhi('wood', ds).map((l) => l.line_kind)).toEqual([
      null,
      null,
      'phi',
    ])
  })
})

describe('poMoney — chiết khấu % và trừ sau VAT (0292, PO-2026-0242)', () => {
  // Keo Epoxy AE3000: 458 kg × 100.000 đ đã gồm VAT 8% = 45.800.000; NCC trừ 3% tiền
  // vỏ lon TRÊN TỔNG THANH TOÁN → phải trả 44.426.000.
  it('3% sau VAT, giá đã gồm VAT → khớp phiếu NCC từng đồng', () => {
    const m = poMoney({
      subtotalRaw: 45_800_000,
      vatRate: 8,
      priceIncludesVat: true,
      discountPercent: 3,
      discountAfterVat: true,
    })
    expect(m.discountAmount).toBe(1_374_000)
    expect(m.vatAmount).toBe(3_392_593) // VAT KHÔNG giảm theo chiết khấu thanh toán
    expect(m.grandTotal).toBe(44_426_000)
  })

  it('3% sau VAT, giá chưa gồm VAT: % tính trên tiền hàng + VAT', () => {
    const m = poMoney({
      subtotalRaw: 42_407_407,
      vatRate: 8,
      discountPercent: 3,
      discountAfterVat: true,
    })
    expect(m.vatAmount).toBe(3_392_593)
    expect(m.discountAmount).toBe(1_374_000)
    expect(m.grandTotal).toBe(44_426_000)
  })

  it('cách cũ (số tiền, trừ trước VAT) giữ nguyên số — đây là chỗ PO-0242 lệch 109.718 đ', () => {
    const m = poMoney({ subtotalRaw: 42_407_594, vatRate: 8, discount: 1_374_000 })
    expect(m.grandTotal).toBe(44_316_282)
    expect(m.discountAfterVat).toBe(false)
  })

  it('3% trước VAT: trừ vào tiền hàng rồi mới tính VAT', () => {
    const m = poMoney({ subtotalRaw: 42_407_407, vatRate: 8, discountPercent: 3 })
    expect(m.discountAmount).toBe(1_272_222)
    expect(m.vatAmount).toBe(3_290_815)
    expect(m.grandTotal).toBe(44_426_000)
  })

  it('% thắng số tiền đã lưu; số tiền cố định sau VAT cũng được', () => {
    expect(poMoney({ subtotalRaw: 1_000_000, discount: 999, discountPercent: 10 }).discountAmount).toBe(100_000) // prettier-ignore
    const m = poMoney({ subtotalRaw: 1_000_000, vatRate: 10, discount: 50_000, discountAfterVat: true }) // prettier-ignore
    expect(m.vatAmount).toBe(100_000)
    expect(m.grandTotal).toBe(1_050_000)
  })

  it('chiết khấu lớn hơn tổng không ra số âm', () => {
    expect(poMoney({ subtotalRaw: 100, vatRate: 10, discount: 500, discountAfterVat: true }).grandTotal).toBe(0) // prettier-ignore
  })

  it('poMoneyOf đọc hai cột mới; vắng cột = cách cũ', () => {
    const po = {
      currency: 'VND',
      vat_rate: 8,
      price_includes_vat: true,
      discount_amount: 1_374_000,
    }
    expect(poMoneyOf({ ...po, discount_percent: 3, discount_after_vat: true }, 45_800_000).grandTotal).toBe(44_426_000) // prettier-ignore
    expect(poMoneyOf(po, 45_800_000).grandTotal).toBe(44_426_000) // giá gồm VAT: trừ thẳng, cùng số
  })
})

describe('tongM3Don — tổng m³ cả đơn', () => {
  it('cộng qty2 m³; xốp theo tấm thì SL × m³/tấm; bỏ dòng phí; không có m³ → null', () => {
    const ln = (o: object) => ({ qty_ordered: 1, ...o })
    expect(
      tongM3Don([
        ln({ qty2: 4.06752, unit2: 'm³' }),
        ln({ qty2: 0.29184, unit2: 'm³' }),
        ln({ qty_ordered: 10, inner_l_mm: 1000, inner_w_mm: 800, inner_h_mm: 50 }),
        ln({ qty2: 99, unit2: 'm³', line_kind: 'phi' }),
        ln({ qty2: 50, unit2: 'kg' }),
      ]),
    ).toBe(4.75936)
    expect(tongM3Don([ln({ qty2: 5, unit2: 'kg' })])).toBeNull()
  })
})
