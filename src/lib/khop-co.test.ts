import { describe, expect, it } from 'vitest'
import { deCu, duDauHieu, maDungCo, mauTimCo, tachCo, traiCo } from './khop-co'

const m = (name: string, spec: string | null = null, unit = 'Con') => ({ name, spec, unit }) // prettier-ignore
const chon = (to: [string, string?, string?], ds: ReturnType<typeof m>[]) => {
  const hang = { name: to[0], spec: to[1], unit: to[2] }
  return deCu(hang, maDungCo(hang, ds))?.name ?? null
}

describe('tachCo', () => {
  it('ba kiểu dấu nhân, đuôi mm / ly, cm về mm là một', () => {
    for (const s of ['6x15x13', '6×15×13', '6*15*13', '6 x 15 x 13 mm', 'M6x15x13ly'])
      expect(tachCo(s).cum).toEqual([['6', '15', '13']])
    expect(tachCo('19.5x7.5cm').cum).toEqual(tachCo('195 x 75').cum)
    expect(tachCo('5cm').so).toEqual(['50'])
    expect(tachCo('3 lớp').chu).toEqual(tachCo('3L').chu)
  })
})

describe('maDungCo + deCu', () => {
  const bulon = [m('Bulon 6x20x13, xi trắng', '6×20×13'), m('Bulon 6x25 xi trắng', '6×25')] // prettier-ignore
  it('cỡ ở cột quy cách vẫn khớp cỡ trong tên mã', () => {
    expect(chon(['Bulong xi trắng', '6*20*13'], bulon)).toBe('Bulon 6x20x13, xi trắng')
  })
  it('khác một số là không nhận, thiếu một số cũng không', () => {
    expect(chon(['Bulon xi trắng', '6x20x15'], bulon)).toBeNull()
    expect(chon(['Bulon xi trắng', '6x20'], bulon)).toBeNull()
  })
  it('độ dày ghi rời ghép được vào cụm cỡ', () => {
    expect(chon(['Thép tấm 3mm 1500x3000'], [m('Thép tấm 1500x3000x3mm'), m('Thép tấm 1500x3000x5mm')])).toBe('Thép tấm 1500x3000x3mm') // prettier-ignore
  })
  it('hai mã cùng hợp thì không tự chọn; tên sát hoặc đúng đơn vị thì chọn được', () => {
    const v = [m('Thanh V5 50x50x330 dày 3mm'), m('Thanh V5 50x50x330 dày 5mm')]
    expect(maDungCo({ name: 'Thanh V5', spec: '50x50x330' }, v)).toHaveLength(2)
    expect(chon(['Vít xi', '4x15'], [m('Vít 4x15 xi đen'), m('Vít 4x15 xi trắng')])).toBeNull() // prettier-ignore
    const dv = [m('Thép tấm 10x20', null, 'Kg'), m('Thép tấm 10x20 loại', null, 'Tấm')]
    expect(chon(['Thép tấm', '10x20', 'tấm'], dv)).toBe('Thép tấm 10x20 loại')
  })
  it('chỉ có chữ thì không đề cử; ký hiệu ba số trở lên thì được', () => {
    expect(duDauHieu(tachCo('Nệm ghế Halli màu tím'))).toBe(false)
    expect(chon(['H6229B'], [m('Dây mây bán nguyệt xám (H6229B)')])).toMatch(/H6229B/)
    expect(chon(['PL06-495'], [m('PL06- 495', '40x40x30')])).toBe('PL06- 495')
  })
})

it('mauTimCo: cỡ ghép bằng % để trúng cả 6x20, 6×20, "6 x 20"', () => {
  expect(mauTimCo('Bulon trắng', '6x20')).toEqual(['%bulon%', '%trang%', '%6%20%'])
  expect(mauTimCo('Khẩu trang')).toEqual([])
})

it('traiCo: khác cỡ hoặc mã chưa ghi cỡ', () => {
  expect(traiCo('650*100', m('Tấm lót 3L 650x100', '650x100 mm · 3 lớp'))).toBe(false)
  expect(traiCo('1500x3000x3', m('Thép tấm'))).toBe(true)
  expect(traiCo('màu đen', m('Thép tấm'))).toBe(false)
})
