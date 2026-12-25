// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { PO_PRINT_ORDER } from '@/lib/po-fields'
import { deriveLine, PO_TEMPLATES, type PoTemplate } from '@/lib/po-template'
import { poLsxRefs } from '@/lib/po-lsx-refs'
import { PoPrintSheet, type PoPrintHeader, type PoPrintLine } from './PoPrintSheet'

/**
 * PHIẾU IN ĐƠN MUA — MỌI MẪU (02/10/2026).
 *
 * User chụp PO-2026-0130 (nhôm): khung "Số ĐH / LSX / Đơn hàng" phình hết bề
 * ngang vì dòng "Đơn hàng" nối 11 đơn LAURA, cột "Kính gửi" bị bóp còn một chữ
 * mỗi dòng. Bài này dựng phiếu của CẢ 12 mẫu (3 mẫu chưa có đơn thật nào —
 * hoá chất, MRO, đơn giản) với dữ liệu cực đoan: tên NCC dài, 11 đơn hàng cùng
 * gốc, mọi ô thông số có số. Bố cục đo bằng mắt trên trình duyệt; ở đây canh
 * những thứ máy đọc được.
 */

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}))
afterEach(cleanup)

const ORDERS = ['30/12/26', '20/01/27', '10/02/27', '17/02/27', '25/02/27', '03/02/27', '24/02/27', '13/01/27', '10/03/27', '17/03/27', '24/03/27'].map((d) => `LAURA 01/26-27 g.${d}`) // prettier-ignore

function header(template: PoTemplate): PoPrintHeader {
  const refs = poLsxRefs({ code: '01/26-27 - LAURA', order_codes: ORDERS }, [])
  return {
    code: 'PO-2026-0130',
    template,
    currency: 'VND',
    vat_rate: 8,
    price_includes_vat: false,
    discount_amount: null,
    contract_no: null,
    expected_at: '2026-10-20',
    note: null,
    terms: null,
    terms_quality: 'Đúng quy cách',
    terms_delivery_place: null,
    terms_payment: null,
    terms_invoice: null,
    terms_lead_time: null,
    signer_role: null,
    supplier_name: 'Công Ty TNHH Sản xuất thương mại Ngô Sơn',
    created_at: '2026-10-02T03:00:00Z',
    ...refs,
  } as PoPrintHeader
}

function line(template: PoTemplate): PoPrintLine {
  const raw = {
    qty_ordered: 227,
    weight_per_m: 0.221,
    bar_length_m: 4.6,
    weight_per_unit: 1.5,
    m3_per_unit: 0.0064,
    area_m2: 1.2,
    inner_l_mm: 500,
    inner_w_mm: 400,
    inner_h_mm: 30,
    carton_basis: template === 'foam' ? ('m3' as const) : ('m2' as const),
    unit2_per_unit: 17.5,
    unit2_label: 'Lít',
  }
  const d = deriveLine(template, raw)
  return {
    id: 'l1',
    material_code: 'NH-0569',
    material_name: 'Nhôm phi 27 (1.0) mềm 4.6m',
    material_unit: 'Cây',
    unit_price: 113_000,
    ...raw,
    ...d,
    spec: '25×50×1li',
    note: 'Ghế - Bộ góc Sigrid',
    material_grade: 'Sắt xi trắng',
    dm_per_sp: 4,
    qty_demand: 60,
    qty_on_hand: 3,
    die_code: 'K-1234',
    dimension_text: 'Inox phi 15.9x1.5li',
    finish: 'inox bóng',
    warranty_text: '12 tháng',
    print_spec: 'Offset 4 màu 2 mặt',
    open_style: 'AD',
    pcs_per_ctn: 1,
    price_per_m2: 18_770,
    print_fee: 3_278,
    pack_size: null,
    pack_unit: null,
  } as PoPrintLine
}

const company = {
  company_name: 'CÔNG TY TNHH SX-TM HOÀNG GIA',
  address: 'Lô C3 - Cụm công nghiệp Cát Nhơn',
  phone: '+84 56 3501516',
} as never

describe('phiếu in đơn mua — 12 mẫu', () => {
  it.each(PO_TEMPLATES)(
    'mẫu %s: đủ cột theo mẫu, không chữ lạ, khung số hiệu có trần',
    (t) => {
      const { container } = render(
        <PoPrintSheet
          company={company}
          po={header(t)}
          supplier={{ name: header(t).supplier_name, address: 'Q33, Đường số 7, KDC Xuyên Á', tax_no: '1102022847', phone: '056.3749073' }} // prettier-ignore
          lines={[line(t)]}
        />,
      )
      const text = container.textContent ?? ''
      expect(text, 'chữ lạ trên phiếu').not.toMatch(
        /\b(NaN|undefined|null|Infinity)\b|\[object/,
      )

      // Số cột của bảng hàng = khai báo in của mẫu (token '@…' và key cột riêng).
      const main = container.querySelector('table.border-collapse')!
      const head = [...main.querySelectorAll('thead td')]
      expect(head).toHaveLength(PO_PRINT_ORDER[t].length)

      // Khung Số ĐH: có trần bề ngang + được xuống dòng (lỗi PO-2026-0130).
      const box = container.querySelector('div.divide-black') as HTMLElement
      expect(box.className).toContain('max-w-[45%]')
      expect(box.className).toContain('break-words')
      expect(box.className).not.toContain('shrink-0')
      // Dòng "Đơn hàng" BỎ HẲN (02/10/2026, user chốt): mã đơn bán của lệnh là
      // việc bên Sale, không lên phiếu NCC. Số ĐH + LSX vẫn phải còn.
      expect(box.textContent).not.toContain('Đơn hàng')
      expect(text).not.toContain('LAURA 01/26-27 g.')
      expect(box.textContent).toContain('PO-2026-0130')
      expect(box.textContent).toContain('01/26-27 - LAURA')
      // Số ĐH và mã LSX in đậm.
      const bold = [...box.querySelectorAll('b')].map((b) => b.textContent)
      expect(bold).toEqual(['PO-2026-0130', '01/26-27 - LAURA'])
    },
  )
})

describe('phiếu in đơn mua — tiêu đề theo mẫu', () => {
  const sup = { name: 'CÔNG TY TNHH SẢN XUẤT THƯƠNG MẠI PHƯƠNG VY' }
  const title = (t: PoTemplate) =>
    render(
      <PoPrintSheet company={company} po={header(t)} supplier={sup} lines={[line(t)]} />,
    ).container.textContent ?? ''

  it('gia công ngoài in "ĐƠN ĐẶT HÀNG GIA CÔNG"', () => {
    expect(title('outsourcing')).toContain('ĐƠN ĐẶT HÀNG GIA CÔNG')
  })

  it('mẫu khác giữ "ĐƠN ĐẶT HÀNG", không có chữ gia công', () => {
    const t = title('accessory')
    expect(t).toContain('ĐƠN ĐẶT HÀNG')
    expect(t).not.toContain('ĐƠN ĐẶT HÀNG GIA CÔNG')
  })
})

/*
 * CỘT "CHIA LỆNH" (10/10/2026 — user chọn cột trên phiếu): chỉ đơn gộp từ 2 lệnh,
 * đứng ngay trước Ghi chú, mỗi lệnh một dòng. Dòng chưa chia = trọn lệnh chính.
 */
describe('phiếu in đơn gộp lệnh — cột Chia lệnh', () => {
  const SET = [
    { id: 'L08', code: '08/26-27 - MX' },
    { id: 'L09', code: '09/26-27 - MX' },
  ]
  const ve = (lsxSet: typeof SET, lines: PoPrintLine[]) => {
    const { container } = render(
      <PoPrintSheet company={company} po={{ ...header('aluminium'), lsx_set: lsxSet }} supplier={null} lines={lines} />, // prettier-ignore
    )
    const main = container.querySelector('table.border-collapse')!
    const head = [...main.querySelectorAll('thead td')].map((td) => td.textContent)
    const rows = [...main.querySelectorAll('tbody tr')].map((tr) =>
      [...tr.querySelectorAll('td')].map((td) => td.textContent),
    )
    return { head, rows }
  }

  it('đơn gộp: cột Chia lệnh trước Ghi chú; dòng chia tay + dòng chưa chia (trọn lệnh chính)', () => {
    const chia = { ...line('aluminium'), id: 'a', qty_ordered: 288, lsx_split: [{ production_order_id: 'L08', qty: 200 }, { production_order_id: 'L09', qty: 88 }] } // prettier-ignore
    const tron = { ...line('aluminium'), id: 'b', qty_ordered: 63, lsx_split: [{ production_order_id: 'L09', qty: 63 }] } // prettier-ignore
    const chuaChia = { ...line('aluminium'), id: 'c', qty_ordered: 7, lsx_split: null }
    const { head, rows } = ve(SET, [chia, tron, chuaChia])
    const at = head.indexOf('Chia lệnh')
    expect(at).toBeGreaterThan(-1)
    expect(head[at + 1]).toBe('Ghi chú')
    expect(rows[0][at]).toBe('08 MX: 20009 MX: 88')
    expect(rows[1][at]).toBe('09 MX: 63')
    expect(rows[2][at]).toBe('08 MX: 7')
  })

  it('khối PHÂN THEO LỆNH dưới tổng: tiền chia theo SL, dòng chưa chia cộng lệnh chính + câu nói rõ', () => {
    const gia = (q: number, tien: number, sp: PoPrintLine['lsx_split']) =>
      ({ ...line('simple'), id: String(q), qty_ordered: q, unit_price: tien / q, price_basis: 'unit', qty2: null, lsx_split: sp }) as PoPrintLine // prettier-ignore
    const { container } = render(
      <PoPrintSheet
        company={company}
        po={{ ...header('simple'), lsx_set: SET }}
        supplier={null}
        lines={[
          gia(288, 81_216_000, [{ production_order_id: 'L08', qty: 200 }, { production_order_id: 'L09', qty: 88 }]), // prettier-ignore
          gia(63, 7_119_000, [{ production_order_id: 'L09', qty: 63 }]),
          gia(20, 3_840_000, null),
        ]}
      />,
    )
    const text = container.textContent ?? ''
    expect(text).toContain('PHÂN THEO LỆNH SẢN XUẤT')
    // 08: 56.400.000 + 3.840.000 (chưa chia) = 60.240.000 · 09: 24.816.000 + 7.119.000 = 31.935.000
    expect(text).toContain('60.240.000')
    expect(text).toContain('31.935.000')
    expect(text).toContain('1 dòng chưa chia nên đang tính cho lệnh chính 08/26-27 - MX')
    // Dải cảnh báo chỉ trên màn (print:hidden).
    const canh = [...container.querySelectorAll('p')].find((x) =>
      x.textContent?.includes('chưa chia lệnh'),
    )
    expect(canh?.className).toContain('print:hidden')
  })

  it('đơn MỘT lệnh: không có cột Chia lệnh — phiếu y như mẫu cũ', () => {
    const { head } = ve([SET[0]], [line('aluminium')])
    expect(head).not.toContain('Chia lệnh')
    expect(head).toHaveLength(PO_PRINT_ORDER.aluminium.length)
    expect(document.body.textContent).not.toContain('PHÂN THEO LỆNH')
  })

  // 14/12/2026 — PO-2026-0347 (Kimpack, 42 dòng, 2 lệnh, chưa chia) in "01 LAURA: n" ở mọi dòng.
  it('đơn gộp CHƯA chia dòng nào: không cột, không khối; dải trên màn nói chưa chia', () => {
    const a = { ...line('aluminium'), id: 'a', lsx_split: null }
    const b = { ...line('aluminium'), id: 'b', lsx_split: [] }
    const { head } = ve(SET, [a, b])
    expect(head).not.toContain('Chia lệnh')
    expect(head).toHaveLength(PO_PRINT_ORDER.aluminium.length)
    const text = document.body.textContent ?? ''
    expect(text).not.toContain('PHÂN THEO LỆNH')
    expect(text).toContain('chưa dòng nào chia lệnh')
  })
})

/*
 * CỘT TRẮNG KHÔNG IN (12/10/2026): đo 142 đơn thật — Bản in + công trống ở 9/9 đơn
 * bao bì, Vật liệu 15/15 đơn inox/sắt. Cột khai báo trống ở MỌI dòng thì bỏ khỏi
 * phiếu; cột cố định và thứ tự các cột còn lại giữ nguyên.
 */
describe('phiếu in đơn mua — cột trắng ở mọi dòng không in', () => {
  const heads = (t: PoTemplate, lines: PoPrintLine[]) => {
    const { container } = render(
      <PoPrintSheet
        company={company}
        po={header(t)}
        supplier={{ name: 'NCC', address: null, tax_no: null, phone: null } as never}
        lines={lines}
      />,
    )
    const main = container.querySelector('table.border-collapse')!
    return [...main.querySelectorAll('thead td')].map((td) => td.textContent?.trim())
  }

  it('bao bì: thiếu Cách mở + Bản in ở mọi dòng → hai cột đó biến mất, phần còn lại giữ thứ tự', () => {
    const a = { ...line('carton'), open_style: null, print_fee: null }
    const b = { ...line('carton'), id: 'l2', open_style: null, print_fee: null }
    const h = heads('carton', [a, b])
    expect(h).not.toContain('Cách mở')
    expect(h).not.toContain('Bản in + công')
    expect(h).toEqual(['STT', 'Tên sản phẩm / vật tư', 'Pcs/thùng', 'ĐVT', 'Số lượng', 'Lọt lòng D×R×C (mm)', 'm²/thùng', 'Đơn giá/m²', 'Đơn giá (VND)', 'Thành tiền (VND)', 'Ghi chú']) // prettier-ignore
  })

  it('một dòng có giá trị là đủ giữ cột', () => {
    const a = { ...line('carton'), print_fee: null }
    const b = { ...line('carton'), id: 'l2', print_fee: 3_278 }
    expect(heads('carton', [a, b])).toContain('Bản in + công')
  })

  it('inox/sắt: Vật liệu trống mọi dòng → bỏ; Kích thước chưa nhập vẫn in vì lấy tạm quy cách', () => {
    const a = { ...line('metal_kg'), material_grade: null, dimension_text: null }
    const h = heads('metal_kg', [a])
    expect(h).not.toContain('Vật liệu')
    expect(h).toContain('Kích thước')
  })

  it('cột cố định (STT, tên, ĐVT, SL, giá, tiền, ghi chú) luôn còn dù dòng trống trơn', () => {
    const empty = { ...line('accessory'), material_grade: null, spec: null, qty_demand: null, dm_per_sp: null, note: null } // prettier-ignore
    expect(heads('accessory', [empty])).toEqual(['STT', 'Tên sản phẩm / vật tư', 'ĐVT', 'SL đặt', 'Đơn giá (VND)', 'Thành tiền (VND)', 'Ghi chú']) // prettier-ignore
  })
})

describe('dòng chiết khấu trên phiếu in (0292, PO-2026-0242)', () => {
  // 458 kg keo Epoxy × 100.000 đã gồm VAT 8% = 45.800.000; NCC trừ 3% tiền vỏ lon
  // TRÊN TỔNG — phiếu phải in Cộng 45.800.000 → Chiết khấu 1.374.000 → 44.426.000.
  const keo = (): PoPrintLine =>
    ({ ...line('chemical'), qty_ordered: 458, unit_price: 100_000, price_basis: 'unit', qty2: null }) as PoPrintLine // prettier-ignore
  const rows = (po: Partial<PoPrintHeader>) => {
    const { container } = render(
      <PoPrintSheet company={company} po={{ ...header('chemical'), price_includes_vat: true, ...po }} supplier={null} lines={[keo()]} />, // prettier-ignore
    )
    return [...container.querySelectorAll('tbody tr')]
      .map((tr) =>
        [...tr.querySelectorAll('td')]
          .map((td) => td.textContent?.trim())
          .filter(Boolean),
      ) // prettier-ignore
      .filter((r) => /^(Cộng|Thuế GTGT|Chiết khấu|TỔNG THANH TOÁN)/.test(r[0] ?? ''))
  }

  it('trừ SAU VAT: Cộng tiền hàng → Thuế GTGT → Cộng → Chiết khấu (lý do, %) → Tổng', () => {
    const r = rows({ discount_percent: 3, discount_after_vat: true, discount_note: 'tiền vỏ lon', discount_amount: 1_374_000 }) // prettier-ignore
    const labels = r.map((x) => x[0])
    expect(labels).toEqual(['Cộng tiền hàng:', 'Thuế GTGT:', 'Cộng:', 'Chiết khấu (tiền vỏ lon):', 'TỔNG THANH TOÁN:']) // prettier-ignore
    expect(r[3]).toEqual(['Chiết khấu (tiền vỏ lon):', '3%', '1.374.000'])
    expect(r[4].at(-1)).toBe('44.426.000')
  })

  it('trừ TRƯỚC VAT giữ thứ tự cũ: Cộng tiền hàng → Chiết khấu → Thuế GTGT → Tổng', () => {
    const labels = rows({ discount_amount: 100_000 }).map((x) => x[0])
    expect(labels).toEqual([
      'Cộng tiền hàng:',
      'Chiết khấu:',
      'Thuế GTGT:',
      'TỔNG THANH TOÁN:',
    ])
  })
})

/*
 * GOM THEO SP (14/12/2026, bản vẽ KSMTZ7fhSnzuTyVyt818Uh): PO-0347 Kimpack 42 dòng
 * cho 9 SP in phẳng thì NCC không biết thùng / thanh / lót nào của ghế nào.
 */
describe('phiếu in đơn mua — gom dòng theo SP', () => {
  const ve = (lines: PoPrintLine[]) => {
    const { container } = render(
      <PoPrintSheet
        company={company}
        po={header('carton')}
        supplier={null}
        lines={lines}
      />,
    )
    return container.querySelector('table.border-collapse')!
  }
  const dong = (id: string, sp: string | null, gia: number) => ({
    ...line('carton'),
    id,
    for_product: sp,
    qty_demand: sp ? 85 : null,
    qty_ordered: 2,
    unit_price: gia,
  })

  it('≥ 2 SP: tiêu đề nhóm (tên · SL ĐH · cộng nhóm), STT liền theo thứ tự nhóm', () => {
    const main = ve([
      dong('a', 'Arm Chair', 100),
      dong('b', 'Syrid Middle', 50),
      dong('c', 'Arm Chair', 10),
    ])
    const nhom = [...main.querySelectorAll('tbody.break-inside-avoid')]
    expect(nhom).toHaveLength(2)
    expect(nhom[0].textContent).toContain('1. Arm Chair')
    expect(nhom[0].textContent).toContain('SL đơn hàng 85')
    expect(nhom[0].textContent).toContain('2 dòng · cộng 29.964')
    const stt = [...main.querySelectorAll('tbody tr:not(.bg-gray-100) td:first-child')]
      .map((td) => td.textContent)
      .slice(0, 3)
    expect(stt).toEqual(['1', '2', '3'])
    expect(nhom[1].textContent).toContain('2. Syrid Middle')
  })

  it('một SP hoặc chưa ghi: bảng phẳng như cũ', () => {
    const main = ve([dong('a', 'Arm Chair', 100), dong('b', null, 50)])
    expect(main.querySelectorAll('tbody.break-inside-avoid')).toHaveLength(0)
  })
})

describe('phiếu in đơn mua — gom theo SP bỏ cột Ghi chú trắng', () => {
  const heads = (note: string | null) => {
    const { container } = render(
      <PoPrintSheet
        company={company}
        po={header('carton')}
        supplier={null}
        lines={[
          { ...line('carton'), id: 'a', for_product: 'A', note },
          { ...line('carton'), id: 'b', for_product: 'B', note: null },
        ]}
      />,
    )
    const main = container.querySelector('table.border-collapse')!
    return [...main.querySelectorAll('thead td')].map((td) => td.textContent?.trim())
  }
  it('không dòng nào ghi chú → không cột; có một dòng → giữ', () => {
    expect(heads(null)).not.toContain('Ghi chú')
    expect(heads('giao trước')).toContain('Ghi chú')
  })
})

describe('phiếu in đơn mua — giá gốc USD, tính tiền VND (tờ 1/2026- HG/TN, 25/12/2026)', () => {
  const TN = { name: 'Trung Nam', tax_no: '4101657430' }
  // [SL, giá USD] đúng tờ chị Nga gửi.
  const TO = [[20, 0], [6, 3.1], [20, 3.1], [3, 77], [2, 33], [4, 7.1], [2, 13.2], [4, 9.4], [2, 29.8]] // prettier-ignore
  const ve = (o: {
    po?: Partial<PoPrintHeader>
    supplier?: typeof TN | { name: string; tax_no: null }
    tien?: string
    t?: PoTemplate
    lines?: PoPrintLine[]
  }) => {
    const t = o.t ?? 'outsourcing'
    return render(
      <PoPrintSheet
        company={company}
        po={{ ...header(t), currency: 'USD', fx_rate: 25_900, vat_rate: 10, created_at: '2026-12-25T04:00:00Z', ...o.po }} // prettier-ignore
        supplier={o.supplier ?? TN}
        lines={o.lines ?? TO.map(([q, g], i) => ({ ...line(t), id: `d${i}`, qty_ordered: q, unit_price: g, price_basis: 'unit' as const, qty2: null }))} // prettier-ignore
        tien={o.tien}
      />,
    ).container
  }

  it('khớp từng con số của tờ: đơn giá, thành tiền, cộng, thuế, tổng', () => {
    const c = ve({})
    const rows = [...c.querySelectorAll('table.border-collapse tbody tr')].map((r) => [...r.children].map((x) => x.textContent)) // prettier-ignore
    const heads = [...c.querySelectorAll('table.border-collapse thead td')].map((x) => x.textContent) // prettier-ignore
    const u = heads.indexOf('Đơn giá (USD)')
    expect(heads.slice(u, u + 3)).toEqual(['Đơn giá (USD)', 'Đơn giá (VND)', 'Thành tiền (VND)']) // prettier-ignore
    expect(rows[0].slice(u, u + 3)).toEqual(['', '0', '0'])
    expect(rows[1].slice(u, u + 3)).toEqual(['$3.10', '80.290', '481.740'])
    expect(rows[3].slice(u, u + 3)).toEqual(['$77.00', '1.994.300', '5.982.900'])
    for (const s of ['Tỷ giá: 1 USD = 25.900đ', '13.716.640', '1.371.664', '15.088.304'])
      expect(c.textContent).toContain(s)
  })

  it.each(PO_TEMPLATES)('mẫu %s: hàng nào cũng đủ số ô, không chữ lạ', (t) => {
    const c = ve({ t, lines: [line(t)] })
    const main = c.querySelector('table.border-collapse')!
    const n = main.querySelectorAll('thead td').length
    expect(n).toBe(PO_PRINT_ORDER[t].length + 1)
    for (const tr of main.querySelectorAll('tr'))
      expect([...tr.children].reduce((s, x) => s + (x as HTMLTableCellElement).colSpan, 0)).toBe(n) // prettier-ignore
    expect(c.textContent).not.toMatch(/\b(NaN|undefined|null)\b/)
  })

  it('giữ tờ USD cũ: đơn lập trước 25/12, NCC nước ngoài, chưa có tỷ giá; người in đổi được', () => {
    const laUsd = (c: HTMLElement) => c.textContent!.includes('Thành tiền (USD)') && !c.textContent!.includes('VND') // prettier-ignore
    expect(laUsd(ve({ po: { created_at: '2026-11-11T00:00:00Z' } }))).toBe(true)
    expect(laUsd(ve({ supplier: { name: 'Taizhou', tax_no: null } }))).toBe(true)
    expect(laUsd(ve({ po: { fx_rate: null }, tien: 'vnd' }))).toBe(true)
    expect(laUsd(ve({ tien: 'goc' }))).toBe(true)
    expect(laUsd(ve({ po: { created_at: '2026-11-11T00:00:00Z' }, tien: 'vnd' }))).toBe(false) // prettier-ignore
  })
})

describe('phiếu in — mẫu phòng tự sửa (0333)', () => {
  it.each(PO_TEMPLATES)(
    '%s: Thành tiền ở cột cuối, đổi tên — hàng nào cũng đủ ô',
    (t) => {
      const goc = PO_PRINT_ORDER[t].filter((k) => k !== '@note' && k !== '@amount')
      const cot = [
        ...goc.map((key) => ({ key, label: key === '@qty' ? 'SL mua' : undefined })),
        { key: '@amount' },
      ]
      const { container } = render(
        <PoPrintSheet
          company={company}
          po={{ ...header(t), cot }}
          supplier={{ name: 'NCC', address: null, tax_no: null, phone: null }}
          lines={[line(t)]}
        />,
      )
      const main = container.querySelector('table.border-collapse')!
      const n = main.querySelectorAll('thead td').length
      expect(main.textContent).toContain('SL mua')
      for (const tr of main.querySelectorAll('tr'))
      expect([...tr.children].reduce((s, c) => s + (c as HTMLTableCellElement).colSpan, 0)).toBe(n) // prettier-ignore
    },
  )
})
