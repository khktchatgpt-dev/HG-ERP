import { describe, expect, it } from 'vitest'
import {
  fieldOfHeader,
  isBlocking,
  lineNote,
  lsxCodeFrom,
  fixShipYear,
  matchLine,
  matchLines,
  parentCodeOf,
  parentCodes,
  shipBeforeReceived,
  orderCodeOf,
  parseDateVn,
  parseNum,
  parseSheet,
  poOf,
  type ProductLite,
} from './lsx-tu-file'

/** Hàng lưới từ cặp "cột: giá trị" (A = 0). */
function row(cells: Record<string, string>): string[] {
  const out: string[] = []
  for (const [k, v] of Object.entries(cells)) out[k.charCodeAt(0) - 65] = v
  return Array.from(out, (x) => x ?? '')
}
const blank = (): string[] => []

/** Mẫu chuẩn 16 cột (LAURA 03): tiêu đề nhóm + "PO#" là hàng gộp ngang. */
const LAURA = [
  row({ J: 'Khách hàng:', K: 'LAURA' }),
  row({ J: 'Đơn hàng số:', K: 'Hàng bù (Spare parts) + thùng carton - 5 PO' }),
  row({ J: 'Ngày nhận:', K: '15.12.2026' }),
  blank(),
  row({ K: 'SỐ 03/26-27 HG- LAURA', L: 'SỐ 03/26-27 HG- LAURA' }),
  row({ A: 'STT', B: 'Hình ảnh sp', C: 'Mã SP', D: 'Tên tiếng anh', E: 'Tên tiếng việt', F: 'Tên khai hải quan (kế toán)', G: 'ĐVT', H: 'Số lượng', I: 'Mây', J: 'Nệm', K: 'Sơn', L: 'Kính', M: 'Gỗ', N: 'Đóng gói', O: 'Thời gian xuất', P: 'Note' }), // prettier-ignore
  row({ A: 'STT', B: 'Hình ảnh sp', C: 'Mã SP', D: 'Tên tiếng anh', E: 'Tên tiếng việt', F: 'Tên khai hải quan (kế toán)', G: 'ĐVT', H: 'Số lượng', I: 'Mây', J: 'Nệm', K: 'Sơn', L: 'Kính', M: 'Gỗ', N: 'Đóng gói', O: 'Thời gian xuất', P: 'Note' }), // prettier-ignore
  row({ B: 'HÀNG BÙ HALI - HALSTON', C: 'HÀNG BÙ HALI - HALSTON' }),
  row({ B: 'PO#31032193706', C: 'PO#31032193706' }),
  row({ A: '1', B: 'Hali Rope Chair', C: '1705778.P1', D: 'Hali Rope Chair, Black - HG - Seat frame', E: 'Khung ngồi - Ghế Hali dây dù màu đen', G: 'Cái', H: '20', K: 'Sơn đen', O: '2027-01-06' }), // prettier-ignore
  row({ A: '2', C: '1705778.P3', E: 'Nệm ngồi - Ghế Hali', G: 'cái', H: '20', J: 'Màu đen', O: 'xác nhận sau' }), // prettier-ignore
  row({ B: 'THÙNG CARTON HALI ROPE STOOL', C: 'THÙNG CARTON HALI ROPE STOOL' }),
  row({ B: 'PO#31032193826 ', C: 'PO#31032193826 ' }),
  row({ A: '1', C: '1709725.11', E: 'Thùng carton - Đôn Hali', G: 'thùng', H: '450', O: '06/01/2027' }), // prettier-ignore
  row({ B: 'Tổng hàng bù (chi tiết):', C: 'Tổng hàng bù (chi tiết):', H: '490' }),
  row({ A: 'Nơi nhận :  Quản lý sản xuất' }),
]

/** Mẫu Bunnings: tiêu đề hai tầng, không cột mã, Textilen + Fabric, polywood / Sắt. */
const BUNNINGS = [
  row({ A: 'Ten Khách hàng', D: 'BUNNINGS', O: 'PO NO.:', P: 'SỐ: 05/26 - BUNNINGS' }),
  row({ A: 'Ngày phát hành: 05/12/2026' }),
  row({ A: 'STT', C: 'Hình ảnh sp', D: 'Tên SP/ diễn giải', E: 'Chi tiết mẫu swatches/ panel', F: 'Chi tiết mẫu swatches/ panel', M: 'ĐVT', N: 'Carton size', O: 'Packing', P: 'Số lượng', Q: 'Ngày yêu cầu /  giao hàng', R: 'Ghi Chú' }), // prettier-ignore
  row({ A: 'STT', B: 'Mô tả', C: 'Hình ảnh sp', D: 'Tên SP/ diễn giải', E: 'Kích thước mm', F: 'BOM', G: 'Gỗ', H: 'Sơn', I: 'polywood', J: 'Sắt', K: 'Textilen', L: 'Fabric', M: 'ĐVT', N: 'Carton size', O: 'Packing', P: 'Số lượng', Q: 'Ngày yêu cầu /  giao hàng', R: 'Ghi Chú' }), // prettier-ignore
  row({ A: '1', D: 'Ghế Rhone Dining Chair\nKhung nhôm, tay ghế gỗ', E: '581 x 602 x 924', G: 'Tay vịn gỗ Bạch Đàn solid', H: 'Đen', J: 'Sắt mạ', L: 'Vải textline', M: 'Cái', P: '6', Q: '2027-01-05', R: 'Màu đẹp' }), // prettier-ignore
  row({ A: '2', D: 'Bàn Coffee Rhone Timber\nKhung nhôm, mặt bàn gỗ', E: '650 x 1245 x 420', M: 'Cái', P: '2', Q: '2027-01-05' }), // prettier-ignore
  blank(),
  row({ A: 'Ghi chú:' }),
  row({ C: 'Yêu cầu màu đúng mẫu' }),
]

/** Mẫu ROSCO: PO + khách mua trên từng dòng, hàng "Total Cube" chen giữa. */
const ROSCO = [
  row({ A: 'Tên khách hàng: Rosco', N: 'SỐ 01/26 - Rosco' }),
  row({ A: 'STT', B: 'KHÁCH HÀNG', C: 'SỐ PO', D: 'HÌNH ẢNH', E: "Customer's SKU", F: 'MÔ TẢ', G: 'FINISH', H: 'CBM', I: 'Đóng gói', J: 'Mây/Vải', K: 'SỐ LƯỢNG', L: 'TOTAL CBM', M: 'THỜI GIAN GIAO HÀNG', N: 'GHI CHÚ' }), // prettier-ignore
  row({ A: '1', B: 'PAPAYA 138', C: 'PT-138-155-HG', E: 'H23-S203', F: 'New Chelsea Armchair', G: 'Aluminium Frame', H: '0.335', I: '2 cái/thùng', J: 'H5286B', K: '168', L: '56.28', M: '2026-11-20', N: 'Theo mẫu' }), // prettier-ignore
  row({ A: '1', B: 'PAPAYA 138', C: 'PT-138-155-HG', K: 'Total Cube:', L: '68.04', M: '2026-11-20' }), // prettier-ignore
  row({ A: '2', B: 'PAPAYA 138', C: 'PT-138-156-HG', E: 'H23-S203', F: 'New Chelsea Armchair', K: '144', M: ' 11/01/27' }), // prettier-ignore
]

describe('fieldOfHeader', () => {
  it.each([
    ['Mã SP', 'code'],
    ["Customer's SKU", 'code'],
    ['Tên SP/ diễn giải', 'name_vi'],
    ['Tên khai hải quan (kế toán)', 'name_customs'],
    ['MÔ TẢ', 'name_foreign'],
    ['Mây/Vải', 'may'],
    ['Fabric', 'nem'],
    ['TOTAL CBM', 'skip'],
    ['CBM', 'cbm'],
    ['BOM', 'skip'],
    ['Ngày yêu cầu /  giao hàng', 'ship'],
    ['polywood', 'other'],
    ['SỐ PO', 'po'],
  ])('%s → %s', (h, f) => expect(fieldOfHeader(h)).toBe(f))
  it('tiêu đề lạ → null', () => expect(fieldOfHeader('Hệ số quy đổi')).toBeNull())
})

describe('hàm nhỏ', () => {
  it('parseDateVn', () => {
    expect(parseDateVn('15.12.2026')).toBe('2026-12-15')
    expect(parseDateVn(' 11/01/27')).toBe('2027-01-11')
    expect(parseDateVn('2027-01-06')).toBe('2027-01-06')
    expect(parseDateVn('31/02/2027')).toBeNull()
    expect(parseDateVn('xác nhận sau')).toBeNull()
  })
  it('parseNum theo luật số VN', () => {
    expect(parseNum('1.390')).toBe(1390)
    expect(parseNum('0.335')).toBe(0.335)
    expect(parseNum('0,335')).toBe(0.335)
    expect(parseNum('Total Cube:')).toBeNull()
  })
  it('poOf không nhầm "polywood"', () => {
    expect(poOf('PO#31032193706')).toBe('31032193706')
    expect(poOf('PO: 4500-12')).toBe('4500-12')
    expect(poOf('Polywood mặt bàn')).toBeNull()
  })
  it('lsxCodeFrom', () => {
    expect(lsxCodeFrom('SỐ: 05/26 - BUNNINGS')).toBe('05/26 - BUNNINGS')
    expect(lsxCodeFrom('SỐ 03/26-27 HG- LAURA')).toBe('03/26-27 HG- LAURA')
  })
  it('orderCodeOf: PO, không PO một nhóm, không PO nhiều nhóm', () => {
    const g = { title: '', po: '', buyer: '' }
    expect(orderCodeOf({ ...g, po: '3103' }, 0, 2, 'L')).toBe('3103')
    expect(orderCodeOf(g, 0, 1, 'L')).toBe('L')
    expect(orderCodeOf(g, 2, 3, 'L')).toBe('L-3')
  })
})

describe('parseSheet', () => {
  it('mẫu chuẩn LAURA: nhóm theo tiêu đề + PO#, bỏ hàng tổng và nơi nhận', () => {
    const s = parseSheet(LAURA)
    expect(s.fatal).toBeNull()
    expect(s.header_row).toBe(7)
    expect(s.head).toEqual({
      customer_text: 'LAURA',
      lsx_text: 'SỐ 03/26-27 HG- LAURA',
      received_date: '2026-12-15',
    })
    expect(s.groups).toEqual([
      { title: 'HÀNG BÙ HALI - HALSTON', po: '31032193706', buyer: '' },
      { title: 'THÙNG CARTON HALI ROPE STOOL', po: '31032193826', buyer: '' },
    ])
    expect(s.lines.map((l) => [l.row, l.group, l.code, l.qty, l.unit])).toEqual([
      [10, 0, '1705778.P1', 20, 'cái'],
      [11, 0, '1705778.P3', 20, 'cái'],
      [14, 1, '1709725.11', 450, 'thùng'],
    ])
    expect(s.lines[0].specs).toEqual({ son: 'Sơn đen' })
    expect(s.lines[1]).toMatchObject({ ship_date: null, ship_text: 'xác nhận sau' })
    expect(lineNote(s.lines[1])).toBe('Thời gian xuất: xác nhận sau')
    expect(s.lines[2].ship_date).toBe('2027-01-06')
    expect(s.columns.every((c) => c.field !== null)).toBe(true)
  })

  it('mẫu Bunnings: tiêu đề hai tầng, ghép Textilen + Fabric, cột phụ vào Note', () => {
    const s = parseSheet(BUNNINGS)
    expect(s.fatal).toBeNull()
    expect(s.head.customer_text).toBe('BUNNINGS')
    expect(s.head.received_date).toBe('2026-12-05')
    expect(lsxCodeFrom(s.head.lsx_text)).toBe('05/26 - BUNNINGS')
    expect(s.groups).toEqual([{ title: '', po: '', buyer: '' }])
    expect(s.lines).toHaveLength(2)
    const l = s.lines[0]
    expect(l.name_vi).toBe('Ghế Rhone Dining Chair Khung nhôm, tay ghế gỗ')
    expect(l.specs).toEqual({
      go: 'Tay vịn gỗ Bạch Đàn solid',
      son: 'Đen',
      nem: 'Vải textline',
    })
    expect(lineNote(l)).toBe('Kích thước: 581 x 602 x 924\nSắt: Sắt mạ\nMàu đẹp')
    const byField = Object.fromEntries(s.columns.map((c) => [c.header, c.field]))
    expect(byField['BOM']).toBe('skip')
    expect(byField['Carton size']).toBe('skip')
  })

  it('mẫu ROSCO: PO trên từng dòng → nhóm theo PO, bỏ hàng Total Cube', () => {
    const s = parseSheet(ROSCO)
    expect(s.head.customer_text).toBe('Rosco')
    expect(s.groups).toEqual([
      { title: '', po: 'PT-138-155-HG', buyer: 'PAPAYA 138' },
      { title: '', po: 'PT-138-156-HG', buyer: 'PAPAYA 138' },
    ])
    expect(s.lines.map((l) => [l.group, l.code, l.qty, l.ship_date])).toEqual([
      [0, 'H23-S203', 168, '2026-11-20'],
      [1, 'H23-S203', 144, '2027-01-11'],
    ])
    expect(s.lines[0]).toMatchObject({ cbm: 0.335, packing: '2 cái/thùng', specs: { may: 'H5286B' } }) // prettier-ignore
    expect(lineNote(s.lines[0])).toBe('FINISH: Aluminium Frame\nTheo mẫu')
  })

  it('tờ sai mẫu → báo thiếu tiêu đề', () => {
    const s = parseSheet([row({ A: 'Bảng chấm công' }), row({ A: 'Tên', B: 'Ngày' })])
    expect(s.fatal).toMatch(/Không tìm thấy hàng tiêu đề/)
  })
})

describe('matchLine', () => {
  const P = (p: Partial<ProductLite> & { id: string }): ProductLite => ({
    code: '',
    name: '',
    customer_item_code: null,
    description_en: null,
    own: true,
    ...p,
  })
  const line = (x: Partial<ReturnType<typeof parseSheet>['lines'][number]>) => ({
    ...parseSheet(BUNNINGS).lines[0],
    code: '',
    ...x,
  })
  const prods = [
    P({
      id: 'a',
      code: 'CH0247HG-AL',
      name: 'Ghế Rhone Dining Chair Khung nhôm, tay ghế gỗ',
    }),
    P({
      id: 'b',
      code: 'TB0291HG-AL',
      name: 'Bàn Coffee Rhone Timber Khung nhôm, mê ngồi gỗ',
    }),
    P({ id: 'c', code: 'CH0213HG-IR', customer_item_code: '1705777' }),
    P({ id: 'd', code: 'X1', customer_item_code: 'H23-S203', own: false }),
    P({ id: 'e', code: 'X2', customer_item_code: 'H23-S203', own: false }),
    P({
      id: 'f',
      code: 'ZZ',
      name: 'Ghế Rhone Dining Chair Khung nhôm, tay ghế gỗ',
      own: false,
    }),
  ]
  it('mã HG / mã khách khớp đúng một hồ sơ', () => {
    expect(matchLine(line({ code: 'ch0247hg-al' }), prods)).toMatchObject({ status: 'ok', how: 'ma', product_id: 'a' }) // prettier-ignore
    expect(matchLine(line({ code: '1705777' }), prods)).toMatchObject({ status: 'ok', product_id: 'c' }) // prettier-ignore
  })
  it('mã khách trùng hai hồ sơ → nhiều, không đoán; mã lạ không lùi sang tên', () => {
    const m = matchLine(line({ code: 'H23-S203' }), prods)
    expect(m).toMatchObject({ status: 'many', product_id: null, candidates: ['d', 'e'] })
    expect(isBlocking(m)).toBe(true)
    expect(matchLine(line({ code: '1705778.P1' }), prods).status).toBe('none')
  })
  it('không mã → theo tên, chỉ hồ sơ của đúng khách', () => {
    expect(matchLine(line({}), prods)).toMatchObject({ status: 'ok', how: 'ten', product_id: 'a' }) // prettier-ignore
  })
  it('tên khác chữ nhưng bốn chữ đầu trùng một hồ sơ → cần xem, không chặn', () => {
    const m = matchLine(line({ name_vi: 'Bàn Coffee Rhone Timber Khung nhôm, mặt bàn gỗ' }), prods) // prettier-ignore
    expect(m).toMatchObject({ status: 'review', product_id: 'b' })
    expect(isBlocking(m)).toBe(false)
  })
  it('Sale chọn tay thắng mọi luật', () => {
    expect(matchLine(line({ code: '1705778.P1' }), prods, 'c')).toMatchObject({ status: 'ok', how: 'chon', product_id: 'c' }) // prettier-ignore
  })
})

describe('PO kèm ghi chú', () => {
  it('"PO#3103 (PI 26)" → PO 3103, ghi chú theo tiêu đề nhóm', () => {
    const s = parseSheet([
      row({ A: 'STT', C: 'Mã SP', E: 'Tên tiếng việt', H: 'Số lượng' }),
      row({ B: 'HÀNG BÙ IMANI' }),
      row({ B: 'PO#31032193880 (PI 26/26-27HG-LAURA)' }),
      row({ A: '1', C: '1705198.P12', E: 'Nệm tựa', H: '4' }),
    ])
    expect(s.groups).toEqual([
      { title: 'HÀNG BÙ IMANI (PI 26/26-27HG-LAURA)', po: '31032193880', buyer: '' },
    ])
  })
})

describe('B3 · chi tiết của bộ', () => {
  const P = (p: Partial<ProductLite> & { id: string }): ProductLite => ({
    code: '',
    name: '',
    customer_item_code: null,
    description_en: null,
    own: true,
    ...p,
  })
  const L = (row: number, code: string, ship = '2027-01-06') => ({
    ...parseSheet(BUNNINGS).lines[0],
    row,
    code,
    ship_date: ship,
    ship_text: ship,
  })
  const prods = [
    P({ id: 'g1', code: 'CH0302HG-IR', customer_item_code: '1705778' }),
    P({ id: 'g2', code: 'CH0213HG-IR', customer_item_code: '1705777.11' }),
    P({ id: 'g3', code: 'TB0212HG-IR', customer_item_code: '1705703' }),
    P({ id: 'h1', code: 'CH0304HG-XX', customer_item_code: '1709725' }),
    P({ id: 'm1', code: 'A', customer_item_code: '1708000' }),
    P({ id: 'm2', code: 'B', customer_item_code: '1708000' }),
  ]

  it('mã gốc: chỉ dạng "gốc.xxx" một dấu chấm', () => {
    expect(parentCodeOf('1705778.P1')).toBe('1705778')
    expect(parentCodeOf('1705778.FIX')).toBe('1705778')
    expect(parentCodeOf('1705778')).toBeNull()
    expect(parentCodeOf('H23-S201/4S-GLT')).toBeNull()
    expect(parentCodes([L(1, '1705778.P1'), L(2, '1705778.P2'), L(3, 'X')])).toEqual(['1705778']) // prettier-ignore
  })

  it('gốc theo mã khách → gốc.11 → lệnh trước', () => {
    const ctx = { learned: { '1708431': 'g3' } }
    const [a, b, c] = matchLines([L(14, '1705778.P1'), L(18, '1705777.P3'), L(35, '1708431.P1')], prods, {}, ctx) // prettier-ignore
    expect([a.status, a.how, a.product_id, a.parent]).toEqual(['ok', 'ma', 'g1', '1705778'])
    expect([b.how, b.product_id]).toEqual(['ma11', 'g2'])
    expect([c.how, c.product_id]).toEqual(['lenh', 'g3'])
  })

  it('cả mã khớp hồ sơ → SP nguyên chiếc, không phải chi tiết', () => {
    const m = matchLine(L(1, '1705777.11'), prods)
    expect([m.status, m.how, m.product_id, m.parent]).toEqual(['ok', 'ma', 'g2', null])
  })

  it('"1709725.11" (thùng carton) mà hồ sơ mang 1709725 → chi tiết của CH0304', () => {
    const m = matchLine(L(170, '1709725.11'), prods)
    expect([m.product_id, m.parent]).toEqual(['h1', '1709725'])
  })

  it('không ra gốc → chặn; Sale chọn MỘT lần cho cả nhóm', () => {
    const ls = [L(88, '1708999.P1'), L(89, '1708999.P2')]
    expect(matchLines(ls, prods).every(isBlocking)).toBe(true)
    const ok = matchLines(ls, prods, {}, { chosenParent: { '1708999': 'g1' } })
    expect(ok.map((m) => [m.how, m.product_id])).toEqual([['chon', 'g1'], ['chon', 'g1']]) // prettier-ignore
  })

  it('gốc khớp hai hồ sơ → không đoán', () => {
    const m = matchLine(L(1, '1708000.P1'), prods)
    expect([m.status, m.candidates]).toEqual(['many', ['m1', 'm2']])
  })

  it('ngày xuất trước ngày nhận: cảnh báo, sửa năm khi Sale bấm', () => {
    const ls = [L(49, '1708432.P4', '2026-01-06'), L(46, '1708432.P1')]
    expect(ls.map((l) => shipBeforeReceived(l, '2026-12-15'))).toEqual([true, false])
    expect(fixShipYear(ls, '2026-12-15').map((l) => l.ship_date)).toEqual(['2027-01-06', '2027-01-06']) // prettier-ignore
    expect(shipBeforeReceived(ls[0], null)).toBe(false)
  })
})
