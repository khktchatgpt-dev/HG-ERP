import { describe, expect, it } from 'vitest'
import { maChuaGhep } from './ma-chua-ghep'

const may = (id: string) => (id === 'd1' ? '.201' : '.203')
const du = (
  id: string,
  device_id: string,
  ma: string,
  ten: string,
  employee_id: string | null = null,
) => ({
  id,
  device_id,
  device_user_id: ma,
  name_on_device: ten,
  employee_id,
})
const nv = (id: string, code: string, full_name: string, active = true) => ({
  id,
  code,
  full_name,
  active,
})
const l = (device_id: string, ma: string, ngay: string) => ({
  device_id,
  device_user_id: ma,
  ngay,
})

describe('maChuaGhep', () => {
  const dus = [
    du('u1', 'd1', '7019', 'NGUYEN VAN DUC'),
    du('u2', 'd2', '7049', 'HO HIEP Y PHUONG'),
    du('u3', 'd2', '5021', 'QUOC PHUONG'),
    du('u4', 'd1', '1234', 'DA GHEP', 'nv-9'),
    du('u5', 'd1', '9999', 'KHONG QUET'),
  ]
  const nvs = [
    nv('nv-1', 'KCC-021', 'Hồ Hiệp Ý Phương'),
    nv('nv-2', '05021', 'Vương Quốc Phương'),
    nv('nv-3', '777', 'Trần Ý Phương', false),
  ]
  const luot = [
    l('d1', '7019', '2026-12-01'),
    l('d1', '7019', '2026-12-15'),
    l('d1', '7019', '2026-12-10'),
    l('d2', '7049', '2026-12-14'),
    l('d2', '5021', '2026-12-15'),
    l('d1', '1234', '2026-12-15'),
    l('d2', '7019', '2026-12-15'), // cùng số, máy khác, không có dòng máy → bỏ
  ]
  const r = maChuaGhep(dus, nvs, luot, may, '2026-12-03')

  it('chỉ mã chưa ghép CÓ quẹt; đếm lượt + đầu/cuối theo đúng cặp máy · mã', () => {
    expect(r.map((x) => x.id).sort()).toEqual(['u1', 'u2', 'u3'])
    expect(r.find((x) => x.id === 'u1')).toMatchObject({
      may: '.201',
      luot: 3,
      dau: '2026-12-01',
      cuoi: '2026-12-15',
    })
  })

  it('số máy là MÃ của một hồ sơ (bỏ số 0 đầu) → trungMa, không gợi ý theo tên', () => {
    const x = r.find((y) => y.id === 'u3')!
    expect(x.trungMa).toEqual({ id: 'nv-2', code: '05021', hoTen: 'Vương Quốc Phương' })
    expect(x.goiY).toEqual([])
  })

  it('ID máy mới trùng số với mã cũ của người khác → không bảo ghép vào người đó', () => {
    const x = maChuaGhep(
      [du('m5', 'd1', '5', 'Le Thi Xuan Binh')],
      [nv('lam', '5', 'Đỗ Văn Cũ'), nv('ph', '149', 'Lê Thị Xuân Bình')],
      [l('d1', '5', '2026-12-28')],
      may,
    )[0]
    expect(x.trungMa).toBeNull()
    expect(x.goiY.map((g) => g.id)).toEqual(['ph'])
  })

  it('gợi ý theo tên chỉ lấy người đang làm', () => {
    expect(r.find((y) => y.id === 'u2')!.goiY.map((g) => g.id)).toEqual(['nv-1'])
  })

  it('vụ 15/12: mã quẹt nhiều mà không ai khớp → không trungMa, không gợi ý', () => {
    expect(r.find((y) => y.id === 'u1')).toMatchObject({ trungMa: null, goiY: [] })
  })

  it('quẹt đầu sát mép cửa sổ → coTruoc (ngày vào không suy được)', () => {
    expect(r.find((y) => y.id === 'u1')!.coTruoc).toBe(true)
    expect(r.find((y) => y.id === 'u2')!.coTruoc).toBe(false)
  })

  it('xếp quẹt cuối mới nhất trước, cùng ngày thì nhiều lượt trước', () => {
    expect(r.map((x) => x.id)).toEqual(['u1', 'u3', 'u2'])
  })
})
