import { describe, expect, it } from 'vitest'
import ExcelJS from 'exceljs'
import { buildPoExcel, numFmtOf, poExcelFilename } from '@/modules/dept/supply/po-excel'
import type { PoPrintHeader, PoPrintLine } from '@/app/print/supply/PoPrintSheet'
import { DEFAULT_DOC_TEMPLATES } from '@/lib/doc-templates'

/**
 * XUẤT EXCEL ĐƠN ĐẶT HÀNG phải GIỐNG PHIẾU IN — cùng nhãn cột (đọc chung
 * PO_PRINT_ORDER), cùng khối tổng, cùng câu chữ. Test này khoá phần khung:
 * đổi nhãn/công thức mà chỉ sửa một bản là đỏ ngay.
 */

const COMPANY = {
  company_name: 'CÔNG TY TNHH SX-TM HOÀNG GIA',
  company_address: 'Lô C3 - Cụm công nghiệp Cát Nhơn - Xã Xuân An - Gia Lai',
  company_tax_code: '4100644894',
  company_phone: '056.3 749 073',
  company_fax: '056.3853946',
  company_locality: 'Gia Lai',
}

const header = (over: Partial<PoPrintHeader> = {}): PoPrintHeader => ({
  code: '01/26 HG/MĐ',
  template: 'simple',
  currency: 'VND',
  vat_rate: 8,
  price_includes_vat: false,
  discount_amount: 0,
  contract_no: null,
  expected_at: '2026-08-10',
  note: null,
  terms: null,
  terms_quality: null,
  terms_delivery_place: 'Công ty Hoàng Gia',
  terms_payment: 'Công nợ 30 ngày kể từ thời điểm giao hàng',
  terms_invoice: 'Hóa đơn GTGT',
  terms_lead_time: 'Hàng giao theo kế hoạch đã thỏa thuận ở trên đơn hàng',
  signer_role: 'NGƯỜI LẬP',
  lsx_code: 'LSX 01/26-27 - Yotrio',
  order_code: null,
  supplier_name: 'Công ty TNHH Green Coatings Việt Nam',
  created_at: '2026-08-03T00:00:00Z',
  ...over,
})

const line = (over: Partial<PoPrintLine> = {}): PoPrintLine => ({
  id: 'l1',
  material_code: 'C679-ASA',
  material_name: 'Sơn xám cát ngoài trời',
  material_unit: 'KG',
  qty_ordered: 60,
  unit_price: 80_000,
  price_basis: 'unit',
  qty2: null,
  spec: null,
  note: 'Ghế xếp chồng Yotrio FDA50089N',
  material_grade: null,
  dm_per_sp: null,
  qty_demand: null,
  qty_on_hand: null,
  die_code: null,
  weight_per_m: null,
  bar_length_m: null,
  dimension_text: null,
  finish: null,
  weight_per_unit: null,
  m3_per_unit: null,
  warranty_text: null,
  print_spec: null,
  open_style: null,
  pcs_per_ctn: null,
  inner_l_mm: null,
  inner_w_mm: null,
  inner_h_mm: null,
  area_m2: null,
  carton_basis: null,
  ...over,
})

async function load(buf: Buffer): Promise<ExcelJS.Worksheet> {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(buf as unknown as ArrayBuffer)
  return wb.worksheets[0]
}

function findCell(ws: ExcelJS.Worksheet, want: unknown) {
  let hit: ExcelJS.Cell | null = null
  ws.eachRow((row) =>
    row.eachCell((cell) => {
      if (!hit && cell.value === want) hit = cell
    }),
  )
  return hit as ExcelJS.Cell | null
}

describe('buildPoExcel — khung giống phiếu in', () => {
  it('mẫu đơn giản: đủ đầu phiếu, tiêu đề vàng, tiền đúng, tô vàng tổng', async () => {
    // Đúng số liệu đơn thật 01/26 HG/MĐ: 3 dòng sơn 60kg × 80.000.
    const buf = await buildPoExcel({
      company: COMPANY,
      po: header(),
      supplier: {
        name: 'Công ty TNHH Green Coatings Việt Nam',
        address: '120/2 Lê Hồng Phong, Nha Trang',
        tax_no: '4201932306',
        phone: '0944.090.220 - Anh Phước',
      },
      lines: [
        line(),
        line({ id: 'l2', qty_ordered: 60 }),
        line({ id: 'l3', qty_ordered: 60 }),
      ],
    })
    const ws = await load(buf)

    expect(findCell(ws, 'ĐƠN ĐẶT HÀNG')).toBeTruthy()
    expect(findCell(ws, 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM')).toBeTruthy()
    expect(findCell(ws, 'Số ĐH : 01/26 HG/MĐ')).toBeTruthy()

    // Hàng tiêu đề: nền vàng, cột Đơn giá chữ đỏ (mẫu chuẩn 08/2026).
    const head = findCell(ws, 'Tên sản phẩm / vật tư')!
    expect(head).toBeTruthy()
    expect((head.fill as ExcelJS.FillPattern).fgColor?.argb).toBe('FFFEF08A')
    const price = findCell(ws, 'Đơn giá (VND)')!
    expect(price.font?.color?.argb).toBe('FFDC2626')
    // "Ngày đặt · Thời gian giao" bỏ khỏi bảng kê 12/08/2026 (duyệt cột từng
    // mẫu) — hai ngày chỉ còn ở đầu phiếu, không lặp xuống dòng.
    expect(findCell(ws, 'Ngày đặt hàng')).toBeNull()
    expect(findCell(ws, 'Thời gian giao hàng')).toBeNull()

    // Tổng số KG (cùng ĐVT) và khối tiền: 180kg · 14.4tr + VAT 8% = 15.552tr.
    expect(findCell(ws, 'Tổng số KG')).toBeTruthy()
    expect(findCell(ws, 14_400_000)).toBeTruthy()
    expect(findCell(ws, 'TỔNG THANH TOÁN:')).toBeTruthy()
    const grand = findCell(ws, 15_552_000)!
    expect((grand.fill as ExcelJS.FillPattern).fgColor?.argb).toBe('FFFEF08A')
    // Chiết khấu 0 in "-" như phiếu gửi NCC.
    expect(findCell(ws, '-')).toBeTruthy()

    expect(findCell(ws, 'XÁC NHẬN CỦA NHÀ CUNG CẤP')).toBeTruthy()
    expect(
      findCell(
        ws,
        'Đề nghị Quý Công ty fax lại xác nhận thông tin cho Công ty chúng tôi. Trân trọng cảm ơn!',
      ),
    ).toBeTruthy()
  })

  it('mẫu nhôm: tiền theo tổng kg × giá/kg, có cột kg/m + Tổng kg', async () => {
    const buf = await buildPoExcel({
      company: COMPANY,
      po: header({ template: 'aluminium', vat_rate: 10, code: 'NH-01' }),
      supplier: null,
      lines: [
        line({
          material_unit: 'cây',
          qty_ordered: 273,
          unit_price: 102_000,
          price_basis: 'unit2',
          qty2: 382.2, // tổng kg
          weight_per_m: 0.248,
          bar_length_m: 5.65,
        }),
      ],
    })
    const ws = await load(buf)
    expect(findCell(ws, 'kg/m')).toBeTruthy()
    // Nhãn SL của nhôm đổi "Số cây" → "Số lượng" (12/08/2026, duyệt cột từng mẫu).
    expect(findCell(ws, 'Số lượng')).toBeTruthy()
    // (382,2 kg × 102.000) = 38.984.400 — tiền theo kg, không phải theo cây.
    expect(findCell(ws, 38_984_400)).toBeTruthy()
  })

  it('đơn TRỘN ĐVT: mỗi đơn vị một dòng tổng, không mất dòng tổng (0128)', async () => {
    // Trước 0128 khối tổng bỏ hẳn dòng "Tổng số …" khi các dòng khác đơn vị —
    // im lặng, và rơi đúng vào mẫu phụ kiện vốn luôn trộn Con/Bộ/Mét.
    const buf = await buildPoExcel({
      company: COMPANY,
      po: header({ template: 'accessory', code: 'PK-01' }),
      supplier: null,
      lines: [
        line({ material_unit: 'Con', qty_ordered: 540, unit_price: 320 }),
        line({ id: 'l2', material_unit: 'Bộ', qty_ordered: 12, unit_price: 15_000 }),
        line({ id: 'l3', material_unit: 'Con', qty_ordered: 1_000, unit_price: 290 }),
      ],
    })
    const ws = await load(buf)
    expect(findCell(ws, 'Tổng số CON')).toBeTruthy()
    expect(findCell(ws, 'Tổng số BỘ')).toBeTruthy()
    expect(findCell(ws, 1_540)).toBeTruthy()
  })

  it('đóng gói mua: ô SL vẫn là SỐ, quy đổi nằm ở định dạng (0128)', async () => {
    // Ca thật Tân Hiệp Phát: 13.596 con, NCC bán bì 500 con. Nhét chuỗi
    // "13.596 (= 28 bì)" vào ô thì phòng mất luôn khả năng SUM trên file.
    const buf = await buildPoExcel({
      company: COMPANY,
      po: header({ template: 'accessory', code: 'PK-02' }),
      supplier: null,
      lines: [
        line({
          material_unit: 'Con',
          qty_ordered: 14_000,
          unit_price: 320,
          pack_size: 500,
          pack_unit: 'bì',
        }),
      ],
    })
    const ws = await load(buf)
    const qty = findCell(ws, 14_000)!
    expect(qty).toBeTruthy()
    expect(typeof qty.value).toBe('number')
    expect(qty.numFmt).toBe('#,##0" (= 28 bì)"')
  })

  it('tên file làm sạch ký tự cấm của Windows', () => {
    expect(poExcelFilename('01/26 HG/MĐ')).toBe('DH 01-26 HG-MĐ.xlsx')
  })
})

/*
 * FILE EXCEL = TỜ IN WEB (05/10/2026). Người dùng in từ Excel ra một tờ khác tờ
 * web: Excel gõ cứng tiêu đề + chữ ký, thiếu tên người lập, hẹn giao, lịch đợt.
 * Nay đọc cùng mẫu chứng từ + cùng dữ liệu (`loadPoPrint`).
 */
describe('buildPoExcel — khớp phiếu in', () => {
  const allText = (ws: ExcelJS.Worksheet) => {
    const out: string[] = []
    ws.eachRow((row) => row.eachCell((c) => out.push(String(c.value ?? ''))))
    return out
  }
  const tpl = {
    ...DEFAULT_DOC_TEMPLATES.PO,
    title_vi: 'ĐƠN ĐẶT HÀNG',
    title_en: 'PURCHASE ORDER',
    signatures: [
      { role: 'XÁC NHẬN CỦA NHÀ CUNG CẤP', hint: 'Ký, ghi rõ họ tên' },
      { role: '{signer_role}', hint: 'Ký, ghi rõ họ tên', slot: 'creator' as const },
      { role: '{company}', hint: 'Ký tên, đóng dấu' },
    ],
  }

  it('đơn gộp 2 lệnh: cột "Chia lệnh" cùng chữ với phiếu in; đơn một lệnh không có cột', async () => {
    const SET = [{ id: 'L08', code: '08/26-27 - MX' }, { id: 'L09', code: '09/26-27 - MX' }] // prettier-ignore
    const chia = line({ qty_ordered: 288, lsx_split: [{ production_order_id: 'L08', qty: 200 }, { production_order_id: 'L09', qty: 88 }] }) // prettier-ignore
    const gop = allText(await load(await buildPoExcel({ company: COMPANY, tpl, po: header({ lsx_set: SET }), supplier: null, lines: [chia] }))) // prettier-ignore
    expect(gop).toContain('Chia lệnh')
    expect(gop).toContain('08 MX: 200; 09 MX: 88')
    expect(gop).toContain('PHÂN THEO LỆNH SẢN XUẤT')
    const mot = allText(await load(await buildPoExcel({ company: COMPANY, tpl, po: header({ lsx_set: [SET[0]] }), supplier: null, lines: [chia] }))) // prettier-ignore
    expect(mot).not.toContain('Chia lệnh')
    expect(mot).not.toContain('PHÂN THEO LỆNH SẢN XUẤT')
  })

  it('đơn gia công: tiêu đề riêng thay tiêu đề chung (29/10/2026)', async () => {
    const t = allText(
      await load(
        await buildPoExcel({ company: COMPANY, tpl, po: header({ template: 'outsourcing' }), supplier: null, lines: [line()] }), // prettier-ignore
      ),
    )
    expect(t).toContain('ĐƠN ĐẶT HÀNG GIA CÔNG')
    expect(t).toContain('SUBCONTRACT ORDER')
    expect(t).not.toContain('PURCHASE ORDER')
  })

  it('tiêu đề + khối chữ ký theo MẪU CHỨNG TỪ, có tên người lập dưới nét ký', async () => {
    const ws = await load(
      await buildPoExcel({
        company: COMPANY,
        tpl: { ...tpl, title_vi: 'ĐƠN MUA HÀNG' },
        po: header({ creator_name: 'Đặng Thị Thanh Nga' }),
        supplier: null,
        lines: [line()],
      }),
    )
    const t = allText(ws)
    expect(t).toContain('ĐƠN MUA HÀNG')
    expect(t).toContain('NGƯỜI LẬP')
    expect(t).toContain('(Ký, ghi rõ họ tên)')
    expect(t).toContain('Đặng Thị Thanh Nga')
    expect(t).toContain('CÔNG TY TNHH SX-TM HOÀNG GIA')
  })

  it('không có đợt → dòng "Dự kiến giao hàng"; có đợt → bảng lịch giao, KHÔNG in cả hai', async () => {
    const one = allText(await load(await buildPoExcel({ company: COMPANY, tpl, po: header(), supplier: null, lines: [line()] }))) // prettier-ignore
    expect(one.some((x) => x.startsWith('Dự kiến giao hàng: '))).toBe(true)
    const two = allText(
      await load(
        await buildPoExcel({
          company: COMPANY,
          tpl,
          po: header(),
          supplier: null,
          lines: [line()],
          shipments: [
            { seq: 1, expected_date: '2026-08-10', lines: [{ name: 'Sơn xám', qty: 30, unit: 'KG', amount: 2_400_000 }] },
            { seq: 2, expected_date: '2026-08-20', lines: [{ name: 'Sơn xám', qty: 30, unit: 'KG', amount: 2_400_000 }] },
          ], // prettier-ignore
        }),
      ),
    )
    expect(two).toContain('Lịch giao hàng (2 đợt):')
    expect(two.some((x) => x.startsWith('Dự kiến giao hàng: '))).toBe(false)
  })

  it('khổ giấy theo lựa chọn, co một trang ngang, không đầu/chân trang, có vùng in', async () => {
    const ws = await load(
      await buildPoExcel({ company: COMPANY, tpl, po: header(), supplier: null, lines: [line()], orientation: 'portrait' }), // prettier-ignore
    )
    expect(ws.pageSetup.orientation).toBe('portrait')
    expect(ws.pageSetup.fitToWidth).toBe(1)
    expect(ws.pageSetup.margins?.header).toBe(0)
    expect(ws.headerFooter?.oddHeader ?? '').toBe('')
    expect(ws.pageSetup.printArea).toMatch(/^A1:[A-Z]+\d+$/)
  })
})

describe('numFmtOf — số trên file giống số trên phiếu in', () => {
  it('số lẻ giữ tới 6 chữ số (m³/SP 0,000487 của PO-2026-0177 không thành 0); số nguyên không dấu chấm thừa', () => {
    expect(numFmtOf(0.000487)).toBe('#,##0.######')
    expect(numFmtOf(0.00629)).toBe('#,##0.######')
    expect(numFmtOf(0.629)).toBe('#,##0.######')
    expect(numFmtOf(100)).toBe('#,##0')
    expect(numFmtOf('')).toBe('#,##0')
  })
})

describe('buildPoExcel — cột trắng ở mọi dòng không xuất (12/10/2026, cùng luật phiếu in)', () => {
  const texts = async (lines: PoPrintLine[]) => {
    const ws = await load(await buildPoExcel({ company: COMPANY, po: header({ template: 'carton' }), supplier: null, lines })) // prettier-ignore
    const out: string[] = []
    ws.eachRow((row) => row.eachCell((c) => out.push(String(c.value ?? ''))))
    return out
  }
  const thung = { spec: '78.5x75.5x76.5 cm', pcs_per_ctn: 1, qty_demand: 200, inner_l_mm: 785, inner_w_mm: 755, inner_h_mm: 765 } // prettier-ignore

  it('bao bì chưa ghi Cách mở / Bản in ở dòng nào → hai cột đó không có trên file', async () => {
    const t = await texts([line(thung), line({ ...thung, id: 'l2' })])
    expect(t).not.toContain('Cách mở')
    expect(t).not.toContain('Bản in + công')
    expect(t).toContain('Pcs/thùng')
    expect(t).toContain('Lọt lòng D×R×C (mm)')
  })

  it('một dòng có Bản in là cột còn', async () => {
    const t = await texts([line(thung), line({ ...thung, id: 'l2', print_fee: 3_278 })])
    expect(t).toContain('Bản in + công')
  })
})

// 14/12/2026 — file Excel gom nhóm theo SP giống phiếu in (lib/po-nhom-sp, Q6).
describe('buildPoExcel — gom dòng theo SP', () => {
  it('≥ 2 SP: dòng tiêu đề nhóm đứng trên dòng đầu nhóm, STT liền', async () => {
    const buf = await buildPoExcel({
      company: COMPANY,
      po: header({ code: 'SP-01' }),
      supplier: null,
      lines: [
        line({
          id: 'a',
          for_product: 'Arm Chair',
          qty_demand: 85,
          qty_ordered: 2,
          unit_price: 100,
        }),
        line({ id: 'b', for_product: 'Syrid Middle', qty_ordered: 1, unit_price: 50 }),
        line({
          id: 'c',
          for_product: 'Arm Chair',
          qty_demand: 85,
          qty_ordered: 1,
          unit_price: 10,
        }),
      ],
    })
    const ws = await load(buf)
    const h1 = findCell(ws, '1. Arm Chair · SL đơn hàng 85 — 2 dòng · cộng 210')
    const h2 = findCell(ws, '2. Syrid Middle — 1 dòng · cộng 50')
    expect(h1).toBeTruthy()
    expect(h2).toBeTruthy()
    // Sau tiêu đề nhóm 1 là STT 1, 2; sau tiêu đề nhóm 2 là STT 3.
    expect(ws.getCell(Number(h1!.row) + 1, 1).value).toBe(1)
    expect(ws.getCell(Number(h1!.row) + 2, 1).value).toBe(2)
    expect(ws.getCell(Number(h2!.row) + 1, 1).value).toBe(3)
  })
})

describe('buildPoExcel — giá gốc USD, tính tiền VND (25/12/2026, cùng phiếu in)', () => {
  const ve = async (tien: string) =>
    load(
      await buildPoExcel({
        company: COMPANY,
        po: header({ currency: 'USD', vat_rate: 10, fx_rate: 25_900 }),
        supplier: null,
        lines: [line({ qty_ordered: 6, unit_price: 3.1 })],
        shipments: [{ seq: 1, expected_date: '2027-01-30', lines: [{ name: 'Nệm', qty: 1, unit: 'Cái', amount: 3.1 }] }], // prettier-ignore
        tien,
      }),
    )
  it('VND: hai cột giá là số thật, thành tiền + tổng VND, có dòng tỷ giá', async () => {
    const ws = await ve('vnd')
    const usd = findCell(ws, 'Đơn giá (USD)')!
    expect(Number(findCell(ws, 'Đơn giá (VND)')!.col)).toBe(Number(usd.col) + 1)
    expect(findCell(ws, 3.1)!.col).toBe(usd.col)
    expect(findCell(ws, 3.1)!.numFmt).toContain('$')
    for (const v of [
      'Thành tiền (VND)',
      'Tỷ giá: 1 USD = 25.900đ',
      80_290,
      481_740,
      48_174,
      529_914,
    ])
      // prettier-ignore
      expect(findCell(ws, v), String(v)).toBeTruthy()
  })
  it('USD: như cũ; Tạm tính theo đợt giữ phần xu', async () => {
    const ws = await ve('goc')
    expect(findCell(ws, 'Đơn giá (VND)')).toBeNull()
    expect(findCell(ws, 'Thành tiền (USD)')).toBeTruthy()
    const dong: string[] = []
    ws.eachRow((row) => row.eachCell((c) => c.value === 3.1 && dong.push(c.numFmt)))
    expect(dong).toEqual(['#,##0.00', '#,##0.00'])
  })
})

describe('buildPoExcel — mẫu phòng tự sửa (0333)', () => {
  it('đổi tên, thêm cột, Thành tiền ở cuối: nhãn mới có, tổng vẫn đúng', async () => {
    const buf = await buildPoExcel({
      company: COMPANY,
      po: header({
        cot: [
          { key: '@name', label: 'Tên nệm' },
          { key: 'x_masp' },
          { key: '@unit' },
          { key: '@qty', label: 'SL' },
          { key: '@price', label: 'Giá' },
          { key: '@amount' },
        ],
      }),
      supplier: { name: 'NCC', address: null, tax_no: null, phone: null },
      lines: [line({ product_code: '1705777.P3' }), line({ id: 'l2' })],
    })
    const ws = await load(buf)
    for (const n of ['Tên nệm', 'Mã sản phẩm', 'SL', 'Giá (VND)', '1705777.P3'])
      expect(findCell(ws, n), n).toBeTruthy()
    expect(findCell(ws, 'STT')).toBeNull()
    expect(findCell(ws, 'Ghi chú')).toBeNull()
    expect(findCell(ws, 9_600_000)).toBeTruthy()
  })
})

describe('buildPoExcel — cột phòng tự tạo (0334)', () => {
  it('cột chữ và cột số lên file; số là SỐ thật; tổng tiền không đổi', async () => {
    const buf = await buildPoExcel({
      company: COMPANY,
      po: header({
        cot: [
          { key: '@name' },
          { key: 'u_aaaa', label: 'Số PO', kind: 'text' },
          { key: 'u_bbbb', label: 'Độ dày', kind: 'number' },
          { key: '@unit' },
          { key: '@qty' },
          { key: '@price' },
          { key: '@amount' },
        ],
      }),
      supplier: { name: 'NCC', address: null, tax_no: null, phone: null },
      lines: [line({ extra: { u_aaaa: 'PO-778', u_bbbb: 12.5 } }), line({ id: 'l2' })],
    })
    const ws = await load(buf)
    for (const n of ['Số PO', 'Độ dày', 'PO-778', 12.5, 9_600_000])
      expect(findCell(ws, n), String(n)).toBeTruthy()
  })
})
