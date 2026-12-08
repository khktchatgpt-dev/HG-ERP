import { beforeEach, describe, expect, it, vi } from 'vitest'

/*
 * CANH TRẦN 1.000 DÒNG của PostgREST trong `stock.repo.ts` — file lớn nhất của
 * Kho. Tới 08/12/2026 chín hàm dưới đây đọc MỘT lượt với `.limit(2000 … 20000)`,
 * mà PostgREST cắt im lặng ở 1.000 dòng: giá nhập gần nhất mất, khu còn hàng đếm
 * ra 0 mã, "đã cấp cho lệnh" hụt, ghi chú phân bổ rơi sang định mức sống. Nguồn
 * giả ở `@/test/postgrest-gia` cắt y như thật, nên bản đọc một lượt ra thiếu ngay
 * tại đây.
 */
const nguon = vi.hoisted(() => ({ bang: {}, luot: [], loi: null }) as NguonGia)

vi.mock('@/server/db', async () => {
  const { dbGia } = await import('@/test/postgrest-gia')
  return { db: () => dbGia(nguon) }
})

import { luotCua, type NguonGia } from '@/test/postgrest-gia'
import {
  binsRepo,
  bomAllocationByCode,
  docSummaries,
  docsRepo,
  issuedByLsx,
  lsxRemainingByIds,
  stockByBin,
  stockRepo,
  stocktakeRepo,
} from './stock.repo'

const so = (i: number, dai = 4) => String(i).padStart(dai, '0')
const day = <T>(n: number, tao: (i: number) => T): T[] =>
  Array.from({ length: n }, (_, i) => tao(i))
/** Số id trong từng lô `.in(cột, …)` — xếp giảm dần vì các lô chạy song song. */
const loIn = (bang: string, cot: string) =>
  luotCua(nguon, bang)
    .filter((l) => l.range?.[0] === 0)
    .map((l) => l.in[cot])
    .sort((a, b) => b - a)
const trang = (bang: string) => luotCua(nguon, bang).map((l) => l.range)

beforeEach(() => {
  nguon.bang = {}
  nguon.loi = null
  nguon.luot = []
})

describe('stockRepo.giaNhapGanNhat', () => {
  const nhap = (id: string, vt: string, gia: number, luc: string) => ({
    id,
    material_id: vt,
    direction: 'in',
    unit_cost: gia,
    created_at: luc,
    line: null,
  })

  it('mã nhập đã lâu vẫn có giá khi mã khác có 1.050 dòng nhập mới hơn', async () => {
    const goc = Date.UTC(2026, 10, 30)
    nguon.bang = {
      warehouse_movements: [
        ...day(1050, (i) =>
          nhap(
            `mv-${so(i)}`,
            'vt-moi',
            i === 0 ? 111 : 100,
            new Date(goc - i * 60_000).toISOString(),
          ),
        ),
        nhap('mv-cu', 'vt-cu', 77, '2026-01-05T02:00:00.000Z'),
        // Không tính: dòng xuất, dòng chưa có giá, dòng giá 0.
        { ...nhap('mv-x', 'vt-cu', 999, '2026-12-01T00:00:00.000Z'), direction: 'out' },
        { ...nhap('mv-n', 'vt-cu', 0, '2026-12-02T00:00:00.000Z'), unit_cost: null },
        nhap('mv-0', 'vt-cu', 0, '2026-12-03T00:00:00.000Z'),
      ],
    }

    const kq = await stockRepo.giaNhapGanNhat(['vt-moi', 'vt-cu'])

    expect(kq.get('vt-moi')).toEqual({ gia: 111, ngay: '2026-11-30' })
    expect(kq.get('vt-cu')).toEqual({ gia: 77, ngay: '2026-01-05' })
    expect(trang('warehouse_movements')).toEqual([
      [0, 999],
      [1000, 1999],
    ])
  })

  it('450 mã: mã thứ 201 trở đi vẫn có giá, mỗi lô `.in()` tối đa 200 mã', async () => {
    const ids = day(450, (i) => `vt-${so(i + 1)}`)
    nguon.bang = {
      warehouse_movements: ids.map((vt, i) =>
        nhap(`mv-${so(i)}`, vt, i + 1, '2026-11-01T00:00:00.000Z'),
      ),
    }

    const kq = await stockRepo.giaNhapGanNhat(ids)

    expect(kq.size).toBe(450)
    expect(kq.get('vt-0201')?.gia).toBe(201)
    expect(kq.get('vt-0450')?.gia).toBe(450)
    expect(loIn('warehouse_movements', 'material_id')).toEqual([200, 200, 50])
  })

  it('giá ngoại tệ quy về VND theo tỷ giá của đơn; thiếu tỷ giá thì bỏ qua', async () => {
    nguon.bang = {
      warehouse_movements: [
        {
          ...nhap('mv-1', 'vt-usd', 2, '2026-11-01T00:00:00.000Z'),
          line: { po: { currency: 'USD', fx_rate: 25_000 } },
        },
        {
          ...nhap('mv-2', 'vt-thieu', 2, '2026-11-01T00:00:00.000Z'),
          line: { po: { currency: 'USD', fx_rate: null } },
        },
      ],
    }

    const kq = await stockRepo.giaNhapGanNhat(['vt-usd', 'vt-thieu'])

    expect(kq.get('vt-usd')?.gia).toBe(50_000)
    expect(kq.has('vt-thieu')).toBe(false)
  })
})

describe('docSummaries', () => {
  it('2 phiếu × 600 dòng: phiếu đứng sau vẫn đủ 600 dòng và đủ tiền', async () => {
    const dong = (doc: string, i: number) => ({
      id: `${doc}-${so(i)}`,
      doc_id: doc,
      material_id: `vt-${so(i)}`,
      direction: 'in',
      qty: 2,
      qty_rejected: 0,
      unit_cost: 10,
      po_line_id: i === 0 ? `dong-${doc}` : null,
      production_order_id: i === 1 ? `lenh-${doc}` : null,
    })
    nguon.bang = {
      warehouse_movements: [
        ...day(600, (i) => dong('pnk-1', i)),
        ...day(600, (i) => dong('pnk-2', i)),
      ],
      warehouse_materials: day(600, (i) => ({ id: `vt-${so(i)}`, name: `Vật tư ${i}` })),
      supply_purchase_order_lines: [
        { id: 'dong-pnk-1', po: { code: 'PO-0001' } },
        { id: 'dong-pnk-2', po: [{ code: 'PO-0002' }] },
      ],
      production_orders: [
        { id: 'lenh-pnk-1', code: 'LSX-01' },
        { id: 'lenh-pnk-2', code: 'LSX-02' },
      ],
    }

    const kq = await docSummaries(['pnk-1', 'pnk-2'])

    expect(kq.get('pnk-1')).toMatchObject({ dong: 600, ma: 600, sl: 1200, tien: 12_000 })
    expect(kq.get('pnk-2')).toMatchObject({
      dong: 600,
      ma: 600,
      sl: 1200,
      tien: 12_000,
      thieuGia: false,
      po_codes: ['PO-0002'],
      lsx_codes: ['LSX-02'],
      ten_dau: 'Vật tư 0',
    })
    expect(trang('warehouse_movements')).toEqual([
      [0, 999],
      [1000, 1999],
    ])
    // 600 mã vật tư không nhét cả vào một `.in()` (bẫy độ dài URL).
    expect(loIn('warehouse_materials', 'id')).toEqual([200, 200, 200])
  })
})

describe('docsRepo.reasonsByDocIds', () => {
  const dong = (id: string, doc: string, ly: string | null, chieu = 'in') => ({
    id,
    doc_id: doc,
    reason_code: ly,
    ref_type: 'manual',
    direction: chieu,
  })

  it('phiếu nằm sau 1.000 dòng sổ đầu vẫn có lý do; lý do trùng chỉ kể một lần', async () => {
    nguon.bang = {
      warehouse_movements: [
        ...day(1000, (i) => dong(`a-${so(i)}`, 'kk-1', 'N4')),
        ...day(60, (i) => dong(`b-${so(i)}`, 'pxk-2', i < 30 ? 'X5' : 'X1', 'out')),
      ],
    }

    const kq = await docsRepo.reasonsByDocIds(['kk-1', 'pxk-2'])

    expect(kq.get('kk-1')).toEqual([{ code: 'N4', ref_type: 'manual', direction: 'in' }])
    expect(kq.get('pxk-2')).toEqual([
      { code: 'X5', ref_type: 'manual', direction: 'out' },
      { code: 'X1', ref_type: 'manual', direction: 'out' },
    ])
  })

  it('phiếu thứ 201 trở đi không bị bỏ', async () => {
    const ids = day(230, (i) => `p-${so(i + 1)}`)
    nguon.bang = {
      warehouse_movements: ids.map((doc) => dong(`mv-${doc}`, doc, 'N1')),
    }

    const kq = await docsRepo.reasonsByDocIds(ids)

    expect(kq.size).toBe(230)
    expect(kq.has('p-0230')).toBe(true)
    expect(loIn('warehouse_movements', 'doc_id')).toEqual([200, 30])
  })
})

describe('docsRepo.reversalPairs', () => {
  it('1.100 phiếu đảo: đủ cả 1.100 cặp, phiếu thường không lẫn vào', async () => {
    nguon.bang = {
      warehouse_docs: [
        ...day(40, (i) => ({ id: `goc-thuong-${so(i)}`, reversal_of_doc_id: null })),
        ...day(1100, (i) => ({ id: `dao-${so(i)}`, reversal_of_doc_id: `goc-${so(i)}` })),
      ],
    }

    const kq = await docsRepo.reversalPairs()

    expect(kq.dao).toHaveLength(1100)
    expect(kq.goc.size).toBe(1100)
    expect(kq.goc.has('goc-1099')).toBe(true)
    expect(
      luotCua(nguon, 'warehouse_docs').map((l) => [l.order.join(), l.range]),
    ).toEqual([
      ['id', [0, 999]],
      ['id', [1000, 1999]],
    ])
  })

  it('DB lỗi thì ném, không coi như "chưa phiếu nào bị đảo"', async () => {
    nguon.loi = 'mất kết nối'

    await expect(docsRepo.reversalPairs()).rejects.toThrow(
      'docsRepo.reversalPairs: mất kết nối',
    )
  })
})

describe('binsRepo.materialCountByBin', () => {
  const ton = (vt: string, khu: string | null, tinhTrang = 'ok') => ({
    material_id: vt,
    bin_id: khu,
    stock_status: tinhTrang,
    qty: 5,
  })

  it('1.000 dòng chưa xếp khu đứng trước không che mất khu còn hàng', async () => {
    nguon.bang = {
      v_warehouse_stock_by_bin: [
        ...day(1000, (i) => ton(`vt-${so(i)}`, null)),
        ...day(30, (i) => ton(`vt-${so(i)}`, 'khu-a')),
        // Cùng mã, khác tình trạng → vẫn là MỘT mã đang nằm ở khu.
        ...day(30, (i) => ton(`vt-${so(i)}`, 'khu-a', 'blocked')),
      ],
    }

    const kq = await binsRepo.materialCountByBin()

    expect(kq.get('khu-a')).toBe(30)
    expect(kq.size).toBe(1)
  })

  it('6 khu × 250 mã = 1.500 dòng: khu nào cũng đếm đủ 250', async () => {
    const khu = day(6, (i) => `khu-${i + 1}`)
    nguon.bang = {
      v_warehouse_stock_by_bin: khu.flatMap((k) =>
        day(250, (i) => ton(`vt-${so(i)}`, k)),
      ),
    }

    const kq = await binsRepo.materialCountByBin()

    expect([...kq.entries()].sort()).toEqual(khu.map((k) => [k, 250]))
    expect(
      luotCua(nguon, 'v_warehouse_stock_by_bin').map((l) => [l.order.join(), l.range]),
    ).toEqual([
      ['bin_id,material_id,stock_status', [0, 999]],
      ['bin_id,material_id,stock_status', [1000, 1999]],
    ])
  })

  it('DB lỗi thì ném — đếm ra 0 là cho phép ngừng một khu còn hàng', async () => {
    nguon.loi = 'mất kết nối'

    await expect(binsRepo.materialCountByBin()).rejects.toThrow(
      'binsRepo.materialCountByBin: mất kết nối',
    )
  })
})

describe('stockByBin', () => {
  const ton = (vt: string, khu: string, loai: string, sl = 3) => ({
    material_id: vt,
    bin_id: khu,
    bin_code: khu.toUpperCase(),
    bin_name: `Khu ${khu}`,
    bin_kind: loai,
    stock_status: 'ok',
    qty: sl,
  })

  it('khu nhận giữ 1.100 mã chưa cất: màn Chờ cất thấy đủ 1.100', async () => {
    nguon.bang = {
      v_warehouse_stock_by_bin: [
        ...day(300, (i) => ton(`vt-ke-${so(i)}`, 'ke-1', 'storage')),
        ...day(1100, (i) => ton(`vt-${so(i)}`, 'nhan', 'receiving')),
      ],
    }

    const kq = await stockByBin({ bin_kind: 'receiving' })

    expect(kq).toHaveLength(1100)
    expect(kq.every((r) => r.bin_kind === 'receiving' && r.qty === 3)).toBe(true)
    expect(new Set(kq.map((r) => r.material_id)).size).toBe(1100)
    expect(
      luotCua(nguon, 'v_warehouse_stock_by_bin').map((l) => [l.order.join(), l.range]),
    ).toEqual([
      ['material_id,bin_id,stock_status', [0, 999]],
      ['material_id,bin_id,stock_status', [1000, 1999]],
    ])
  })

  it('450 mã × 3 khu = 1.350 dòng: đủ mọi dòng, mỗi lô `.in()` tối đa 200 mã', async () => {
    const ids = day(450, (i) => `vt-${so(i)}`)
    nguon.bang = {
      v_warehouse_stock_by_bin: [
        ...ids.flatMap((vt) =>
          ['ke-1', 'ke-2', 'ke-3'].map((k) => ton(vt, k, 'storage')),
        ),
        ton('vt-khac', 'ke-1', 'storage'),
      ],
    }

    const kq = await stockByBin({ material_ids: ids })

    expect(kq).toHaveLength(1350)
    expect(kq.some((r) => r.material_id === 'vt-khac')).toBe(false)
    expect(loIn('v_warehouse_stock_by_bin', 'material_id')).toEqual([200, 200, 50])
  })

  it('danh sách mã rỗng thì không đọc gì', async () => {
    nguon.bang = { v_warehouse_stock_by_bin: [ton('vt-1', 'ke-1', 'storage')] }

    expect(await stockByBin({ material_ids: [] })).toEqual([])
    expect(nguon.luot).toHaveLength(0)
  })

  it('DB lỗi thì ném — trả rỗng là báo "kệ không đủ hàng" trong khi đọc hỏng', async () => {
    nguon.loi = 'mất kết nối'

    await expect(stockByBin({ bin_kind: 'receiving' })).rejects.toThrow(
      'stockByBin: mất kết nối',
    )
    await expect(stockByBin({ material_ids: ['vt-1'] })).rejects.toThrow('mất kết nối')
  })
})

describe('issuedByLsx', () => {
  it('lệnh có 1.210 dòng sổ: đã cấp = xuất − trả lại, không hụt phần sau dòng 1.000', async () => {
    const dong = (i: number, vt: string, chieu: string, sl: number, lenh = 'lenh-1') => ({
      id: `mv-${so(i)}`,
      production_order_id: lenh,
      material_id: vt,
      direction: chieu,
      qty: sl,
    })
    nguon.bang = {
      warehouse_movements: [
        ...day(1150, (i) => dong(i, 'vt-1', 'out', 2)),
        ...day(50, (i) => dong(1150 + i, 'vt-1', 'in', 2)), // trả lại kho
        ...day(10, (i) => dong(1200 + i, 'vt-2', 'out', 5)),
        dong(9000, 'vt-1', 'out', 500, 'lenh-khac'),
      ],
    }

    const kq = await issuedByLsx('lenh-1')

    expect(kq.get('vt-1')).toBe(2200) // 1.150 × 2 − 50 × 2
    expect(kq.get('vt-2')).toBe(50)
    expect(luotCua(nguon, 'warehouse_movements').map((l) => [l.order.join(), l.range])) // prettier-ignore
      .toEqual([
        ['id', [0, 999]],
        ['id', [1000, 1999]],
      ])
  })

  it('DB lỗi thì ném — coi như "chưa cấp gì" là để lọt xuất vượt định mức', async () => {
    nguon.loi = 'mất kết nối'

    await expect(issuedByLsx('lenh-1')).rejects.toThrow('issuedByLsx: mất kết nối')
  })
})

describe('lsxRemainingByIds', () => {
  const dong = (lenh: string, i: number) => ({
    production_order_id: lenh,
    material_id: `vt-${so(i)}`,
    qty_remaining: '1.5',
  })

  it('30 lệnh × 80 vật tư = 2.400 dòng: đủ cả 2.400, số còn lại không hụt', async () => {
    const lenh = day(30, (i) => `lenh-${so(i + 1)}`)
    nguon.bang = {
      v_lsx_material_status: lenh.flatMap((l) => day(80, (i) => dong(l, i))),
    }

    const kq = await lsxRemainingByIds(lenh)

    expect(kq).toHaveLength(2400)
    expect(kq.reduce((s, r) => s + r.qty_remaining, 0)).toBe(3600)
    expect(kq.filter((r) => r.production_order_id === 'lenh-0030')).toHaveLength(80)
    expect(
      luotCua(nguon, 'v_lsx_material_status').map((l) => [l.order.join(), l.range]),
    ).toEqual([
      ['production_order_id,material_id', [0, 999]],
      ['production_order_id,material_id', [1000, 1999]],
      ['production_order_id,material_id', [2000, 2999]],
    ])
  })

  it('250 lệnh: chia lô, lệnh thứ 250 vẫn có số', async () => {
    const lenh = day(250, (i) => `lenh-${so(i + 1)}`)
    nguon.bang = { v_lsx_material_status: lenh.map((l) => dong(l, 1)) }

    const kq = await lsxRemainingByIds(lenh)

    expect(kq).toHaveLength(250)
    expect(loIn('v_lsx_material_status', 'production_order_id')).toEqual([200, 50])
  })
})

describe('bomAllocationByCode', () => {
  const sp = day(30, (i) => `sp-${so(i + 1, 2)}`)
  const ma = day(60, (i) => `VT-${so(i + 1, 3)}`)
  // Nguồn giả lọc theo ĐÚNG tên cột truyền vào `.eq()` — kể cả cột của bảng nhúng.
  const dongDon = (lenh: string) =>
    sp.map((p) => ({
      product_id: p,
      qty: 10,
      product: { name: `Ghế ${p}\nghi chú dòng hai` },
      'order.production_order_id': lenh,
    }))
  const dinhMucSong = (sl: number) =>
    sp.flatMap((p) =>
      ma.map((m) => ({
        id: `part-${p}-${m}`,
        product_id: p,
        material_code: m,
        qty: sl,
      })),
    )

  it('ảnh chụp 30 SP × 60 mã = 1.800 dòng: SP nào cũng lấy định mức ĐÃ CHỐT, không rơi sang định mức sống', async () => {
    nguon.bang = {
      sales_order_lines: [...dongDon('lenh-1'), ...dongDon('lenh-khac')],
      production_order_boms: [
        ...sp.flatMap((p) =>
          ma.map((m) => ({
            production_order_id: 'lenh-1',
            product_id: p,
            material_code: m,
            qty_per_unit: 2,
          })),
        ),
        {
          production_order_id: 'lenh-khac',
          product_id: sp[0],
          material_code: ma[0],
          qty_per_unit: 77,
        },
      ],
      // Định mức sống đã đổi sau khi lệnh chốt — KHÔNG được đọc tới.
      technical_product_parts: dinhMucSong(99),
    }

    const kq = await bomAllocationByCode('lenh-1')

    expect(kq.size).toBe(60)
    for (const m of [ma[0], ma[39], ma[40], ma[59]]) {
      const ds = kq.get(m) ?? []
      expect(ds).toHaveLength(30)
      expect(ds.every((d) => d.per_unit === 2 && d.qty === 10)).toBe(true)
    }
    expect(kq.get(ma[59])?.[29].product).toBe('Ghế sp-30')
    expect(
      luotCua(nguon, 'production_order_boms').map((l) => [l.order.join(), l.range]),
    ).toEqual([
      ['product_id,material_code', [0, 999]],
      ['product_id,material_code', [1000, 1999]],
    ])
    expect(luotCua(nguon, 'technical_product_parts')).toHaveLength(0)
  })

  it('chưa có ảnh chụp, định mức sống 1.800 dòng: SP cuối vẫn có ghi chú phân bổ; cùng mã nhiều chi tiết thì cộng dồn', async () => {
    nguon.bang = {
      sales_order_lines: dongDon('lenh-1'),
      production_order_boms: [],
      technical_product_parts: [
        ...dinhMucSong(2),
        // "chân trước 2c + chân sau 2c" = 4c/sp, và dòng chưa gắn mã thì bỏ.
        { id: 'part-them', product_id: sp[29], material_code: ma[59], qty: 2 },
        { id: 'part-rong', product_id: sp[29], material_code: null, qty: 9 },
      ],
    }

    const kq = await bomAllocationByCode('lenh-1')

    expect(kq.size).toBe(60)
    expect(kq.get(ma[0])).toHaveLength(30)
    const cuoi = kq.get(ma[59]) ?? []
    expect(cuoi).toHaveLength(30)
    expect(cuoi.find((d) => d.product === 'Ghế sp-30')?.per_unit).toBe(4)
    expect(cuoi.find((d) => d.product === 'Ghế sp-01')?.per_unit).toBe(2)
    expect(trang('technical_product_parts')).toEqual([
      [0, 999],
      [1000, 1999],
    ])
  })

  it('lệnh không có dòng SP thì không đọc định mức', async () => {
    nguon.bang = { sales_order_lines: dongDon('lenh-khac') }

    expect((await bomAllocationByCode('lenh-1')).size).toBe(0)
    expect(luotCua(nguon, 'production_order_boms')).toHaveLength(0)
  })
})

/*
 * BA HÀM ĐỌC DÒNG CỦA MỘT PHIẾU — không xin giới hạn nào nên cũng bị cắt ở 1.000.
 * Các dòng của một phiếu cùng `created_at` (ghi bằng một lệnh insert): phiếu
 * thường phải giữ nguyên thứ tự ghi, chỉ phiếu chạm trần mới đọc lại theo trang
 * với khoá (giờ ghi, id).
 */
const LUC_GHI = '2026-11-30T03:00:00.000Z'
const motLuot = (bang: string) =>
  luotCua(nguon, bang).map((l) => [l.order.join(), l.range])

describe('docsRepo.listLines', () => {
  const dong = (id: string, doc: string, i: number) => ({
    id,
    doc_id: doc,
    material_id: `vt-${so(i)}`,
    direction: 'in',
    qty: '2.50',
    qty_rejected: 0,
    qc_status: null,
    ref_type: 'po',
    reason_code: 'N1',
    ref_no: null,
    shelf_location: null,
    note: null,
    created_by: 'u-1',
    created_at: LUC_GHI,
    unit_cost: '12000',
    po_line_id: `dong-don-${so(i)}`,
    production_order_id: null,
    purchase_request_line_id: null,
    bin_id: 'ke-1',
    stock_status: 'ok',
    material: { code: `NH-${so(i)}`, name: `Nhôm ${i}`, unit: 'cây' },
    po_line: [{ qty_ordered: '10' }],
  })

  it('phiếu 1.250 dòng: đủ 1.250, không lặp, không lẫn dòng phiếu khác', async () => {
    nguon.bang = {
      warehouse_movements: [
        ...day(1250, (i) => dong(`mv-${so(i)}`, 'kk-lon', i)),
        ...day(30, (i) => dong(`khac-${so(i)}`, 'phieu-khac', i)),
      ],
    }

    const kq = await docsRepo.listLines('kk-lon')

    expect(kq).toHaveLength(1250)
    expect(new Set(kq.map((l) => l.id)).size).toBe(1250)
    expect(kq.some((l) => l.id.startsWith('khac-'))).toBe(false)
    expect(kq[1249]).toMatchObject({
      id: 'mv-1249',
      qty: 2.5,
      unit_cost: 12000,
      qty_ordered: 10,
      material_code: 'NH-1249',
      stock_status: 'ok',
    })
    // Lượt đầu chạm trần → đọc lại theo trang, xếp theo khoá không trùng.
    expect(motLuot('warehouse_movements')).toEqual([
      ['created_at', null],
      ['created_at,id', [0, 999]],
      ['created_at,id', [1000, 1999]],
    ])
  })

  it('phiếu thường: một lượt đọc, dòng giữ đúng thứ tự ghi chứ không xếp theo id', async () => {
    // id cố ý NGƯỢC thứ tự ghi — xếp thêm theo id là dòng trên phiếu in đảo lộn.
    const ghi = day(40, (i) => dong(`mv-${so(999 - i)}`, 'pnk-1', i))
    nguon.bang = { warehouse_movements: ghi }

    const kq = await docsRepo.listLines('pnk-1')

    expect(kq.map((l) => l.id)).toEqual(ghi.map((r) => r.id))
    expect(motLuot('warehouse_movements')).toEqual([['created_at', null]])
  })

  it('DB lỗi thì ném — không đảo / điều chỉnh trên phiếu "không có dòng"', async () => {
    nguon.loi = 'mất kết nối'

    await expect(docsRepo.listLines('pnk-1')).rejects.toThrow(
      'docsRepo.listLines: mất kết nối',
    )
  })
})

describe('stocktakeRepo.listByDoc', () => {
  const dong = (id: string, doc: string, i: number) => ({
    id,
    doc_id: doc,
    material_id: `vt-${so(i)}`,
    system_qty: '10',
    counted_qty: '8',
    diff: '-2',
    note: null,
    created_at: LUC_GHI,
    material: { code: `ST-${so(i)}`, name: `Sắt ${i}`, unit: 'cây' },
  })

  it('biên bản 1.100 dòng: duyệt thấy đủ 1.100 dòng chênh lệch', async () => {
    nguon.bang = {
      warehouse_stocktake_lines: [
        ...day(1100, (i) => dong(`kk-${so(i)}`, 'bb-1', i)),
        dong('kk-khac', 'bb-2', 1),
      ],
    }

    const kq = await stocktakeRepo.listByDoc('bb-1')

    expect(kq).toHaveLength(1100)
    expect(new Set(kq.map((l) => l.id)).size).toBe(1100)
    expect(kq.reduce((s, l) => s + l.diff, 0)).toBe(-2200)
    expect(kq[1099]).toMatchObject({ id: 'kk-1099', counted_qty: 8, material_code: 'ST-1099' }) // prettier-ignore
    expect(motLuot('warehouse_stocktake_lines')).toEqual([
      ['created_at', null],
      ['created_at,id', [0, 999]],
      ['created_at,id', [1000, 1999]],
    ])
  })

  it('biên bản thường: một lượt đọc, giữ thứ tự ghi', async () => {
    const ghi = day(25, (i) => dong(`kk-${so(999 - i)}`, 'bb-1', i))
    nguon.bang = { warehouse_stocktake_lines: ghi }

    const kq = await stocktakeRepo.listByDoc('bb-1')

    expect(kq.map((l) => l.id)).toEqual(ghi.map((r) => r.id))
    expect(motLuot('warehouse_stocktake_lines')).toEqual([['created_at', null]])
  })

  it('DB lỗi thì ném — trả rỗng là biên bản được đóng mà chênh lệch chưa vào sổ', async () => {
    nguon.loi = 'mất kết nối'

    await expect(stocktakeRepo.listByDoc('bb-1')).rejects.toThrow(
      'stocktakeRepo.listByDoc: mất kết nối',
    )
  })
})

describe('docsRepo.redoLines', () => {
  const dong = (
    id: string,
    i: number,
    sl: number,
    tinhTrang: string,
    them: Record<string, unknown> = {},
  ) => ({
    id,
    doc_id: 'pnk-1',
    direction: 'in',
    po_line_id: `dong-don-${so(i)}`,
    qty: sl,
    stock_status: tinhTrang,
    note: null,
    qty2_actual: null,
    created_at: LUC_GHI,
    ...them,
  })

  it('phiếu 1.200 dòng nhập trên 600 dòng đơn: dòng đơn nào cũng cộng đủ phần đạt + phần khu chờ', async () => {
    nguon.bang = {
      warehouse_movements: [
        // 600 dòng ĐẠT ghi trước, 600 dòng KHU CHỜ ghi sau → phần sau rơi ngoài 1.000 dòng đầu.
        ...day(600, (i) => dong(`a-${so(i)}`, i, 5, 'ok', { note: `ghi chú ${i}`, qty2_actual: 10 })), // prettier-ignore
        ...day(600, (i) => dong(`b-${so(i)}`, i, 3, 'blocked', { qty2_actual: 2 })),
        // Không tính: dòng xuất, dòng không theo đơn, dòng của phiếu khác.
        dong('x-1', 0, 99, 'ok', { direction: 'out' }),
        dong('x-2', 0, 99, 'ok', { po_line_id: null }),
        dong('x-3', 0, 99, 'ok', { doc_id: 'phieu-khac' }),
      ],
    }

    const kq = await docsRepo.redoLines('pnk-1')

    expect(kq.size).toBe(600)
    for (const i of [0, 399, 400, 599]) {
      expect(kq.get(`dong-don-${so(i)}`)).toEqual({
        qty: 8,
        stock_status: 'blocked',
        note: `ghi chú ${i}`,
        qty2_actual: 12,
      })
    }
    expect(motLuot('warehouse_movements')).toEqual([
      ['', null],
      ['created_at,id', [0, 999]],
      ['created_at,id', [1000, 1999]],
    ])
  })

  it('phiếu thường: một lượt đọc; không cân kg thì kg để trống', async () => {
    nguon.bang = {
      warehouse_movements: [dong('a-1', 1, 5, 'ok'), dong('a-2', 2, 7, 'qc')],
    }

    const kq = await docsRepo.redoLines('pnk-1')

    expect(kq.get('dong-don-0001')).toEqual({ qty: 5, stock_status: 'ok', note: null, qty2_actual: null }) // prettier-ignore
    expect(kq.get('dong-don-0002')?.stock_status).toBe('qc')
    expect(motLuot('warehouse_movements')).toEqual([['', null]])
  })

  it('DB lỗi thì ném kèm tên việc', async () => {
    nguon.loi = 'mất kết nối'

    await expect(docsRepo.redoLines('pnk-1')).rejects.toThrow(
      'docsRepo.redoLines: mất kết nối',
    )
  })
})
