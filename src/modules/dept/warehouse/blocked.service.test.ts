import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('./blocked.repo', () => ({ blockedLots: vi.fn(), goPhieuVuaGhi: vi.fn() }))
vi.mock('./stock.repo', () => ({
  binsRepo: { findById: vi.fn(), byKind: vi.fn() },
  docsRepo: { nextCode: vi.fn(), insert: vi.fn() },
  warehousesRepo: { mainId: vi.fn() },
  insertMovements: vi.fn(),
  stockByBin: vi.fn(),
}))
vi.mock('@/modules/core/rbac/rbac.service', () => ({ assertAction: vi.fn() }))
vi.mock('@/modules/dept/supply/khu-cho.repo', () => ({ khuChoCuaVatTu: vi.fn() }))
vi.mock('@/modules/dept/supply/po-shipments.sync', () => ({ syncShipmentsFromReceipts: vi.fn() }))
vi.mock('@/modules/dept/supply/po-tracking.repo', () => ({
  poTrackingRepo: { ngoaiDonIssues: vi.fn(), issuesOfPos: vi.fn() },
}))

import { blockedService, mucGap, tuoiNgay } from './blocked.service'
import { blockedLots, goPhieuVuaGhi } from './blocked.repo'
import { poTrackingRepo } from '@/modules/dept/supply/po-tracking.repo'
import { khuChoCuaVatTu } from '@/modules/dept/supply/khu-cho.repo'
import { supplyRepo } from '@/modules/dept/supply/supply.repo'
import {
  binsRepo,
  docsRepo,
  insertMovements,
  stockByBin,
  warehousesRepo,
} from './stock.repo'
import type { User } from '@/modules/core/users/users.repo'

const admin = { id: 'u1', role: 'admin', department_id: null } as unknown as User
const thuKho = { id: 'u2', role: 'employee', department_id: 'd-kho' } as unknown as User

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(warehousesRepo.mainId).mockResolvedValue('wh-main')
  vi.mocked(khuChoCuaVatTu).mockResolvedValue([])
  vi.mocked(docsRepo.nextCode).mockResolvedValue('DCK-2026-0001')
  vi.mocked(docsRepo.insert).mockResolvedValue({ id: 'doc1', code: 'DCK-2026-0001' })
  vi.mocked(stockByBin).mockResolvedValue([
    { material_id: 'm1', bin_id: 'b1', bin_code: 'KHOA-01', bin_name: null, bin_kind: 'blocked', stock_status: 'blocked', qty: 50 }, // prettier-ignore
  ])
})

describe('tuổi và mức gấp', () => {
  const now = new Date('2026-09-15T10:00:00Z')

  it('đếm theo ngày trọn', () => {
    expect(tuoiNgay('2026-09-15T09:00:00Z', now)).toBe(0)
    expect(tuoiNgay('2026-09-12T10:00:00Z', now)).toBe(3)
    expect(tuoiNgay(null, now)).toBeNull()
  })

  /** Quá 3 ngày warn, quá 7 ngày stop — sổ §2.3. */
  it('mức gấp theo đúng hai mốc của sổ', () => {
    expect(mucGap(0)).toBe('neutral')
    expect(mucGap(3)).toBe('neutral')
    expect(mucGap(4)).toBe('warn')
    expect(mucGap(7)).toBe('warn')
    expect(mucGap(8)).toBe('stop')
    expect(mucGap(null)).toBe('neutral')
  })
})

describe('đổi trạng thái — đường ghi đầu tiên của C2/C3', () => {
  it('mở khoá chia theo dòng đơn đang có hàng chờ → hàng dùng được tính là đã về', async () => {
    vi.mocked(khuChoCuaVatTu).mockResolvedValue([['l1', 5], ['l2', 10]])
    const poIds = vi.spyOn(supplyRepo, 'poIdsOfLines').mockResolvedValue(['po1'])
    const refresh = vi.spyOn(supplyRepo, 'refreshStatusFromReceipts').mockResolvedValue('received')
    await blockedService.changeStatus(admin, { material_id: 'm1', bin_id: 'b1', qty: 8, from: 'blocked', to: 'ok', reason: 'Chấp nhận dùng' }) // prettier-ignore
    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    // Dòng đơn ở ref_no, KHÔNG ở po_line_id — phiếu DCK không lẫn vào danh sách phiếu của đơn.
    expect(rows.map((r) => [r.direction, r.po_line_id ?? null, r.ref_no, r.qty])).toEqual([
      ['out', null, 'po_line:l1', 5],
      ['in', null, 'po_line:l1', 5],
      ['out', null, 'po_line:l2', 3],
      ['in', null, 'po_line:l2', 3],
    ])
    expect(poIds).toHaveBeenCalledWith(['l1', 'l2'])
    expect(refresh).toHaveBeenCalledWith('po1')
    poIds.mockRestore()
    refresh.mockRestore()
  })

  it('mở khoá → cặp dòng out blocked + in ok, cùng kệ, mã C2', async () => {
    await blockedService.changeStatus(admin, {
      material_id: 'm1',
      bin_id: 'b1',
      qty: 20,
      from: 'blocked',
      to: 'ok',
      reason: 'Kiểm lại thấy đúng quy cách',
    })
    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ direction: 'out', stock_status: 'blocked', reason_code: 'C2', bin_id: 'b1' }) // prettier-ignore
    expect(rows[1]).toMatchObject({ direction: 'in', stock_status: 'ok', reason_code: 'C2', bin_id: 'b1' }) // prettier-ignore
    // Hai chân phải nối bằng CÙNG một transfer_group, nếu không tra ngược
    // sau này không biết chúng là một lần chuyển.
    expect(rows[0].transfer_group).toBe(rows[1].transfer_group)
    expect(rows[0].transfer_group).toBeTruthy()
  })

  it('mở khoá kèm kệ đến → chân vào ở kệ mới; kệ khoá / huỷ bị chặn', async () => {
    vi.mocked(binsRepo.findById).mockResolvedValueOnce({ id: 'b9', code: 'TN-01', name: null, kind: 'receiving', is_active: true } as never) // prettier-ignore
    await blockedService.changeStatus(admin, { material_id: 'm1', bin_id: 'b1', qty: 5, from: 'blocked', to: 'ok', reason: 'Dùng được', to_bin_id: 'b9' }) // prettier-ignore
    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows.map((r) => [r.direction, r.bin_id])).toEqual([
      ['out', 'b1'],
      ['in', 'b9'],
    ])
    vi.mocked(binsRepo.findById).mockResolvedValueOnce({ id: 'b8', code: 'HUY-01', name: null, kind: 'scrap', is_active: true } as never) // prettier-ignore
    await expect(
      blockedService.changeStatus(admin, { material_id: 'm1', bin_id: 'b1', qty: 5, from: 'blocked', to: 'ok', reason: 'Dùng được', to_bin_id: 'b8' }), // prettier-ignore
    ).rejects.toThrow('kệ khoá / huỷ')
  })

  it('khoá lại → mã C3, suy từ CHIỀU chứ không nhận từ client', async () => {
    vi.mocked(stockByBin).mockResolvedValue([
      { material_id: 'm1', bin_id: 'b1', bin_code: 'A-01', bin_name: null, bin_kind: 'store', stock_status: 'ok', qty: 100 }, // prettier-ignore
    ])
    await blockedService.changeStatus(admin, {
      material_id: 'm1',
      bin_id: 'b1',
      qty: 10,
      from: 'ok',
      to: 'blocked',
      reason: 'Phát hiện cong vênh',
    })
    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows[0].reason_code).toBe('C3')
    expect(rows[1].reason_code).toBe('C3')
  })

  /**
   * Lý do bắt buộc CẢ HAI CHIỀU. Mở khoá là nói "tôi đã kiểm lại và hàng này
   * dùng được" — câu đó phải có người ký tên, nếu không thì trạng thái khoá
   * chỉ là một nút ai bấm cũng được.
   */
  it('thiếu lý do bị chặn TRƯỚC khi ghi dòng nào', async () => {
    await expect(
      blockedService.changeStatus(admin, {
        material_id: 'm1',
        bin_id: 'b1',
        qty: 5,
        from: 'blocked',
        to: 'ok',
        reason: '   ',
      }),
    ).rejects.toMatchObject({ status: 400 })
    expect(insertMovements).not.toHaveBeenCalled()
  })

  it('chuyển quá lượng đang có Ở ĐÚNG Ô → chặn, nói còn bao nhiêu', async () => {
    await expect(
      blockedService.changeStatus(admin, {
        material_id: 'm1',
        bin_id: 'b1',
        qty: 999,
        from: 'blocked',
        to: 'ok',
        reason: 'Mở hết',
      }),
    ).rejects.toMatchObject({ status: 409, code: 'STATUS_SHORT' })
    expect(insertMovements).not.toHaveBeenCalled()
  })

  /* Đo thật 06/12/2026: hai lượt mở khoá cùng lô 5 cái chạy song song đều qua cửa
     kiểm → rổ khoá −5, tồn dùng được thừa 5. Ghi xong kiểm lại, âm thì gỡ phiếu. */
  it('bấm trùng: ghi xong rổ nguồn âm → gỡ phiếu vừa ghi, 409 STATUS_RACE', async () => {
    const lo = (qty: number) => [{ material_id: 'm1', bin_id: 'b1', bin_code: 'KHOA-01', bin_name: null, bin_kind: 'blocked', stock_status: 'blocked', qty }] // prettier-ignore
    vi.mocked(stockByBin)
      .mockResolvedValueOnce(lo(5) as never) // kiểm trước khi ghi: đủ
      .mockResolvedValueOnce(lo(-5) as never) // đọc lại sau khi ghi: lượt kia đã rút
    await expect(
      blockedService.changeStatus(admin, {
        material_id: 'm1',
        bin_id: 'b1',
        qty: 5,
        from: 'blocked',
        to: 'ok',
        reason: 'Theo quyết định Cung ứng',
      }),
    ).rejects.toMatchObject({ status: 409, code: 'STATUS_RACE' })
    expect(insertMovements).toHaveBeenCalledTimes(1)
    expect(goPhieuVuaGhi).toHaveBeenCalledWith('doc1')
  })

  it('ghi xong rổ nguồn về đúng 0 → giữ phiếu, không gỡ', async () => {
    const lo = (qty: number) => [{ material_id: 'm1', bin_id: 'b1', bin_code: 'KHOA-01', bin_name: null, bin_kind: 'blocked', stock_status: 'blocked', qty }] // prettier-ignore
    vi.mocked(stockByBin)
      .mockResolvedValueOnce(lo(5) as never)
      .mockResolvedValueOnce(lo(0) as never)
    await blockedService.changeStatus(admin, {
      material_id: 'm1',
      bin_id: 'b1',
      qty: 5,
      from: 'blocked',
      to: 'ok',
      reason: 'Theo quyết định Cung ứng',
    })
    expect(goPhieuVuaGhi).not.toHaveBeenCalled()
  })

  it('trạng thái đi và đến trùng nhau → chặn', async () => {
    await expect(
      blockedService.changeStatus(admin, {
        material_id: 'm1',
        bin_id: 'b1',
        qty: 5,
        from: 'ok',
        to: 'ok',
        reason: 'x',
      }),
    ).rejects.toMatchObject({ status: 400 })
  })
})

describe('xuất huỷ — X4', () => {
  it('dòng ra mang trạng thái BLOCKED, không phải ok', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PXK-2026-0100')
    vi.mocked(docsRepo.insert).mockResolvedValue({ id: 'doc9', code: 'PXK-2026-0100' })
    await blockedService.scrap(admin, {
      material_id: 'm1',
      bin_id: 'b1',
      qty: 50,
      reason: 'Ẩm mốc không dùng được',
    })
    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    // Ghi 'ok' là rút từ một rổ không có hàng và làm rổ khoá âm vĩnh viễn.
    expect(rows[0]).toMatchObject({
      direction: 'out',
      qty: 50,
      reason_code: 'X4',
      stock_status: 'blocked',
    })
  })

  /**
   * Quyền THAY CHO vòng duyệt — nợ đã biết, không phải thiết kế: `canDuyet('X4')`
   * là true nhưng đường duyệt phiếu xuất chưa có.
   */
  it('nhân viên kho KHÔNG huỷ được, dù có quyền ghi kho', async () => {
    await expect(
      blockedService.scrap(thuKho, {
        material_id: 'm1',
        bin_id: 'b1',
        qty: 5,
        reason: 'hỏng',
      }),
    ).rejects.toMatchObject({ status: 403 })
    expect(insertMovements).not.toHaveBeenCalled()
  })

  it('huỷ quá lượng đang khoá → chặn', async () => {
    await expect(
      blockedService.scrap(admin, {
        material_id: 'm1',
        bin_id: 'b1',
        qty: 999,
        reason: 'hỏng',
      }),
    ).rejects.toMatchObject({ status: 409 })
  })

  it('huỷ không lý do → chặn', async () => {
    await expect(
      blockedService.scrap(admin, {
        material_id: 'm1',
        bin_id: 'b1',
        qty: 5,
        reason: '',
      }),
    ).rejects.toMatchObject({ status: 400 })
  })
})

describe('Hàng chờ — lô mã ngoài đơn (06/12/2026)', () => {
  it('lô không có dòng đơn vẫn ghép được sự cố qua mã phiếu + mã vật tư', async () => {
    const moTa =
      '[PNK-2026-0300] Mã ngoài đơn 2 kg — VT-9 Ốc · đang ở khu chờ, chờ Cung ứng quyết'
    vi.mocked(blockedLots).mockResolvedValue([
      { material_id: 'm9', material_code: 'VT-9', doc_code: 'PNK-2026-0300', po_id: null, po_line_id: null, po_code: null, supplier_name: null, qty: 2, blocked_at: null } as never, // prettier-ignore
    ])
    vi.mocked(poTrackingRepo.ngoaiDonIssues).mockResolvedValue([
      { po_id: 'p1', description: moTa, po_code: 'PO-1', supplier_name: 'NCC A' },
    ])
    vi.mocked(poTrackingRepo.issuesOfPos).mockResolvedValue([
      { id: 'i1', po_id: 'p1', po_line_id: null, status: 'da_xu_ly', resolution: 'Nhận không tính tiền', description: moTa, created_at: '2026-12-06T01:00:00Z' } as never, // prettier-ignore
    ])
    const [lo] = await blockedService.listVoiQuyet(admin)
    expect(lo).toMatchObject({ po_id: 'p1', po_code: 'PO-1', supplier_name: 'NCC A', viec_kho: 'mo_khoa' }) // prettier-ignore
    expect(lo.issue?.id).toBe('i1')
  })

  it('khoá lại: ok → blocked, dời về kệ hàng khoá', async () => {
    vi.mocked(stockByBin).mockResolvedValue([
      { material_id: 'm1', bin_id: 'b-tn', bin_code: 'TN-01', bin_name: null, bin_kind: 'receiving', stock_status: 'ok', qty: 5 }, // prettier-ignore
    ])
    vi.mocked(binsRepo.byKind).mockResolvedValue({ id: 'b-khoa', code: 'KHOA-01', name: null, kind: 'blocked', is_active: true } as never) // prettier-ignore
    vi.mocked(binsRepo.findById).mockResolvedValue({ id: 'b-khoa', code: 'KHOA-01', name: null, kind: 'blocked', is_active: true } as never) // prettier-ignore
    await blockedService.khoaLai(admin, { material_id: 'm1', bin_id: 'b-tn', qty: 2, reason: 'Mở khoá nhầm' }) // prettier-ignore
    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(
      rows.map((r) => [r.direction, r.stock_status, r.bin_id, r.reason_code]),
    ).toEqual([
      ['out', 'ok', 'b-tn', 'C3'],
      ['in', 'blocked', 'b-khoa', 'C3'],
    ])
  })
})
