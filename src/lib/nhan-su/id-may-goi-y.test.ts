import { describe, expect, it } from 'vitest'
import { idCungNguoi } from '@/lib/cham-cong/id-cung-nguoi'
import { gomIdMay, xepIdMay } from './id-may-goi-y'

const g = (id: string, may: string, ma: string, ten: string, dau: string, cuoi: string) => ({ id, may, ma, ten, dau, cuoi, luot: 2 }) // prettier-ignore
const ds = [
  g('a', '.205', '5', 'Le Thi Xuan Binh', '2026-12-24', '2026-12-31'),
  g('b', '.205', '32', 'Tran Van Mau', '2026-12-24', '2026-12-31'),
  g('c', '.204', '32', 'Tran Van Mau', '2026-12-23', '2026-12-30'),
  g('d', '.201', '7048', 'TRAN VAN MAU', '2026-12-03', '2026-12-23'),
]

describe('chọn ID máy trong hộp Tuyển vào', () => {
  it('cùng ID cùng tên ở hai máy mới là một dòng, gộp lượt và khoảng ngày', () => {
    const r = gomIdMay(ds)
    expect(r.map((x) => x.ma)).toEqual(['5', '32', '7048'])
    expect(r[1]).toMatchObject({ ids: ['b', 'c'], may: ['.205', '.204'], luot: 4, dau: '2026-12-23', cuoi: '2026-12-31' }) // prettier-ignore
  })
  it('chọn 32 thì 7048 cùng tên lên ngay dưới; ô lọc không giấu ID đang chọn', () => {
    const r = gomIdMay(ds)
    expect(xepIdMay(r, ['b', 'c'], '', '').map((x) => x.ma)).toEqual(['32', '7048', '5'])
    expect(xepIdMay(r, [], 'Trần Văn Mẫu', '').map((x) => x.ma)).toEqual(['32', '7048', '5']) // prettier-ignore
    expect(xepIdMay(r, ['b', 'c'], '', 'binh').map((x) => x.ma)).toEqual(['32', '5'])
  })
})

describe('idCungNguoi — kéo theo máy kia', () => {
  const u = (id: string, ma: string, ten: string | null, nv: string | null = null) => ({ id, device_user_id: ma, name_on_device: ten, employee_id: nv }) // prettier-ignore
  it('chỉ dòng cùng ID, cùng tên, chưa có chủ', () => {
    const dus = [
      u('m5', '32', 'Tran Van Mau'),
      u('m4', '32', 'Trần Văn Mẫu'),
      u('cu', '32', 'VAN NAM'),
      u('chu', '32', 'Tran Van Mau', 'nv-1'),
      u('khac', '33', 'Tran Van Mau'),
    ]
    expect(idCungNguoi(dus, ['m5'])).toEqual(['m5', 'm4'])
  })
  it('máy không ghi tên thì không đoán', () => {
    expect(idCungNguoi([u('x', '9', null), u('y', '9', '')], ['x'])).toEqual(['x'])
  })
})
