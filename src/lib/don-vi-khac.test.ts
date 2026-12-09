import { describe, expect, it } from 'vitest'
import {
  cauDonVi,
  dongTuLuu,
  giaiDong,
  giongNhau,
  heSoCua,
  veSoKho,
  chuSoDv,
  type DongDonVi,
  doanLoai,
  goiYCungUng,
  khopSoGo,
  layHet,
  chanDonViDongDon,
  lechHeSoLo,
  donViTheoDong,
  type DonViKhac,
} from './don-vi-khac'

const d = (unit: string, n: string, ve: string, dao = false): DongDonVi => ({
  unit,
  n,
  ve,
  dao,
})

describe('giaiDong — quy mọi đơn vị về ĐVT kho', () => {
  it('chiều thuận: 1 Thùng = 36 Cuộn (Cuộn là ĐVT kho)', () => {
    const r = giaiDong([d('Thùng', '36', 'Cuộn')], 'Cuộn')
    expect(r.loi).toEqual({})
    // Thùng ↔ Cuộn: hai đơn vị đếm → cố định (đoán sẵn, người khai đổi được).
    expect(r.ds).toEqual([{ unit: 'Thùng', factor: 36, loai: 'co_dinh' }])
  })

  it('chiều đảo: 1 Kg = 1.200 Con (PNK-2026-0299) → 1 Con = 1/1200 Kg', () => {
    const r = giaiDong([d('Con', '1.200', 'Kg', true)], 'Kg')
    expect(r.loi).toEqual({})
    expect(r.ds[0].unit).toBe('Con')
    expect(r.ds[0].factor * 1200).toBeCloseTo(1, 12)
  })

  it('quy qua đơn vị khác đã khai, kể cả khai ở dòng DƯỚI', () => {
    const r = giaiDong([d('Thùng', '20', 'Bì'), d('Bì', '500', 'Con')], 'Con')
    expect(r.loi).toEqual({})
    expect(heSoCua('Thùng', 'Con', r.ds)).toBe(10000)
    expect(heSoCua('Bì', 'Con', r.ds)).toBe(500)
  })

  it('bỏ qua dòng trống, không bắt lỗi', () => {
    const r = giaiDong([d('', '', 'Cuộn'), d('Thùng', '36', 'Cuộn')], 'Cuộn')
    expect(r.loi).toEqual({})
    expect(r.ds).toHaveLength(1)
  })

  it('bắt: trùng ĐVT kho (không phân biệt hoa thường), trùng nhau, thiếu số', () => {
    const r = giaiDong(
      [d('cuộn', '1', 'Kg'), d('Thùng', '36', 'Cuộn'), d('thùng', '40', 'Cuộn'), d('Bì', '', 'Cuộn')], // prettier-ignore
      'Cuộn',
    )
    expect(Object.keys(r.loi).map(Number)).toEqual([0, 2, 3])
    const r2 = giaiDong([d('KG', '1', 'Cuộn')], 'Kg')
    expect(r2.loi[0]).toMatch(/ĐVT kho/)
  })

  it('bắt: quy về đơn vị chưa khai, quy vòng, quy về chính nó', () => {
    expect(giaiDong([d('Thùng', '20', 'Bì')], 'Con').loi[0]).toMatch(/chưa khai/)
    const vong = giaiDong([d('A', '2', 'B'), d('B', '3', 'A')], 'Con')
    expect(vong.loi[0]).toMatch(/quy vòng/)
    expect(vong.loi[1]).toMatch(/quy vòng/)
    expect(giaiDong([d('A', '2', 'A')], 'Con').loi[0]).toMatch(/chính nó/)
  })
})

describe('dongTuLuu / cauDonVi — mở lại đúng chiều dễ đọc', () => {
  it('factor < 1 bày chiều đảo, số tròn (không 1.199,9999)', () => {
    const ds = giaiDong([d('Con', '1200', 'Kg', true)], 'Kg').ds
    expect(dongTuLuu(ds, 'Kg')).toEqual([
      { unit: 'Con', n: '1.200', ve: 'Kg', dao: true, loai: 'uoc_luong' },
    ])
    // Con ↔ Kg là cân đo → ước lượng → "≈".
    expect(cauDonVi(ds[0], 'Kg')).toBe('1 Kg ≈ 1.200 Con')
  })

  it('factor ≥ 1 bày chiều thuận', () => {
    expect(cauDonVi({ unit: 'Thùng', factor: 36, loai: 'co_dinh' }, 'Cuộn')).toBe(
      '1 Thùng = 36 Cuộn',
    )
  })

  it('giải lại bản vừa dựng ra đúng bản lưu', () => {
    const ds = [
      { unit: 'Con', factor: 1 / 1200 },
      { unit: 'Bao', factor: 25 },
    ]
    expect(giongNhau(giaiDong(dongTuLuu(ds, 'Kg'), 'Kg').ds, ds)).toBe(true)
  })
})

describe('veSoKho — số gõ theo đơn vị khác → số sổ (6 lẻ)', () => {
  const con = 1 / 1200
  it('1.200 con = đúng 1 kg (không đuôi nhị phân vượt tồn)', () => {
    expect(veSoKho(1200, con)).toBe(1)
  })
  it('100 con = 0,083333 kg — không còn lùi về 0,08 (96 con)', () => {
    expect(veSoKho(100, con)).toBe(0.083333)
    expect(veSoKho(4, con)).toBe(0.003333)
  })
  it('2 thùng × 36 = 72 cuộn', () => {
    expect(veSoKho(2, 36)).toBe(72)
  })
  it('chuSoDv ghi số kiểu VN', () => {
    expect(chuSoDv(1200, 'Con')).toBe('1.200 Con')
  })
})

describe('loại hệ số (0316, luật 2)', () => {
  it('đếm ↔ đo là ước lượng; cùng phía là cố định', () => {
    expect(doanLoai('Con', 'Kg')).toBe('uoc_luong')
    expect(doanLoai('Cây', 'Kg')).toBe('uoc_luong')
    expect(doanLoai('Tấm', 'M³')).toBe('uoc_luong')
    expect(doanLoai('Thùng', 'Hộp')).toBe('co_dinh')
    expect(doanLoai('g', 'Kg')).toBe('co_dinh')
  })
  it('người khai chọn loại khác đoán → giữ lựa chọn của người khai', () => {
    const r = giaiDong(
      [{ unit: 'Bì', n: '260', ve: 'Sợi', dao: false, loai: 'uoc_luong' }],
      'Sợi',
    )
    expect(r.ds[0].loai).toBe('uoc_luong')
  })
  it('đổi riêng loại cũng là một thay đổi cần lưu', () => {
    const a = [{ unit: 'Bì', factor: 260, loai: 'co_dinh' as const }]
    expect(giongNhau(a, [{ ...a[0], loai: 'uoc_luong' }])).toBe(false)
  })
})

describe('layHet — lấy hết thì sổ về đúng 0 (luật 5)', () => {
  const con = 1 / 650
  it('1.300 con từ tồn 2 kg: đã đúng 2 thì giữ', () => {
    expect(layHet(2, 2, con)).toBe(2)
  })
  it('số quy về lệch tồn dưới nửa con → ghi đúng số tồn (không để dư 0,0006 kg)', () => {
    expect(layHet(1.9994, 2, con)).toBe(2)
  })
  it('còn thiếu hơn nửa con → giữ số gõ', () => {
    expect(layHet(1.99, 2, con)).toBe(1.99)
  })
  it('ĐVT kho (hệ số 1) hoặc chưa biết tồn → không đụng', () => {
    expect(layHet(1.9994, 2, 1)).toBe(1.9994)
    expect(layHet(1.9994, null, con)).toBe(1.9994)
  })
})

describe('khopSoGo — máy chủ kiểm lại phép đổi', () => {
  it('khớp số gõ × hệ số, kể cả khi đã kéo về tồn', () => {
    expect(khopSoGo(0.25, 300, 1 / 1200)).toBe(true)
    expect(khopSoGo(1.9994, 1300, 1 / 650)).toBe(true) // lấy hết: tồn 1,9994 kg, gõ 1.300 con
  })
  it('hệ số bị sửa ở máy khác (gửi 650/kg, máy chủ đang 700/kg) → không khớp', () => {
    expect(khopSoGo(veSoKho(700, 1 / 650), 700, 1 / 700)).toBe(false)
  })
})

describe('goiYCungUng — một nguồn hệ số (luật 3)', () => {
  it('Cung ứng ghi 1 Cây ≈ 6,5 Kg → form điền sẵn, chiều đảo, ước lượng', () => {
    expect(goiYCungUng({ price_unit: 'kg', unit2_factor: 6.5 }, 'Cây')).toEqual({
      unit: 'Kg',
      n: '6,5',
      ve: 'Cây',
      dao: true,
      loai: 'uoc_luong',
    })
  })
  it('không có / trùng ĐVT kho → null', () => {
    expect(goiYCungUng({ price_unit: null, unit2_factor: 6.5 }, 'Cây')).toBeNull()
    expect(goiYCungUng({ price_unit: 'Kg', unit2_factor: null }, 'Cây')).toBeNull()
    expect(goiYCungUng({ price_unit: 'cây', unit2_factor: 2 }, 'Cây')).toBeNull()
  })
})

describe('dòng đơn khác ĐVT kho (09/12/2026)', () => {
  const ds: DonViKhac[] = [{ unit: 'Cây', factor: 2.1127, loai: 'uoc_luong' }]
  it('đơn đặt Cây cho mã tính Kg → chặn, kể cả khi đã khai hệ số', () => {
    expect(chanDonViDongDon('Cây', 'Kg', [], 'NHO0107')).toMatch(
      /đơn đặt theo Cây, kho tính Kg/,
    )
    expect(chanDonViDongDon('Cây', 'Kg', ds, 'NHO0107')).toMatch(/đã khai/)
  })
  it('cùng đơn vị, để trống, hoặc khai 1 = 1 cố định → nhận được', () => {
    expect(chanDonViDongDon('kg', 'Kg', [], 'X')).toBeNull()
    expect(chanDonViDongDon(null, 'Kg', [], 'X')).toBeNull()
    expect(
      chanDonViDongDon('Tem', 'Cái', [{ unit: 'Tem', factor: 1, loai: 'co_dinh' }], 'T'),
    ).toBeNull()
    expect(
      chanDonViDongDon(
        'Tem',
        'Cái',
        [{ unit: 'Tem', factor: 1, loai: 'uoc_luong' }],
        'T',
      ),
    ).not.toBeNull()
  })
  it('hệ số lô lệch danh mục quá 2% → báo; trong 2% hoặc chưa khai → im', () => {
    // 300 Kg = 142 Cây → 2,1127 Kg/Cây; danh mục 1,21 → lệch +75%
    const l = lechHeSoLo(300, 142, 'Cây', 'Kg', [{ unit: 'Cây', factor: 1.21 }])
    expect(l?.lech).toBeCloseTo(0.746, 2)
    expect(lechHeSoLo(300, 142, 'Cây', 'Kg', ds)).toBeNull()
    expect(lechHeSoLo(300, 142, 'Cây', 'Kg', [])).toBeNull()
    expect(lechHeSoLo(300, null, 'Cây', 'Kg', ds)).toBeNull()
  })
  it('donViTheoDong gom câu theo id dòng đơn', () => {
    const m = donViTheoDong(
      [
        {
          id: 'a',
          line_unit: 'Cây',
          qty_ordered: 142,
          qty2: null,
          unit2: null,
          material_id: 'm1',
          code: 'NHO0107',
          dvt: 'Kg',
        },
        {
          id: 'b',
          line_unit: null,
          qty_ordered: 300,
          qty2: 142,
          unit2: 'Cây',
          material_id: 'm2',
          code: 'SAT1',
          dvt: 'Kg',
        },
        {
          id: 'c',
          line_unit: null,
          qty_ordered: 2,
          qty2: null,
          unit2: null,
          material_id: 'm3',
          code: 'NK1',
          dvt: 'Kg',
        },
      ],
      { m2: [{ unit: 'Cây', factor: 1.21 }] },
    )
    expect(m.a.chan).toBeTruthy()
    expect(m.b.lo).toMatch(/lệch \+75%/)
    expect(m.c).toBeUndefined()
  })
})
