import { describe, expect, it } from 'vitest'
import { parsePasteNumber, parsePoPaste, sameUnit, tachVungDan } from './po-paste'

/*
 * Các vùng dán mô phỏng SỔ THẬT của phòng Cung ứng (bàn giao A Nhân): bảng có
 * tiêu đề đủ kiểu viết, bảng trần không tiêu đề, dòng tổng cuối bảng, số kiểu
 * vi ("1.234,5") lẫn Excel Anh ("1,234.5").
 */

const tsv = (rows: string[][]) => rows.map((r) => r.join('\t')).join('\n')

describe('parsePasteNumber — số sổ Việt lẫn Excel Anh', () => {
  it('đọc đúng cả hai kiểu phân cách', () => {
    expect(parsePasteNumber('1.234,5')).toBe(1234.5)
    expect(parsePasteNumber('1,234.5')).toBe(1234.5)
    expect(parsePasteNumber('13.596')).toBe(13596) // vi: dấu chấm nghìn
    expect(parsePasteNumber('3,5')).toBe(3.5)
    expect(parsePasteNumber('1 234')).toBe(1234)
  })

  it('không ra số thì null — không đoán', () => {
    expect(parsePasteNumber('')).toBeNull()
    expect(parsePasteNumber('12 con')).toBeNull()
    expect(parsePasteNumber('x')).toBeNull()
  })
})

describe('parsePoPaste — bảng CÓ tiêu đề', () => {
  it('nhận cột theo tiêu đề, bỏ dòng Tổng cộng', () => {
    const r = parsePoPaste(
      tsv([
        ['Mã VT', 'Tên hàng hóa', 'ĐVT', 'Số lượng', 'Đơn giá', 'Thành tiền', 'Ghi chú'],
        ['NK-0012', 'Vít 4x15 đuôi cá', 'Con', '13.596', '250', '3.399.000', '28 bì'],
        ['', 'Long đền nhựa 6x16 đen', 'Con', '500', '120', '60.000', ''],
        ['', 'Tổng cộng', '', '', '', '3.459.000', ''],
      ]),
    )
    expect(r.headerDetected).toBe(true)
    expect(r.lines).toHaveLength(2)
    expect(r.skipped).toBe(1)
    expect(r.lines[0]).toEqual({
      name: 'Vít 4x15 đuôi cá',
      code: 'NK-0012',
      qty: 13596,
      price: 250,
      note: '28 bì',
      unit: 'Con',
      amount: 3_399_000,
    })
    expect(r.total).toBe(3_459_000)
    // Thành tiền chỉ để ĐỐI CHIẾU — tiền đơn app tự tính. ĐVT chỉ đọc để cảnh báo lệch.
    expect(r.lines[1].code).toBeNull()
  })

  it('không có cột ĐVT thì dòng không mang thuộc tính unit', () => {
    const r = parsePoPaste(
      tsv([
        ['Tên vật tư', 'SL'],
        ['Tán rút 6', '2.300'],
      ]),
    )
    expect(r.lines[0]).toEqual({ name: 'Tán rút 6', code: null, qty: 2300, price: null, note: null }) // prettier-ignore
    expect('unit' in r.lines[0]).toBe(false)
  })

  it('tiêu đề viết kiểu khác vẫn nhận ("SL", "Giá")', () => {
    const r = parsePoPaste(
      tsv([
        ['Tên vật tư', 'SL', 'Giá'],
        ['Sơn xám cát ngoài trời', '200', '81.000'],
      ]),
    )
    expect(r.headerDetected).toBe(true)
    expect(r.lines[0]).toMatchObject({
      name: 'Sơn xám cát ngoài trời',
      qty: 200,
      price: 81000,
    })
  })
})

describe('parsePoPaste — bảng KHÔNG tiêu đề (đoán cột)', () => {
  it('mã · tên · SL · giá — cột chữ dài nhất là tên, cột mã đứng trước', () => {
    const r = parsePoPaste(
      tsv([
        ['PTBDDW-02N', 'Mây dẹp cào xước màu nâu đỏ', '5.100', '35.000'],
        ['PTBDDW-03X', 'Mây dẹp cào xước màu xám', '3.400', '35.000'],
      ]),
    )
    expect(r.headerDetected).toBe(false)
    expect(r.lines).toHaveLength(2)
    expect(r.lines[0]).toMatchObject({
      code: 'PTBDDW-02N',
      name: 'Mây dẹp cào xước màu nâu đỏ',
      qty: 5100,
      price: 35000,
    })
  })

  it('chỉ tên + SL cũng chạy — giá để null chứ không bịa', () => {
    const r = parsePoPaste(tsv([['Kính trắng phun mờ 605x539x5mm', '500']]))
    expect(r.lines[0]).toMatchObject({ qty: 500, price: null })
  })

  it('dòng trống tên bị bỏ và ĐẾM vào skipped', () => {
    const r = parsePoPaste(
      tsv([
        ['Vít 4x15', '100', '250'],
        ['', '9', '9'],
      ]),
    )
    expect(r.lines).toHaveLength(1)
    expect(r.skipped).toBe(1)
  })

  it('quá trần thì cắt và đếm — không nuốt im lặng', () => {
    const rows = Array.from({ length: 5 }, (_, i) => [`Vật tư ${i}`, '1', '10'])
    const r = parsePoPaste(tsv(rows), 3)
    expect(r.lines).toHaveLength(3)
    expect(r.skipped).toBe(2)
  })
})

describe('sameUnit — chặn dán số đúng mà đơn vị sai', () => {
  it('cùng nghĩa thì bằng nhau, bất kể hoa thường / dấu / cách viết', () => {
    expect(sameUnit('Con', 'cái')).toBe(true)
    expect(sameUnit('Kg', 'kí')).toBe(true)
    expect(sameUnit('m³', 'M3')).toBe(true)
    expect(sameUnit('Cây', 'cay')).toBe(true)
  })
  it('khác nghĩa thì khác', () => {
    expect(sameUnit('kg', 'Cây')).toBe(false)
    expect(sameUnit('Bộ', 'cái')).toBe(false)
    expect(sameUnit('Tấm', 'm2')).toBe(false)
  })
  it('một bên trống thì không kết luận lệch', () => {
    expect(sameUnit(null, 'Cây')).toBe(true)
    expect(sameUnit('', 'Cây')).toBe(true)
  })
})

/*
 * TỜ THẬT 25/12/2026. Trước đó hộp dán không nhận "Tên sản phẩm" / "Đơn giá (VND)" nên
 * đoán cột: đọc GIÁ thành số lượng và SL thành giá (80.290 cái × 6đ), mất quy cách.
 */
describe('tờ Trung Nam 1/2026 — nệm, hai cột giá', () => {
  const to = [
    'CÔNG TY TNHH SX-TM HOÀNG GIA',
    'Số ĐH:\t1/2026- HG/TN',
    'STT\tMã SP\tSố PO\tTên sản phẩm\tVật liệu\tQuy cách\tĐVT\t"Đơn giá\n(USD)"\t"Đơn giá\n(VND)"\tSố lượng\tThành tiền (VND)\tGhi chú',
    '1\t1705778.P3\t31032193706\tNệm ghế Halli màu đen\tSpun 230gr\t435 x 420 x 50 mm\tCái\t-\t-\t20\t-\tHoàng Gia gởi nệm, chỉ thay lại PO',
    '2\t1705777.P3\t31032193706\tNệm ghế Halli màu hồng\tSpun 230gr\t435 x 420 x 50 mm\tCái\t3.1\t80.290\t6\t481.740\t',
    '7\t1708674.P18\t31032193706\tNệm bộ Halson\tPoly 230gr\t\tBộ\t77\t1.994.300\t3\t5.982.900\t',
    '\t\t\tTổng cộng\t\t\t\t\t\t29\t6.464.640\t',
    '\t\t\tVAT 10%\t\t\t\t\t\t\t646.464\t',
    '\t\t\tNgười lập\t\t\t\t\t\t\t\t',
  ].join('\r\n')

  it('đơn VND: lấy giá VND, đủ quy cách / vật liệu / mã SP, bỏ phần đầu và chân tờ', () => {
    const r = parsePoPaste(to, 100, { currency: 'VND' })
    expect(r.headerDetected).toBe(true)
    expect(r.lines).toHaveLength(3)
    expect(r.skipped).toBe(3)
    expect(r.total).toBe(6_464_640)
    expect(r.lines[1]).toMatchObject({
      name: 'Nệm ghế Halli màu hồng',
      product: '1705777.P3',
      grade: 'Spun 230gr',
      spec: '435 x 420 x 50 mm',
      unit: 'Cái',
      qty: 6,
      price: 80_290,
      amount: 481_740,
      note: 'Số PO 31032193706',
    })
  })
  it('giá "-" kèm thành tiền "-" là 0 đồng, không phải thiếu giá', () => {
    const l = parsePoPaste(to, 100, { currency: 'VND' }).lines[0]
    expect([l.qty, l.price]).toEqual([20, 0])
    expect(l.note).toBe('Số PO 31032193706 · Hoàng Gia gởi nệm, chỉ thay lại PO')
  })
  it('đơn USD: lấy cột giá USD', () => {
    expect(parsePoPaste(to, 100, { currency: 'USD' }).lines[1].price).toBe(3.1)
  })
  it('người dùng sửa vai cột thì theo người dùng', () => {
    const r = parsePoPaste(to, 100, { currency: 'VND', roles: { 7: 'price', 8: null } })
    expect(r.lines[1].price).toBe(3.1)
  })
})

describe('các kiểu tờ thật khác', () => {
  it('gỗ: có cả giá /m³ và giá /SP → mẫu tính theo m³ lấy giá m³, kèm m³/SP', () => {
    const r = parsePoPaste(
      tsv([
        ['STT', 'Hình ảnh', 'Mã SP', 'TÊN TV', 'Đvt', 'Số Lượng', 'Khối lượng Gỗ', 'Đơn giá /m3 tinh (USD)', 'Đơn Giá/ 1SP (USD)', 'Thành Tiền (USD)', 'Loại Gỗ'], // prettier-ignore
        ['1', '', '22060-217', 'Ghế 5 bậc Athos', 'cái', '1.200', '0.007', '1.500', '10.39', '12,471.48', 'Acacia FSC 100%'], // prettier-ignore
      ]),
      100,
      { currency: 'USD', giaQuyDoi: true },
    )
    expect(r.lines[0]).toMatchObject({ qty: 1200, price: 1500, pricePer: 'm3', m3: 0.007, amount: 12471.48, grade: 'Acacia FSC 100%' }) // prettier-ignore
  })
  it('tờ chỉ có giá USD mà đơn VND → không lấy giá, báo khác tiền', () => {
    const r = parsePoPaste(tsv([['Tên hàng', 'SL', 'Đơn giá (USD)'], ['Ghế', '2', '3.1']]), 100, { currency: 'VND' }) // prettier-ignore
    expect([r.lines[0].price, r.giaKhacTien, r.priceCurrency]).toEqual([
      null,
      true,
      'USD',
    ])
  })
  it('"SL đặt" thắng "SL đơn hàng"; "Tên chi tiết" là tên hàng, "Tên SP" là thuộc SP', () => {
    const r = parsePoPaste(tsv([['Tên SP', 'Tên chi tiết', 'SL đơn hàng', 'SL đặt'], ['Bộ Lidos', 'Pát đỡ', '100', '48']])) // prettier-ignore
    expect(r.lines[0]).toMatchObject({ name: 'Pát đỡ', forProduct: 'Bộ Lidos', qty: 48 })
  })
  it('không tiêu đề nhưng có thành tiền: tìm SL × giá = tiền, cột có số lẻ là giá', () => {
    const r = parsePoPaste(tsv([['Nệm hồng', '3.1', '6', '18.6'], ['Nệm tựa', '7.1', '4', '28.4']])) // prettier-ignore
    expect(r.lines[0]).toMatchObject({ qty: 6, price: 3.1, amount: 18.6 })
  })
  it('"Vật tư…", "Cổng sắt", "Tông đơ" là hàng, không phải dòng VAT / tổng', () => {
    const r = parsePoPaste(tsv([['Tên hàng', 'SL'], ['Vật tư phụ', '1'], ['Cổng sắt', '2'], ['Tông đơ', '3'], ['Cộng tiền hàng', '']])) // prettier-ignore
    expect([r.lines.length, r.skipped]).toEqual([3, 1])
  })
  it('số nhỏ hơn 1 không bị coi là nhóm nghìn; bỏ ký hiệu tiền', () => {
    expect(['0.007', '0,253', '80.290 đ', '$3.1', '12 con'].map(parsePasteNumber)).toEqual([0.007, 0.253, 80290, 3.1, null]) // prettier-ignore
  })
  it('ô xuống dòng trong dấu nháy là một ô; dấu inch thì giữ nguyên', () => {
    expect(tachVungDan('"a\nb ""x"""\tc\r\n1/2"\t"d')).toEqual([['a b "x"', 'c'], ['1/2"', '"d']]) // prettier-ignore
  })
})
