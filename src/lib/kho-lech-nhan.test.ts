import { describe, expect, it } from 'vitest'
import {
  cachHopVoi,
  cauDaGhiNhan,
  laNgoaiDon,
  lechVuotConCho,
  loiLech,
  moTaLech,
  moTaNgoaiDon,
  phieuCuaSuCo,
  suCoCuaLo,
  tachDongGui,
  viecKhoTheoQuyet,
} from './kho-lech-nhan'
import { phieuCuaAnh, tenAnhPhieuGiao } from './anh-phieu-giao'

const dong = { po_line_id: 'l1', material_id: 'm1', qty: 10, note: null }

describe('tachDongGui — phần đạt + phần khoá', () => {
  it('không lệch → giữ nguyên dòng', () => {
    expect(tachDongGui([{ ...dong, lech: null }])).toEqual([dong])
  })
  it('hỏng 3 → thêm dòng blocked cùng dòng đơn, ghi chú = lý do', () => {
    const out = tachDongGui([
      { ...dong, lech: { loai: 'hong_loi', qty: 3, ghi_chu: 'móp' } },
    ])
    expect(out).toHaveLength(2)
    expect(out[1]).toMatchObject({
      po_line_id: 'l1',
      qty: 3,
      stock_status: 'blocked',
      note: 'Hỏng / lỗi — móp',
    })
  })
  it('thiếu thì không thêm dòng; đạt 0 thì bỏ phần đạt', () => {
    expect(
      tachDongGui([
        { ...dong, qty: 0, lech: { loai: 'thieu_giao_bu', qty: 5, ghi_chu: '' } },
      ]),
    ).toEqual([])
    const out = tachDongGui([
      { ...dong, qty: 0, lech: { loai: 'sai_quy_cach', qty: 2, ghi_chu: 'sai dày' } },
    ])
    expect(out).toHaveLength(1)
    expect(out[0].stock_status).toBe('blocked')
  })
})

describe('câu sự cố — mở đầu bằng mã phiếu', () => {
  it('lệch dòng đơn', () => {
    const t = moTaLech({ docCode: 'PNK-2026-0300', loai: 'hong_loi', qty: 3, unit: 'cây', code: 'VT-1', name: 'Nhôm', ghiChu: 'móp' }) // prettier-ignore
    expect(t).toBe('[PNK-2026-0300] Hỏng / lỗi 3 cây — VT-1 Nhôm · đang ở khu chờ, chờ Cung ứng quyết · móp') // prettier-ignore
    expect(phieuCuaSuCo(t)).toBe('PNK-2026-0300')
    expect(laNgoaiDon(t)).toBe(false)
  })
  it('mã ngoài đơn', () => {
    const t = moTaNgoaiDon({ docCode: 'PNK-2026-0300', loai: 'cho', qty: 2, unit: 'kg', code: 'VT-9', name: 'Ốc', ghiChu: '' }) // prettier-ignore
    expect(laNgoaiDon(t)).toBe(true)
    expect(phieuCuaSuCo(t)).toBe('PNK-2026-0300')
  })
  it('sự cố cũ không có tiền tố → null', () => {
    expect(phieuCuaSuCo('NCC giao trễ 3 ngày')).toBeNull()
  })
})

describe('Cung ứng quyết → Kho làm gì', () => {
  it('đọc câu đầu của cách xử lý', () => {
    expect(viecKhoTheoQuyet('Chấp nhận dùng — đã thoả thuận giảm giá')).toBe('mo_khoa')
    expect(viecKhoTheoQuyet('Trả NCC · xe lấy thứ 2')).toBe('xuat_tra')
    expect(viecKhoTheoQuyet('Nhận không tính tiền')).toBe('mo_khoa')
    expect(viecKhoTheoQuyet('Đã gọi NCC')).toBeNull()
    expect(viecKhoTheoQuyet(null)).toBeNull()
  })
  it('nút gợi ý hợp với loại', () => {
    expect(cachHopVoi('thieu_so_luong', false).map((c) => c.key)).toEqual(['dong_dong', 'giao_bu']) // prettier-ignore
    expect(cachHopVoi('hong_loi', false).map((c) => c.key)).toEqual([
      'dung',
      'tra',
      'doi',
    ])
    expect(cachHopVoi('du_so_luong', true).map((c) => c.key)).toEqual(['tra', 'mien_phi', 'them_don']) // prettier-ignore
    expect(viecKhoTheoQuyet('Thêm vào đơn · đã nối 1 dòng')).toBe('mo_khoa')
  })
})

describe('lechVuotConCho — đạt + lệch ≤ còn chờ', () => {
  it('vừa khít thì được, vượt thì nói tối đa bao nhiêu', () => {
    expect(
      lechVuotConCho({ conCho: 30, lanNay: 25, loai: 'hong_loi', qty: 5 }),
    ).toBeNull()
    expect(
      lechVuotConCho({ conCho: 30, lanNay: 0, loai: 'hong_loi', qty: 31, unit: 'Cây' }),
    ).toBe(
      'Đạt 0 + hỏng / lỗi 31 vượt số còn chờ 30 Cây — lệch tối đa 30 Cây, hoặc bớt cột Lần này',
    )
    expect(
      lechVuotConCho({ conCho: 50, lanNay: 40, loai: 'thieu_giao_bu', qty: 20 }),
    ).toMatch(/tối đa 10/)
  })
})

describe('loiLech', () => {
  it('sai / hỏng bắt ghi chú; thiếu thì không', () => {
    expect(loiLech({ loai: 'hong_loi', qty: 1, ghi_chu: '' })).toMatch(/Ghi rõ/)
    expect(loiLech({ loai: 'thieu_giao_bu', qty: 1, ghi_chu: '' })).toBeNull()
    expect(loiLech({ loai: 'thieu_giao_bu', qty: 0, ghi_chu: '' })).toMatch(/số lượng/)
  })
})

describe('ảnh phiếu giao ↔ phiếu nhập', () => {
  it('tên tệp mang mã phiếu, đọc ngược được', () => {
    const t = tenAnhPhieuGiao('PNK-2026-0300', 'IMG_01.jpg')
    expect(t).toBe('PNK-2026-0300 · IMG_01.jpg')
    expect(phieuCuaAnh(t)).toBe('PNK-2026-0300')
    expect(phieuCuaAnh('bao-gia.pdf')).toBeNull()
  })
})

describe('suCoCuaLo — ghép lô chờ với sự cố', () => {
  const su = (
    o: Partial<{ po_line_id: string | null; description: string; created_at: string }>,
  ) => ({
    po_id: 'p1',
    po_line_id: 'l1',
    description: '[PNK-2026-0300] Hỏng / lỗi 3 cây — VT-1 Nhôm · đang ở khu chờ',
    created_at: '2026-12-06T01:00:00Z',
    ...o,
  })
  it('cùng đơn + phiếu + dòng đơn', () => {
    const lo = {
      po_id: 'p1',
      po_line_id: 'l1',
      doc_code: 'PNK-2026-0300',
      material_code: 'VT-1',
    }
    expect(suCoCuaLo(lo, [su({})])).not.toBeNull()
    expect(suCoCuaLo({ ...lo, doc_code: 'PNK-2026-0301' }, [su({})])).toBeNull()
    expect(suCoCuaLo({ ...lo, po_line_id: 'l2' }, [su({})])).toBeNull()
  })
  it('hàng ngoài đơn ghép theo mã vật tư trong câu', () => {
    const i = su({ po_line_id: null, description: '[PNK-2026-0300] Mã ngoài đơn 2 kg — VT-9 Ốc · đang ở khu chờ' }) // prettier-ignore
    const lo = {
      po_id: 'p1',
      po_line_id: null,
      doc_code: 'PNK-2026-0300',
      material_code: 'VT-9',
    }
    expect(suCoCuaLo(lo, [i])).toBe(i)
    expect(suCoCuaLo({ ...lo, material_code: 'VT-8' }, [i])).toBeNull()
  })
})

describe('cauDaGhiNhan — câu báo sau ghi sổ', () => {
  const goc = { soDong: 0, lanNay: 0, vaoKhoa: 0, lech: [], ngoai: [], anh: 0, anhLoi: 0 }
  it('phiếu chỉ có hàng hỏng không nói "0 dòng · 0 đơn vị"', () => {
    expect(cauDaGhiNhan({ ...goc, lech: [{ loai: 'hong_loi', qty: 1 }] })).toBe(
      '1 đơn vị vào khu chờ · 1 sự cố gửi Cung ứng',
    )
  })
  it('tách phần dùng được / khu chờ / giao kèm; thiếu không vào khu chờ', () => {
    expect(
      cauDaGhiNhan({
        ...goc,
        soDong: 2,
        lanNay: 30,
        lech: [{ loai: 'thieu_giao_bu', qty: 5 }],
        ngoai: [
          { loai: 'kem', qty: 2 },
          { loai: 'cho', qty: 3 },
        ],
        anh: 2,
        anhLoi: 1,
      }),
    ).toBe(
      '2 dòng · 30 đơn vị vào tồn dùng được · 3 đơn vị vào khu chờ · 1 mã ngoài đơn giao kèm vào tồn · 3 sự cố gửi Cung ứng · 1/2 ảnh phiếu giao đã đính — 1 ảnh lỗi, đính lại ở đơn mua',
    )
  })
})
