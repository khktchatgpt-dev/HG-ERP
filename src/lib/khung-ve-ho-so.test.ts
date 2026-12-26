import { describe, expect, it } from 'vitest'
import { DEFAULT_ASSEMBLY_NAME } from './default-assembly'
import {
  boHopLe,
  chanKhungVeHoSo,
  vetKhung,
  xemKhungVeHoSo,
  type KvHoSo,
  type KvLenh,
} from './khung-ve-ho-so'

const lenh = (x: Partial<KvLenh> & { ten: string }): KvLenh => ({
  cum: null,
  vatLieu: null,
  a: null,
  b: null,
  day: null,
  dai: null,
  sl: 1,
  dvt: null,
  ...x,
})

const hoSo = (x: Partial<KvHoSo> & { id: string; ten: string }): KvHoSo => ({
  cum: null,
  vatLieu: null,
  a: null,
  b: null,
  day: null,
  dai: null,
  sl: 1,
  ...x,
})

const xem = (l: KvLenh[], h: KvHoSo[], khoa = false) =>
  xemKhungVeHoSo({ lenh: l, hs: h, coHoSo: true, khoa })

describe('xemKhungVeHoSo', () => {
  it('hai phía giống nhau thì không ghi gì', () => {
    const kq = xem(
      [
        lenh({
          ten: 'Chân trước',
          cum: 'Cụm chân',
          a: 40,
          b: 40,
          day: 1.2,
          dai: 625,
          sl: 2,
        }),
      ],
      [
        hoSo({
          id: 'p1',
          ten: 'chân  trước',
          cum: 'cụm chân',
          a: 40,
          b: 40,
          day: 1.2,
          dai: 625,
          sl: 2,
        }),
      ],
    )
    expect(kq.dem).toEqual({ moi: 0, doi: 0, giu: 1, chiHoSo: 0 })
    expect(kq.ghi).toEqual({ them: [], sua: [] })
    expect(kq.chan).toBeNull()
  })

  it('tên chỉ khác cách gõ quanh dấu gạch, dấu cộng thì vẫn là một dòng', () => {
    const kq = xem(
      [lenh({ ten: 'Pat LK chân U -mặt bàn' }), lenh({ ten: 'Chân trước+chân sau' })],
      [
        hoSo({ id: 'p1', ten: 'Pat LK chân U - mặt bàn' }),
        hoSo({ id: 'p2', ten: 'Chân trước + chân sau' }),
      ],
    )
    expect(kq.dem).toEqual({ moi: 0, doi: 0, giu: 2, chiHoSo: 0 })
    // Khác chữ thì không đoán: "mê chân sau" không phải "mê-chân sau".
    const khac = xem(
      [lenh({ ten: 'Pat lk mê chân sau' })],
      [hoSo({ id: 'p1', ten: 'Pat LK mê-chân sau' })],
    )
    expect(khac.dem).toMatchObject({ moi: 1, chiHoSo: 1 })
  })

  it('dòng khớp chỉ sửa ô lệch, câu nói rõ từ đâu sang đâu', () => {
    const kq = xem(
      [lenh({ ten: 'Giằng chân', a: 20, b: 40, day: 1, dai: 447, sl: 2, vatLieu: 'ir' })],
      [
        hoSo({
          id: 'p1',
          ten: 'Giằng chân',
          a: 20,
          b: 40,
          day: 0.9,
          dai: 450,
          sl: 2,
          vatLieu: 'IR',
        }),
      ],
    )
    expect(kq.ghi.sua).toEqual([
      { id: 'p1', patch: { wall_thickness_mm: 1, cut_length_mm: 447 } },
    ])
    expect(kq.dong[0]).toMatchObject({
      kieu: 'doi',
      doi: ['tiết diện 20×40×0,9 → 20×40×1', 'dài 450 → 447'],
    })
  })

  it('ô lệnh để trống hoặc bằng 0 thì không đụng ô hồ sơ', () => {
    const kq = xem(
      [lenh({ ten: 'Bịt chân', sl: 4 })],
      [
        hoSo({
          id: 'p1',
          ten: 'Bịt chân',
          a: 1,
          b: 40,
          day: 1,
          dai: 40,
          sl: 4,
          vatLieu: 'IR',
        }),
      ],
    )
    expect(kq.dem.giu).toBe(1)
    expect(kq.ghi.sua).toEqual([])

    const khong = xem(
      [lenh({ ten: 'Bịt chân', a: 0, dai: 0, sl: 0 })],
      [hoSo({ id: 'p1', ten: 'Bịt chân', a: 1, b: 40, dai: 40, sl: 4 })],
    )
    expect(khong.ghi.sua).toEqual([])
  })

  it('điền ô hồ sơ đang trống: số chi tiết, vật liệu, cụm', () => {
    const kq = xem(
      [lenh({ ten: 'Tay vịn', cum: 'Cụm tay', sl: 2, vatLieu: 'AL' })],
      [hoSo({ id: 'p1', ten: 'Tay vịn', sl: null })],
    )
    expect(kq.ghi.sua).toEqual([
      { id: 'p1', patch: { qty: 2, material_kind: 'AL', cluster_name: 'Cụm tay' } },
    ])
    expect(kq.dong[0].doi).toEqual([
      'số chi tiết (trống) → 2',
      'vật liệu (trống) → Nhôm',
      'cụm (trống) → Cụm tay',
    ])
  })

  it('ô vật liệu gõ chữ lạ coi như để trống, không ghi vào hồ sơ', () => {
    const kq = xem(
      [lenh({ ten: 'Tay vịn', vatLieu: 'HỘP' }), lenh({ ten: 'Nan', vatLieu: 'tròn' })],
      [hoSo({ id: 'p1', ten: 'Tay vịn', vatLieu: 'AL' })],
    )
    expect(kq.ghi.sua).toEqual([])
    expect(kq.ghi.them[0].material_kind).toBeNull()
  })

  it('cụm mặc nhiên của bảng phẳng không phải cụm của hồ sơ', () => {
    const kq = xem(
      [lenh({ ten: 'Nan ngồi', cum: DEFAULT_ASSEMBLY_NAME })],
      [hoSo({ id: 'p1', ten: 'Nan ngồi', cum: 'Cụm mê' })],
    )
    expect(kq.dem.giu).toBe(1)
    const them = xem([lenh({ ten: 'Nan tựa', cum: DEFAULT_ASSEMBLY_NAME })], [])
    expect(them.ghi.them[0].cluster_name).toBeNull()
  })

  it('ghép tên + cụm trước: dòng đổi cụm không lấy mất dòng khớp hẳn của dòng sau', () => {
    const kq = xem(
      [
        lenh({ ten: 'Chân sau', cum: 'Cụm tựa', sl: 2 }),
        lenh({ ten: 'Chân sau', cum: 'Cụm tay', sl: 2 }),
      ],
      [hoSo({ id: 'tay', ten: 'Chân sau', cum: 'Cụm tay', sl: 4 })],
    )
    // Dòng thứ hai khớp cả tên lẫn cụm nên nhận dòng hồ sơ; dòng đầu là dòng mới.
    expect(kq.dong.map((d) => d.kieu)).toEqual(['moi', 'doi'])
    expect(kq.ghi.sua).toEqual([{ id: 'tay', patch: { qty: 2 } }])
    expect(kq.ghi.them).toHaveLength(1)
    expect(kq.ghi.them[0]).toMatchObject({
      part_name: 'Chân sau',
      cluster_name: 'Cụm tựa',
    })
  })

  it('cùng tên khác cụm thì sửa cụm của dòng hồ sơ, không thêm dòng', () => {
    const kq = xem(
      [lenh({ ten: 'Viền mê', cum: 'Cụm mê ngồi' })],
      [hoSo({ id: 'p1', ten: 'Viền mê', cum: 'Cụm khung' })],
    )
    expect(kq.ghi).toEqual({
      them: [],
      sua: [{ id: 'p1', patch: { cluster_name: 'Cụm mê ngồi' } }],
    })
    expect(kq.dong[0].doi).toEqual(['cụm Cụm khung → Cụm mê ngồi'])
  })

  it('xưởng tách dòng Kỹ thuật gộp: hai dòng thêm, dòng gộp được KỂ RA chứ không xoá', () => {
    const kq = xem(
      [
        lenh({ ten: 'Chân trước', a: 40, b: 40, day: 1.2, dai: 624, sl: 2, dvt: 'cái' }),
        lenh({ ten: 'Chân sau', a: 20, b: 30, day: 1, dai: 624, sl: 2 }),
      ],
      [
        hoSo({
          id: 'gop',
          ten: 'Chân trước + chân sau',
          a: 40,
          b: 40,
          day: 1.2,
          dai: 625,
          sl: 4,
        }),
      ],
    )
    expect(kq.dem).toEqual({ moi: 2, doi: 0, giu: 0, chiHoSo: 1 })
    expect(kq.chiHoSo).toEqual([
      {
        id: 'gop',
        ten: 'Chân trước + chân sau',
        cum: null,
        quyCach: '40×40×1,2 · dài 625',
        sl: 4,
      },
    ])
    expect(kq.ghi.them[0]).toEqual({
      part_name: 'Chân trước',
      cluster_name: null,
      material_kind: null,
      dim_a_mm: 40,
      dim_b_mm: 40,
      wall_thickness_mm: 1.2,
      cut_length_mm: 624,
      qty: 2,
      unit: 'cái',
    })
    expect(kq.dong[0].doi).toEqual(['40×40×1,2 · dài 624', '2 chi tiết / sản phẩm'])
  })

  it('trùng tên + cụm thì ghép theo thứ tự, dòng dư là dòng mới', () => {
    const kq = xem(
      [
        lenh({ ten: 'Pát', dai: 60 }),
        lenh({ ten: 'Pát', dai: 90 }),
        lenh({ ten: 'Pát', dai: 100 }),
      ],
      [hoSo({ id: 'a', ten: 'Pát', dai: 60 }), hoSo({ id: 'b', ten: 'Pát', dai: 65 })],
    )
    expect(kq.dong.map((d) => d.kieu)).toEqual(['giu', 'doi', 'moi'])
    expect(kq.ghi.sua).toEqual([{ id: 'b', patch: { cut_length_mm: 90 } }])
  })

  it('dòng thêm chưa ghi số chi tiết vẫn thêm, và được đếm riêng', () => {
    const kq = xem([lenh({ ten: 'Pat LK', sl: null })], [])
    expect(kq.thieuSl).toBe(1)
    expect(kq.ghi.them[0].qty).toBeNull()
    expect(kq.dong[0].doi[1]).toBe('chưa ghi số chi tiết')
  })

  it('phiên đổi khi bảng chi tiết hoặc khung hồ sơ đổi, không đổi khi chỉ đổi thứ không ghi', () => {
    const l = [lenh({ ten: 'Chân', dai: 600 })]
    const h = [hoSo({ id: 'p1', ten: 'Chân', dai: 610 })]
    const goc = xem(l, h).phien
    expect(xem(l, h).phien).toBe(goc)
    expect(xem([lenh({ ten: 'Chân', dai: 601 })], h).phien).not.toBe(goc)
    expect(xem(l, [hoSo({ id: 'p1', ten: 'Chân', dai: 610, sl: 3 })]).phien).not.toBe(goc)
    // Đơn vị của dòng đã khớp không đi vào hồ sơ → không làm phiên đổi.
    expect(xem([lenh({ ten: 'Chân', dai: 600, dvt: 'cái' })], h).phien).toBe(goc)
  })
})

describe('chanKhungVeHoSo', () => {
  it('nói vướng gì theo thứ tự: chưa gắn hồ sơ → chưa có khung → hồ sơ khoá', () => {
    expect(chanKhungVeHoSo({ soDong: 0, coHoSo: false, khoa: true })).toMatch(
      /chưa gắn hồ sơ/,
    )
    expect(chanKhungVeHoSo({ soDong: 0, coHoSo: true, khoa: true })).toMatch(
      /chưa có dòng khung/,
    )
    expect(chanKhungVeHoSo({ soDong: 3, coHoSo: true, khoa: true })).toMatch(/đã khoá/)
    expect(chanKhungVeHoSo({ soDong: 3, coHoSo: true, khoa: false })).toBeNull()
  })

  it('bản xem trước mang câu chặn khi hồ sơ khoá', () => {
    expect(xem([lenh({ ten: 'Chân' })], [], true).chan).toMatch(/đã khoá/)
  })
})

describe('boHopLe', () => {
  const chiHoSo = [{ id: 'a' }, { id: 'b' }]
  it('nhận dòng đang chỉ hồ sơ có, bỏ trùng; không chọn gì là danh sách rỗng', () => {
    expect(boHopLe(chiHoSo, ['b', 'b'])).toEqual(['b'])
    expect(boHopLe(chiHoSo, [])).toEqual([])
  })
  it('có dòng không nằm trong danh sách chỉ hồ sơ có thì từ chối cả lượt', () => {
    expect(boHopLe(chiHoSo, ['a', 'x'])).toBeNull()
  })
})

describe('vetKhung', () => {
  it('không phụ thuộc thứ tự dòng, hoa thường, khoảng trắng; đổi số thì khác', () => {
    const a = [
      lenh({ ten: 'Chân trước', cum: 'Cụm chân', dai: 600 }),
      lenh({ ten: 'Tay', sl: 2 }),
    ]
    const b = [
      lenh({ ten: 'tay', sl: 2 }),
      lenh({ ten: 'chân  trước', cum: 'cụm chân', dai: 600 }),
    ]
    expect(vetKhung(a)).toBe(vetKhung(b))
    expect(
      vetKhung([lenh({ ten: 'Chân trước', cum: 'Cụm chân', dai: 601 }), a[1]]),
    ).not.toBe(vetKhung(a))
  })
})
