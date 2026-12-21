import { describe, expect, it } from 'vitest'
import {
  conSauPhieu,
  ngayODiem,
  rutKhoiDiem,
  chanNgungDiem,
  chanPhieu,
  datTheoCongDoan,
  khoangNoiTiep,
  oDiemTheoDiem,
  soCua,
  soTheoPhuongAn,
  tinhTrang,
  vuotODiem,
  xuongTheoPhuongAn,
  phieuDatTheoNgay,
  nhanLyDoTra,
  type DongPhieuSo,
} from './gia-cong-so'

const dong = (
  p: Partial<DongPhieuSo> & Pick<DongPhieuSo, 'kind' | 'plan_id'>,
): DongPhieuSo => ({
  move_kind: null,
  entry_date: '2026-12-10',
  to_plan_id: null,
  qty: 0,
  defect_qty: 0,
  signed_qty: null,
  ...p,
})

describe('soTheoPhuongAn', () => {
  it('giao − đạt − lỗi về = ở điểm (HT Tech cụm mê: 4.742 giao, 3.705 nhận)', () => {
    const m = soTheoPhuongAn([
      dong({ kind: 'giao', plan_id: 'a', qty: 3352, entry_date: '2026-10-01' }),
      dong({ kind: 'giao', plan_id: 'a', qty: 1390, entry_date: '2026-11-01' }),
      dong({
        kind: 'nhan',
        plan_id: 'a',
        qty: 3701,
        defect_qty: 4,
        entry_date: '2026-12-13',
      }),
    ])
    const s = soCua(m, 'a')
    expect(s).toMatchObject({
      giao: 4742,
      dat: 3701,
      loi_ve: 4,
      o_diem: 1037,
      so_phieu: 3,
    })
    expect(s.lan_nhan_cuoi).toBe('2026-12-13')
    expect(s.lan_giao_cuoi).toBe('2026-11-01')
  })

  it('chuyển làm xong: đạt của A = số B ký (Q15), thiếu là của A; B nhận số ký', () => {
    const m = soTheoPhuongAn([
      dong({ kind: 'giao', plan_id: 'A', qty: 300 }),
      dong({
        kind: 'chuyen',
        move_kind: 'lam_xong',
        plan_id: 'A',
        to_plan_id: 'B',
        qty: 300,
        signed_qty: 296,
      }),
    ])
    expect(soCua(m, 'A')).toMatchObject({ dat: 296, thieu_chuyen: 4, o_diem: 0 })
    expect(soCua(m, 'B')).toMatchObject({ giao: 296, dat: 0, o_diem: 296 })
  })

  it('chuyển nguyên trạng: A không có đạt, hàng sang B', () => {
    const m = soTheoPhuongAn([
      dong({ kind: 'giao', plan_id: 'A', qty: 100 }),
      dong({
        kind: 'chuyen',
        move_kind: 'nguyen_trang',
        plan_id: 'A',
        to_plan_id: 'B',
        qty: 60,
        signed_qty: 60,
      }),
    ])
    expect(soCua(m, 'A')).toMatchObject({ dat: 0, chuyen_di: 60, o_diem: 40 })
    expect(soCua(m, 'B')).toMatchObject({ giao: 60, o_diem: 60 })
  })

  it('B ký nhiều hơn A báo → thiếu âm, ở điểm của A âm (lên tab Lệch)', () => {
    const m = soTheoPhuongAn([
      dong({ kind: 'giao', plan_id: 'A', qty: 10 }),
      dong({
        kind: 'chuyen',
        move_kind: 'lam_xong',
        plan_id: 'A',
        to_plan_id: 'B',
        qty: 10,
        signed_qty: 12,
      }),
    ])
    expect(soCua(m, 'A').o_diem).toBe(-2)
  })

  it('chuyển không ghi số ký thì coi như ký đủ', () => {
    const m = soTheoPhuongAn([
      dong({
        kind: 'chuyen',
        move_kind: 'lam_xong',
        plan_id: 'A',
        to_plan_id: 'B',
        qty: 5,
      }),
    ])
    expect(soCua(m, 'A')).toMatchObject({ dat: 5, thieu_chuyen: 0 })
  })

  it('phương án chưa có phiếu → số rỗng', () => {
    expect(soCua(new Map(), 'x')).toMatchObject({ giao: 0, o_diem: 0, so_phieu: 0 })
  })
})

describe('tinhTrang', () => {
  const T = '2026-12-18'
  const s = (lines: DongPhieuSo[], id = 'a') => soCua(soTheoPhuongAn(lines), id)
  it('chưa phiếu = chưa giao', () => {
    expect(tinhTrang(s([]), T)).toBe('chua_giao')
  })
  it('đủ khi ở điểm về 0', () => {
    expect(
      tinhTrang(
        s([
          dong({ kind: 'giao', plan_id: 'a', qty: 5 }),
          dong({ kind: 'nhan', plan_id: 'a', qty: 5 }),
        ]),
        T,
      ),
    ).toBe('du')
  })
  it('nhận vượt giao = lệch (A.Tình nhận 31 chưa có giao)', () => {
    expect(tinhTrang(s([dong({ kind: 'nhan', plan_id: 'a', qty: 31 })]), T)).toBe('lech')
  })
  it('lâu tính từ lượt giao sớm nhất CÒN ở điểm (U-2), không từ lần nhận cuối', () => {
    const g = dong({ kind: 'giao', plan_id: 'a', qty: 9, entry_date: '2026-11-01' })
    // Nhận lai rai 1 cái hôm 04/12: lô 01/11 vẫn còn 8 ở điểm → vẫn lâu.
    expect(
      tinhTrang(
        s([g, dong({ kind: 'nhan', plan_id: 'a', qty: 1, entry_date: '2026-12-04' })]),
        T,
      ),
    ).toBe('lau')
    // Lô 01/11 đã về hết, còn lô 10/12 → đang làm.
    expect(
      tinhTrang(
        s([
          g,
          dong({ kind: 'giao', plan_id: 'a', qty: 5, entry_date: '2026-12-10' }),
          dong({ kind: 'nhan', plan_id: 'a', qty: 9, entry_date: '2026-12-12' }),
        ]),
        T,
      ),
    ).toBe('dang')
  })
  it('chưa nhận lần nào: tính từ lần giao cuối', () => {
    expect(
      tinhTrang(
        s([dong({ kind: 'giao', plan_id: 'a', qty: 9, entry_date: '2026-12-17' })]),
        T,
      ),
    ).toBe('dang')
    expect(
      tinhTrang(
        s([dong({ kind: 'giao', plan_id: 'a', qty: 9, entry_date: '2026-11-17' })]),
        T,
      ),
    ).toBe('lau')
  })
})

describe('datTheoCongDoan', () => {
  it('đạt cộng vào MỌI công đoạn của khoảng, khoá theo lệnh|mã|cụm|công đoạn', () => {
    const plans = [
      {
        id: 'p',
        production_order_id: 'L',
        product_code: 'TB',
        cluster_name: null,
        stage_from: 'phoi',
        stage_to: 'son',
        supplier_id: 's',
      },
      {
        id: 'q',
        production_order_id: 'L',
        product_code: 'CH',
        cluster_name: 'Cụm mê',
        stage_from: 'han',
        stage_to: 'han',
        supplier_id: 's',
      },
    ]
    const so = soTheoPhuongAn([
      dong({ kind: 'nhan', plan_id: 'p', qty: 10 }),
      dong({ kind: 'nhan', plan_id: 'q', qty: 7 }),
    ])
    const ks: Record<string, string[]> = {
      'phoi|son': ['phoi', 'han', 'son'],
      'han|han': ['han'],
    }
    const k = (f: string, t: string) => ks[`${f}|${t}`] ?? []
    const m = datTheoCongDoan(plans, so, k)
    expect(m.get('L|TB||phoi')).toBe(10)
    expect(m.get('L|TB||son')).toBe(10)
    expect(m.get('L|CH|Cụm mê|han')).toBe(7)
    expect(m.size).toBe(4)
  })
})

describe('điểm: ở điểm + chặn ngừng dùng (B2-10)', () => {
  it('cộng ở điểm dương theo điểm', () => {
    const so = soTheoPhuongAn([
      dong({ kind: 'giao', plan_id: 'a', qty: 10 }),
      dong({ kind: 'giao', plan_id: 'b', qty: 5 }),
      dong({ kind: 'nhan', plan_id: 'c', qty: 3 }),
    ])
    const m = oDiemTheoDiem(
      [
        { id: 'a', supplier_id: 'S' },
        { id: 'b', supplier_id: 'S' },
        { id: 'c', supplier_id: 'S' },
      ],
      so,
    )
    expect(m.get('S')).toBe(15)
  })
  it('còn hàng hoặc còn phương án mở thì chặn, nói lệnh', () => {
    expect(chanNgungDiem({ o_diem: 0, phuong_an_mo: 0, lenh: [] })).toBeNull()
    expect(
      chanNgungDiem({ o_diem: 3791, phuong_an_mo: 12, lenh: ['02 ROSCO'] }),
    ).toContain('còn 3.791 ở điểm, 12 phương án mở trên lệnh 02 ROSCO')
    expect(chanNgungDiem({ o_diem: 0, phuong_an_mo: 1, lenh: [] })).toContain(
      '1 phương án mở',
    )
  })
})

describe('chanPhieu', () => {
  const T = '2026-12-18'
  const base = {
    kind: 'nhan' as const,
    move_kind: null,
    supplier_id: 's',
    to_supplier_id: null,
    entry_date: T,
    lines: [{ qty: 1, defect_qty: 0, signed_qty: null }],
  }
  it('đủ thì không chặn', () => {
    expect(chanPhieu(base, T)).toEqual([])
  })
  it('thiếu điểm, ngày tương lai, không dòng có số', () => {
    const c = chanPhieu(
      {
        ...base,
        supplier_id: null,
        entry_date: '2026-12-31',
        lines: [{ qty: 0, defect_qty: 0, signed_qty: null }],
      },
      T,
    ).map((x) => x.cau)
    expect(c).toEqual(['Chọn điểm', 'Ngày 31/12/2026 sau hôm nay', 'Chưa dòng nào có số'])
  })
  it('chuyển: điểm đến trùng điểm đi', () => {
    expect(
      chanPhieu(
        { ...base, kind: 'chuyen', move_kind: 'lam_xong', to_supplier_id: 's' },
        T,
      )[0],
    ).toEqual({ o: 'diem_den', cau: 'Điểm đến trùng điểm đi' })
  })
  it('chỉ có lỗi về vẫn là có số', () => {
    expect(
      chanPhieu({ ...base, lines: [{ qty: 0, defect_qty: 2, signed_qty: null }] }, T),
    ).toEqual([])
  })
})

describe('vuotODiem + khoangNoiTiep', () => {
  it('vượt = phần rút quá ở điểm; ở điểm âm coi như 0', () => {
    expect(vuotODiem(226, 240)).toBe(14)
    expect(vuotODiem(226, 200)).toBe(0)
    expect(vuotODiem(-5, 3)).toBe(3)
  })
  it('làm xong → công đoạn ngay sau; nguyên trạng → cùng khoảng; cuối chuỗi → null', () => {
    const st = [{ code: 'phoi' }, { code: 'han' }, { code: 'dan' }]
    const a = { stage_from: 'han', stage_to: 'han' }
    expect(khoangNoiTiep(st, a, 'lam_xong')).toEqual({
      stage_from: 'dan',
      stage_to: 'dan',
    })
    expect(khoangNoiTiep(st, a, 'nguyen_trang')).toEqual(a)
    expect(
      khoangNoiTiep(st, { stage_from: 'dan', stage_to: 'dan' }, 'lam_xong'),
    ).toBeNull()
  })
})

describe('rutKhoiDiem + conSauPhieu (cột Còn sau phiếu)', () => {
  const x = (qty: number, defect = 0, signed: number | null = null) => ({
    qty,
    defect,
    signed,
  })
  it('nhận: rút đạt + lỗi về', () => {
    expect(rutKhoiDiem('nhan', x(10, 1))).toBe(11)
    expect(conSauPhieu('nhan', 13, x(10, 1))).toBe(2)
  })
  it('giao: cộng vào ở điểm', () => {
    expect(rutKhoiDiem('giao', x(20))).toBe(0)
    expect(conSauPhieu('giao', 5, x(20))).toBe(25)
  })
  it('chuyển: rút max(báo, ký); ô ký trống thì theo báo', () => {
    expect(conSauPhieu('chuyen', 13, x(5))).toBe(8)
    expect(conSauPhieu('chuyen', 13, x(5, 0, 4))).toBe(8)
    expect(conSauPhieu('chuyen', 13, x(5, 0, 7))).toBe(6)
  })
  it('vượt thì ra số âm; gõ sai thì null', () => {
    expect(conSauPhieu('nhan', 3, x(5))).toBe(-2)
    expect(conSauPhieu('nhan', 3, x(Number.NaN))).toBeNull()
  })
})

describe('o_diem_tu + ngayODiem (cột "Ở điểm từ", U-2)', () => {
  const g = (ngay: string, qty: number) =>
    dong({ kind: 'giao', plan_id: 'a', qty, entry_date: ngay })
  it('vào trước ra trước: hàng rời điểm trừ từ lượt giao cũ nhất', () => {
    const x = soCua(
      soTheoPhuongAn([
        g('2026-12-10', 5),
        g('2026-12-01', 50),
        dong({
          kind: 'nhan',
          plan_id: 'a',
          qty: 30,
          defect_qty: 2,
          entry_date: '2026-12-15',
        }),
      ]),
      'a',
    )
    expect(x.o_diem).toBe(23)
    expect(x.o_diem_tu).toBe('2026-12-01')
    expect(ngayODiem(x, '2026-12-21')).toBe(20)
  })
  it('lô cũ về hết thì mốc sang lô sau; về hết cả thì null', () => {
    const lo = [g('2026-12-01', 50), g('2026-12-10', 5)]
    const nhan = (qty: number) =>
      dong({ kind: 'nhan', plan_id: 'a', qty, entry_date: '2026-12-15' })
    expect(soCua(soTheoPhuongAn([...lo, nhan(50)]), 'a').o_diem_tu).toBe('2026-12-10')
    const het = soCua(soTheoPhuongAn([...lo, nhan(55)]), 'a')
    expect(het.o_diem_tu).toBeNull()
    expect(ngayODiem(het, '2026-12-21')).toBeNull()
  })
  it('hàng chuyển tới điểm B tính là lượt vào của B', () => {
    const m = soTheoPhuongAn([
      g('2026-12-01', 10),
      dong({
        kind: 'chuyen',
        move_kind: 'nguyen_trang',
        plan_id: 'a',
        to_plan_id: 'b',
        qty: 4,
        signed_qty: 4,
        entry_date: '2026-12-18',
      }),
    ])
    expect(soCua(m, 'b').o_diem_tu).toBe('2026-12-18')
    expect(soCua(m, 'a').o_diem_tu).toBe('2026-12-01')
  })
})

describe('trả nguyên (B3, 0328)', () => {
  it('trừ ở điểm, không đạt; xưởng: giao ròng giảm (Tân Quốc Anh trả 3 bộ phôi lỗi)', () => {
    const lines = [
      dong({ kind: 'giao', plan_id: 'a', qty: 420 }),
      dong({
        kind: 'nhan',
        plan_id: 'a',
        qty: 300,
        returned_qty: 3,
        entry_date: '2026-12-21',
      }),
    ]
    const s = soCua(soTheoPhuongAn(lines), 'a')
    expect(s).toMatchObject({ giao: 420, dat: 300, tra_nguyen: 3, o_diem: 117 })
    const x = xuongTheoPhuongAn(lines).get('a')!
    expect(x.giao_xuong).toBe(417)
    expect(x.dat_ngay).toEqual({ '2026-12-21': 300 })
  })

  it('phiếu nhận chỉ có trả nguyên: là có số, rút khỏi điểm, không phải phiếu đạt', () => {
    const l = dong({
      kind: 'nhan',
      plan_id: 'a',
      returned_qty: 125,
      doc_no: 'PGC-2026-0009',
    })
    expect(phieuDatTheoNgay([l], new Set(['a']))).toEqual({})
    expect(rutKhoiDiem('nhan', { qty: 0, defect: 0, signed: null, tra: 125 })).toBe(125)
    const p = {
      kind: 'nhan' as const,
      move_kind: null,
      supplier_id: 's',
      to_supplier_id: null,
      entry_date: '2026-12-21',
    }
    expect(
      chanPhieu(
        {
          ...p,
          lines: [
            {
              qty: 0,
              defect_qty: 0,
              returned_qty: 125,
              return_reason: 'thieu_phoi',
              signed_qty: null,
            },
          ],
        },
        '2026-12-21',
      ),
    ).toEqual([])
  })

  it('có trả nguyên mà thiếu lý do thì chặn đúng dòng', () => {
    const c = chanPhieu(
      {
        kind: 'nhan',
        move_kind: null,
        supplier_id: 's',
        to_supplier_id: null,
        entry_date: '2026-12-21',
        lines: [
          { qty: 5, defect_qty: 0, signed_qty: null },
          {
            qty: 0,
            defect_qty: 0,
            returned_qty: 3,
            return_reason: null,
            signed_qty: null,
          },
        ],
      },
      '2026-12-21',
    )
    expect(c).toEqual([
      { o: 'dong', dong: 1, cau: 'Dòng 2: có Trả nguyên thì chọn lý do trả' },
    ])
    expect(nhanLyDoTra('phoi_loi')).toBe('Phôi lỗi xưởng')
  })
})
