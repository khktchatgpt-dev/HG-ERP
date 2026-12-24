import { describe, expect, it } from 'vitest'
import {
  gomKhung,
  laNhomKimLoai,
  nhanQuyCach,
  NHAN_CHUA_GHI_VAT_LIEU,
  type KhungDong,
} from './khung-quy-cach'

const dong = (p: Partial<KhungDong>): KhungDong => ({
  sp: 'sp1',
  slSp: 100,
  ten: 'Chân trước',
  cum: null,
  vatLieu: 'IR',
  a: 20,
  b: 40,
  day: 0.75,
  dai: 500,
  ctSp: 2,
  ...p,
})

describe('nhanQuyCach', () => {
  it('hộp: hai cạnh và độ dày', () => {
    expect(nhanQuyCach({ a: 20, b: 40, day: 0.75 })).toBe('20×40×0,75')
  })

  it('la, tấm: độ dày trùng một cạnh thì không lặp lại', () => {
    expect(nhanQuyCach({ a: 5, b: 40, day: 5 })).toBe('5×40')
    expect(nhanQuyCach({ a: 1.4, b: 445, day: 1.4 })).toBe('1,4×445')
  })

  it('giữ hai số lẻ của độ dày: 0,75 không thành 0,8', () => {
    expect(nhanQuyCach({ a: 16, b: 16, day: 0.75 })).toBe('16×16×0,75')
    expect(nhanQuyCach({ a: 16, b: 16, day: 0.8 })).toBe('16×16×0,8')
  })

  it('chưa ghi độ dày: chỉ hai cạnh', () => {
    expect(nhanQuyCach({ a: 16, b: 16, day: null })).toBe('16×16')
  })

  it('chỉ một cạnh (ống tròn): cạnh và độ dày', () => {
    expect(nhanQuyCach({ a: 25.4, b: null, day: 0.7 })).toBe('25,4×0,7')
    expect(nhanQuyCach({ a: null, b: 21, day: null })).toBe('21')
  })

  it('không có cạnh nào: rỗng', () => {
    expect(nhanQuyCach({ a: null, b: 0, day: 1 })).toBe('')
  })
})

describe('gomKhung', () => {
  it('cộng mét và số chi tiết của cùng quy cách qua nhiều sản phẩm', () => {
    const kq = gomKhung([
      dong({ sp: 'sp1', slSp: 100, ctSp: 2, dai: 500 }), // 200 cái × 0,5 m = 100 m
      dong({ sp: 'sp2', slSp: 50, ctSp: 4, dai: 1250, ten: 'Giằng' }), // 200 × 1,25 = 250 m
    ])
    expect(kq.dong).toBe(2)
    expect(kq.thieu).toEqual([])
    expect(kq.nhom).toHaveLength(1)
    const q = kq.nhom[0].quyCach[0]
    expect(kq.nhom[0].nhan).toBe('Sắt')
    expect(q.quyCach).toBe('20×40×0,75')
    expect(q.soLuong).toBe(400)
    expect(q.met).toBe(350)
    expect(q.daiMax).toBe(1250)
    expect(q.sp).toEqual(['sp1', 'sp2'])
  })

  it('cùng tiết diện khác vật liệu là hai nhóm; chưa ghi vật liệu đứng cuối', () => {
    const kq = gomKhung([
      dong({ vatLieu: null }),
      dong({ vatLieu: 'IR' }),
      dong({ vatLieu: 'al' }),
    ])
    expect(kq.nhom.map((n) => n.nhan)).toEqual(['Nhôm', 'Sắt', NHAN_CHUA_GHI_VAT_LIEU])
    expect(kq.nhom.map((n) => n.vatLieu)).toEqual(['AL', 'IR', null])
  })

  it('dòng thiếu tiết diện, thiếu dài, không có số lượng thì KHÔNG cộng vào mét', () => {
    const kq = gomKhung([
      dong({}),
      dong({ ten: 'Bịt chân', a: null, b: null, day: null, dai: null }),
      dong({ ten: 'Vòng tâm', dai: null }),
      dong({ ten: 'Tai', ctSp: 0 }),
    ])
    expect(kq.dong).toBe(4)
    expect(kq.dongThieu).toBe(3)
    expect(kq.nhom[0].quyCach).toHaveLength(1)
    expect(kq.nhom[0].quyCach[0].met).toBe(100)
    expect(kq.thieu.map((t) => [t.ten, t.lyDo, t.soLuong])).toEqual([
      ['Bịt chân', 'tiet_dien', 200],
      ['Vòng tâm', 'dai', 200],
      ['Tai', 'so_luong', 0],
    ])
  })

  it('quy cách xếp theo cạnh nhỏ tới lớn rồi tới độ dày', () => {
    const kq = gomKhung([
      dong({ a: 30, b: 30, day: 0.9 }),
      dong({ a: 20, b: 40, day: 1 }),
      dong({ a: 20, b: 20, day: 0.7 }),
      dong({ a: 20, b: 40, day: 0.75 }),
    ])
    expect(kq.nhom[0].quyCach.map((q) => q.quyCach)).toEqual([
      '20×20×0,7',
      '20×40×0,75',
      '20×40×1',
      '30×30×0,9',
    ])
  })

  it('chi tiết gộp theo sản phẩm + tên + dài; dài đứng trước', () => {
    const kq = gomKhung([
      // Cùng sản phẩm nằm trên hai dòng lệnh: bảng chi tiết có hai bản chép.
      dong({ slSp: 100, ten: 'Chân trước', dai: 500 }),
      dong({ slSp: 40, ten: 'chân trước ', dai: 500 }),
      dong({ slSp: 100, ten: 'Tay vịn', dai: 620, ctSp: 1 }),
    ])
    const q = kq.nhom[0].quyCach[0]
    expect(q.chiTiet.map((c) => [c.ten, c.dai, c.soLuong])).toEqual([
      ['Tay vịn', 620, 100],
      ['Chân trước', 500, 280],
    ])
    expect(q.soLuong).toBe(380)
    expect(q.met).toBe(202) // 100 × 0,62 + 280 × 0,5
  })

  it('la, tấm có thêm m² = mét × bề rộng; hộp thì không', () => {
    const kq = gomKhung([
      dong({ a: 1.4, b: 445, day: 1.4, dai: 400, ctSp: 1, slSp: 1000 }), // 400 m × 0,445
      dong({ a: 20, b: 40, day: 0.75 }),
      dong({ a: 16, b: 16, day: 16 }), // vuông đặc: không phải tấm
    ])
    const theoNhan = new Map(kq.nhom[0].quyCach.map((q) => [q.quyCach, q]))
    expect(theoNhan.get('1,4×445')?.met).toBe(400)
    expect(theoNhan.get('1,4×445')?.m2).toBe(178)
    expect(theoNhan.get('20×40×0,75')?.m2).toBeNull()
    expect(theoNhan.get('16×16')?.m2).toBeNull()
  })

  it('dòng chưa cộng được của cùng chi tiết trên nhiều dòng lệnh gộp một dòng', () => {
    const kq = gomKhung([
      dong({ ten: 'Bịt chân', a: null, b: null, slSp: 100, ctSp: 4 }),
      dong({ ten: 'Bịt chân', a: null, b: null, slSp: 50, ctSp: 4 }),
      dong({ sp: 'sp2', ten: 'Bịt chân', a: null, b: null, slSp: 10, ctSp: 4 }),
    ])
    expect(kq.dongThieu).toBe(3)
    expect(kq.thieu.map((t) => [t.sp, t.soLuong])).toEqual([
      ['sp1', 600],
      ['sp2', 40],
    ])
  })

  it('không có dòng nào: bảng rỗng', () => {
    expect(gomKhung([])).toEqual({ dong: 0, dongThieu: 0, nhom: [], thieu: [] })
  })
})

describe('laNhomKimLoai', () => {
  it('nhận ba nhóm sắt, nhôm, inox của danh mục; nhóm khác và trống thì không', () => {
    expect(laNhomKimLoai('Sắt thép - tôn - tấm')).toBe(true)
    expect(laNhomKimLoai(' Nhôm định hình - tấm ')).toBe(true)
    expect(laNhomKimLoai('Inox')).toBe(true)
    expect(laNhomKimLoai('Sơn - keo - hoá chất')).toBe(false)
    expect(laNhomKimLoai(null)).toBe(false)
  })
})
