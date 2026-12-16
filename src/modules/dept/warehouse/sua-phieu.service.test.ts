import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/modules/core/rbac/rbac.service', () => ({ assertAction: vi.fn() }))
vi.mock('@/modules/dept/supply/supply.repo', () => ({
  supplyRepo: {
    poIdsByLineIds: vi.fn(async () => ['po1']),
    refreshStatusFromReceipts: vi.fn(),
  },
}))
vi.mock('@/modules/dept/supply/po-shipments.sync', () => ({
  syncShipmentsFromReceipts: vi.fn(),
}))
vi.mock('./stock.repo', () => ({
  docsRepo: { findById: vi.fn(), findReversalOf: vi.fn(async () => null) },
  onHandMany: vi.fn(),
  stockByBin: vi.fn(async () => []),
}))
vi.mock('./sua-phieu.repo', () => ({
  suaPhieuRepo: {
    dongPhieu: vi.fn(),
    ngayKhoa: vi.fn(async () => null),
    doiSo: vi.fn(),
    xoaDong: vi.fn(),
    ghiLichSu: vi.fn(),
    lichSu: vi.fn(),
    dauXuat: vi.fn(),
    doiDau: vi.fn(),
  },
}))
vi.mock('./noi-nhan.repo', () => ({ noiNhanRepo: { findById: vi.fn() } }))
vi.mock('./de-nghi.repo', () => ({ deNghiRepo: { requestIdsOfLines: vi.fn() } }))
vi.mock('./de-nghi.so-kho', () => ({ capNhatTheoSoKho: vi.fn() }))

import { suaPhieuService } from './sua-phieu.service'
import { docsRepo, onHandMany } from './stock.repo'
import { suaPhieuRepo } from './sua-phieu.repo'
import { supplyRepo } from '@/modules/dept/supply/supply.repo'
import { noiNhanRepo } from './noi-nhan.repo'

const user = { id: 'u-nu', role: 'employee' } as never
const dong = (p: Partial<Record<string, unknown>> = {}) => ({
  id: 'mv1',
  material_id: 'm1',
  direction: 'in',
  qty: 2,
  qty_rejected: 0,
  stock_status: 'ok',
  bin_id: null,
  qty_entered: null,
  factor_entered: null,
  qty2_actual: null,
  po_line_id: 'pl1',
  purchase_request_line_id: null,
  code: 'NK-0236',
  name: 'Ống',
  unit: 'Kg',
  ...p,
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(suaPhieuRepo.ngayKhoa).mockResolvedValue(null)
  vi.mocked(docsRepo.findReversalOf).mockResolvedValue(null)
  vi.mocked(docsRepo.findById).mockResolvedValue({
    id: 'd1',
    code: 'PNK-2026-0299',
    kind: 'receipt',
    status: 'posted',
    reversal_of_doc_id: null,
    doc_date: '2026-12-05',
  } as never)
  vi.mocked(suaPhieuRepo.dongPhieu).mockResolvedValue([
    dong(),
    dong({
      id: 'mv2',
      material_id: 'm2',
      qty: 4,
      code: 'NK-0042',
      unit: 'Cây',
      factor_entered: 2,
      qty2_actual: 8,
    }),
  ] as never)
  vi.mocked(onHandMany).mockResolvedValue(
    new Map([
      ['m1', 10],
      ['m2', 10],
    ]),
  )
})

describe('suaSoLuong — sửa phiếu nhập tại chỗ', () => {
  it('về 0 thì xoá dòng sổ, đổi số thì cập nhật kèm số gõ + kg theo tỉ lệ; ghi lịch sử; đơn mua tính lại', async () => {
    const r = await suaPhieuService.suaSoLuong(user, 'd1', {
      lines: [
        { id: 'mv1', qty: 0 },
        { id: 'mv2', qty: 3 },
      ],
      reason: 'NCC mang về',
    })
    expect(suaPhieuRepo.xoaDong).toHaveBeenCalledWith('mv1')
    expect(suaPhieuRepo.doiSo).toHaveBeenCalledWith('mv2', {
      qty: 3,
      qty_entered: 1.5,
      qty2_actual: 6,
    })
    expect(vi.mocked(suaPhieuRepo.ghiLichSu).mock.calls[0][0]).toMatchObject({
      doc_id: 'd1',
      edited_by: 'u-nu',
      reason: 'NCC mang về',
      summary: 'NK-0236: 2 → 0 Kg · NK-0042: 4 → 3 Cây',
    })
    expect(r.tom_tat).toMatch(/NK-0236/)
    expect(supplyRepo.refreshStatusFromReceipts).toHaveBeenCalledWith('po1')
  })

  it('bớt nhiều hơn tồn còn → 409, không ghi gì', async () => {
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 1]]))
    await expect(
      suaPhieuService.suaSoLuong(user, 'd1', { lines: [{ id: 'mv1', qty: 0 }] }),
    ).rejects.toThrow(/đã xuất dùng/)
    expect(suaPhieuRepo.xoaDong).not.toHaveBeenCalled()
    expect(suaPhieuRepo.ghiLichSu).not.toHaveBeenCalled()
  })

  it('phiếu thuộc kỳ đã chốt → chặn', async () => {
    vi.mocked(suaPhieuRepo.ngayKhoa).mockResolvedValue('2026-12-31')
    await expect(
      suaPhieuService.suaSoLuong(user, 'd1', { lines: [{ id: 'mv1', qty: 1 }] }),
    ).rejects.toThrow(/kỳ kho đã chốt/)
  })

  it('phiếu đã đảo / dòng lạ → chặn', async () => {
    await expect(
      suaPhieuService.suaSoLuong(user, 'd1', { lines: [{ id: 'xx', qty: 1 }] }),
    ).rejects.toThrow(/không thuộc phiếu/)
    vi.mocked(docsRepo.findReversalOf).mockResolvedValue({
      id: 'r',
      code: 'PXK-2026-0001',
    })
    await expect(
      suaPhieuService.suaSoLuong(user, 'd1', { lines: [{ id: 'mv1', qty: 1 }] }),
    ).rejects.toThrow(/đã được đảo/)
  })
})

describe('suaSoLuong — sửa phiếu xuất tại chỗ (12/12/2026)', () => {
  const xuat = (p: Partial<Record<string, unknown>> = {}) =>
    dong({ direction: 'out', ref_type: 'daily', po_line_id: null, ...p })

  beforeEach(() => {
    vi.mocked(docsRepo.findById).mockResolvedValue({
      id: 'x1',
      code: 'PXK-2026-0101',
      kind: 'issue',
      status: 'posted',
      reversal_of_doc_id: null,
      doc_date: '2026-12-10',
    } as never)
    vi.mocked(suaPhieuRepo.dongPhieu).mockResolvedValue([
      xuat({ qty: 20 }),
      xuat({
        id: 'mv2',
        material_id: 'm2',
        ref_type: 'lsx',
        qty: 600,
        code: 'NK-0042',
        unit: 'Kg',
        qty_entered: 720000,
        factor_entered: 1 / 1200,
      }),
    ] as never)
  })

  it('tăng trong tồn + bớt (hàng về lại tồn) → đổi số ngay trên dòng sổ, số gõ theo đơn vị khác đi theo, ghi lịch sử', async () => {
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 180]]))
    const r = await suaPhieuService.suaSoLuong(user, 'x1', {
      lines: [
        { id: 'mv1', qty: 200 },
        { id: 'mv2', qty: 300 },
      ],
      reason: 'gõ nhầm',
    })
    // Chỉ kiểm tồn cho phần TĂNG (m1 +180); m2 bớt thì không hỏi tồn.
    expect(onHandMany).toHaveBeenCalledWith(['m1'])
    expect(suaPhieuRepo.doiSo).toHaveBeenCalledWith('mv1', { qty: 200 })
    expect(suaPhieuRepo.doiSo).toHaveBeenCalledWith('mv2', {
      qty: 300,
      qty_entered: 360000,
    })
    expect(vi.mocked(suaPhieuRepo.ghiLichSu).mock.calls[0][0]).toMatchObject({
      doc_id: 'x1',
      summary: 'NK-0236: 20 → 200 Kg · NK-0042: 600 → 300 Kg',
    })
    expect(r.tom_tat).toMatch(/20 → 200/)
    // Phiếu xuất không gắn đơn mua → không tính lại đơn.
    expect(supplyRepo.refreshStatusFromReceipts).not.toHaveBeenCalled()
  })

  it('tăng quá tồn còn → 409 nói mã + số thiếu, không ghi gì', async () => {
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 100]]))
    await expect(
      suaPhieuService.suaSoLuong(user, 'x1', { lines: [{ id: 'mv1', qty: 200 }] }),
    ).rejects.toThrow(/không đủ để xuất thêm: NK-0236 cần thêm 180, tồn còn 100/)
    expect(suaPhieuRepo.doiSo).not.toHaveBeenCalled()
    expect(suaPhieuRepo.ghiLichSu).not.toHaveBeenCalled()
  })

  it('bớt về 0 một dòng → xoá dòng sổ, không kiểm tồn', async () => {
    await suaPhieuService.suaSoLuong(user, 'x1', { lines: [{ id: 'mv1', qty: 0 }] })
    expect(onHandMany).not.toHaveBeenCalled()
    expect(suaPhieuRepo.xoaDong).toHaveBeenCalledWith('mv1')
  })

  it('phiếu xuất máy sinh (điều chỉnh / kiểm kê) → chặn, không ghi gì', async () => {
    vi.mocked(suaPhieuRepo.dongPhieu).mockResolvedValue([xuat({ ref_type: 'adjust' })] as never) // prettier-ignore
    await expect(
      suaPhieuService.suaSoLuong(user, 'x1', { lines: [{ id: 'mv1', qty: 5 }] }),
    ).rejects.toThrow(/máy sinh/)
    expect(suaPhieuRepo.doiSo).not.toHaveBeenCalled()
  })

  it('kỳ đã chốt → chặn, câu gỡ nói lập phiếu mới (không có Điều chỉnh chênh lệch)', async () => {
    vi.mocked(suaPhieuRepo.ngayKhoa).mockResolvedValue('2026-12-31')
    await expect(
      suaPhieuService.suaSoLuong(user, 'x1', { lines: [{ id: 'mv1', qty: 5 }] }),
    ).rejects.toThrow(/lập phiếu xuất \/ nhập lại/)
  })

  it('phiếu chuyển kho / kiểm kê → không sửa tại chỗ', async () => {
    vi.mocked(docsRepo.findById).mockResolvedValue({
      id: 't1',
      kind: 'transfer',
      status: 'posted',
      reversal_of_doc_id: null,
    } as never)
    await expect(
      suaPhieuService.suaSoLuong(user, 't1', { lines: [{ id: 'mv1', qty: 5 }] }),
    ).rejects.toThrow(/phiếu nhập và phiếu xuất/)
  })
})

/*
 * SỬA THÔNG TIN PHIẾU XUẤT (12/12/2026). Ca thật: PXK-2026-0058 ghi nơi nhận "Kho",
 * đúng là "Khoán Thúy" — đã phải đảo cả phiếu (3 dòng) rồi lập lại PXK-2026-0079.
 */
describe('suaThongTinXuat — sửa nơi nhận / người lấy / ghi chú phiếu xuất (12/12/2026)', () => {
  beforeEach(() => {
    vi.mocked(docsRepo.findById).mockResolvedValue({
      id: 'x58',
      code: 'PXK-2026-0058',
      kind: 'issue',
      status: 'posted',
      reversal_of_doc_id: null,
      doc_date: '2026-12-06',
    } as never)
    vi.mocked(suaPhieuRepo.dongPhieu).mockResolvedValue([
      dong({ direction: 'out', ref_type: 'daily', po_line_id: null }),
    ] as never)
    vi.mocked(suaPhieuRepo.dauXuat).mockResolvedValue({
      recipient_id: 'r-kho',
      noi_ten: 'Kho',
      counterparty: 'Kho · Tô thị Thanh Thúy',
      note: 'Lấy gấp · [Vượt khả dụng] lệnh 13 cần trước',
    })
    vi.mocked(noiNhanRepo.findById).mockResolvedValue({
      id: 'r-khoan',
      name: 'Khoán Thúy',
      grp: 'khoan',
      department_id: null,
    })
  })

  it('đổi nơi nhận → bên nhận in trên phiếu ghép lại "Nơi · Người lấy", vết máy trong ghi chú giữ nguyên, ghi lịch sử', async () => {
    const r = await suaPhieuService.suaThongTinXuat(user, 'x58', {
      recipient_id: 'r-khoan',
      nguoi_lay: 'Tô thị Thanh Thúy',
      note: 'Lấy gấp',
      reason: 'ghi nhầm nơi nhận',
    })
    expect(suaPhieuRepo.doiDau).toHaveBeenCalledWith('x58', {
      recipient_id: 'r-khoan',
      counterparty: 'Khoán Thúy · Tô thị Thanh Thúy',
      note: 'Lấy gấp · [Vượt khả dụng] lệnh 13 cần trước',
    })
    expect(r.tom_tat).toBe('Nơi nhận: Kho → Khoán Thúy')
    expect(suaPhieuRepo.ghiLichSu).toHaveBeenCalledWith(
      expect.objectContaining({
        doc_id: 'x58',
        reason: 'ghi nhầm nơi nhận',
        changes: { loai: 'thong-tin', doi: [{ label: 'Nơi nhận', truoc: 'Kho', sau: 'Khoán Thúy' }] }, // prettier-ignore
        summary: 'Nơi nhận: Kho → Khoán Thúy',
      }),
    )
    // Không đụng dòng sổ: tồn, giá giữ nguyên.
    expect(suaPhieuRepo.doiSo).not.toHaveBeenCalled()
    expect(onHandMany).not.toHaveBeenCalled()
  })

  it('giữ nơi nhận, đổi người lấy + ghi chú → không tra danh mục, giữ chữ nơi đang in', async () => {
    await suaPhieuService.suaThongTinXuat(user, 'x58', {
      recipient_id: 'r-kho',
      nguoi_lay: 'Anh Tuấn',
      note: '',
    })
    expect(noiNhanRepo.findById).not.toHaveBeenCalled()
    expect(suaPhieuRepo.doiDau).toHaveBeenCalledWith('x58', {
      recipient_id: 'r-kho',
      counterparty: 'Kho · Anh Tuấn',
      note: '[Vượt khả dụng] lệnh 13 cần trước',
    })
  })

  it('không đổi gì → chặn, không ghi', async () => {
    await expect(
      suaPhieuService.suaThongTinXuat(user, 'x58', {
        recipient_id: 'r-kho',
        nguoi_lay: 'Tô thị Thanh Thúy',
        note: 'Lấy gấp',
      }),
    ).rejects.toThrow(/Chưa đổi thông tin nào/)
    expect(suaPhieuRepo.doiDau).not.toHaveBeenCalled()
    expect(suaPhieuRepo.ghiLichSu).not.toHaveBeenCalled()
  })

  it('bỏ trống nơi nhận khi phiếu đang có → chặn; nơi đã xoá khỏi danh mục → chặn', async () => {
    await expect(
      suaPhieuService.suaThongTinXuat(user, 'x58', { recipient_id: null, nguoi_lay: '', note: '' }), // prettier-ignore
    ).rejects.toThrow(/Chọn nơi nhận/)
    vi.mocked(noiNhanRepo.findById).mockResolvedValue(null)
    await expect(
      suaPhieuService.suaThongTinXuat(user, 'x58', { recipient_id: 'r-mat', nguoi_lay: '', note: '' }), // prettier-ignore
    ).rejects.toThrow(/không còn trong danh mục/)
    expect(suaPhieuRepo.doiDau).not.toHaveBeenCalled()
  })

  it('cùng cửa với sửa số lượng: phiếu máy sinh, kỳ đã chốt, phiếu nhập → chặn', async () => {
    vi.mocked(suaPhieuRepo.dongPhieu).mockResolvedValue([
      dong({ direction: 'out', ref_type: 'adjust', po_line_id: null }),
    ] as never)
    const dung = { recipient_id: 'r-khoan', nguoi_lay: '', note: '' }
    await expect(suaPhieuService.suaThongTinXuat(user, 'x58', dung)).rejects.toThrow(
      /máy sinh/,
    )
    vi.mocked(suaPhieuRepo.ngayKhoa).mockResolvedValue('2026-12-31')
    await expect(suaPhieuService.suaThongTinXuat(user, 'x58', dung)).rejects.toThrow(/kỳ kho đã chốt/) // prettier-ignore
    vi.mocked(docsRepo.findById).mockResolvedValue({ id: 'd1', kind: 'receipt', status: 'posted' } as never) // prettier-ignore
    await expect(suaPhieuService.suaThongTinXuat(user, 'x58', dung)).rejects.toThrow(/chỉ.*phiếu xuất|cho phiếu xuất/i) // prettier-ignore
    expect(suaPhieuRepo.doiDau).not.toHaveBeenCalled()
  })
})
