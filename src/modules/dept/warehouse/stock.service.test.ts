import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('./stock.repo', () => ({
  stockRepo: { list: vi.fn(), onHand: vi.fn() },
  movementsRepo: { insert: vi.fn(), list: vi.fn() },
  docsRepo: {
    nextCode: vi.fn(),
    insert: vi.fn(),
    list: vi.fn(),
    findById: vi.fn(),
    listLines: vi.fn(),
    findReversalOf: vi.fn(async () => null),
    patchInfo: vi.fn(),
    adjustmentsOf: vi.fn(async () => ({ docs: [], lines: [] })),
    findShipmentId: vi.fn(async () => null),
    patchStatus: vi.fn(),
    countPending: vi.fn(),
  },
  warehousesRepo: { mainId: vi.fn() },
  // Khu ảo (0193): mặc định trả null = "kho chưa khai khu nào". Luồng nhận hàng
  // PHẢI vẫn chạy trong trạng thái đó — ca `khu mặc định` dưới canh chính điều ấy.
  binsRepo: {
    byKind: vi.fn(async () => null),
    list: vi.fn(async () => []),
    findById: vi.fn(async () => null),
    insert: vi.fn(),
    patch: vi.fn(),
    materialCountByBin: vi.fn(async () => new Map()),
  },
  stockByBin: vi.fn(async () => []),
  stocktakeRepo: { insertLines: vi.fn(), listByDoc: vi.fn() },
  insertMovements: vi.fn(),
  qty2ActualByIds: vi.fn(async () => new Map()),
  setQty2Actual: vi.fn(),
  onHandMany: vi.fn(),
  stockInfoMany: vi.fn(),
  inspectionGroups: vi.fn(async () => new Set()),
  issuedByLsx: vi.fn(),
  issuedByLsxIds: vi.fn(),
  lsxRemainingByIds: vi.fn(),
  lsxNeeds: vi.fn(),
}))
vi.mock('@/modules/dept/supply/lsx-bom-needs.repo', () => ({
  lsxBomNeeds: vi.fn(),
}))
vi.mock('@/modules/dept/production/components.service', () => ({
  componentMaterialNeeds: vi.fn(),
}))
vi.mock('@/modules/dept/production/components.repo', () => ({
  componentsRepo: { listForReserve: vi.fn() },
}))
vi.mock('./warehouse.repo', () => ({ materialsRepo: { findById: vi.fn() } }))
vi.mock('./warehouse.service', () => ({ isWarehouseUser: vi.fn() }))
// Đơn vị của dòng đơn (09/12/2026): mặc định cùng ĐVT kho — không chặn.
vi.mock('./material-units.repo', () => ({
  materialUnitsRepo: {
    dongDonVi: vi.fn(async () => []),
    listAll: vi.fn(async () => ({})),
  },
}))
// Đồng bộ đợt giao theo số nhận cộng dồn — có test riêng (lib/po-shipments); ở đây chỉ canh ĐƯỢC GỌI.
vi.mock('@/modules/dept/supply/po-shipments.sync', () => ({
  syncShipmentsFromReceipts: vi.fn(),
}))
vi.mock('@/modules/dept/supply/supply.repo', () => ({
  RECEIVABLE: ['approved', 'ordered', 'confirmed', 'in_transit', 'partial'],
  // Giá vốn dòng nhập lấy từ dòng đơn mua — mặc định rỗng để các ca cũ giữ
  // nguyên hành vi (`unit_cost` NULL); ca nào cần giá thì tự mockResolvedValue.
  poLineUnitCosts: vi.fn(async () => new Map<string, number>()),
  supplyRepo: {
    poIdsByLineIds: vi.fn(async () => []),
    listOpenPos: vi.fn(),
    lineStatus: vi.fn(),
    refreshStatusFromReceipts: vi.fn(),
    findPoCode: vi.fn(),
    poStatus: vi.fn(),
    kgRuleInputs: vi.fn(),
  },
}))
vi.mock('@/modules/dept/production/production.repo', () => ({
  productionRepo: { findById: vi.fn(), listCommittedIds: vi.fn() },
}))
vi.mock('@/modules/core/users/users.repo', () => ({ usersRepo: { list: vi.fn() } }))
vi.mock('@/modules/core/departments/departments.repo', () => ({
  departmentsRepo: { list: vi.fn() },
}))
vi.mock('@/modules/dept/supply/suppliers.service', () => ({
  SUPPLY_DEPT_NAMES: new Set(['Kế Hoạch Sản Xuất-cung ứng', 'Cung Ứng - Mua Hàng']),
}))
vi.mock('@/lib/reserved-stock', () => ({ computeReservedByMaterial: vi.fn() }))
vi.mock('@/events/bus', () => ({ emit: vi.fn() }))
// 0157: notifyStocktake tra người có quyền duyệt; test không cần RBAC thật.
vi.mock('@/modules/dept/supply/po-tracking.repo', () => ({
  poTrackingRepo: {
    insertIssue: vi.fn(),
    resolveIssue: vi.fn(),
    closeIssuesOfReversedDoc: vi.fn(async () => 0),
    closeIssuesWhenLineFull: vi.fn(async () => 0),
  },
}))
vi.mock('@/modules/core/rbac/rbac.service', () => ({ assertAction: vi.fn() }))
vi.mock('@/modules/core/rbac/rbac.repo', () => ({
  rbacRepo: { userIdsWithPermission: vi.fn(async () => []) },
}))

import { stockService, smartLsxNeeds, createTransferDoc } from './stock.service'
import { poTrackingRepo } from '@/modules/dept/supply/po-tracking.repo'
import {
  binsRepo,
  docsRepo,
  insertMovements,
  qty2ActualByIds,
  setQty2Actual,
  issuedByLsx,
  issuedByLsxIds,
  lsxRemainingByIds,
  lsxNeeds as lsxNeedsRepo,
  onHandMany,
  stockByBin,
  stockInfoMany,
  inspectionGroups,
  stocktakeRepo,
  warehousesRepo,
} from './stock.repo'
import { componentsRepo } from '@/modules/dept/production/components.repo'
import { computeReservedByMaterial } from '@/lib/reserved-stock'
import { componentMaterialNeeds } from '@/modules/dept/production/components.service'
import { lsxBomNeeds } from '@/modules/dept/supply/lsx-bom-needs.repo'
import { materialsRepo } from './warehouse.repo'
import { isWarehouseUser } from './warehouse.service'
import { materialUnitsRepo } from './material-units.repo'
import { supplyRepo, poLineUnitCosts } from '@/modules/dept/supply/supply.repo'
import { NHAN_DU_KHONG_TIEN } from '@/lib/kho-nhan-du'
import { syncShipmentsFromReceipts } from '@/modules/dept/supply/po-shipments.sync'
import { rbacRepo } from '@/modules/core/rbac/rbac.repo'
import { productionRepo } from '@/modules/dept/production/production.repo'
import { usersRepo } from '@/modules/core/users/users.repo'
import { departmentsRepo } from '@/modules/core/departments/departments.repo'
import { emit } from '@/events/bus'
import type { User } from '@/modules/core/users/users.repo'

const admin = { id: 'u1', role: 'admin', department_id: null } as unknown as User
const MAT = { id: 'm1', name: 'Nhôm 25x50', is_active: true, shelf_location: 'A-01' }

beforeEach(() => {
  vi.clearAllMocks()
  // Mặc định: đơn không phải nhôm/thép — luật kg cân không chạm các ca cũ.
  vi.mocked(supplyRepo.kgRuleInputs).mockResolvedValue({ template: null, lines: [] })
  vi.mocked(isWarehouseUser).mockResolvedValue(true)
  vi.mocked(materialsRepo.findById).mockResolvedValue(MAT as never)
  vi.mocked(warehousesRepo.mainId).mockResolvedValue('wh-main')
  vi.mocked(docsRepo.insert).mockResolvedValue({ id: 'doc1', code: 'PNK-2026-0001' })
  vi.mocked(usersRepo.list).mockResolvedValue([])
  vi.mocked(departmentsRepo.list).mockResolvedValue([])
  vi.mocked(stockInfoMany).mockResolvedValue([])
  // Mặc định KHÔNG có LSX nào đang giữ chỗ → guard khả dụng không chặn.
  vi.mocked(productionRepo.listCommittedIds).mockResolvedValue([])
  vi.mocked(computeReservedByMaterial).mockReturnValue(new Map())
  // Mặc định: PO đang mở + LSX đang SX — case hợp lệ; test guard override riêng.
  vi.mocked(supplyRepo.poStatus).mockResolvedValue({
    code: 'PO-2026-0001',
    status: 'ordered',
    assigned_to: 'u-mua',
    created_by: 'u-mua',
  })
  // Dòng PO để đối chiếu — mặc định còn thiếu rộng rãi để test cũ không
  // vướng guard nhận vượt; test guard tự siết lại.
  vi.mocked(supplyRepo.lineStatus).mockResolvedValue([
    {
      id: 'pl1',
      po_id: 'po1',
      material_id: 'm1',
      qty_ordered: 1000,
      qty_received: 0,
      qty_rejected: 0,
      qty_missing: 1000,
      qty_open: 1000,
      qty_khu_cho: 0,
      closed_short_at: null,
      over_tolerance_pct: 0,
      material_code: 'VT-001',
      material_name: 'Nhôm 25x50',
      material_unit: 'cây',
    },
  ])
  vi.mocked(productionRepo.findById).mockResolvedValue({
    id: 'lsx1',
    code: 'LSX-2026-01',
    status: 'in_progress',
  } as never)
})

describe('createReceiptDoc — phiếu nhập (FR-WMS-02/03, BR-08/10)', () => {
  describe('hoan_kho — hoàn từ tổ, không lệnh (05/12/2026)', () => {
    it('thiếu tổ trả → từ chối', async () => {
      await expect(
        stockService.createReceiptDoc(admin, {
          hoan_kho: true,
          lines: [{ material_id: 'm1', qty: 5 }],
        }),
      ).rejects.toThrow(/tổ trả/)
    })
    it('không nhận dòng gắn đơn NCC hay hàng loại', async () => {
      await expect(
        stockService.createReceiptDoc(admin, {
          hoan_kho: true,
          counterparty: 'Tổ Hàn',
          lines: [{ material_id: 'm1', qty: 5, po_line_id: 'pl1' }],
        }),
      ).rejects.toThrow(/dòng đơn đặt/)
      await expect(
        stockService.createReceiptDoc(admin, {
          hoan_kho: true,
          counterparty: 'Tổ Hàn',
          lines: [{ material_id: 'm1', qty: 5, qty_rejected: 1 }],
        }),
      ).rejects.toThrow(/QC loại/)
    })
  })

  /*
    TỒN SAU KHI GHI (0193) — trả lời câu người giữ kho hỏi ngay sau khi bấm:
    "tồn đã cộng vào chưa?". Số này đọc lại từ sổ SAU khi ghi movement, nên nó
    vừa là câu trả lời vừa là phép kiểm. Ba thứ dễ sai, canh cả ba.
  */
  /*
    ĐƠN ĐẶT KHÁC ĐVT KHO (09/12/2026): NHO0107 đặt 142 Cây, sổ ghi 142 Kg. Máy chủ chặn
    TRƯỚC khi cấp số phiếu — không ghi một dòng sổ nào.
  */
  it('dòng đơn đặt theo Cây cho mã tính Kg → 400, không ghi sổ', async () => {
    vi.mocked(materialUnitsRepo.dongDonVi).mockResolvedValueOnce([
      { id: 'pl1', line_unit: 'Cây', qty_ordered: 142, qty2: null, unit2: null, material_id: 'm1', code: 'NHO0107', dvt: 'Kg' }, // prettier-ignore
    ])
    vi.mocked(insertMovements).mockClear()
    await expect(
      stockService.createReceiptDoc(admin, {
        po_id: 'po1',
        lines: [{ material_id: 'm1', qty: 142, po_line_id: 'pl1' }],
      }),
    ).rejects.toThrow(/đơn đặt theo Cây, kho tính Kg/)
    expect(insertMovements).not.toHaveBeenCalled()
  })

  describe('stock_after — tồn sau khi ghi phiếu', () => {
    it('trả về tồn ĐỌC LẠI TỪ SỔ, không phải số tự cộng nhẩm', async () => {
      vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0090')
      vi.mocked(supplyRepo.refreshStatusFromReceipts).mockResolvedValue('partial')
      vi.mocked(stockInfoMany).mockResolvedValue([
        { material_id: 'm1', code: 'VT-01', name: 'Nút chân', unit: 'Cái', qty_ok: 2400, on_hand: 2400, min_stock: 0 }, // prettier-ignore
      ])

      const r = await stockService.createReceiptDoc(admin, {
        po_id: 'po1',
        lines: [{ material_id: 'm1', qty: 600, po_line_id: 'pl1' }],
      })

      expect(r.stock_after).toEqual([
        { material_id: 'm1', code: 'VT-01', name: 'Nút chân', unit: 'Cái', on_hand: 2400, received: 600 }, // prettier-ignore
      ])
    })

    it('MỘT VẬT TƯ NHIỀU DÒNG thì cộng lại — không bày hai dòng cùng mã', async () => {
      vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0091')
      vi.mocked(supplyRepo.refreshStatusFromReceipts).mockResolvedValue('partial')
      vi.mocked(stockInfoMany).mockResolvedValue([
        { material_id: 'm1', code: 'VT-01', name: 'Nút chân', unit: 'Cái', qty_ok: 500, on_hand: 500, min_stock: 0 }, // prettier-ignore
      ])
      // Cùng một MÃ VẬT TƯ nằm ở hai dòng đơn khác nhau — ca thật khi Cung ứng
      // tách dòng theo lệnh sản xuất.
      vi.mocked(supplyRepo.lineStatus).mockResolvedValue([
        { id: 'pl1', po_id: 'po1', material_id: 'm1', qty_ordered: 1000, qty_received: 0, qty_rejected: 0, qty_missing: 1000, qty_open: 1000, closed_short_at: null, over_tolerance_pct: 0, material_code: 'VT-001', material_name: 'Nút chân', material_unit: 'Cái' }, // prettier-ignore
        { id: 'pl2', po_id: 'po1', material_id: 'm1', qty_ordered: 1000, qty_received: 0, qty_rejected: 0, qty_missing: 1000, qty_open: 1000, closed_short_at: null, over_tolerance_pct: 0, material_code: 'VT-001', material_name: 'Nút chân', material_unit: 'Cái' }, // prettier-ignore
      ] as never)

      const r = await stockService.createReceiptDoc(admin, {
        po_id: 'po1',
        lines: [
          { material_id: 'm1', qty: 200, po_line_id: 'pl1' },
          { material_id: 'm1', qty: 300, po_line_id: 'pl2' },
        ],
      })

      expect(r.stock_after).toHaveLength(1)
      expect(r.stock_after[0].received).toBe(500)
    })

    it('giao bù làm dòng về đủ → đóng sự cố chờ của dòng đó (06/12/2026)', async () => {
      vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0400')
      vi.mocked(supplyRepo.refreshStatusFromReceipts).mockResolvedValue('received')
      vi.mocked(stockInfoMany).mockResolvedValue([])
      vi.mocked(supplyRepo.lineStatus)
        .mockResolvedValueOnce([{ id: 'pl1', po_id: 'po1', material_id: 'm1', qty_ordered: 10, qty_received: 7, qty_rejected: 0, qty_missing: 3, qty_open: 3, qty_khu_cho: 3, closed_short_at: null, over_tolerance_pct: 0, material_code: 'VT-001', material_name: 'Nhôm', material_unit: 'cây' }]) // prettier-ignore
        .mockResolvedValue([{ id: 'pl1', po_id: 'po1', material_id: 'm1', qty_ordered: 10, qty_received: 10, qty_rejected: 0, qty_missing: 0, qty_open: 0, qty_khu_cho: 3, closed_short_at: null, over_tolerance_pct: 0, material_code: 'VT-001', material_name: 'Nhôm', material_unit: 'cây' }]) // prettier-ignore
      await stockService.createReceiptDoc(admin, {
        po_id: 'po1',
        lines: [{ material_id: 'm1', qty: 3, po_line_id: 'pl1' }],
      })
      expect(poTrackingRepo.closeIssuesWhenLineFull).toHaveBeenCalledWith({
        poId: 'po1',
        lineIds: ['pl1'],
        docCode: expect.stringMatching(/^PNK-/),
        userId: admin.id,
      })
    })

    it('QC LOẠI không cộng vào "vừa nhập" — nó không vào tồn (BR-10)', async () => {
      vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0092')
      vi.mocked(supplyRepo.refreshStatusFromReceipts).mockResolvedValue('partial')
      vi.mocked(stockInfoMany).mockResolvedValue([
        { material_id: 'm1', code: 'VT-01', name: 'Nút chân', unit: 'Cái', qty_ok: 60, on_hand: 60, min_stock: 0 }, // prettier-ignore
      ])

      const r = await stockService.createReceiptDoc(admin, {
        po_id: 'po1',
        lines: [{ material_id: 'm1', qty: 60, qty_rejected: 5, po_line_id: 'pl1' }],
      })

      // 60 đạt vào tồn; 5 loại tính là "NCC đã giao" nhưng KHÔNG vào sổ tồn.
      expect(r.stock_after[0].received).toBe(60)
      expect(r.stock_after[0].on_hand).toBe(60)
    })
  })

  it('nhập theo PO: gắn po_line_id, ref_type=po, tính lại trạng thái PO', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0001')
    vi.mocked(supplyRepo.refreshStatusFromReceipts).mockResolvedValue('received')
    vi.mocked(supplyRepo.findPoCode).mockResolvedValue('PO-2026-0001')

    const r = await stockService.createReceiptDoc(admin, {
      po_id: 'po1',
      lines: [
        {
          material_id: 'm1',
          qty: 60,
          qty_rejected: 5,
          qc_status: 'partial',
          po_line_id: 'pl1',
        },
      ],
    })

    expect(r.po_status).toBe('received')
    // Đợt giao + hẹn giao của đơn tính lại từ số nhận cộng dồn sau mỗi phiếu.
    expect(syncShipmentsFromReceipts).toHaveBeenCalledWith('po1')
    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows[0]).toMatchObject({
      direction: 'in',
      qty: 60, // số ĐẠT vào tồn
      qty_rejected: 5, // QC loại — không vào tồn (BR-10, view stock chỉ cộng qty)
      ref_type: 'po',
      po_line_id: 'pl1',
      warehouse_id: 'wh-main',
      doc_id: 'doc1',
    })
    expect(supplyRepo.refreshStatusFromReceipts).toHaveBeenCalledWith('po1')
  })

  /**
   * GIÁ VỐN phải đi theo phiếu nhập. Thiếu nó thì giá trị tồn kho bằng 0 và
   * công nợ tính theo phiếu nhập cũng bằng 0 — đo 11/09/2026: 139/142 movement
   * gắn dòng PO không có giá, vì chưa nơi nào từng ghi cột này.
   */
  it('nhập theo PO: ghi unit_cost lấy từ dòng đơn mua', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0003')
    vi.mocked(poLineUnitCosts).mockResolvedValue(new Map([['pl1', 52_000]]))

    await stockService.createReceiptDoc(admin, {
      po_id: 'po1',
      lines: [{ material_id: 'm1', qty: 60, po_line_id: 'pl1' }],
    })
    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows[0].unit_cost).toBe(52_000)
  })

  /** NULL = "chưa biết giá", khác hẳn 0 = "hàng cho không". Màn công nợ đếm
   *  "phiếu chưa có giá" dựa đúng vào phân biệt này, nên không được thay bằng 0. */
  it('dòng đơn chưa có giá → unit_cost NULL, không phải 0', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0004')
    vi.mocked(poLineUnitCosts).mockResolvedValue(new Map())

    await stockService.createReceiptDoc(admin, {
      po_id: 'po1',
      lines: [{ material_id: 'm1', qty: 10, po_line_id: 'pl1' }],
    })
    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows[0].unit_cost).toBeNull()
  })

  /** Hàng NCC cho không (06/12/2026): giá 0 tường minh — để trống thì bình quân
   *  bỏ qua lượng này và định giá nó theo giá mua, giá trị tồn đội lên. Mã
   *  "chưa rõ" thì chưa biết giá (Cung ứng còn quyết) → vẫn NULL. */
  it('mã ngoài đơn giao kèm → giá 0; chưa rõ → NULL', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0006')
    vi.mocked(poLineUnitCosts).mockResolvedValue(new Map())
    await stockService.createReceiptDoc(admin, {
      po_id: 'po1',
      lines: [
        { material_id: 'm1', qty: 2, ngoai_don: 'kem' },
        { material_id: 'm1', qty: 3, ngoai_don: 'cho' },
      ],
    })
    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows.map((r) => r.unit_cost)).toEqual([0, null])
  })

  it('mua ngoài không tra giá đơn mua — không có đơn nào để tra', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0005')
    await stockService.createReceiptDoc(admin, {
      lines: [{ material_id: 'm1', qty: 10 }],
    })
    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows[0].unit_cost).toBeNull()
  })

  it('nhập theo PO mà dòng thiếu po_line_id → chặn', async () => {
    await expect(
      stockService.createReceiptDoc(admin, {
        po_id: 'po1',
        lines: [{ material_id: 'm1', qty: 10 }],
      }),
    ).rejects.toMatchObject({ status: 400 })
    expect(insertMovements).not.toHaveBeenCalled()
  })

  it('mua ngoài: ref_type=external, không đụng PO', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0002')
    await stockService.createReceiptDoc(admin, {
      lines: [{ material_id: 'm1', qty: 10 }],
    })
    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows[0].ref_type).toBe('external')
    expect(supplyRepo.refreshStatusFromReceipts).not.toHaveBeenCalled()
  })

  it('vật tư ngừng sử dụng → chặn', async () => {
    vi.mocked(materialsRepo.findById).mockResolvedValue({
      ...MAT,
      is_active: false,
    } as never)
    await expect(
      stockService.createReceiptDoc(admin, { lines: [{ material_id: 'm1', qty: 1 }] }),
    ).rejects.toMatchObject({ status: 400 })
  })

  it.each(['pending_approval', 'cancelled', 'received'])(
    'PO ở trạng thái %s → chặn nhập (vòng đời theo thực tế)',
    async (status) => {
      vi.mocked(supplyRepo.poStatus).mockResolvedValue({
        code: 'PO-X',
        status,
        assigned_to: null,
        created_by: null,
      })
      await expect(
        stockService.createReceiptDoc(admin, {
          po_id: 'po1',
          lines: [{ material_id: 'm1', qty: 10, po_line_id: 'pl1' }],
        }),
      ).rejects.toMatchObject({ status: 400 })
      expect(insertMovements).not.toHaveBeenCalled()
    },
  )

  // ── Đối chiếu dòng phiếu với dòng PO ─────────────────────────────────────
  // Logic thuần có test riêng ở @/lib/po-receipt; ở đây chỉ chốt là service
  // gọi nó và dịch ra đúng mã lỗi HTTP.

  it('gắn dòng của PO KHÁC → chặn 400 (trước đây lọt, ghi có cho PO kia)', async () => {
    await expect(
      stockService.createReceiptDoc(admin, {
        po_id: 'po1',
        lines: [{ material_id: 'm1', qty: 10, po_line_id: 'pl-cua-po-khac' }],
      }),
    ).rejects.toMatchObject({ status: 400 })
    expect(insertMovements).not.toHaveBeenCalled()
  })

  it('nhập vật tư khác vào dòng PO → chặn 400', async () => {
    await expect(
      stockService.createReceiptDoc(admin, {
        po_id: 'po1',
        lines: [{ material_id: 'm-go', qty: 10, po_line_id: 'pl1' }],
      }),
    ).rejects.toMatchObject({ status: 400 })
  })

  it('mua ngoài mà vẫn kèm po_line_id → chặn 400', async () => {
    await expect(
      stockService.createReceiptDoc(admin, {
        lines: [{ material_id: 'm1', qty: 10, po_line_id: 'pl1' }],
      }),
    ).rejects.toMatchObject({ status: 400 })
  })

  it('nhận vượt số còn thiếu → 409 OVER_RECEIPT, chưa ghi gì', async () => {
    await expect(
      stockService.createReceiptDoc(admin, {
        po_id: 'po1',
        lines: [{ material_id: 'm1', qty: 1500, po_line_id: 'pl1' }],
      }),
    ).rejects.toMatchObject({ status: 409, code: 'OVER_RECEIPT' })
    expect(insertMovements).not.toHaveBeenCalled()
  })

  it('xác nhận allow_over → vẫn ghi, lý do vào ghi chú phiếu', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0009')
    vi.mocked(supplyRepo.refreshStatusFromReceipts).mockResolvedValue('received')

    await stockService.createReceiptDoc(admin, {
      po_id: 'po1',
      note: 'Giao đợt 2',
      allow_over: true,
      over_reason: 'NCC giao dư bù hao',
      lines: [{ material_id: 'm1', qty: 1500, po_line_id: 'pl1' }],
    })

    const doc = vi.mocked(docsRepo.insert).mock.calls[0][0]
    expect(doc.note).toBe('Giao đợt 2 · [Nhận vượt] NCC giao dư bù hao')
    // Không chọn "không tính tiền" → một dòng, giá đơn cho cả phần dư (như trước).
    expect(vi.mocked(insertMovements).mock.calls[0][0]).toHaveLength(1)
  })

  it('phần dư NCC KHÔNG tính tiền → tách dòng giá 0 có dấu, phần trong đơn giữ giá đơn', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0011')
    vi.mocked(supplyRepo.refreshStatusFromReceipts).mockResolvedValue('received')
    vi.mocked(poLineUnitCosts).mockResolvedValue(new Map([['pl1', 52_000]]))

    await stockService.createReceiptDoc(admin, {
      po_id: 'po1',
      allow_over: true,
      over_reason: 'NCC chạy dư',
      over_free: true,
      lines: [{ material_id: 'm1', qty: 1018, po_line_id: 'pl1', note: 'lô A' }],
    })

    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({
      qty: 1000,
      unit_cost: 52_000,
      note: 'lô A',
      po_line_id: 'pl1',
    })
    expect(rows[1]).toMatchObject({
      qty: 18,
      unit_cost: 0,
      note: `lô A · ${NHAN_DU_KHONG_TIEN}`,
      po_line_id: 'pl1',
    })
    const doc = vi.mocked(docsRepo.insert).mock.calls[0][0]
    expect(doc.note).toBe('[Nhận vượt] NCC chạy dư · phần dư NCC không tính tiền')
  })

  it('nhận dư THEO DÒNG (over_lines): tính tiền + lý do dán vào dòng sổ và ghi chú phiếu', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0012')
    vi.mocked(supplyRepo.refreshStatusFromReceipts).mockResolvedValue('received')
    vi.mocked(poLineUnitCosts).mockResolvedValue(new Map([['pl1', 52_000]]))

    await stockService.createReceiptDoc(admin, {
      po_id: 'po1',
      over_lines: [{ po_line_id: 'pl1', free: false, reason: 'Đơn đặt sai số' }],
      lines: [{ material_id: 'm1', qty: 1200, po_line_id: 'pl1' }],
    })

    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ qty: 1200, unit_cost: 52_000, note: '[Lý do dư] Đơn đặt sai số' }) // prettier-ignore
    const doc = vi.mocked(docsRepo.insert).mock.calls[0][0]
    expect(doc.note).toBe('[Nhận vượt] VT-001: Đơn đặt sai số')
  })

  it('over_lines không tính tiền → tách dòng giá 0, mang cả lý do lẫn dấu dư', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0013')
    vi.mocked(supplyRepo.refreshStatusFromReceipts).mockResolvedValue('received')
    vi.mocked(poLineUnitCosts).mockResolvedValue(new Map([['pl1', 52_000]]))

    await stockService.createReceiptDoc(admin, {
      po_id: 'po1',
      over_lines: [{ po_line_id: 'pl1', free: true, reason: 'NCC chạy dư' }],
      lines: [{ material_id: 'm1', qty: 1018, po_line_id: 'pl1' }],
    })

    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows.map((r) => [r.qty, r.unit_cost])).toEqual([[1000, 52_000], [18, 0]]) // prettier-ignore
    expect(rows[1].note).toBe(`[Lý do dư] NCC chạy dư · ${NHAN_DU_KHONG_TIEN}`)
    expect(vi.mocked(docsRepo.insert).mock.calls[0][0].note).toBe(
      '[Nhận vượt] VT-001: NCC chạy dư (không tính tiền)',
    )
  })

  it('over_lines thiếu mục cho một dòng dư → 409, chưa ghi gì', async () => {
    vi.mocked(supplyRepo.lineStatus).mockResolvedValue([
      { id: 'pl1', po_id: 'po1', material_id: 'm1', qty_ordered: 1000, qty_received: 0, qty_rejected: 0, qty_missing: 1000, qty_open: 1000, qty_khu_cho: 0, closed_short_at: null, over_tolerance_pct: 0, material_code: 'VT-001', material_name: 'Nhôm 25x50', material_unit: 'cây' }, // prettier-ignore
      { id: 'pl2', po_id: 'po1', material_id: 'm2', qty_ordered: 10, qty_received: 0, qty_rejected: 0, qty_missing: 10, qty_open: 10, qty_khu_cho: 0, closed_short_at: null, over_tolerance_pct: 0, material_code: 'VT-002', material_name: 'Vít', material_unit: 'con' }, // prettier-ignore
    ])
    await expect(
      stockService.createReceiptDoc(admin, {
        po_id: 'po1',
        over_lines: [{ po_line_id: 'pl1', free: false, reason: 'NCC chạy dư' }],
        lines: [
          { material_id: 'm1', qty: 1200, po_line_id: 'pl1' },
          { material_id: 'm2', qty: 12, po_line_id: 'pl2' },
        ],
      }),
    ).rejects.toMatchObject({ status: 409, code: 'OVER_RECEIPT' })
    expect(insertMovements).not.toHaveBeenCalled()
  })

  it('báo hàng về cho NGƯỜI PHỤ TRÁCH đơn, không chỉ admin/quản lý', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0010')
    vi.mocked(supplyRepo.refreshStatusFromReceipts).mockResolvedValue('partial')

    await stockService.createReceiptDoc(admin, {
      po_id: 'po1',
      lines: [{ material_id: 'm1', qty: 10, po_line_id: 'pl1' }],
    })

    const evt = vi.mocked(emit).mock.calls[0][0] as {
      name: string
      notify_ids: string[]
      po_code: string | null
    }
    expect(evt.name).toBe('warehouse.receipt.created')
    expect(evt.notify_ids).toContain('u-mua')
    expect(evt.po_code).toBe('PO-2026-0001')
  })

  it('PO không tồn tại → 404', async () => {
    vi.mocked(supplyRepo.poStatus).mockResolvedValue(null)
    await expect(
      stockService.createReceiptDoc(admin, {
        po_id: 'po-x',
        lines: [{ material_id: 'm1', qty: 10, po_line_id: 'pl1' }],
      }),
    ).rejects.toMatchObject({ status: 404 })
  })
})

describe('createIssueDoc — phiếu xuất (FR-WMS-05/06/08, BR-09)', () => {
  beforeEach(() => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PXK-2026-0001')
    vi.mocked(docsRepo.insert).mockResolvedValue({ id: 'doc2', code: 'PXK-2026-0001' })
  })

  it('BR-09: xuất theo LSX thiếu production_order_id → chặn', async () => {
    await expect(
      stockService.createIssueDoc(admin, {
        kind: 'lsx',
        lines: [{ material_id: 'm1', qty: 1 }],
      }),
    ).rejects.toMatchObject({ status: 400 })
  })

  it.each(['pending_approval', 'rejected', 'cancelled'])(
    'LSX ở trạng thái %s → chặn xuất (chỉ đã duyệt / đang SX / đã xong)',
    async (status) => {
      vi.mocked(productionRepo.findById).mockResolvedValue({
        id: 'lsx1',
        code: 'LSX-2026-01',
        status,
      } as never)
      await expect(
        stockService.createIssueDoc(admin, {
          kind: 'lsx',
          production_order_id: 'lsx1',
          lines: [{ material_id: 'm1', qty: 1 }],
        }),
      ).rejects.toMatchObject({ status: 400 })
      expect(insertMovements).not.toHaveBeenCalled()
    },
  )

  it('LSX đã xong vẫn GHI BÙ được (27/10/2026) — mã X1 gắn lệnh, guard tồn vẫn giữ', async () => {
    vi.mocked(productionRepo.findById).mockResolvedValue({
      id: 'lsx1',
      code: 'LSX-2026-01',
      status: 'completed',
    } as never)
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 10]]))
    await expect(
      stockService.createIssueDoc(admin, {
        kind: 'lsx',
        production_order_id: 'lsx1',
        lines: [{ material_id: 'm1', qty: 5 }],
      }),
    ).resolves.toMatchObject({ code: 'PXK-2026-0001' })
    const mv = vi.mocked(insertMovements).mock.calls[0][0][0]
    expect(mv).toMatchObject({
      direction: 'out',
      reason_code: 'X1',
      production_order_id: 'lsx1',
    })

    // Kho đã hết (kiểm kê đã trừ) → không ghi bù quá tồn.
    vi.mocked(insertMovements).mockClear()
    await expect(
      stockService.createIssueDoc(admin, {
        kind: 'lsx',
        production_order_id: 'lsx1',
        lines: [{ material_id: 'm1', qty: 11 }],
      }),
    ).rejects.toMatchObject({ status: 400 })
    expect(insertMovements).not.toHaveBeenCalled()
  })

  it('LSX approved (chưa vào SX) vẫn xuất được — xưởng nhận VT trước khi bắt đầu', async () => {
    vi.mocked(productionRepo.findById).mockResolvedValue({
      id: 'lsx1',
      code: 'LSX-2026-01',
      status: 'approved',
    } as never)
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 100]]))
    await expect(
      stockService.createIssueDoc(admin, {
        kind: 'lsx',
        production_order_id: 'lsx1',
        lines: [{ material_id: 'm1', qty: 5 }],
      }),
    ).resolves.toMatchObject({ code: 'PXK-2026-0001' })
  })

  it('xuất tự do (daily) không đụng guard LSX', async () => {
    vi.mocked(productionRepo.findById).mockResolvedValue(null)
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 100]]))
    await expect(
      stockService.createIssueDoc(admin, {
        kind: 'daily',
        lines: [{ material_id: 'm1', qty: 5 }],
      }),
    ).resolves.toMatchObject({ code: 'PXK-2026-0001' })
  })

  it('guard tồn: cộng dồn nhiều dòng cùng vật tư, vượt tồn → chặn', async () => {
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 10]]))
    await expect(
      stockService.createIssueDoc(admin, {
        kind: 'daily',
        lines: [
          { material_id: 'm1', qty: 6 },
          { material_id: 'm1', qty: 5 }, // tổng 11 > tồn 10
        ],
      }),
    ).rejects.toMatchObject({ status: 400 })
    expect(insertMovements).not.toHaveBeenCalled()
  })

  it('xuất theo LSX: movement gắn production_order_id + ref_type=lsx', async () => {
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 100]]))
    await stockService.createIssueDoc(admin, {
      kind: 'lsx',
      production_order_id: 'lsx1',
      lines: [{ material_id: 'm1', qty: 40 }],
    })
    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows[0]).toMatchObject({
      direction: 'out',
      ref_type: 'lsx',
      production_order_id: 'lsx1',
    })
  })

  it('FR-WMS-08: tồn rơi dưới min sau xuất → emit warehouse.stock.low cho admin/manager + phòng Cung ứng', async () => {
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 100]]))
    vi.mocked(stockInfoMany).mockResolvedValue([
      // qty_ok là nền tính "dưới mức" từ 0198 — on_hand giữ để thấy rõ hai số
      // có thể khác nhau (ở đây 3 dùng được / 5 tổng, 2 đang khoá).
      {
        material_id: 'm1',
        code: 'VT-01',
        name: 'Nhôm',
        unit: 'Kg',
        qty_ok: 3,
        on_hand: 5,
        min_stock: 20,
      },
    ])
    vi.mocked(departmentsRepo.list).mockResolvedValue([
      { id: 'd-sup', name: 'Cung Ứng - Mua Hàng' },
      { id: 'd-kho', name: 'Kho' },
    ] as never)
    vi.mocked(usersRepo.list).mockResolvedValue([
      { id: 'boss', role: 'manager', department_id: null },
      { id: 'sup1', role: 'employee', department_id: 'd-sup' }, // NV Cung ứng
      { id: 'kho1', role: 'employee', department_id: 'd-kho' }, // NV Kho — không nhận
    ] as never)

    await stockService.createIssueDoc(admin, {
      kind: 'daily',
      lines: [{ material_id: 'm1', qty: 97 }],
    })

    const evt = vi
      .mocked(emit)
      .mock.calls.map((c) => c[0])
      .find((e) => e.name === 'warehouse.stock.low') as {
      qty_ok: number
      notify_ids: string[]
    }
    expect(evt).toBeTruthy()
    expect(evt.qty_ok).toBe(3)
    // manager + nhân viên phòng Cung ứng; NV phòng khác bị loại. Không dùng excludeId.
    expect(evt.notify_ids).toEqual(['boss', 'sup1'])
  })
})

describe('smartLsxNeeds — ưu tiên bảng chi tiết, fallback BOM (plan-lsx-components P3)', () => {
  it('có bảng chi tiết → source=components, qty theo số cây, trừ đã xuất', async () => {
    vi.mocked(componentMaterialNeeds).mockResolvedValue([
      {
        material_id: 'm1',
        material_code: 'VT-01',
        material_name: 'Ống sắt tròn 25',
        unit: 'cây',
        total_components: 144,
        kg_needed: 94,
        bars_needed: 21,
        incomplete: false,
      },
    ])
    vi.mocked(issuedByLsx).mockResolvedValue(new Map([['m1', 5]]))

    const out = await smartLsxNeeds('lsx1')

    expect(out[0]).toMatchObject({
      material_id: 'm1',
      qty_needed: 21, // ưu tiên số cây
      qty_issued: 5,
      qty_remaining: 16,
      kg_needed: 94,
      bars_needed: 21,
      source: 'components',
    })
    expect(lsxNeedsRepo).not.toHaveBeenCalled()
  })

  it('bảng chi tiết CÓ dòng nhưng chưa gắn mã vật tư (trả []) → vẫn rơi về BOM', async () => {
    // Đo 05/09/2026: 8/15 lệnh có định hình mà 0 dòng có material_id — coi [] là
    // "đã có bảng" thì mọi màn nhu cầu trống dù định mức có mã cho 7 lệnh.
    vi.mocked(componentMaterialNeeds).mockResolvedValue([])
    vi.mocked(lsxBomNeeds).mockResolvedValue({
      lines: [
        {
          product_id: 'p1',
          product_code: 'SP-1',
          product_name: 'Bàn',
          product_qty: 80,
          bom_confirmed: false,
          material_id: 'm9',
          material_code: 'NK-0049',
          material_name: 'Nhôm khung',
          unit: 'cây',
          group_name: null,
          kind: null,
          part_names: [],
          // 2,08 m/SP ÷ 6 m mỗi cây — số đã QUY ĐỔI, không phải số thanh.
          qty_per_unit: 0.3467,
          qty_needed: 27.736,
          basis: 'length_to_bar',
          explain: '2,08 m/SP ÷ 6 m mỗi Cây',
          part_count: 1,
        },
      ],
      blocked: [],
      chua_ma: { items: [], frame_lines: 0 },
      products: [],
    })
    vi.mocked(issuedByLsx).mockResolvedValue(new Map())

    const out = await smartLsxNeeds('lsx1')

    expect(lsxBomNeeds).toHaveBeenCalledWith('lsx1')
    expect(lsxNeedsRepo).not.toHaveBeenCalled() // view cũ tính sai đơn vị
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({
      material_code: 'NK-0049',
      qty_needed: 27.736,
      qty_remaining: 27.736,
      source: 'bom',
      unconfirmed: true,
    })
  })

  it('thiếu hệ số cây → qty rơi về kg; thiếu cả hai → số chi tiết', async () => {
    vi.mocked(componentMaterialNeeds).mockResolvedValue([
      {
        material_id: 'm1',
        material_code: 'VT-01',
        material_name: 'x',
        unit: 'kg',
        total_components: 100,
        kg_needed: 40,
        bars_needed: null,
        incomplete: true,
      },
      {
        material_id: 'm2',
        material_code: 'VT-02',
        material_name: 'y',
        unit: 'cai',
        total_components: 10,
        kg_needed: null,
        bars_needed: null,
        incomplete: true,
      },
    ])
    vi.mocked(issuedByLsx).mockResolvedValue(new Map())

    const out = await smartLsxNeeds('lsx1')
    expect(out[0].qty_needed).toBe(40) // kg
    expect(out[1].qty_needed).toBe(10) // số chi tiết
    expect(out[0].incomplete).toBe(true)
  })

  it('chưa nhập bảng chi tiết → định mức đã quy đổi ĐVT, trừ đã xuất', async () => {
    vi.mocked(componentMaterialNeeds).mockResolvedValue(null)
    vi.mocked(lsxBomNeeds).mockResolvedValue({
      lines: [
        {
          product_id: 'p1',
          product_code: 'SP-1',
          product_name: 'x',
          product_qty: 3,
          bom_confirmed: true,
          material_id: 'm1',
          material_code: 'VT-01',
          material_name: 'x',
          unit: 'kg',
          group_name: null,
          kind: null,
          part_names: [],
          qty_per_unit: 4,
          qty_needed: 12,
          basis: 'weight',
          explain: '4 kg/SP',
          part_count: 1,
        },
      ],
      blocked: [],
      chua_ma: { items: [], frame_lines: 0 },
      products: [],
    })
    // Đã xuất kho cho lệnh thì trừ ra — nhánh BOM trước đây bỏ qua phần này.
    vi.mocked(issuedByLsx).mockResolvedValue(new Map([['m1', 5]]))

    const out = await smartLsxNeeds('lsx1')
    expect(out[0]).toMatchObject({
      qty_needed: 12,
      qty_issued: 5,
      qty_remaining: 7,
      source: 'bom',
      unconfirmed: false,
    })
  })
})

/*
 * KIỂM KÊ CÓ DUYỆT (0077 + vòng duyệt 0157): lập biên bản KHÔNG đụng tồn;
 * quản lý Kho duyệt mới áp — chênh tính theo tồn LÚC DUYỆT, chặn tự duyệt.
 */
describe('createStocktakeDoc — lập biên bản (0157: pending, tồn CHƯA đổi)', () => {
  beforeEach(() => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('KK-2026-0001')
    vi.mocked(docsRepo.insert).mockResolvedValue({ id: 'doc-kk', code: 'KK-2026-0001' })
  })

  it('biên bản đủ mọi dòng (snapshot tồn lúc đếm), status=pending, KHÔNG movement', async () => {
    // m1: sổ 10 đếm 7 (thiếu 3); m2: sổ 5 đếm 8 (thừa 3); m3: khớp 20.
    vi.mocked(onHandMany).mockResolvedValue(
      new Map([
        ['m1', 10],
        ['m2', 5],
        ['m3', 20],
      ]),
    )

    const r = await stockService.createStocktakeDoc(admin, {
      reason: 'Kiểm kê định kỳ',
      lines: [
        { material_id: 'm1', counted_qty: 7 },
        { material_id: 'm2', counted_qty: 8 },
        { material_id: 'm3', counted_qty: 20 },
      ],
    })

    expect(r).toMatchObject({ code: 'KK-2026-0001', diff_count: 2 })
    const doc = vi.mocked(docsRepo.insert).mock.calls[0][0] as Record<string, unknown>
    expect(doc.status).toBe('pending')

    // Biên bản: đủ 3 dòng, kể cả dòng khớp — diff lưu thẳng.
    const bienBan = vi.mocked(stocktakeRepo.insertLines).mock.calls[0][0]
    expect(bienBan).toHaveLength(3)
    expect(bienBan[0]).toMatchObject({ system_qty: 10, counted_qty: 7, diff: -3 })
    expect(bienBan[2]).toMatchObject({ system_qty: 20, counted_qty: 20, diff: 0 })

    // 0157: LẬP không đụng sổ cái — duyệt mới áp.
    expect(insertMovements).not.toHaveBeenCalled()
  })

  it('lập xong báo người có quyền duyệt (trừ chính người lập)', async () => {
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 10]]))
    vi.mocked(rbacRepo.userIdsWithPermission).mockResolvedValue(['u-qlkho', admin.id])
    await stockService.createStocktakeDoc(admin, {
      lines: [{ material_id: 'm1', counted_qty: 7 }],
    })
    expect(emit).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'warehouse.stocktake.pending',
        notify_ids: ['u-qlkho'],
      }),
    )
  })
})

describe('approveStocktake / rejectStocktake — duyệt kiểm kê (0157)', () => {
  const manager = { id: 'u-qlkho', role: 'manager', department_id: 'd-kho' } as never
  const PENDING_DOC = {
    id: 'doc-kk',
    code: 'KK-2026-0001',
    kind: 'stocktake',
    status: 'pending',
    created_by: 'u-staff',
  }

  beforeEach(() => {
    vi.mocked(docsRepo.findById).mockResolvedValue(PENDING_DOC as never)
    vi.mocked(stocktakeRepo.listByDoc).mockResolvedValue([
      // Lúc đếm: sổ 10, đếm 7. Từ đó tới lúc duyệt có phiếu xuất 1 → tồn hiện tại 9.
      { id: 'st1', material_id: 'm1', system_qty: 10, counted_qty: 7, diff: -3 },
    ] as never)
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 9]]))
  })

  it('duyệt: áp SỐ ĐẾM theo tồn LÚC DUYỆT (9→7 = out 2, không phải -3 lúc đếm)', async () => {
    const r = await stockService.approveStocktake(manager, 'doc-kk')
    expect(r.applied).toBe(1)

    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows[0]).toMatchObject({
      material_id: 'm1',
      direction: 'out',
      qty: 2, // đếm 7 − tồn lúc duyệt 9
      ref_type: 'adjust',
      doc_id: 'doc-kk',
    })
    expect(String(rows[0].note)).toContain('lúc đếm 10')
    const patch = vi.mocked(docsRepo.patchStatus).mock.calls[0]
    expect(patch[0]).toBe('doc-kk')
    expect(patch[1]).toMatchObject({ status: 'posted', approved_by: 'u-qlkho' })
    // Người lập được báo kết quả.
    expect(emit).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'warehouse.stocktake.decided',
        decision: 'approved',
        recipient_id: 'u-staff',
      }),
    )
  })

  it('tồn lúc duyệt ĐÃ ĐÚNG số đếm → posted nhưng không sinh movement thừa', async () => {
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 7]]))
    const r = await stockService.approveStocktake(manager, 'doc-kk')
    expect(r.applied).toBe(0)
    expect(insertMovements).not.toHaveBeenCalled()
    expect(docsRepo.patchStatus).toHaveBeenCalled()
  })

  it('TỰ DUYỆT biên bản mình lập → 403 (trừ admin)', async () => {
    vi.mocked(docsRepo.findById).mockResolvedValue({
      ...PENDING_DOC,
      created_by: 'u-qlkho',
    } as never)
    await expect(stockService.approveStocktake(manager, 'doc-kk')).rejects.toMatchObject({
      status: 403,
    })
    expect(insertMovements).not.toHaveBeenCalled()

    // admin thì được — cty nhỏ có ngày chỉ một người có quyền.
    vi.mocked(docsRepo.findById).mockResolvedValue({
      ...PENDING_DOC,
      created_by: admin.id,
    } as never)
    await expect(stockService.approveStocktake(admin, 'doc-kk')).resolves.toBeTruthy()
  })

  it('biên bản đã posted / rejected → 400, không áp lại lần hai', async () => {
    vi.mocked(docsRepo.findById).mockResolvedValue({
      ...PENDING_DOC,
      status: 'posted',
    } as never)
    await expect(stockService.approveStocktake(manager, 'doc-kk')).rejects.toMatchObject({
      status: 400,
    })
  })

  it('từ chối: bắt lý do, KHÔNG đụng tồn, báo người lập', async () => {
    await expect(
      stockService.rejectStocktake(manager, 'doc-kk', '  '),
    ).rejects.toMatchObject({ status: 400 })

    await stockService.rejectStocktake(manager, 'doc-kk', 'Đếm sai khu B')
    expect(insertMovements).not.toHaveBeenCalled()
    const patch = vi.mocked(docsRepo.patchStatus).mock.calls[0][1]
    expect(patch).toMatchObject({ status: 'rejected', reject_reason: 'Đếm sai khu B' })
    expect(emit).toHaveBeenCalledWith(
      expect.objectContaining({ decision: 'rejected', recipient_id: 'u-staff' }),
    )
  })
})

describe('createIssueDoc — guard TỒN KHẢ DỤNG (đã giữ cho LSX khác)', () => {
  /** on_hand 5, LSX khác đang giữ 5 → khả dụng 0. */
  function reservedByOther(qtyReserved: number) {
    vi.mocked(productionRepo.listCommittedIds).mockResolvedValue(['lsx-other'])
    vi.mocked(componentsRepo.listForReserve).mockResolvedValue([] as never)
    vi.mocked(issuedByLsxIds).mockResolvedValue([] as never)
    vi.mocked(lsxRemainingByIds).mockResolvedValue([] as never)
    vi.mocked(computeReservedByMaterial).mockReturnValue(new Map([['m1', qtyReserved]]))
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 5]]))
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PXK-2026-0001')
  }

  it('lấn phần đang giữ → 409 RESERVED_CONFLICT, KHÔNG ghi phiếu', async () => {
    reservedByOther(5)

    await expect(
      stockService.createIssueDoc(admin, {
        kind: 'daily',
        lines: [{ material_id: 'm1', qty: 3 }],
      }),
    ).rejects.toMatchObject({ status: 409, code: 'RESERVED_CONFLICT' })

    expect(insertMovements).not.toHaveBeenCalled()
    expect(docsRepo.insert).not.toHaveBeenCalled()
  })

  it('vẫn chặn CỨNG khi vượt tồn thực tế (không phải chỉ khả dụng)', async () => {
    reservedByOther(0)

    await expect(
      stockService.createIssueDoc(admin, {
        kind: 'daily',
        lines: [{ material_id: 'm1', qty: 99 }],
      }),
    ).rejects.toMatchObject({ status: 400 })
    expect(insertMovements).not.toHaveBeenCalled()
  })

  it('override kèm lý do → xuất được, ghi vết "[Vượt khả dụng]" vào ghi chú', async () => {
    reservedByOther(5)

    await stockService.createIssueDoc(admin, {
      kind: 'daily',
      note: 'Xuất gấp',
      override_reserved: true,
      override_reason: 'Sếp duyệt ưu tiên đơn A',
      lines: [{ material_id: 'm1', qty: 3 }],
    })

    expect(insertMovements).toHaveBeenCalled()
    const doc = vi.mocked(docsRepo.insert).mock.calls[0][0]
    expect(doc.note).toContain('[Vượt khả dụng]')
    expect(doc.note).toContain('Sếp duyệt ưu tiên đơn A')
    expect(doc.note).toContain('Xuất gấp')
  })

  it('xuất cho CHÍNH LSX đang giữ → không bị chặn (loại chính nó khỏi phần giữ)', async () => {
    // Chỉ có lsx1 đang cam kết; xuất cho lsx1 → exclude → giữ = 0, khả dụng = 5.
    vi.mocked(productionRepo.listCommittedIds).mockResolvedValue(['lsx1'])
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 5]]))
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PXK-2026-0002')

    await stockService.createIssueDoc(admin, {
      kind: 'lsx',
      production_order_id: 'lsx1',
      lines: [{ material_id: 'm1', qty: 5 }],
    })

    expect(insertMovements).toHaveBeenCalled()
  })
})
/*
 * PHIẾU ĐẢO (0161 — K1 go-live): ghi ngược movement phiếu sai, có vết; không
 * sửa đè. HOÀN KHO TỪ LSX (K2): xưởng trả vật tư thừa, issuedByLsx net tự trừ.
 */
describe('reverseDoc — phiếu đảo (K1)', () => {
  const RECEIPT_DOC = {
    id: 'doc-g',
    code: 'PNK-2026-0009',
    kind: 'receipt',
    status: 'posted',
    reversal_of_doc_id: null,
    created_by: 'u-kho',
  }
  const LINES = [
    {
      id: 'mv1',
      material_id: 'm1',
      direction: 'in',
      qty: 100,
      qty_rejected: 0,
      po_line_id: 'pl1',
      production_order_id: null,
      shelf_location: 'A-01',
    },
  ]

  beforeEach(() => {
    vi.mocked(docsRepo.findById).mockResolvedValue(RECEIPT_DOC as never)
    vi.mocked(docsRepo.findReversalOf).mockResolvedValue(null)
    vi.mocked(docsRepo.listLines).mockResolvedValue(LINES as never)
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PXK-2026-0022')
    vi.mocked(docsRepo.insert).mockResolvedValue({ id: 'doc-rev', code: 'PXK-2026-0022' })
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 100]]))
    vi.mocked(supplyRepo.poIdsByLineIds).mockResolvedValue(['po1'])
  })

  it('đảo PNK: sinh phiếu XUẤT ref adjust, giữ po_line_id, refresh PO, notify', async () => {
    const out = await stockService.reverseDoc(admin, 'doc-g', 'Gõ nhầm 100 thay vì 10')
    expect(out.code).toBe('PXK-2026-0022')

    const doc = vi.mocked(docsRepo.insert).mock.calls[0][0] as Record<string, unknown>
    expect(doc.kind).toBe('issue')
    expect(doc.reversal_of_doc_id).toBe('doc-g')
    expect(String(doc.reason)).toContain('Đảo PNK-2026-0009')
    // E3: sự cố ghi kèm phiếu gốc đóng theo
    expect(poTrackingRepo.closeIssuesOfReversedDoc).toHaveBeenCalledWith(
      'PNK-2026-0009',
      'PXK-2026-0022',
      admin.id,
    )

    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows[0]).toMatchObject({
      material_id: 'm1',
      direction: 'out', // ngược chiều gốc
      qty: 100,
      ref_type: 'adjust',
      po_line_id: 'pl1', // giữ để view đối chiếu BR-08 tự trừ
      doc_id: 'doc-rev',
    })
    expect(supplyRepo.refreshStatusFromReceipts).toHaveBeenCalledWith('po1')
    expect(emit).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'warehouse.doc.reversed',
        original_code: 'PNK-2026-0009',
        reversal_code: 'PXK-2026-0022',
      }),
    )
  })

  it('đảo PXK theo LSX: movement IN giữ production_order_id (issuedByLsx net tự trừ)', async () => {
    vi.mocked(docsRepo.findById).mockResolvedValue({
      ...RECEIPT_DOC,
      kind: 'issue',
      code: 'PXK-2026-0003',
    } as never)
    vi.mocked(docsRepo.listLines).mockResolvedValue([
      {
        ...LINES[0],
        direction: 'out',
        po_line_id: null,
        production_order_id: 'lsx1',
      },
    ] as never)
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0033')

    await stockService.reverseDoc(admin, 'doc-g', 'Xuất nhầm lệnh')
    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows[0]).toMatchObject({
      direction: 'in',
      production_order_id: 'lsx1',
      ref_type: 'adjust',
    })
    // Đảo phiếu xuất không cần guard tồn (hàng quay VỀ kho)
    expect(supplyRepo.refreshStatusFromReceipts).not.toHaveBeenCalled()
  })

  it('phiếu đã bị đảo → 400, không đảo lần hai', async () => {
    vi.mocked(docsRepo.findReversalOf).mockResolvedValue({
      id: 'x',
      code: 'PXK-2026-0021',
    })
    await expect(
      stockService.reverseDoc(admin, 'doc-g', 'thử lần 2'),
    ).rejects.toMatchObject({ status: 400 })
    expect(insertMovements).not.toHaveBeenCalled()
  })

  it('phiếu đảo không đảo tiếp (chống chuỗi vô hạn)', async () => {
    vi.mocked(docsRepo.findById).mockResolvedValue({
      ...RECEIPT_DOC,
      reversal_of_doc_id: 'doc-truoc',
    } as never)
    await expect(stockService.reverseDoc(admin, 'doc-g', 'x')).rejects.toMatchObject({
      status: 400,
    })
  })

  it('phiếu có QC loại → 400 (phần loại trong đối chiếu NCC nhưng chưa vào tồn)', async () => {
    vi.mocked(docsRepo.listLines).mockResolvedValue([
      { ...LINES[0], qty_rejected: 5 },
    ] as never)
    await expect(stockService.reverseDoc(admin, 'doc-g', 'x')).rejects.toMatchObject({
      status: 400,
    })
  })

  it('đảo PNK mà hàng đã xuất đi (tồn thiếu) → 409 REVERSAL_STOCK_SHORT', async () => {
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 30]]))
    await expect(
      stockService.reverseDoc(admin, 'doc-g', 'gõ nhầm'),
    ).rejects.toMatchObject({ status: 409, code: 'REVERSAL_STOCK_SHORT' })
    expect(insertMovements).not.toHaveBeenCalled()
  })
})

/**
 * NƠI CHỐN + TRẠNG THÁI CỦA LƯỢNG (0193/0194 — Đợt 2).
 *
 * Bốn ca dưới đây canh đúng bốn quyết định của đợt này, và mỗi ca là một lối
 * mòn đã đo được chứ không phải một nhánh if cho đủ:
 *
 *  1. Hàng không đạt VẪN VÀO SỔ ở trạng thái khoá, không biến mất khỏi hệ thống
 *     trong khi nằm thật ngoài sân (lối mòn ⑤ của docs/thiet-ke-kho.md).
 *  2. Khoá BẮT BUỘC kèm lý do — "blocked" trần thì Cung ứng không quyết được gì.
 *  3. Khu mặc định tra theo LOẠI, và THIẾU khu ảo thì KHÔNG chặn nhận hàng:
 *     đổi một thiếu sót danh mục thành một sự cố dây chuyền là sai người sai việc.
 *  4. Khai thẳng kệ thật = nhận một bước, bỏ qua bước cất.
 */
describe('createReceiptDoc — nơi chốn & trạng thái của lượng (0193/0194)', () => {
  it('mặc định: trạng thái ok, hàng vào KHU TIẾP NHẬN để còn đi qua bước cất', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0101')
    vi.mocked(binsRepo.byKind).mockImplementation(async (_wh, kind) =>
      kind === 'receiving'
        ? ({
            id: 'bin-recv',
            code: 'TIEP-NHAN',
            name: null,
            kind,
            is_active: true,
          } as never)
        : ({
            id: 'bin-lock',
            code: 'KHOA-01',
            name: null,
            kind,
            is_active: true,
          } as never),
    )

    await stockService.createReceiptDoc(admin, {
      po_id: 'po1',
      lines: [{ material_id: 'm1', qty: 60, po_line_id: 'pl1' }],
    })

    const rows = vi.mocked(insertMovements).mock.calls.at(-1)![0]
    expect(rows[0]).toMatchObject({ stock_status: 'ok', bin_id: 'bin-recv' })
  })

  it('dòng khoá: vào SỔ với qty > 0 ở kệ hàng khoá, không biến mất', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0102')
    vi.mocked(binsRepo.byKind).mockImplementation(async (_wh, kind) =>
      kind === 'receiving'
        ? ({
            id: 'bin-recv',
            code: 'TIEP-NHAN',
            name: null,
            kind,
            is_active: true,
          } as never)
        : ({
            id: 'bin-lock',
            code: 'KHOA-01',
            name: null,
            kind,
            is_active: true,
          } as never),
    )

    await stockService.createReceiptDoc(admin, {
      po_id: 'po1',
      lines: [
        { material_id: 'm1', qty: 40, po_line_id: 'pl1' },
        {
          material_id: 'm1',
          qty: 20,
          po_line_id: 'pl1',
          stock_status: 'blocked',
          note: 'Giao sai mã hợp kim — hồ sơ 6063 T5, hàng về dập 6061',
        },
      ],
    })

    const rows = vi.mocked(insertMovements).mock.calls.at(-1)![0]
    // Cả hai dòng đều direction 'in' với qty > 0 — nên "NCC đã chở tới" vẫn đếm
    // đủ 60, đúng như trước khi có trạng thái lượng.
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ stock_status: 'ok', bin_id: 'bin-recv', qty: 40 })
    expect(rows[1]).toMatchObject({
      direction: 'in',
      stock_status: 'blocked',
      bin_id: 'bin-lock',
      qty: 20,
    })
  })

  it('khoá mà không ghi lý do → chặn, kèm mã vật tư trong câu lỗi', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0103')

    await expect(
      stockService.createReceiptDoc(admin, {
        po_id: 'po1',
        lines: [
          { material_id: 'm1', qty: 20, po_line_id: 'pl1', stock_status: 'blocked' },
        ],
      }),
    ).rejects.toThrow(/lý do/i)
    // Chặn TRƯỚC khi ghi bất cứ dòng sổ nào — nửa phiếu vào sổ là sổ nói dối.
    expect(docsRepo.insert).not.toHaveBeenCalled()
  })

  it('kho CHƯA khai khu ảo nào → vẫn nhận được, bin_id để null', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0104')
    vi.mocked(binsRepo.byKind).mockResolvedValue(null)

    await stockService.createReceiptDoc(admin, {
      po_id: 'po1',
      lines: [{ material_id: 'm1', qty: 60, po_line_id: 'pl1' }],
    })

    const rows = vi.mocked(insertMovements).mock.calls.at(-1)![0]
    expect(rows[0]).toMatchObject({ bin_id: null, stock_status: 'ok' })
  })

  it('khai thẳng kệ thật → nhận một bước, không đi qua khu tiếp nhận', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0105')
    vi.mocked(binsRepo.byKind).mockImplementation(async (_wh, kind) =>
      kind === 'receiving'
        ? ({
            id: 'bin-recv',
            code: 'TIEP-NHAN',
            name: null,
            kind,
            is_active: true,
          } as never)
        : null,
    )

    await stockService.createReceiptDoc(admin, {
      po_id: 'po1',
      lines: [{ material_id: 'm1', qty: 60, po_line_id: 'pl1', bin_id: 'bin-nhom-a1' }],
    })

    const rows = vi.mocked(insertMovements).mock.calls.at(-1)![0]
    expect(rows[0]).toMatchObject({ bin_id: 'bin-nhom-a1' })
  })
})

describe('createReceiptDoc — HOÀN KHO từ LSX (K2)', () => {
  beforeEach(() => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0044')
    vi.mocked(issuedByLsx).mockResolvedValue(new Map([['m1', 100]]))
  })

  it('hoàn hợp lệ: movement IN ref=lsx gắn production_order_id, không đụng PO', async () => {
    await stockService.createReceiptDoc(admin, {
      production_order_id: 'lsx1',
      lines: [{ material_id: 'm1', qty: 5 }],
    })
    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows[0]).toMatchObject({
      direction: 'in',
      qty: 5,
      ref_type: 'lsx',
      production_order_id: 'lsx1',
    })
    expect(supplyRepo.refreshStatusFromReceipts).not.toHaveBeenCalled()
  })

  it('hoàn VƯỢT phần đã cấp còn lại → 400 (trả thứ chưa lĩnh là nhầm nguồn)', async () => {
    vi.mocked(issuedByLsx).mockResolvedValue(new Map([['m1', 3]]))
    await expect(
      stockService.createReceiptDoc(admin, {
        production_order_id: 'lsx1',
        lines: [{ material_id: 'm1', qty: 5 }],
      }),
    ).rejects.toMatchObject({ status: 400 })
    expect(insertMovements).not.toHaveBeenCalled()
  })

  it('trộn po_id + production_order_id → 400', async () => {
    await expect(
      stockService.createReceiptDoc(admin, {
        po_id: 'po1',
        production_order_id: 'lsx1',
        lines: [{ material_id: 'm1', qty: 5, po_line_id: 'pl1' }],
      }),
    ).rejects.toMatchObject({ status: 400 })
  })

  it('LSX chưa duyệt → 400', async () => {
    vi.mocked(productionRepo.findById).mockResolvedValue({
      id: 'lsx1',
      code: 'LSX-2026-01',
      status: 'pending_approval',
    } as never)
    await expect(
      stockService.createReceiptDoc(admin, {
        production_order_id: 'lsx1',
        lines: [{ material_id: 'm1', qty: 1 }],
      }),
    ).rejects.toMatchObject({ status: 400 })
  })
})
/**
 * MÃ LÝ DO TRÊN DÒNG SỔ (0197, Đợt 3 §2.1).
 *
 * Canh MỌI đường ghi dòng sổ đều gắn mã — vì một đường bị bỏ sót không làm
 * test nào đỏ, chỉ làm báo cáo kế toán thiếu im lặng. Đó đúng là hạng lỗi mà
 * cột `reason_code` sinh ra để dẹp, nên nó phải có hàng rào tự động.
 */
describe('mã lý do trên dòng sổ (0197)', () => {
  const maCua = (call = 0) =>
    vi.mocked(insertMovements).mock.calls[call][0].map((r) => r.reason_code)

  it('nhập theo PO → N1', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0100')
    await stockService.createReceiptDoc(admin, {
      po_id: 'po1',
      lines: [{ material_id: 'm1', qty: 10, po_line_id: 'pl1' }],
    })
    expect(maCua()).toEqual(['N1'])
  })

  it('mua ngoài đơn → N2', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0101')
    await stockService.createReceiptDoc(admin, {
      lines: [{ material_id: 'm1', qty: 10 }],
    })
    expect(maCua()).toEqual(['N2'])
  })

  it('hoàn kho từ LSX → N3', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0102')
    await stockService.createReceiptDoc(admin, {
      production_order_id: 'lsx1',
      lines: [{ material_id: 'm1', qty: 4 }],
    })
    expect(maCua()).toEqual(['N3'])
  })

  /**
   * ĐÍNH CHÍNH một lập luận sai (15/09/2026). Khi chốt đặt mã trên DÒNG, lý do
   * đưa ra là "phiếu nhập hôm nay đã trộn được dòng N1 và N2". SAI: hai guard
   * đối xứng ở `createReceiptDoc` chặn đúng việc đó — có `po_id` thì MỌI dòng
   * phải gắn dòng PO, không có `po_id` thì KHÔNG dòng nào được gắn. Trên đường
   * nhập, một phiếu chỉ mang một mã.
   *
   * Ca này canh chính cái guard ấy, để lần sau không ai lập luận lại từ một
   * khả năng không tồn tại. Bằng chứng THẬT cho "mã nằm trên dòng" là phiếu
   * KIỂM KÊ — xem ca N4/X5 dưới: một phiếu, hai mã, và hai HƯỚNG ngược nhau.
   */
  it('phiếu nhập KHÔNG trộn được N1 với N2 — guard chặn từ trước khi ghi dòng nào', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0103')
    await expect(
      stockService.createReceiptDoc(admin, {
        po_id: 'po1',
        lines: [
          { material_id: 'm1', qty: 10, po_line_id: 'pl1' },
          { material_id: 'm1', qty: 3 }, // mua thêm ngoài đơn, cùng chuyến xe
        ],
      }),
    ).rejects.toMatchObject({ status: 400 })
    expect(insertMovements).not.toHaveBeenCalled()
  })

  it('xuất theo lệnh → X1', async () => {
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 100]]))
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PXK-2026-0100')
    await stockService.createIssueDoc(admin, {
      kind: 'lsx',
      production_order_id: 'lsx1',
      lines: [{ material_id: 'm1', qty: 5 }],
    })
    expect(maCua()).toEqual(['X1'])
  })

  it('xuất theo lệnh BỎ QUA mã người gửi — đường này luôn là X1', async () => {
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 100]]))
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PXK-2026-0101')
    await stockService.createIssueDoc(admin, {
      kind: 'lsx',
      production_order_id: 'lsx1',
      reason_code: 'X4',
      lines: [{ material_id: 'm1', qty: 5 }],
    })
    expect(maCua()).toEqual(['X1'])
  })

  it('xuất lẻ có chọn mã → ghi đúng mã đó', async () => {
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 100]]))
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PXK-2026-0102')
    await stockService.createIssueDoc(admin, {
      kind: 'daily',
      reason_code: 'X6',
      lines: [{ material_id: 'm1', qty: 2 }],
    })
    expect(maCua()).toEqual(['X6'])
  })

  /**
   * KHÔNG bịa mã cho xuất lẻ chưa chọn. "daily" chỉ nói xuất ngoài lệnh,
   * không nói xuất cho việc gì — mà sửa máy, làm mẫu và huỷ đi về ba đầu chi
   * phí khác nhau. Dán X7 lên là cho kế toán một con số không ai kiểm được.
   */
  it('xuất lẻ CHƯA chọn mã → để null, không bịa X7', async () => {
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 100]]))
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PXK-2026-0103')
    await stockService.createIssueDoc(admin, {
      kind: 'daily',
      lines: [{ material_id: 'm1', qty: 2 }],
    })
    expect(maCua()).toEqual([null])
  })

  it('kiểm kê: thừa → N4, thiếu → X5 (hai chiều trong cùng một đợt)', async () => {
    const manager = {
      id: 'u-qlkho',
      role: 'manager',
      department_id: 'd-kho',
    } as never
    vi.mocked(docsRepo.findById).mockResolvedValue({
      id: 'doc-kk',
      code: 'KK-2026-0009',
      kind: 'stocktake',
      status: 'pending',
      created_by: 'u-staff',
    } as never)
    vi.mocked(stocktakeRepo.listByDoc).mockResolvedValue([
      { id: 's1', material_id: 'm1', system_qty: 10, counted_qty: 14, diff: 4 }, // thừa
      { id: 's2', material_id: 'm2', system_qty: 10, counted_qty: 7, diff: -3 }, // thiếu
    ] as never)
    vi.mocked(onHandMany).mockResolvedValue(
      new Map([
        ['m1', 10],
        ['m2', 10],
      ]),
    )
    await stockService.approveStocktake(manager, 'doc-kk')
    expect(maCua()).toEqual(['N4', 'X5'])
  })

  it('chuyển kệ → C1 trên CẢ HAI chân của cặp', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('DCK-2026-0001')
    vi.mocked(docsRepo.insert).mockResolvedValue({
      id: 'doc-dc',
      code: 'DCK-2026-0001',
    })
    vi.mocked(stockByBin).mockResolvedValue([
      { material_id: 'm1', bin_id: 'b1', stock_status: 'ok', qty: 50 },
    ] as never)
    await createTransferDoc(admin, {
      lines: [
        {
          material_id: 'm1',
          qty: 10,
          from_bin_id: 'b1',
          to_bin_id: 'b2',
          stock_status: 'ok',
        },
      ],
    })
    expect(maCua()).toEqual(['C1', 'C1'])
  })

  /**
   * Dòng đảo mang ĐÚNG mã của dòng gốc, không một mã "đảo" riêng: báo cáo phải
   * NET được. Huỷ 100 rồi đảo thì con số huỷ của tháng bằng 0 — cho dòng đảo
   * mã khác là báo cáo vẫn thấy 100 đã huỷ và thêm 100 ở một rổ khác.
   */
  it('phiếu đảo: mang lại mã của dòng gốc, direction lật', async () => {
    vi.mocked(docsRepo.findById).mockResolvedValue({
      id: 'doc-g',
      code: 'PNK-2026-0009',
      kind: 'receipt',
      status: 'posted',
      reversal_of_doc_id: null,
      created_by: 'u-kho',
    } as never)
    vi.mocked(docsRepo.findReversalOf).mockResolvedValue(null)
    vi.mocked(docsRepo.listLines).mockResolvedValue([
      {
        id: 'mv1',
        material_id: 'm1',
        direction: 'in',
        qty: 100,
        qty_rejected: 0,
        reason_code: 'N1',
        po_line_id: 'pl1',
        production_order_id: null,
      },
    ] as never)
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PXK-2026-0199')
    vi.mocked(docsRepo.insert).mockResolvedValue({
      id: 'doc-rev',
      code: 'PXK-2026-0199',
    })
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 100]]))
    vi.mocked(supplyRepo.poIdsByLineIds).mockResolvedValue([])

    await stockService.reverseDoc(admin, 'doc-g', 'Gõ nhầm 100 thay vì 10')
    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows[0]).toMatchObject({ direction: 'out', reason_code: 'N1' })
  })

  it('phiếu đảo của dòng KHÔNG có mã (dữ liệu trước 0197) → vẫn null, không bịa', async () => {
    vi.mocked(docsRepo.findById).mockResolvedValue({
      id: 'doc-g2',
      code: 'PXK-2026-0005',
      kind: 'issue',
      status: 'posted',
      reversal_of_doc_id: null,
      created_by: 'u-kho',
    } as never)
    vi.mocked(docsRepo.findReversalOf).mockResolvedValue(null)
    vi.mocked(docsRepo.listLines).mockResolvedValue([
      {
        id: 'mv9',
        material_id: 'm1',
        direction: 'out',
        qty: 5,
        qty_rejected: 0,
        reason_code: null,
        po_line_id: null,
        production_order_id: null,
      },
    ] as never)
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0199')
    vi.mocked(docsRepo.insert).mockResolvedValue({
      id: 'doc-rev2',
      code: 'PNK-2026-0199',
    })
    vi.mocked(supplyRepo.poIdsByLineIds).mockResolvedValue([])

    await stockService.reverseDoc(admin, 'doc-g2', 'Xuất nhầm')
    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows[0]).toMatchObject({ direction: 'in', reason_code: null })
  })
})
/**
 * CỜ "CẦN KIỂM" THEO NHÓM (0194 khai, 0198-đợt nối vào — sổ §4.4).
 *
 * Trước đây cờ được khai trong header migration rồi để đó: một lời hứa treo.
 * Ba ca dưới canh đúng ba điều khiến nó đáng giữ — mặc định vô hình, bật được
 * bằng dữ liệu, và ý người nhận thắng cờ cấu hình.
 */
describe('cờ cần kiểm theo nhóm vật tư (§4.4)', () => {
  it('không nhóm nào bật → mọi dòng vào "dùng được", y hệt trước', async () => {
    vi.mocked(inspectionGroups).mockResolvedValue(new Set())
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0201')
    await stockService.createReceiptDoc(admin, {
      lines: [{ material_id: 'm1', qty: 10 }],
    })
    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows[0].stock_status).toBe('ok')
  })

  it('nhóm của vật tư có bật cờ → dòng chưa khai vào "chờ kiểm"', async () => {
    vi.mocked(materialsRepo.findById).mockResolvedValue({
      ...MAT,
      group_name: 'Nhôm định hình - tấm',
    } as never)
    vi.mocked(inspectionGroups).mockResolvedValue(new Set(['Nhôm định hình - tấm']))
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0202')
    await stockService.createReceiptDoc(admin, {
      lines: [{ material_id: 'm1', qty: 10 }],
    })
    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows[0].stock_status).toBe('qc')
  })

  /**
   * Người nhận đang đứng trước lô hàng, cờ cấu hình thì không. Khai rồi thì ý
   * họ thắng — nếu không, thủ kho thấy hàng đạt mà hệ thống vẫn nhốt vào chờ
   * kiểm, và lần sau họ thôi khai.
   */
  it('dòng ĐÃ KHAI trạng thái → cờ không đè lên', async () => {
    vi.mocked(materialsRepo.findById).mockResolvedValue({
      ...MAT,
      group_name: 'Nhôm định hình - tấm',
    } as never)
    vi.mocked(inspectionGroups).mockResolvedValue(new Set(['Nhôm định hình - tấm']))
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0203')
    await stockService.createReceiptDoc(admin, {
      lines: [{ material_id: 'm1', qty: 10, stock_status: 'ok' }],
    })
    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows[0].stock_status).toBe('ok')
  })
})

/**
 * DƯỚI MỨC đo trên hàng DÙNG ĐƯỢC (0198, sổ §5.3). Ba nơi phải cùng công thức
 * — view, cron quét sáng, và chỗ này. Ca dưới canh chỗ thứ ba.
 */
describe('cảnh báo dưới mức tính trên qty_ok (§5.3)', () => {
  it('tổng còn nhiều nhưng DÙNG ĐƯỢC dưới min → vẫn cảnh báo', async () => {
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 100]]))
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PXK-2026-0301')
    vi.mocked(stockInfoMany).mockResolvedValue([
      // 50 tổng nhưng chỉ 3 dùng được (47 đang khoá chờ trả NCC) — mua thay
      // được chỉ là 3, nên đây PHẢI là cảnh báo.
      {
        material_id: 'm1',
        code: 'VT-01',
        name: 'Nhôm',
        unit: 'Kg',
        qty_ok: 3,
        on_hand: 50,
        min_stock: 20,
      },
    ])
    vi.mocked(usersRepo.list).mockResolvedValue([
      { id: 'boss', role: 'manager', department_id: null },
    ] as never)
    await stockService.createIssueDoc(admin, {
      kind: 'daily',
      lines: [{ material_id: 'm1', qty: 1 }],
    })
    const lowEvents = vi
      .mocked(emit)
      .mock.calls.map((c) => c[0])
      .filter((e) => e.name === 'warehouse.stock.low')
    expect(lowEvents.length).toBeGreaterThan(0)
  })

  it('dùng được vẫn trên min dù tổng thấp hơn trước → KHÔNG cảnh báo', async () => {
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 100]]))
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PXK-2026-0302')
    vi.mocked(stockInfoMany).mockResolvedValue([
      {
        material_id: 'm1',
        code: 'VT-01',
        name: 'Nhôm',
        unit: 'Kg',
        qty_ok: 30,
        on_hand: 30,
        min_stock: 20,
      },
    ])
    await stockService.createIssueDoc(admin, {
      kind: 'daily',
      lines: [{ material_id: 'm1', qty: 1 }],
    })
    const lowEvents = vi
      .mocked(emit)
      .mock.calls.map((c) => c[0])
      .filter((e) => e.name === 'warehouse.stock.low')
    expect(lowEvents).toHaveLength(0)
  })
})

describe('createReceiptDoc — kg cân thực nhôm / thép (01/10/2026)', () => {
  beforeEach(() => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0200')
    vi.mocked(supplyRepo.poStatus).mockResolvedValue({
      code: 'PO-2026-0077',
      status: 'ordered',
      assigned_to: null,
      created_by: null,
    })
    vi.mocked(supplyRepo.lineStatus).mockResolvedValue([
      { id: 'pl1', po_id: 'po1', material_id: 'm1', qty_ordered: 90, qty_received: 0, qty_rejected: 0, qty_missing: 90, qty_open: 90, closed_short_at: null, over_tolerance_pct: 0, material_code: 'NH-0513', material_name: 'Nhôm vuông 20 x 20 T1.0', material_unit: 'Cây' }, // prettier-ignore
    ] as never)
    vi.mocked(supplyRepo.kgRuleInputs).mockResolvedValue({
      template: 'aluminium',
      lines: [{ id: 'pl1', price_basis: 'unit2', unit2: 'kg' }],
    })
    vi.mocked(supplyRepo.refreshStatusFromReceipts).mockResolvedValue('received')
    vi.mocked(stockInfoMany).mockResolvedValue([])
  })

  it('chưa ghi kg cân vẫn ghi sổ được — kg không bắt buộc (02/10/2026)', async () => {
    await stockService.createReceiptDoc(admin, {
      po_id: 'po1',
      lines: [{ material_id: 'm1', qty: 90, po_line_id: 'pl1' }],
    })
    expect(docsRepo.insert).toHaveBeenCalled()
    expect(vi.mocked(insertMovements).mock.calls[0][0][0].qty2_actual ?? null).toBeNull()
  })

  it('có kg cân → ghi vào qty2_actual của dòng sổ', async () => {
    await stockService.createReceiptDoc(admin, {
      po_id: 'po1',
      lines: [{ material_id: 'm1', qty: 90, po_line_id: 'pl1', qty2_actual: 108.4 }],
    })
    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows[0].qty2_actual).toBe(108.4)
  })
})

describe('ghiKgCanBoSung — kg cân ghi sau cho phiếu nhập đã ghi sổ (01/10/2026)', () => {
  const DOC = { id: 'doc-57', code: 'PNK-2026-0057', kind: 'receipt', status: 'posted' }
  const LINE = {
    id: 'mv1',
    po_line_id: 'pl1',
    material_code: 'ST-0206',
    material_unit: 'Cây',
    qty: 151,
  }
  beforeEach(() => {
    vi.mocked(docsRepo.findById).mockResolvedValue(DOC as never)
    vi.mocked(docsRepo.findReversalOf).mockResolvedValue(null)
    vi.mocked(docsRepo.listLines).mockResolvedValue([LINE] as never)
    vi.mocked(supplyRepo.poIdsByLineIds).mockResolvedValue(['po-116'])
    vi.mocked(qty2ActualByIds).mockResolvedValue(new Map([['mv1', null]]))
  })
  const input = {
    lines: [{ movement_id: 'mv1', qty2_actual: 549 }],
    reason: 'Cân lại tại xưởng',
  }

  it('ghi kg và phát vết (trước → sau, ai, lý do) cho Trao đổi của đơn', async () => {
    const r = await stockService.ghiKgCanBoSung(admin, 'doc-57', input)
    expect(r.updated).toBe(1)
    expect(setQty2Actual).toHaveBeenCalledWith([{ id: 'mv1', qty2_actual: 549 }])
    expect(emit).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'warehouse.kg.recorded',
        doc_code: 'PNK-2026-0057',
        po_id: 'po-116',
        reason: 'Cân lại tại xưởng',
        lines: [{ code: 'ST-0206', unit: 'Cây', qty: 151, before: null, after: 549 }],
      }),
    )
  })

  it('phiếu XUẤT hoặc chưa ghi sổ → chặn, không ghi gì', async () => {
    vi.mocked(docsRepo.findById).mockResolvedValue({ ...DOC, kind: 'issue' } as never)
    await expect(stockService.ghiKgCanBoSung(admin, 'doc-57', input)).rejects.toThrow(
      /phiếu NHẬP/,
    )
    expect(setQty2Actual).not.toHaveBeenCalled()
  })

  it('phiếu đã bị đảo → chặn', async () => {
    vi.mocked(docsRepo.findReversalOf).mockResolvedValue({
      id: 'r',
      code: 'PXK-2026-0009',
    })
    await expect(stockService.ghiKgCanBoSung(admin, 'doc-57', input)).rejects.toThrow(
      /đã bị đảo/,
    )
    expect(setQty2Actual).not.toHaveBeenCalled()
  })

  it('dòng không thuộc phiếu → chặn (không cho ghi kg lên dòng sổ của phiếu khác)', async () => {
    await expect(
      stockService.ghiKgCanBoSung(admin, 'doc-57', {
        ...input,
        lines: [{ movement_id: 'mv-khac', qty2_actual: 10 }],
      }),
    ).rejects.toThrow(/không thuộc phiếu/)
    expect(setQty2Actual).not.toHaveBeenCalled()
  })
})

describe('suaThongTinPhieu — sửa thông tin phiếu nhập đã ghi sổ (B, 02/10/2026)', () => {
  const DOC = {
    id: 'doc-60',
    code: 'PNK-2026-0060',
    kind: 'receipt',
    status: 'posted',
    reversal_of_doc_id: null,
    supplier_doc_no: 'PG-12',
    counterparty: 'Anh Tài',
    note: 'Sửa lại PNK-2026-0055 (đã đảo bởi PXK-2026-0013) · giao trễ',
  }
  beforeEach(() => {
    vi.mocked(docsRepo.findById).mockResolvedValue(DOC as never)
    vi.mocked(docsRepo.findReversalOf).mockResolvedValue(null)
    vi.mocked(docsRepo.listLines).mockResolvedValue([
      { id: 'mv1', po_line_id: 'pl1' },
    ] as never)
    vi.mocked(supplyRepo.poIdsByLineIds).mockResolvedValue(['po-86'])
  })

  it('chỉ ghi trường đổi, phát vết trước → sau + lý do', async () => {
    const r = await stockService.suaThongTinPhieu(admin, 'doc-60', {
      supplier_doc_no: 'PG-21',
      counterparty: 'Anh Tài',
      reason: 'Gõ nhầm số phiếu giao',
    })
    expect(r.changed).toBe(1)
    expect(docsRepo.patchInfo).toHaveBeenCalledWith('doc-60', {
      supplier_doc_no: 'PG-21',
    })
    expect(emit).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'warehouse.doc.info_edited',
        po_id: 'po-86',
        reason: 'Gõ nhầm số phiếu giao',
        changes: [{ label: 'Số phiếu giao NCC', before: 'PG-12', after: 'PG-21' }],
      }),
    )
  })

  it('giữ dấu "Sửa lại PNK-…" khi người dùng xoá khỏi ghi chú', async () => {
    await stockService.suaThongTinPhieu(admin, 'doc-60', {
      note: 'giao trễ 2 ngày',
      reason: 'Bổ sung ghi chú',
    })
    expect(docsRepo.patchInfo).toHaveBeenCalledWith('doc-60', {
      note: 'Sửa lại PNK-2026-0055 (đã đảo bởi PXK-2026-0013) · giao trễ 2 ngày',
    })
  })

  it('không đổi gì → báo, không ghi', async () => {
    await expect(
      stockService.suaThongTinPhieu(admin, 'doc-60', {
        supplier_doc_no: 'PG-12',
        reason: 'thử lại',
      }),
    ).rejects.toThrow(/Không có thông tin nào thay đổi/)
    expect(docsRepo.patchInfo).not.toHaveBeenCalled()
  })

  it('phiếu đã bị đảo hoặc là phiếu xuất → chặn', async () => {
    vi.mocked(docsRepo.findReversalOf).mockResolvedValue({
      id: 'r',
      code: 'PXK-2026-0020',
    })
    await expect(
      stockService.suaThongTinPhieu(admin, 'doc-60', {
        counterparty: 'X',
        reason: 'abc',
      }),
    ).rejects.toThrow(/đã bị đảo/)
    vi.mocked(docsRepo.findReversalOf).mockResolvedValue(null)
    vi.mocked(docsRepo.findById).mockResolvedValue({ ...DOC, kind: 'issue' } as never)
    await expect(
      stockService.suaThongTinPhieu(admin, 'doc-60', {
        counterparty: 'X',
        reason: 'abc',
      }),
    ).rejects.toThrow(/phiếu NHẬP/)
    expect(docsRepo.patchInfo).not.toHaveBeenCalled()
  })
})

describe('dieuChinhPhieuNhap — điều chỉnh chênh lệch khi hàng đã dùng (C, 02/10/2026)', () => {
  const DOC = {
    id: 'doc-53',
    code: 'PNK-2026-0053',
    kind: 'receipt',
    status: 'posted',
    reversal_of_doc_id: null,
    note: null,
  }
  // Ghi 1.300 cây, thật ra về 1.030; đã xuất 1.000 cho xưởng → tồn còn 300.
  const LINES = [
    { id: 'mv1', material_id: 'm1', material_code: 'ST-0070', material_name: 'Thép hộp', direction: 'in', qty: 1300, qty_rejected: 0, po_line_id: 'pl1', unit_cost: 25000, reason_code: 'N1' }, // prettier-ignore
    { id: 'mv2', material_id: 'm2', material_code: 'ST-0071', material_name: 'Thép V', direction: 'in', qty: 50, qty_rejected: 0, po_line_id: 'pl2', unit_cost: 9000, reason_code: 'N1' }, // prettier-ignore
  ]
  beforeEach(() => {
    vi.mocked(docsRepo.findById).mockResolvedValue(DOC as never)
    vi.mocked(docsRepo.findReversalOf).mockResolvedValue(null)
    vi.mocked(docsRepo.listLines).mockResolvedValue(LINES as never)
    vi.mocked(docsRepo.adjustmentsOf).mockResolvedValue({ docs: [], lines: [] })
    vi.mocked(docsRepo.nextCode).mockImplementation(async (k) => `${k}-2026-0099`)
    vi.mocked(docsRepo.insert).mockImplementation(async (r) => ({ id: `id-${r.code}`, code: r.code })) // prettier-ignore
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 300]]))
    vi.mocked(supplyRepo.poIdsByLineIds).mockResolvedValue(['po-38'])
    vi.mocked(supplyRepo.refreshStatusFromReceipts).mockResolvedValue('partial' as never)
  })

  it('ghi thừa: chỉ xuất ĐÚNG phần lệch (270), giữ giá vốn + mã lý do gốc, nối phiếu gốc', async () => {
    const r = await stockService.dieuChinhPhieuNhap(admin, 'doc-53', {
      lines: [{ po_line_id: 'pl1', qty: 1030 }],
      reason: 'Gõ nhầm 1.030 thành 1.300',
    })
    expect(r.docs.map((d) => d.code)).toEqual(['PXK-2026-0099'])
    const doc = vi.mocked(docsRepo.insert).mock.calls[0][0] as Record<string, unknown>
    expect(doc).toMatchObject({ kind: 'issue', note: 'Điều chỉnh phiếu PNK-2026-0053' })
    expect(doc.reversal_of_doc_id).toBeUndefined() // KHÔNG phải phiếu đảo
    expect(vi.mocked(insertMovements).mock.calls[0][0][0]).toMatchObject({
      material_id: 'm1',
      direction: 'out',
      qty: 270,
      unit_cost: 25000,
      ref_type: 'adjust',
      reason_code: 'N1',
      po_line_id: 'pl1',
    })
    expect(supplyRepo.refreshStatusFromReceipts).toHaveBeenCalledWith('po-38')
    expect(syncShipmentsFromReceipts).toHaveBeenCalledWith('po-38')
    expect(emit).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'warehouse.doc.adjusted',
        po_id: 'po-38',
        adjust_codes: ['PXK-2026-0099'],
        changes: [{ label: 'ST-0070 Thép hộp', before: 1300, after: 1030 }],
      }),
    )
  })

  it('lệch hai chiều → hai phiếu: PNK bổ sung + PXK điều chỉnh', async () => {
    const r = await stockService.dieuChinhPhieuNhap(admin, 'doc-53', {
      lines: [
        { po_line_id: 'pl1', qty: 1030 },
        { po_line_id: 'pl2', qty: 60 },
      ],
      reason: 'Đếm lại theo phiếu giao',
    })
    expect(r.docs.map((d) => d.code)).toEqual(['PNK-2026-0099', 'PXK-2026-0099'])
    expect(vi.mocked(insertMovements).mock.calls[0][0][0]).toMatchObject({ direction: 'in', qty: 10, po_line_id: 'pl2' }) // prettier-ignore
  })

  it('tính trên số ĐÃ điều chỉnh trước', async () => {
    vi.mocked(docsRepo.adjustmentsOf).mockResolvedValue({
      docs: [{ id: 'a1', code: 'PXK-2026-0050', reversed: false }],
      lines: [{ po_line_id: 'pl1', material_id: 'm1', direction: 'out', qty: 270 }],
    })
    await stockService.dieuChinhPhieuNhap(admin, 'doc-53', {
      lines: [{ po_line_id: 'pl1', qty: 1000 }],
      reason: 'Đếm lại lần nữa',
    })
    expect(vi.mocked(insertMovements).mock.calls[0][0][0]).toMatchObject({ direction: 'out', qty: 30 }) // prettier-ignore
  })

  it('tồn không đủ phần lệch → 409 ADJUST_STOCK_SHORT, không ghi gì', async () => {
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 100]]))
    await expect(
      stockService.dieuChinhPhieuNhap(admin, 'doc-53', {
        lines: [{ po_line_id: 'pl1', qty: 1030 }],
        reason: 'Gõ nhầm',
      }),
    ).rejects.toMatchObject({ code: 'ADJUST_STOCK_SHORT' })
    expect(docsRepo.insert).not.toHaveBeenCalled()
  })

  it('chặn: phiếu đã đảo, chính nó là phiếu điều chỉnh, không đổi số nào', async () => {
    vi.mocked(docsRepo.findReversalOf).mockResolvedValueOnce({
      id: 'r',
      code: 'PXK-2026-0010',
    })
    await expect(stockService.dieuChinhPhieuNhap(admin, 'doc-53', { lines: [{ po_line_id: 'pl1', qty: 1 }], reason: 'abc' })).rejects.toThrow(/đã bị đảo/) // prettier-ignore
    vi.mocked(docsRepo.findById).mockResolvedValueOnce({ ...DOC, note: 'Điều chỉnh phiếu PNK-2026-0040' } as never) // prettier-ignore
    await expect(stockService.dieuChinhPhieuNhap(admin, 'doc-53', { lines: [{ po_line_id: 'pl1', qty: 1 }], reason: 'abc' })).rejects.toThrow(/phiếu gốc PNK-2026-0040/) // prettier-ignore
    await expect(stockService.dieuChinhPhieuNhap(admin, 'doc-53', { lines: [{ po_line_id: 'pl1', qty: 1300 }], reason: 'abc' })).rejects.toThrow(/Chưa đổi/) // prettier-ignore
    expect(docsRepo.insert).not.toHaveBeenCalled()
  })

  it('dòng khoá (Sai quy cách): điều chỉnh / đảo ghi vào ĐÚNG trạng thái + kệ của lượng gốc', async () => {
    const khoa = [
      { ...LINES[0], qty: 1300, stock_status: 'ok', bin_id: 'b-tiep' },
      { ...LINES[1], stock_status: 'blocked', bin_id: 'b-khoa' },
    ]
    vi.mocked(docsRepo.listLines).mockResolvedValue(khoa as never)
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 5000], ['m2', 5000]])) // prettier-ignore
    await stockService.dieuChinhPhieuNhap(admin, 'doc-53', {
      lines: [{ po_line_id: 'pl2', qty: 40 }],
      reason: 'Đếm lại lô sai quy cách',
    })
    expect(vi.mocked(insertMovements).mock.calls[0][0][0]).toMatchObject({
      direction: 'out',
      qty: 10,
      stock_status: 'blocked',
      bin_id: 'b-khoa',
    })
    vi.mocked(insertMovements).mockClear()
    vi.mocked(stockByBin).mockResolvedValueOnce([
      { material_id: 'm2', bin_id: 'b-khoa', stock_status: 'blocked', qty: 50 },
    ] as never)
    await stockService.reverseDoc(admin, 'doc-53', 'Nhập nhầm đơn')
    const rows = vi.mocked(insertMovements).mock.calls[0][0]
    expect(rows.map((r) => [r.direction, r.stock_status, r.bin_id])).toEqual([
      ['out', 'ok', 'b-tiep'],
      ['out', 'blocked', 'b-khoa'],
    ])
  })

  it('đảo PNK có dòng khoá mà lô đã mở khoá → chặn, không để khu chờ âm', async () => {
    vi.mocked(docsRepo.listLines).mockResolvedValue([
      { ...LINES[1], qty: 5, stock_status: 'blocked', bin_id: 'b-khoa' },
    ] as never)
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m2', 5000]]))
    vi.mocked(stockByBin).mockResolvedValueOnce([
      { material_id: 'm2', bin_id: 'b-khoa', stock_status: 'ok', qty: 5 },
    ] as never)
    await expect(stockService.reverseDoc(admin, 'doc-53', 'Thử')).rejects.toMatchObject({
      code: 'REVERSAL_BLOCKED_SHORT',
    })
  })

  describe('phiếu nhập NGOÀI ĐƠN — dieuChinhPhieuNhapNgoai (04/12/2026)', () => {
    // Mua lẻ tiền mặt: không có dòng đơn mua; ghi 300 cái, thật ra mua 30.
    const NGOAI = [
      { id: 'mv9', material_id: 'm1', material_code: 'VT-1', material_name: 'Ốc vít', direction: 'in', qty: 300, qty_rejected: 0, po_line_id: null, unit_cost: 500, reason_code: 'N2' }, // prettier-ignore
    ]
    beforeEach(() => {
      vi.mocked(docsRepo.listLines).mockResolvedValue(NGOAI as never)
      vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 400]]))
    })

    it('ghi thừa: xuất điều chỉnh đúng phần lệch, không gắn đơn, giữ giá + mã lý do gốc', async () => {
      const r = await stockService.dieuChinhPhieuNhapNgoai(admin, 'doc-53', {
        lines: [{ material_id: 'm1', qty: 30 }],
        reason: 'Gõ nhầm 300 thành 30',
      })
      expect(r.docs.map((d) => d.code)).toEqual(['PXK-2026-0099'])
      const row = vi.mocked(insertMovements).mock.calls[0][0][0]
      expect(row).toMatchObject({
        material_id: 'm1',
        direction: 'out',
        qty: 270,
        unit_cost: 500,
        ref_type: 'adjust',
        reason_code: 'N2',
      })
      expect(row.po_line_id).toBeUndefined()
      expect(supplyRepo.refreshStatusFromReceipts).not.toHaveBeenCalled()
    })

    it('ghi thiếu: nhập bổ sung đúng phần lệch', async () => {
      const r = await stockService.dieuChinhPhieuNhapNgoai(admin, 'doc-53', {
        lines: [{ material_id: 'm1', qty: 350 }],
        reason: 'Thực nhận 350',
      })
      expect(r.docs.map((d) => d.code)).toEqual(['PNK-2026-0099'])
      expect(vi.mocked(insertMovements).mock.calls[0][0][0]).toMatchObject({ direction: 'in', qty: 50 }) // prettier-ignore
    })

    it('tính trên số ĐÃ điều chỉnh trước; hàng đã xuất vẫn sửa được phần lệch nhỏ', async () => {
      vi.mocked(docsRepo.adjustmentsOf).mockResolvedValue({
        docs: [{ id: 'a1', code: 'PXK-2026-0050', reversed: false }],
        lines: [{ po_line_id: null, material_id: 'm1', direction: 'out', qty: 100 }],
      })
      vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 10]])) // phần còn lại đã xuất gần hết
      await stockService.dieuChinhPhieuNhapNgoai(admin, 'doc-53', {
        lines: [{ material_id: 'm1', qty: 190 }],
        reason: 'Đếm lại',
      })
      // đang ghi 300 − 100 = 200 → đúng 190: chỉ trừ 10 (tồn còn 10, đủ)
      expect(vi.mocked(insertMovements).mock.calls[0][0][0]).toMatchObject({ direction: 'out', qty: 10 }) // prettier-ignore
    })

    it('tồn không đủ phần lệch → 409; phiếu theo đơn → từ chối; không đổi số → từ chối', async () => {
      vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 5]]))
      await expect(
        stockService.dieuChinhPhieuNhapNgoai(admin, 'doc-53', { lines: [{ material_id: 'm1', qty: 30 }], reason: 'abc' }), // prettier-ignore
      ).rejects.toMatchObject({ code: 'ADJUST_STOCK_SHORT' })
      await expect(
        stockService.dieuChinhPhieuNhapNgoai(admin, 'doc-53', { lines: [{ material_id: 'm1', qty: 300 }], reason: 'abc' }), // prettier-ignore
      ).rejects.toThrow(/Chưa đổi/)
      vi.mocked(docsRepo.listLines).mockResolvedValue(LINES as never)
      await expect(
        stockService.dieuChinhPhieuNhapNgoai(admin, 'doc-53', { lines: [{ material_id: 'm1', qty: 1 }], reason: 'abc' }), // prettier-ignore
      ).rejects.toThrow(/theo đơn mua/)
      expect(docsRepo.insert).not.toHaveBeenCalled()
    })
  })

  it('reverseDoc: phiếu gốc còn phiếu điều chỉnh sống thì không đảo; dòng đảo chép giá vốn', async () => {
    vi.mocked(docsRepo.adjustmentsOf).mockResolvedValueOnce({
      docs: [{ id: 'a1', code: 'PXK-2026-0050', reversed: false }],
      lines: [],
    })
    await expect(stockService.reverseDoc(admin, 'doc-53', 'Sai')).rejects.toThrow(
      /PXK-2026-0050/,
    )
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 5000], ['m2', 5000]])) // prettier-ignore
    await stockService.reverseDoc(admin, 'doc-53', 'Sai đơn')
    expect(vi.mocked(insertMovements).mock.calls[0][0][0]).toMatchObject({
      unit_cost: 25000,
    })
  })
})

/**
 * GIÁ PHIẾU NHẬP NGOÀI ĐƠN (30/11/2026, việc 1 — Q1). Lý do "mua lẻ" / "khác"
 * bắt đơn giá ở MÁY CHỦ, không chỉ ở màn: gọi API thẳng mà thiếu giá thì tồn
 * vào kho không có giá trị, Báo cáo tháng hụt im lặng. Giao kèm / mượn thì
 * không bắt — trống là theo bình quân, KHÔNG ghi 0.
 */
describe('giá phiếu nhập ngoài đơn (Q1 30/11)', () => {
  const costs = (call = 0) =>
    vi.mocked(insertMovements).mock.calls[call][0].map((r) => r.unit_cost)

  it('mua lẻ thiếu đơn giá → 400, không ghi dòng nào', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0200')
    await expect(
      stockService.createReceiptDoc(admin, {
        reason: 'Mua lẻ tiền mặt',
        lines: [
          { material_id: 'm1', qty: 10, unit_cost: 5000 },
          { material_id: 'm2', qty: 3 },
        ],
      }),
    ).rejects.toMatchObject({ status: 400, message: expect.stringContaining('Dòng 2') })
    expect(insertMovements).not.toHaveBeenCalled()
  })

  it('mua lẻ đủ giá → đơn giá lên dòng sổ', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0201')
    await stockService.createReceiptDoc(admin, {
      reason: 'Mua lẻ tiền mặt',
      lines: [{ material_id: 'm1', qty: 10, unit_cost: 5000 }],
    })
    expect(costs()).toEqual([5000])
  })

  it('giao kèm không giá → ghi được, unit_cost null (không phải 0)', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0202')
    await stockService.createReceiptDoc(admin, {
      reason: 'NCC giao kèm, không tính tiền',
      lines: [{ material_id: 'm1', qty: 10, unit_cost: 0 }],
    })
    expect(costs()).toEqual([null])
  })
})

describe('lý do tự gõ trên phiếu ngoài đơn (30/11)', () => {
  it('câu tự gõ (vd. đặt sàn) thiếu giá → 400', async () => {
    vi.mocked(docsRepo.nextCode).mockResolvedValue('PNK-2026-0210')
    await expect(
      stockService.createReceiptDoc(admin, {
        reason: 'Đặt Shopee giao tận xưởng',
        lines: [{ material_id: 'm1', qty: 2 }],
      }),
    ).rejects.toMatchObject({ status: 400 })
  })
})
