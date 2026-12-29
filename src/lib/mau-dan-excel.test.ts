import { describe, expect, it } from 'vitest'
import { cotMauDan } from './mau-dan-excel'
import { parsePoPaste } from './po-paste'
import { HAI_GIA } from './po-hai-gia'
import { PO_TEMPLATES } from './po-template'

const tsv = (rows: (string | number)[][]) => rows.map((r) => r.join('\t')).join('\n')

describe('file mẫu dán lại vào hộp Dán từ Excel', () => {
  for (const t of PO_TEMPLATES) {
    for (const tien of ['VND', 'USD']) {
      it(`${t} · ${tien}: mọi cột đúng vai, dòng ví dụ bị bỏ, dòng điền thật vào đủ`, () => {
        const cot = cotMauDan(t, tien)
        const that = cot.map((c) => (c.role === 'name' ? 'Hàng thật' : c.vd))
        const doc = parsePoPaste(
          tsv([cot.map((c) => c.header), cot.map((c) => c.vd), that]),
          100,
          { currency: tien, giaQuyDoi: !!HAI_GIA[t] },
        )
        expect(doc.cols.map((c) => c.role)).toEqual(cot.map((c) => c.role))
        expect(doc.giaKhacTien).toBe(false)
        expect(doc.lines).toHaveLength(1)
        const vd = (r: string) => cot.find((c) => c.role === r)?.vd
        expect(doc.lines[0]).toMatchObject({ name: 'Hàng thật', qty: vd('qty'), price: vd('price'), spec: vd('spec') }) // prettier-ignore
      })
    }
  }
  it('giá nhôm / sắt theo kg, gỗ / xốp theo m³, kính theo đơn vị', () => {
    const per = (t: (typeof PO_TEMPLATES)[number]) => {
      const cot = cotMauDan(t, 'VND')
      return parsePoPaste(tsv([cot.map((c) => c.header), cot.map((c) => (c.role === 'name' ? 'X' : c.vd))])).lines[0].pricePer // prettier-ignore
    }
    expect([per('aluminium'), per('metal_kg'), per('wood'), per('foam'), per('glass'), per('accessory')]).toEqual(['kg', 'kg', 'm3', 'm3', 'dvt', undefined]) // prettier-ignore
  })
  it('hàng thật có chữ "ví dụ" ở giữa tên không bị bỏ', () => {
    expect(parsePoPaste('Tên hàng\tSố lượng\nBảng ví dụ: mẫu\t2').lines).toHaveLength(1)
  })
})
