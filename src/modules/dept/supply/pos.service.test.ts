import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('./pos.repo', () => ({
  // Điều chỉnh (0210) chép ô mẫu đơn theo danh sách này — bản rút gọn là đủ.
  TEMPLATE_LINE_COLS: ['material_grade', 'dm_per_sp', 'qty_demand'],
  posRepo: {
    nextCode: vi.fn(),
    list: vi.fn(),
    findById: vi.fn(),
    listLines: vi.fn(),
    insert: vi.fn(),
    replaceLines: vi.fn(),
    // LSX phụ (0125): update luôn gọi replaceExtraLsx, detail gọi listExtraLsx.
    listExtraLsx: vi.fn(async () => []),
    replaceExtraLsx: vi.fn(),
    patch: vi.fn(),
    patchLineClosedShort: vi.fn(),
    delete: vi.fn(),
  },
}))
vi.mock('./supply.repo', () => ({
  suppliersRepo: { findById: vi.fn() },
  // advance('received') nay đọc sổ đối chiếu (lineStatus) thay vì listLines.
  supplyRepo: {
    lineStatus: vi.fn(async () => []),
    refreshStatusFromReceipts: vi.fn(),
    // reopenForEdit chặn cứng khi đơn đã có phiếu kho — kể cả phiếu ghi 0.
    docsByPo: vi.fn(async () => []),
  },
}))
// Chốt thiếu (0154) đụng đợt giao + danh bạ phòng (notify Kho).
vi.mock('./po-forms.repo', () => ({
  poFormsRepo: { list: vi.fn(async () => []), snapshot: vi.fn(async () => null), saveSnapshot: vi.fn() }, // prettier-ignore
}))
vi.mock('./po-tracking.repo', () => ({
  poTrackingRepo: { logCommits: vi.fn(async () => undefined) },
}))
vi.mock('./po-shipments.repo', () => ({
  poShipmentsRepo: { listByPo: vi.fn(async () => []), patch: vi.fn() },
}))
// Điều chỉnh đơn đã gửi (0210): ghi qua hàm DB — mock cả repo sổ điều chỉnh.
vi.mock('./po-adjustments.repo', () => ({
  poAdjustmentsRepo: {
    lastSeq: vi.fn(async () => 0),
    rangBuoc: vi.fn(async () => ({
      coHoaDon: false,
      coThanhToan: false,
      dongCoHang: [],
    })),
    invoicedLineIds: vi.fn(async () => new Set()),
    materialLabels: vi.fn(async () => new Map()),
    apply: vi.fn(async () => 1),
    reprice: vi.fn(async () => ({ seq: 2, revalued: 1 })),
    receiptsOfLines: vi.fn(async () => [
      {
        po_line_id: 'l1',
        doc_code: 'PNK-2026-0117',
        direction: 'in',
        qty: 100,
        unit_cost: 110,
      },
    ]),
    listByPo: vi.fn(async () => []),
    markSent: vi.fn(async () => true),
  },
  PoAdjustDbError: class extends Error {
    constructor(
      m: string,
      readonly stale: boolean,
    ) {
      super(m)
    }
  },
}))
vi.mock('@/modules/core/departments/departments.repo', () => ({
  departmentsRepo: { list: vi.fn(async () => []) },
}))
vi.mock('@/modules/dept/production/production.repo', () => ({
  productionRepo: { findById: vi.fn() },
}))
vi.mock('@/modules/core/users/users.repo', () => ({
  usersRepo: {
    list: vi.fn(),
    findById: vi.fn(),
    displayNamesByIds: vi.fn(async () => new Map([['u-sup', 'NV Cung Ứng']])),
  },
}))
// on: pos.service nay import '@/events/register' → registerEventHandlers gọi on().
vi.mock('@/events/bus', () => ({ emit: vi.fn(), on: vi.fn() }))
// Cấp mã cho dòng tự gõ (19/10/2026) — không chạm DB trong test.
vi.mock('@/modules/dept/warehouse/warehouse.service', () => ({
  materialsService: { ensureForFreeLine: vi.fn(async () => 'mat-go-1') },
}))
// Tỷ giá chốt lúc duyệt (0219): mặc định bảng CHƯA có dòng → null, duyệt vẫn đi.
vi.mock('@/modules/dept/accounting/fx-rates.repo', () => ({
  fxRatesRepo: { rateAt: vi.fn(async () => null) },
}))
// Vết lý do (trả lại / dời hẹn / mở lại / huỷ) → Trao đổi nội bộ, KHÔNG vào `note`
// — ô `note` in lên phiếu gửi NCC (27/09/2026).
vi.mock('@/modules/core/doc-notes/doc-notes.repo', () => ({
  docNotesRepo: {
    create: vi.fn().mockResolvedValue({}),
    // 0218 — duyệt / trả lại / huỷ tự đóng câu hỏi của Giám đốc.
    resolveQuestions: vi.fn().mockResolvedValue([]),
  },
}))
vi.mock('@/modules/core/rbac/rbac.service', () => ({
  assertAction: vi.fn(),
  canAction: vi.fn(),
}))
vi.mock('@/modules/core/rbac/rbac.repo', () => ({
  rbacRepo: { userIdsWithPermission: vi.fn(async () => []) },
}))
// 05/11/2026 — dấu "trưởng phòng đã xem" đọc / ghi ở sổ vết ký.
vi.mock('@/modules/core/approvals/approvals.repo', () => ({
  approvalEventsRepo: { log: vi.fn(), listByEntity: vi.fn(async () => []) },
}))

import { posService } from './pos.service'
import { posRepo } from './pos.repo'
import { poShipmentsRepo } from './po-shipments.repo'
import { poAdjustmentsRepo } from './po-adjustments.repo'
import { suppliersRepo, supplyRepo } from './supply.repo'
import { productionRepo } from '@/modules/dept/production/production.repo'
import { usersRepo } from '@/modules/core/users/users.repo'
// Đặt trên sàn (0279) ghi phiếu chi trả trước thẳng qua repo công nợ.
vi.mock('@/modules/dept/accounting/payables.repo', () => ({
  payablesRepo: { insertPayment: vi.fn(async () => undefined) },
}))
import { payablesRepo } from '@/modules/dept/accounting/payables.repo'
import { emit } from '@/events/bus'
import { fxRatesRepo } from '@/modules/dept/accounting/fx-rates.repo'
import { materialsService } from '@/modules/dept/warehouse/warehouse.service'
import { docNotesRepo } from '@/modules/core/doc-notes/doc-notes.repo'
import { assertAction, canAction } from '@/modules/core/rbac/rbac.service'
import { rbacRepo } from '@/modules/core/rbac/rbac.repo'
import { approvalEventsRepo } from '@/modules/core/approvals/approvals.repo'
import { DUYET_KHI_CHUA_XEM } from '@/lib/po-review'
import { makeFakeAssertAction, makeFakeCanAction, type DeptInfo } from '@/test-utils/rbac'
import { Forbidden } from '@/server/http'
import type { User } from '@/modules/core/users/users.repo'

/** Ghi chú Trao đổi vừa ghi (vết lý do). */
const lastTrace = () => vi.mocked(docNotesRepo.create).mock.calls.at(-1)![0]

/** Ai có permission nào — `userIdsWithPermission` trả theo đúng khoá được hỏi. */
const quyen = (m: Record<string, string[]>) =>
  vi.mocked(rbacRepo.userIdsWithPermission).mockImplementation(async (k) => m[k] ?? [])

const staff = { id: 'u-sup', role: 'employee', department_id: 'd-sup' } as unknown as User
/** NV Cung ứng KHÁC (0128) — cùng phòng nhưng không phụ trách PO fixture. */
const staff2 = {
  id: 'u-sup2',
  role: 'employee',
  department_id: 'd-sup',
} as unknown as User
/** Trưởng phòng CƯ (0128) — vai supply_lead GÁN TAY, giả lập qua canAction bên dưới. */
const lead = { id: 'u-lead', role: 'employee', department_id: 'd-sup' } as unknown as User
// 0086: director = manager THUỘC PHÒNG BGĐ (workspace exec).
const boss = { id: 'u-boss', role: 'manager', department_id: 'd-bgd' } as unknown as User

const DEPTS: Record<string, DeptInfo> = {
  'd-bgd': { name: 'Ban Giám Đốc', workspace_id: 'exec' },
  'd-sup': { name: 'Cung Ứng - Mua Hàng', workspace_id: 'planning' },
}

const PO = {
  id: 'po1',
  code: 'PO-2026-0001',
  production_order_id: 'lsx1',
  supplier_id: 's1',
  status: 'pending_approval',
  created_by: 'u-sup',
  assigned_to: 'u-sup',
  expected_at: '2026-08-20', // 0131: gửi duyệt bắt buộc có hẹn giao
  note: null,
}

beforeEach(() => {
  vi.clearAllMocks()
  // Gửi duyệt / gửi NCC nay kiểm NCC còn đặt được (P1, 27/09/2026) — mặc định NCC thường.
  vi.mocked(suppliersRepo.findById).mockReset().mockResolvedValue({ id: 's1', is_active: true, can_order: true } as never) // prettier-ignore
  vi.mocked(usersRepo.list).mockResolvedValue([])
  vi.mocked(rbacRepo.userIdsWithPermission).mockResolvedValue([])
  vi.mocked(assertAction).mockImplementation(
    makeFakeAssertAction((id) => DEPTS[id] ?? null),
  )
  // supply_lead là vai gán tay (không dẫn-xuất từ phòng) — chồng lên fake:
  // u-lead có mọi quyền của NV CƯ + supply.po.manage_any.
  const fakeCan = makeFakeCanAction((id) => DEPTS[id] ?? null)
  vi.mocked(canAction).mockImplementation(async (u, key) => {
    if (u.id === 'u-lead' && key === 'supply.po.manage_any') return true
    return fakeCan(u, key)
  })
})

describe('posService.create — BR-06: đúng 1 LSX + 1 NCC', () => {
  it('tạo PO (0116): kiểm NCC + LSX tồn tại, lưu NHÁP, CHƯA notify GĐ', async () => {
    vi.mocked(suppliersRepo.findById).mockResolvedValue({
      id: 's1',
      name: 'Nhôm Tiến Đạt',
      is_active: true,
    } as never)
    vi.mocked(productionRepo.findById).mockResolvedValue({
      id: 'lsx1',
      code: 'LSX-2026-0001',
      status: 'approved',
    } as never)
    vi.mocked(posRepo.nextCode).mockResolvedValue('PO-2026-0001')
    vi.mocked(posRepo.insert).mockResolvedValue(PO as never)

    await posService.create(staff, {
      production_order_id: 'lsx1',
      supplier_id: 's1',
      currency: 'VND',
      price_includes_vat: true,
      lines: [{ material_id: 'm1', qty_ordered: 150, unit_price: 77000, unit2: 'kg' }],
    })

    // Nháp: chưa tới bàn duyệt, KHÔNG bắn event nào lúc tạo — po.submitted
    // chuyển sang submit(); còn cập nhật danh mục đi qua HỘP XÁC NHẬN
    // (catalogSuggestions + /materials/enrich), không phải event ngầm (13/08).
    const row = vi.mocked(posRepo.insert).mock.calls[0][0] as { status: string }
    expect(row.status).toBe('draft')
    expect(emit).not.toHaveBeenCalled()
  })

  it('NCC ngừng giao dịch → chặn', async () => {
    vi.mocked(suppliersRepo.findById).mockResolvedValue({
      id: 's1',
      is_active: false,
    } as never)
    await expect(
      posService.create(staff, {
        production_order_id: 'lsx1',
        supplier_id: 's1',
        currency: 'VND',
        price_includes_vat: true,
        lines: [{ material_id: 'm1', qty_ordered: 1 }],
      }),
    ).rejects.toMatchObject({ status: 400 })
  })

  it('LSX chưa được GĐ duyệt → chặn đặt vật tư', async () => {
    vi.mocked(suppliersRepo.findById).mockResolvedValue({
      id: 's1',
      is_active: true,
    } as never)
    vi.mocked(productionRepo.findById).mockResolvedValue({
      id: 'lsx1',
      status: 'pending_approval',
    } as never)
    await expect(
      posService.create(staff, {
        production_order_id: 'lsx1',
        supplier_id: 's1',
        currency: 'VND',
        price_includes_vat: true,
        lines: [{ material_id: 'm1', qty_ordered: 1 }],
      }),
    ).rejects.toMatchObject({ status: 400 })
  })

  it('PO ngoài LSX (0076): không gắn LSX — bỏ qua tra LSX, lưu null', async () => {
    vi.mocked(suppliersRepo.findById).mockResolvedValue({
      id: 's1',
      name: 'Nhôm Tiến Đạt',
      is_active: true,
    } as never)
    vi.mocked(posRepo.nextCode).mockResolvedValue('PO-2026-0002')
    vi.mocked(posRepo.insert).mockResolvedValue({
      ...PO,
      production_order_id: null,
    } as never)

    await posService.create(staff, {
      production_order_id: null,
      supplier_id: 's1',
      currency: 'VND',
      price_includes_vat: true,
      lines: [{ material_id: 'm1', qty_ordered: 5 }],
    })

    expect(productionRepo.findById).not.toHaveBeenCalled()
    const row = vi.mocked(posRepo.insert).mock.calls[0][0] as {
      production_order_id: string | null
    }
    expect(row.production_order_id).toBeNull()
  })

  it('ngoài phòng Cung ứng không tạo được', async () => {
    vi.mocked(assertAction).mockRejectedValue(Forbidden('x'))
    await expect(
      posService.create(staff, {
        production_order_id: 'lsx1',
        supplier_id: 's1',
        currency: 'VND',
        price_includes_vat: true,
        lines: [{ material_id: 'm1', qty_ordered: 1 }],
      }),
    ).rejects.toMatchObject({ status: 403 })
  })
})

describe('posService.submit — 0116: gửi GĐ duyệt mới notify', () => {
  const DRAFT = { ...PO, status: 'draft' }

  it('draft → pending_approval + emit po.submitted cho người duyệt', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue(DRAFT as never)
    vi.mocked(posRepo.listLines).mockResolvedValue([
      { id: 'l1', unit_price: 1000 },
    ] as never)
    vi.mocked(suppliersRepo.findById).mockResolvedValue({
      id: 's1',
      name: 'Nhôm Tiến Đạt',
      is_active: true,
    } as never)
    vi.mocked(productionRepo.findById).mockResolvedValue({
      id: 'lsx1',
      code: 'LSX-2026-0001',
    } as never)
    vi.mocked(posRepo.patch).mockResolvedValue({
      ...PO,
      status: 'pending_approval',
    } as never)
    // 0128: người duyệt lấy theo QUYỀN supply.po.approve thật (∪ admin) — không
    // còn "mọi manager toàn công ty". Phòng CHƯA có trưởng phòng → báo thẳng GĐ.
    quyen({ 'supply.po.approve': ['u-boss'] })
    vi.mocked(usersRepo.list).mockResolvedValue([
      { id: 'u-boss', role: 'manager' },
      { id: 'u-sup', role: 'employee' },
    ] as never)

    await posService.submit(staff, 'po1')

    const patch = vi.mocked(posRepo.patch).mock.calls[0][1] as Record<string, unknown>
    expect(patch.status).toBe('pending_approval')
    const evt = vi.mocked(emit).mock.calls[0][0] as {
      name: string
      approver_ids: string[]
      lead_ids: string[]
      lsx_code: string | null
    }
    expect(evt.name).toBe('po.submitted')
    expect(evt.approver_ids).toEqual(['u-boss'])
    expect(evt.lead_ids).toEqual([])
    expect(evt.lsx_code).toBe('LSX-2026-0001')
    expect(approvalEventsRepo.log).not.toHaveBeenCalled()
  })

  describe('05/11/2026 — trưởng phòng Cung ứng xem trước Giám đốc', () => {
    const setup = () => {
      vi.mocked(posRepo.findById).mockResolvedValue(DRAFT as never)
      vi.mocked(posRepo.listLines).mockResolvedValue([
        { id: 'l1', unit_price: 1000 },
      ] as never)
      vi.mocked(posRepo.patch).mockResolvedValue({ ...PO, status: 'pending_approval' } as never) // prettier-ignore
      quyen({ 'supply.po.approve': ['u-boss'], 'supply.lead': ['u-lead', 'u-it'] })
      vi.mocked(usersRepo.list).mockResolvedValue([
        { id: 'u-boss', role: 'manager' },
        { id: 'u-lead', role: 'employee' },
        // Vai admin được seed ĐỦ mọi quyền — không phải trưởng phòng thật.
        { id: 'u-it', role: 'admin' },
        { id: 'u-sup', role: 'employee' },
      ] as never)
    }
    const evt = () =>
      vi.mocked(emit).mock.calls[0][0] as { approver_ids: string[]; lead_ids: string[] }

    it('NV gửi thẳng GĐ (0294): báo GĐ ngay + báo trưởng phòng biết (không gồm admin), chưa có dấu xem', async () => {
      setup()
      await posService.submit(staff, 'po1')
      expect(evt().lead_ids).toEqual(['u-lead'])
      expect(evt().approver_ids).toContain('u-boss')
      expect(approvalEventsRepo.log).not.toHaveBeenCalled()
    })

    it('trưởng phòng tự gửi → tính luôn đã xem: báo GĐ + ghi vết reviewed SAU emit', async () => {
      setup()
      await posService.submit(lead, 'po1')
      expect(evt().lead_ids).toEqual([])
      expect(evt().approver_ids).toContain('u-boss')
      expect(approvalEventsRepo.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'reviewed',
          actor_id: 'u-lead',
          entity_id: 'po1',
        }),
      )
      const emitAt = vi.mocked(emit).mock.invocationCallOrder[0]
      const logAt = vi.mocked(approvalEventsRepo.log).mock.invocationCallOrder[0]
      expect(logAt).toBeGreaterThan(emitAt)
    })
  })

  it('đơn không còn là nháp → chặn', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue(PO as never)
    await expect(posService.submit(staff, 'po1')).rejects.toMatchObject({ status: 400 })
  })

  it('nháp còn dòng chưa có giá → chặn gửi duyệt (lưu nháp thì được, 27/12/2026)', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue(DRAFT as never)
    vi.mocked(posRepo.listLines).mockResolvedValue([{ id: 'l1', unit_price: null }] as never) // prettier-ignore
    await expect(posService.submit(staff, 'po1')).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining('chưa có đơn giá'),
    })
  })

  it('nháp rỗng (0 dòng) → chặn gửi duyệt', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue(DRAFT as never)
    vi.mocked(posRepo.listLines).mockResolvedValue([] as never)
    await expect(posService.submit(staff, 'po1')).rejects.toMatchObject({ status: 400 })
    expect(posRepo.patch).not.toHaveBeenCalled()
  })

  // 0131: không có hẹn giao thì assessPoLate/assessPoFit đều im — đơn lọt khỏi
  // mọi cảnh báo trễ. Chặn ngay ở cửa gửi duyệt.
  it('nháp chưa có hẹn giao → chặn gửi duyệt', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({
      ...DRAFT,
      expected_at: null,
    } as never)
    vi.mocked(posRepo.listLines).mockResolvedValue([
      { id: 'l1', unit_price: 1000 },
    ] as never)
    await expect(posService.submit(staff, 'po1')).rejects.toMatchObject({ status: 400 })
    expect(posRepo.patch).not.toHaveBeenCalled()
  })
})

describe('posService.remove — chỉ xoá hẳn được NHÁP', () => {
  it('draft → xoá hẳn (dòng cascade theo)', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: 'draft' } as never)
    await posService.remove(staff, 'po1')
    expect(posRepo.delete).toHaveBeenCalledWith('po1')
  })

  it.each(['pending_approval', 'approved', 'received'] as const)(
    'đơn "%s" không xoá được — phải dùng huỷ',
    async (st) => {
      vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: st } as never)
      await expect(posService.remove(staff, 'po1')).rejects.toMatchObject({
        status: 400,
      })
      expect(posRepo.delete).not.toHaveBeenCalled()
    },
  )
})

describe('posService.decide — GĐ duyệt (BR-05 nửa đầu)', () => {
  it('nhân viên thường không duyệt được', async () => {
    await expect(posService.decide(staff, 'po1', 'approve')).rejects.toMatchObject({
      status: 403,
    })
  })

  it('approve: set approved_by/at + emit po.decided', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue(PO as never)
    vi.mocked(posRepo.patch).mockResolvedValue({ ...PO, status: 'approved' } as never)

    await posService.decide(boss, 'po1', 'approve')

    const patch = vi.mocked(posRepo.patch).mock.calls[0][1] as Record<string, unknown>
    expect(patch.status).toBe('approved')
    expect(patch.approved_by).toBe('u-boss')
    // Bảng tỷ giá chưa có dòng → KHÔNG chặn duyệt, cột để null (0219).
    expect(patch.fx_rate).toBeNull()
    expect(patch.fx_date).toBeNull()
    const evt = vi.mocked(emit).mock.calls[0][0] as { name: string }
    expect(evt.name).toBe('po.decided')
  })

  it('approve: có hẹn giao + NCC đặt được → tự sang "Chờ giao" (04/12/2026)', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue(PO as never)
    vi.mocked(posRepo.patch).mockResolvedValue({ ...PO, status: 'approved' } as never)

    await posService.decide(boss, 'po1', 'approve')

    const patch2 = vi.mocked(posRepo.patch).mock.calls[1][1] as Record<string, unknown>
    expect(patch2.status).toBe('confirmed')
    expect(patch2.confirmed_at).toBe(patch2.ordered_at) // hadSendStep() nhận ra dấu này
    const names = vi.mocked(emit).mock.calls.map((c) => (c[0] as { name: string }).name)
    expect(names).toEqual(['po.decided', 'po.ordered', 'po.confirmed'])
  })

  it('approve: chưa có hẹn giao → ở lại "Đã duyệt", không tự sang Chờ giao', async () => {
    const noEta = { ...PO, expected_at: null }
    vi.mocked(posRepo.findById).mockResolvedValue(noEta as never)
    vi.mocked(posRepo.patch).mockResolvedValue({ ...noEta, status: 'approved' } as never)

    await posService.decide(boss, 'po1', 'approve')

    expect(vi.mocked(posRepo.patch)).toHaveBeenCalledTimes(1)
    expect(vi.mocked(emit).mock.calls.map((c) => (c[0] as { name: string }).name)).toEqual(['po.decided']) // prettier-ignore
  })

  it('approve: có tỷ giá ≤ hôm nay → ghi cứng fx_rate + fx_date lên đơn (0219)', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, currency: 'USD' } as never)
    vi.mocked(posRepo.patch).mockResolvedValue({ ...PO, status: 'approved' } as never)
    vi.mocked(fxRatesRepo.rateAt).mockResolvedValueOnce(25_600)

    await posService.decide(boss, 'po1', 'approve')

    const patch = vi.mocked(posRepo.patch).mock.calls[0][1] as Record<string, unknown>
    expect(patch.fx_rate).toBe(25_600)
    expect(patch.fx_date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(vi.mocked(fxRatesRepo.rateAt).mock.calls[0][0]).toBe('USD')
  })

  it('approve: người soạn đã nhập tỷ giá cho đơn → giữ số đó, không lấy bảng Kế toán', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, currency: 'USD', fx_rate: 25_950 } as never) // prettier-ignore
    vi.mocked(posRepo.patch).mockResolvedValue({ ...PO, status: 'approved' } as never)

    await posService.decide(boss, 'po1', 'approve')

    const patch = vi.mocked(posRepo.patch).mock.calls[0][1] as Record<string, unknown>
    expect(patch.fx_rate).toBe(25_950)
    expect(patch.fx_date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(fxRatesRepo.rateAt).not.toHaveBeenCalled()
  })

  it('reject → VỀ NHÁP, lý do vào Trao đổi nội bộ — KHÔNG vào note in phiếu', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue(PO as never)
    vi.mocked(posRepo.patch).mockResolvedValue({ ...PO, status: 'draft' } as never)

    await posService.decide(boss, 'po1', 'reject', 'Giá cao hơn NCC khác')

    const patch = vi.mocked(posRepo.patch).mock.calls[0][1] as Record<string, unknown>
    expect(patch.status).toBe('draft')
    expect('note' in patch).toBe(false)
    expect(lastTrace()).toMatchObject({ doc_type: 'po', doc_id: 'po1', audience: 'internal', body: '[Trả lại để sửa] Giá cao hơn NCC khác' }) // prettier-ignore
  })

  it('chỉ duyệt được đơn pending_approval', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: 'approved' } as never)
    await expect(posService.decide(boss, 'po1', 'approve')).rejects.toMatchObject({
      status: 400,
    })
  })

  describe('05/11/2026 — duyệt khi trưởng phòng chưa xem', () => {
    const decided = () =>
      vi
        .mocked(emit)
        .mock.calls.find((c) => (c[0] as { name: string }).name === 'po.decided')![0] as {
        reason?: string
        unreviewed_lead_ids?: string[]
      }
    const coTruongPhong = () => {
      vi.mocked(posRepo.findById).mockResolvedValue(PO as never)
      vi.mocked(posRepo.patch).mockResolvedValue({ ...PO, status: 'approved' } as never)
      quyen({ 'supply.lead': ['u-lead'] })
      vi.mocked(usersRepo.list).mockResolvedValue([{ id: 'u-lead', role: 'employee' }] as never) // prettier-ignore
    }

    it('chưa xem → VẪN duyệt được; vết ký mang dấu + báo trưởng phòng', async () => {
      coTruongPhong()
      vi.mocked(approvalEventsRepo.listByEntity).mockResolvedValue([
        {
          action: 'submitted',
          actor_id: 'u-sup',
          reason: null,
          created_at: '2026-11-05T08:00:00Z',
        },
      ] as never)
      await posService.decide(boss, 'po1', 'approve')
      const patch = vi.mocked(posRepo.patch).mock.calls[0][1] as Record<string, unknown>
      expect(patch.status).toBe('approved')
      expect(decided().reason).toBe(DUYET_KHI_CHUA_XEM)
      expect(decided().unreviewed_lead_ids).toEqual(['u-lead'])
    })

    it('trưởng phòng đã xem → duyệt bình thường, không dấu, không báo thêm', async () => {
      coTruongPhong()
      vi.mocked(approvalEventsRepo.listByEntity).mockResolvedValue([
        {
          action: 'submitted',
          actor_id: 'u-sup',
          reason: null,
          created_at: '2026-11-05T08:00:00Z',
        },
        {
          action: 'reviewed',
          actor_id: 'u-lead',
          reason: null,
          created_at: '2026-11-05T09:00:00Z',
        },
      ] as never)
      await posService.decide(boss, 'po1', 'approve')
      expect(decided().reason).toBeUndefined()
      expect(decided().unreviewed_lead_ids).toEqual([])
    })

    it('phòng không có trưởng phòng nào → không có bước xem, không đánh dấu', async () => {
      vi.mocked(posRepo.findById).mockResolvedValue(PO as never)
      vi.mocked(posRepo.patch).mockResolvedValue({ ...PO, status: 'approved' } as never)
      await posService.decide(boss, 'po1', 'approve')
      expect(decided().reason).toBeUndefined()
      expect(approvalEventsRepo.listByEntity).not.toHaveBeenCalled()
    })
  })
})

describe('posService.reopenForEdit — hạ đơn đã duyệt về nháp để sửa', () => {
  it.each([
    ['tỷ giá của Kế toán thì xoá để chốt lại', 25_400, null],
    ['tỷ giá người soạn tự nhập cho đơn thì giữ', 25_950, 25_950],
  ])('%s', async (_ten, fx_rate, con) => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: 'approved', currency: 'USD', fx_rate, fx_date: '2026-12-20' } as never) // prettier-ignore
    vi.mocked(posRepo.patch).mockResolvedValue({ ...PO, status: 'draft' } as never)
    vi.mocked(fxRatesRepo.rateAt).mockResolvedValueOnce(25_400)

    await posService.reopenForEdit(lead, 'po1', 'Sai đơn giá')

    const patch = vi.mocked(posRepo.patch).mock.calls[0][1] as Record<string, unknown>
    expect([patch.fx_rate, patch.fx_date]).toEqual([con, null])
  })

  const approved = { ...PO, status: 'approved', approved_by: 'u-boss', approved_at: '2026-08-10T02:00:00Z' } // prettier-ignore

  it('approved → draft: GỠ dấu duyệt + dấu gửi/xác nhận NCC, ghi vết lý do', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue(approved as never)
    vi.mocked(supplyRepo.lineStatus).mockResolvedValue([] as never)
    vi.mocked(posRepo.patch).mockResolvedValue({ ...approved, status: 'draft' } as never)

    await posService.reopenForEdit(lead, 'po1', 'Sai đơn giá dòng thép hộp')

    const patch = vi.mocked(posRepo.patch).mock.calls[0][1] as Record<string, unknown>
    expect(patch.status).toBe('draft')
    /*
      Bất biến "số Giám đốc gật = số trên phiếu": bản vừa mở ra để sửa KHÔNG
      được mang theo chữ ký nào. Sót một trong bốn cột này là đơn nháp vẫn hiện
      "đã duyệt lúc …" và stepper nhảy lung tung.
    */
    expect(patch.approved_by).toBeNull()
    expect(patch.approved_at).toBeNull()
    expect(patch.ordered_at).toBeNull()
    expect(patch.confirmed_at).toBeNull()
    expect('note' in patch).toBe(false)
    expect(lastTrace().body).toBe('[Hạ về nháp từ "approved"] Sai đơn giá dòng thép hộp')

    const evt = vi.mocked(emit).mock.calls[0][0] as { name: string; from_status: string }
    expect(evt.name).toBe('po.reopened')
    expect(evt.from_status).toBe('approved')
  })

  it('đơn đã gửi NCC / NCC xác nhận / đang giao đều mở lại được', async () => {
    for (const st of ['ordered', 'confirmed', 'in_transit']) {
      vi.clearAllMocks()
      vi.mocked(assertAction).mockImplementation(
        makeFakeAssertAction((id) => DEPTS[id] ?? null),
      )
      /* clearAllMocks xoá luôn quyền supply_lead dựng ở beforeEach — dựng lại,
         không thì vòng lặp này chỉ đo được câu "thiếu quyền". */
      const fake = makeFakeCanAction((id) => DEPTS[id] ?? null)
      vi.mocked(canAction).mockImplementation(async (u, key) =>
        u.id === 'u-lead' && key === 'supply.po.manage_any' ? true : fake(u, key),
      )
      vi.mocked(supplyRepo.docsByPo).mockResolvedValue([] as never)
      vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: st } as never)
      vi.mocked(supplyRepo.lineStatus).mockResolvedValue([] as never)
      vi.mocked(posRepo.patch).mockResolvedValue({ ...PO, status: 'draft' } as never)

      await posService.reopenForEdit(lead, 'po1', 'NCC đổi quy cách')
      expect(vi.mocked(posRepo.patch).mock.calls[0][1]).toMatchObject({ status: 'draft' })
    }
  })

  /*
    ĐƠN NHÁP thì vô nghĩa — sửa thẳng được rồi. Còn CHỜ DUYỆT thì mở ĐƯỢC:
    người soạn tự rút bằng "Rút về nháp", nhưng trưởng phòng / Giám đốc vẫn
    cần đường này cho đơn của người khác.
  */
  it('đơn nháp thì chặn — sửa thẳng được rồi', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: 'draft' } as never)
    await expect(
      posService.reopenForEdit(lead, 'po1', 'gõ nhầm giá'),
    ).rejects.toMatchObject({
      status: 400,
    })
    expect(posRepo.patch).not.toHaveBeenCalled()
  })

  /*
    TẦNG CHẶN THEO SỔ KHO — không theo trạng thái đơn. Đơn hỗn hợp (có dòng tự
    do) nhận hàng một phần vẫn có thể đứng ở 'in_transit', vì
    syncReceivedStatus chỉ xét dòng vật tư kho. Chỉ hỏi thẳng sổ mới chắc.
  */
  it('đã có phiếu nhập dù chỉ MỘT dòng → chặn, dù trạng thái vẫn "đang giao"', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({
      ...PO,
      status: 'in_transit',
    } as never)
    vi.mocked(supplyRepo.lineStatus).mockResolvedValue([
      { id: 'l1', material_id: 'm1', qty_ordered: 10, qty_received: 4, qty_open: 6 },
      { id: 'l2', material_id: 'm2', qty_ordered: 5, qty_received: 0, qty_open: 5 },
    ] as never)

    await expect(
      posService.reopenForEdit(lead, 'po1', 'sai quy cách'),
    ).rejects.toMatchObject({
      status: 400,
    })
    expect(posRepo.patch).not.toHaveBeenCalled()
  })

  /*
    QUYỀN, không phải quyền-sở-hữu: hạ về nháp là gỡ chữ ký duyệt, nên nhân
    viên phụ trách đơn KHÔNG tự làm được — phải trưởng phòng CƯ / người duyệt /
    admin. Service trả 400 kèm câu chỉ đường (hàng rào nằm ở canReopenForEdit),
    không phải 403.
  */
  it('nhân viên thường không hạ được, dù đang phụ trách chính đơn đó', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue(approved as never)
    vi.mocked(supplyRepo.lineStatus).mockResolvedValue([] as never)
    await expect(posService.reopenForEdit(staff, 'po1', 'sai giá')).rejects.toMatchObject(
      {
        status: 400,
      },
    )
    expect(posRepo.patch).not.toHaveBeenCalled()
  })
})

describe('posService.advance — ⭐ BR-05: chưa duyệt không gửi NCC được', () => {
  it.each(['pending_approval', 'cancelled', 'received'] as const)(
    'từ "%s" KHÔNG chuyển sang ordered được',
    async (st) => {
      vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: st } as never)
      await expect(posService.advance(staff, 'po1', 'ordered')).rejects.toMatchObject({
        status: 400,
      })
      expect(posRepo.patch).not.toHaveBeenCalled()
    },
  )

  it('approved → ordered: đóng dấu ordered_at (gửi NCC)', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: 'approved' } as never)
    vi.mocked(posRepo.patch).mockResolvedValue({ ...PO, status: 'ordered' } as never)

    await posService.advance(staff, 'po1', 'ordered')

    const patch = vi.mocked(posRepo.patch).mock.calls[0][1] as Record<string, unknown>
    expect(patch.status).toBe('ordered')
    expect(patch.ordered_at).toBeTruthy()
  })

  it('ordered → confirmed → không đi ngược', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: 'ordered' } as never)
    vi.mocked(posRepo.patch).mockResolvedValue({ ...PO, status: 'confirmed' } as never)
    await posService.advance(staff, 'po1', 'confirmed')
    expect(posRepo.patch).toHaveBeenCalled()

    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: 'confirmed' } as never)
    await expect(posService.advance(staff, 'po1', 'ordered')).rejects.toMatchObject({
      status: 400,
    })
  })

  /*
   * BỎ BƯỚC GỬI (06/10/2026): Giám đốc duyệt xong là bấm "NCC xác nhận", đơn đi
   * thẳng approved → confirmed. Bỏ bước nhưng giữ đủ hàng rào + dấu vết của nó.
   */
  it('approved → confirmed: một lần ghi, ordered_at = confirmed_at, vẫn bắn po.ordered', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: 'approved' } as never)
    vi.mocked(posRepo.listLines).mockResolvedValue([{ material_id: 'm1', unit_price: 1000 }] as never) // prettier-ignore
    vi.mocked(posRepo.patch).mockResolvedValue({ ...PO, status: 'confirmed' } as never)

    await posService.confirm(staff, 'po1', { shipments: [] })

    expect(posRepo.patch).toHaveBeenCalledTimes(1)
    const patch = vi.mocked(posRepo.patch).mock.calls[0][1] as Record<string, unknown>
    expect(patch.status).toBe('confirmed')
    expect(patch.confirmed_at).toBeTruthy()
    expect(patch.ordered_at).toBe(patch.confirmed_at)
    const evt = vi.mocked(emit).mock.calls[0][0] as { name: string }
    expect(evt.name).toBe('po.ordered')
  })

  it('advance(confirmed) từ approved đi cùng cửa confirm — có mốc confirmed_at', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: 'approved' } as never)
    vi.mocked(posRepo.listLines).mockResolvedValue([] as never)
    vi.mocked(posRepo.patch).mockResolvedValue({ ...PO, status: 'confirmed' } as never)
    await posService.advance(staff, 'po1', 'confirmed')
    const patch = vi.mocked(posRepo.patch).mock.calls[0][1] as Record<string, unknown>
    expect(patch).toMatchObject({ status: 'confirmed' })
    expect(patch.confirmed_at).toBeTruthy()
  })

  it('approved chưa có hẹn giao, không khai đợt → chặn xác nhận', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: 'approved', expected_at: null } as never) // prettier-ignore
    await expect(posService.confirm(staff, 'po1', { shipments: [] })).rejects.toThrow(/hẹn giao/) // prettier-ignore
    expect(posRepo.patch).not.toHaveBeenCalled()
  })

  it('approved mà NCC đang khoá đặt hàng → chặn xác nhận', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: 'approved' } as never)
    vi.mocked(suppliersRepo.findById).mockResolvedValue({ id: 's1', is_active: true, can_order: false } as never) // prettier-ignore
    await expect(posService.confirm(staff, 'po1', { shipments: [] })).rejects.toThrow(/khoá đặt hàng/) // prettier-ignore
    expect(posRepo.patch).not.toHaveBeenCalled()
  })

  it('ordered → confirm: KHÔNG đè ordered_at, KHÔNG bắn lại po.ordered', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: 'ordered' } as never)
    vi.mocked(posRepo.patch).mockResolvedValue({ ...PO, status: 'confirmed' } as never)
    await posService.confirm(staff, 'po1', { shipments: [] })
    const patch = vi.mocked(posRepo.patch).mock.calls[0][1] as Record<string, unknown>
    expect('ordered_at' in patch).toBe(false)
    // Không bắn lại po.ordered; po.confirmed (B8b, báo Kho hàng sắp về) thì có.
    const ten = vi.mocked(emit).mock.calls.map((c) => (c[0] as { name: string }).name)
    expect(ten).not.toContain('po.ordered')
    expect(ten).toContain('po.confirmed')
  })

  it.each(['draft', 'pending_approval', 'confirmed'] as const)(
    'từ "%s" không ghi NCC xác nhận được',
    async (st) => {
      vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: st } as never)
      await expect(posService.confirm(staff, 'po1', { shipments: [] })).rejects.toMatchObject({ status: 400 }) // prettier-ignore
    },
  )

  /*
   * "ĐÃ NHẬN ĐỦ" bằng tay (0134): luật là mọi DÒNG VẬT TƯ KHO phải về đủ theo
   * sổ (BR-08 giữ phần kho) — dòng tự do nghiệm thu ngoài sổ do người xác nhận.
   */
  it('received bằng tay: đơn toàn dòng tự do thì được', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({
      ...PO,
      status: 'in_transit',
    } as never)
    vi.mocked(supplyRepo.lineStatus).mockResolvedValue([
      { material_id: null, qty_missing: 20 } as never,
    ])
    vi.mocked(posRepo.patch).mockResolvedValue({ ...PO, status: 'received' } as never)

    await posService.advance(staff, 'po1', 'received')
    const patch = vi.mocked(posRepo.patch).mock.calls[0][1] as Record<string, unknown>
    expect(patch.status).toBe('received')
  })

  it('received bằng tay: dòng vật tư kho CÒN THIẾU thì CHẶN — Kho quyết định', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({
      ...PO,
      status: 'in_transit',
    } as never)
    vi.mocked(supplyRepo.lineStatus).mockResolvedValue([
      { material_id: 'm1', qty_missing: 5, qty_open: 5 } as never,
      { material_id: null, qty_missing: 20, qty_open: 20 } as never,
    ])
    await expect(posService.advance(staff, 'po1', 'received')).rejects.toMatchObject({
      status: 400,
    })
    expect(posRepo.patch).not.toHaveBeenCalled()
  })

  it('received bằng tay: đơn HỖN HỢP mà dòng kho đã về đủ thì ĐƯỢC (hết kẹt hai đường)', async () => {
    // Trước fix: sổ kho không bao giờ chốt (dòng tự do không có movement) mà
    // nút tay bị cấm vì "còn dòng vật tư kho" — đơn treo 'partial' vĩnh viễn.
    vi.mocked(posRepo.findById).mockResolvedValue({
      ...PO,
      status: 'partial',
    } as never)
    vi.mocked(supplyRepo.lineStatus).mockResolvedValue([
      { material_id: 'm1', qty_missing: 0, qty_open: 0 } as never,
      { material_id: null, qty_missing: 20, qty_open: 20 } as never,
    ])
    vi.mocked(posRepo.patch).mockResolvedValue({ ...PO, status: 'received' } as never)

    await posService.advance(staff, 'po1', 'received')
    const patch = vi.mocked(posRepo.patch).mock.calls[0][1] as Record<string, unknown>
    expect(patch.status).toBe('received')
  })
})

describe('posService — dòng tự do (0134) chỉ cho mẫu gỗ', () => {
  const freeLine = { material_id: null, line_name: 'Bàn CN Tilos', qty_ordered: 20 }

  it('create mẫu wood: dòng tự gõ được CẤP MÃ vật tư, tiền vẫn theo m³ như cũ', async () => {
    vi.mocked(suppliersRepo.findById).mockResolvedValue({
      id: 's1',
      is_active: true,
    } as never)
    vi.mocked(productionRepo.findById).mockResolvedValue({
      id: 'lsx1',
      status: 'approved',
    } as never)
    vi.mocked(posRepo.nextCode).mockResolvedValue('PO-2026-0002')
    vi.mocked(posRepo.insert).mockResolvedValue({ ...PO, id: 'po2' } as never)

    await posService.create(staff, {
      production_order_id: 'lsx1',
      supplier_id: 's1',
      template: 'wood',
      currency: 'USD',
      price_includes_vat: false,
      lines: [
        { ...freeLine, line_unit: 'cái', m3_per_unit: 0.05, unit_price: 1600 } as never,
        // Hai dòng cùng tên → cùng một mã (không gọi cấp mã lần hai).
        { ...freeLine, line_unit: 'cái', qty_ordered: 5 } as never,
      ],
    })
    const lines = vi.mocked(posRepo.insert).mock.calls[0][1] as Record<string, unknown>[]
    expect(lines[0]).toMatchObject({
      material_id: 'mat-go-1',
      price_basis: 'unit2',
      unit2: 'm³',
    })
    expect(lines[1].material_id).toBe('mat-go-1')
    expect(materialsService.ensureForFreeLine).toHaveBeenCalledTimes(1)
  })

  /*
   * 13/10/2026 (0234): ngoài mẫu gỗ, dòng không mã CHỈ có thể là dòng PHÍ / DỊCH VỤ.
   * Tab mở từ trước khi có dòng phí (JS cũ) / nháp cũ gửi lên thiếu `line_kind` —
   * trước chặn "chỉ mẫu gỗ" (chị Nga sửa PO-2026-0176), nay server tự gắn 'phi'.
   */
  it('create mẫu khác (accessory) mang dòng không mã thiếu cờ → lưu thành DÒNG PHÍ, không chặn', async () => {
    vi.mocked(suppliersRepo.findById).mockResolvedValue({
      id: 's1',
      is_active: true,
    } as never)
    vi.mocked(productionRepo.findById).mockResolvedValue({
      id: 'lsx1',
      status: 'approved',
    } as never)
    vi.mocked(posRepo.nextCode).mockResolvedValue('PO-2026-0003')
    vi.mocked(posRepo.insert).mockResolvedValue({ ...PO, id: 'po3' } as never)

    await posService.create(staff, {
      production_order_id: 'lsx1',
      supplier_id: 's1',
      template: 'accessory',
      currency: 'VND',
      price_includes_vat: false,
      lines: [freeLine as never],
    })
    const lines = vi.mocked(posRepo.insert).mock.calls.at(-1)![1] as { line_kind?: string | null }[] // prettier-ignore
    expect(lines[0].line_kind).toBe('phi')
  })

  it('dòng phí mà lại gắn mã vật tư là CHẶN', async () => {
    vi.mocked(suppliersRepo.findById).mockResolvedValue({
      id: 's1',
      is_active: true,
    } as never)
    vi.mocked(productionRepo.findById).mockResolvedValue({ id: 'lsx1', status: 'approved' } as never) // prettier-ignore
    await expect(
      posService.create(staff, {
        production_order_id: 'lsx1',
        supplier_id: 's1',
        template: 'accessory',
        currency: 'VND',
        price_includes_vat: false,
        lines: [
          { ...(freeLine as object), material_id: 'm1', line_kind: 'phi' } as never,
        ],
      }),
    ).rejects.toMatchObject({ status: 400 })
    expect(posRepo.insert).not.toHaveBeenCalled()
  })
})

describe('posService.update — 0128: CHỈ đơn nháp sửa được', () => {
  // pending_approval cũng bị chặn: phải "rút về nháp" trước (6.2b).
  it.each(['pending_approval', 'approved', 'ordered', 'received'] as const)(
    'chặn sửa khi %s',
    async (st) => {
      vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: st } as never)
      await expect(
        posService.update(staff, 'po1', {
          production_order_id: 'lsx1',
          supplier_id: 's1',
          currency: 'VND',
          price_includes_vat: true,
          lines: [{ material_id: 'm1', qty_ordered: 1 }],
        }),
      ).rejects.toMatchObject({ status: 400 })
    },
  )
})

describe('posService — 0128: khoá theo NGƯỜI PHỤ TRÁCH (assertPoOwner)', () => {
  const DRAFT = { ...PO, status: 'draft' }

  it('NV CƯ khác không sửa/xoá/gửi được đơn của người khác', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue(DRAFT as never)
    vi.mocked(usersRepo.findById).mockResolvedValue({
      id: 'u-sup',
      name: 'NV A',
    } as never)

    await expect(
      posService.update(staff2, 'po1', {
        production_order_id: 'lsx1',
        supplier_id: 's1',
        currency: 'VND',
        price_includes_vat: true,
        lines: [{ material_id: 'm1', qty_ordered: 1 }],
      }),
    ).rejects.toMatchObject({ status: 403 })
    await expect(posService.remove(staff2, 'po1')).rejects.toMatchObject({ status: 403 })
    await expect(posService.submit(staff2, 'po1')).rejects.toMatchObject({ status: 403 })
    expect(posRepo.patch).not.toHaveBeenCalled()
    expect(posRepo.delete).not.toHaveBeenCalled()
  })

  it('trưởng phòng CƯ (supply.po.manage_any) thao tác được đơn của NV', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue(DRAFT as never)
    await posService.remove(lead, 'po1')
    expect(posRepo.delete).toHaveBeenCalledWith('po1')
  })

  it('đơn cũ chưa backfill assigned_to → rơi về created_by', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({
      ...DRAFT,
      assigned_to: null,
    } as never)
    await posService.remove(staff, 'po1')
    expect(posRepo.delete).toHaveBeenCalledWith('po1')
  })
})

describe('posService.withdraw — 0128: rút đơn chờ duyệt về nháp', () => {
  it('pending_approval → draft + emit po.withdrawn cho người duyệt', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue(PO as never)
    vi.mocked(posRepo.patch).mockResolvedValue({ ...PO, status: 'draft' } as never)
    vi.mocked(rbacRepo.userIdsWithPermission).mockResolvedValue(['u-boss'])

    await posService.withdraw(staff, 'po1')

    const patch = vi.mocked(posRepo.patch).mock.calls[0][1] as Record<string, unknown>
    expect(patch.status).toBe('draft')
    const evt = vi.mocked(emit).mock.calls[0][0] as {
      name: string
      approver_ids: string[]
    }
    expect(evt.name).toBe('po.withdrawn')
    expect(evt.approver_ids).toEqual(['u-boss'])
  })

  it('chỉ rút được đơn đang chờ duyệt', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: 'draft' } as never)
    await expect(posService.withdraw(staff, 'po1')).rejects.toMatchObject({
      status: 400,
    })
  })

  it('NV khác không rút được đơn không phải của mình', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue(PO as never)
    vi.mocked(usersRepo.findById).mockResolvedValue({ id: 'u-sup' } as never)
    await expect(posService.withdraw(staff2, 'po1')).rejects.toMatchObject({
      status: 403,
    })
  })
})

describe('posService.reassign — 0128: bàn giao người phụ trách', () => {
  it('NV thường không bàn giao được (kể cả đơn của mình)', async () => {
    await expect(posService.reassign(staff, 'po1', 'u-sup2')).rejects.toMatchObject({
      status: 403,
    })
  })

  it('trưởng phòng bàn giao cho NV CƯ khác: patch assigned_to + emit', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue(PO as never)
    vi.mocked(usersRepo.findById).mockResolvedValue({
      id: 'u-sup2',
      role: 'employee',
      department_id: 'd-sup',
      is_active: true,
    } as never)
    vi.mocked(posRepo.patch).mockResolvedValue({
      ...PO,
      assigned_to: 'u-sup2',
    } as never)

    await posService.reassign(lead, 'po1', 'u-sup2')

    expect(vi.mocked(posRepo.patch).mock.calls[0][1]).toMatchObject({
      assigned_to: 'u-sup2',
    })
    const evt = vi.mocked(emit).mock.calls[0][0] as {
      name: string
      from_user_id: string | null
      to_user_id: string
    }
    expect(evt.name).toBe('po.reassigned')
    expect(evt.from_user_id).toBe('u-sup')
    expect(evt.to_user_id).toBe('u-sup2')
  })

  it('không gán được cho người NGOÀI phòng cung ứng', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue(PO as never)
    vi.mocked(usersRepo.findById).mockResolvedValue({
      id: 'u-hr',
      role: 'employee',
      department_id: 'd-bgd',
      is_active: true,
    } as never)
    await expect(posService.reassign(lead, 'po1', 'u-hr')).rejects.toMatchObject({
      status: 400,
    })
  })

  it('đơn đã kết thúc (received/cancelled) không bàn giao', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: 'received' } as never)
    await expect(posService.reassign(lead, 'po1', 'u-sup2')).rejects.toMatchObject({
      status: 400,
    })
  })
})

describe('posService.reassignMany — bàn giao nhiều đơn, MỘT chuông (30/11/2026)', () => {
  const sup2 = { id: 'u-sup2', role: 'employee', department_id: 'd-sup', is_active: true }

  it('đơn xong + đơn hỏng tách riêng; mỗi đơn emit gop, cuối lượt MỘT po.reassigned_batch', async () => {
    vi.mocked(usersRepo.findById).mockResolvedValue(sup2 as never)
    vi.mocked(posRepo.findById).mockImplementation((async (id: string) =>
      id === 'po-xong' ? { ...PO, id } : { ...PO, id, status: 'received' }) as never)
    vi.mocked(posRepo.patch).mockImplementation((async (id: string) => ({ ...PO, id, code: 'PO-X', assigned_to: 'u-sup2' })) as never) // prettier-ignore
    const r = await posService.reassignMany(lead, ['po-xong', 'po-ve-du'], 'u-sup2')
    expect(r.ok).toEqual([{ id: 'po-xong', code: 'PO-X' }])
    expect(r.loi).toEqual([{ id: 'po-ve-du', why: expect.stringMatching(/về đủ/) }])
    const evs = vi.mocked(emit).mock.calls.map((c) => c[0] as { name: string; gop?: boolean; codes?: string[]; from_names?: string[] }) // prettier-ignore
    expect(evs.filter((e) => e.name === 'po.reassigned')).toEqual([expect.objectContaining({ gop: true })]) // prettier-ignore
    expect(evs.filter((e) => e.name === 'po.reassigned_batch')).toEqual([expect.objectContaining({ codes: ['PO-X'], from_names: ['NV Cung Ứng'] })]) // prettier-ignore
  })

  it('NV thường bị chặn ngay, không đụng đơn nào', async () => {
    await expect(posService.reassignMany(staff, ['po1'], 'u-sup2')).rejects.toMatchObject({ status: 403 }) // prettier-ignore
    expect(posRepo.patch).not.toHaveBeenCalled()
  })
})

/*
 * CHỐT PHẦN THIẾU (0154 — GĐ A plan-cung-ung-kho-hoan-thien): Cung ứng tuyên bố
 * "phần còn lại không về nữa"; sổ kho không đổi, chỉ qty_open đổi cách tính.
 */
describe('posService.closeShort — chốt phần thiếu (0154)', () => {
  const stockLine = (over: Record<string, unknown>) =>
    ({
      id: 'pl1',
      po_id: 'po1',
      material_id: 'm1',
      qty_ordered: 100,
      qty_received: 98,
      qty_missing: 2,
      qty_open: 2,
      closed_short_at: null,
      material_code: 'VT-001',
      material_name: 'MDF 17mm',
      material_unit: 'tấm',
      ...over,
    }) as never

  beforeEach(() => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: 'partial' } as never)
  })

  it('chốt 1 dòng: ghi closed_short_* kèm lý do, tính lại trạng thái, bắn event', async () => {
    vi.mocked(supplyRepo.lineStatus).mockResolvedValue([stockLine({})])

    await posService.closeShort(staff, 'po1', {
      action: 'close',
      line_id: 'pl1',
      reason: 'NCC hết hàng, mua chỗ khác',
    })

    const [lineId, patch] = vi.mocked(posRepo.patchLineClosedShort).mock.calls[0]
    expect(lineId).toBe('pl1')
    expect(patch.closed_short_by).toBe('u-sup')
    expect(patch.closed_short_reason).toBe('NCC hết hàng, mua chỗ khác')
    expect(patch.closed_short_at).toBeTruthy()
    // Đơn ĐÃ có hàng về → sổ đối chiếu tính lại (partial → received do qty_open=0)
    expect(supplyRepo.refreshStatusFromReceipts).toHaveBeenCalledWith('po1')
    expect(emit).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'po.closed_short', code: 'PO-2026-0001' }),
    )
  })

  it('thiếu lý do thì CHẶN', async () => {
    vi.mocked(supplyRepo.lineStatus).mockResolvedValue([stockLine({})])
    await expect(
      posService.closeShort(staff, 'po1', { action: 'close', line_id: 'pl1' }),
    ).rejects.toMatchObject({ status: 400 })
    expect(posRepo.patchLineClosedShort).not.toHaveBeenCalled()
  })

  it('đơn CHƯA nhận gì mà chốt hết phần thiếu = huỷ trá hình → chặn, chỉ sang Huỷ đơn', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: 'ordered' } as never)
    vi.mocked(supplyRepo.lineStatus).mockResolvedValue([
      stockLine({ qty_received: 0, qty_missing: 100, qty_open: 100 }),
    ])
    await expect(
      posService.closeShort(staff, 'po1', { action: 'close', reason: 'NCC bỏ đơn' }),
    ).rejects.toMatchObject({ status: 400 })
    expect(posRepo.patchLineClosedShort).not.toHaveBeenCalled()
    // Trạng thái không bị đụng — refresh không được gọi khi chưa có phiếu nhập
    expect(supplyRepo.refreshStatusFromReceipts).not.toHaveBeenCalled()
  })

  it('chốt CẢ ĐƠN (không line_id): chỉ đụng dòng còn thiếu, dòng đủ để yên', async () => {
    vi.mocked(supplyRepo.lineStatus).mockResolvedValue([
      stockLine({}),
      stockLine({ id: 'pl2', qty_received: 50, qty_missing: 0, qty_open: 0 }),
    ])
    await posService.closeShort(staff, 'po1', { action: 'close', reason: 'NCC chốt sổ' })
    const ids = vi.mocked(posRepo.patchLineClosedShort).mock.calls.map((c) => c[0])
    expect(ids).toEqual(['pl1'])
  })

  it('đợt PLANNED chỉ gồm dòng đã chốt → tự huỷ kèm vết; đợt lẫn dòng mở giữ nguyên', async () => {
    const { poShipmentsRepo } = await import('./po-shipments.repo')
    vi.mocked(supplyRepo.lineStatus).mockResolvedValue([
      stockLine({}),
      stockLine({ id: 'pl2', qty_received: 10, qty_missing: 90, qty_open: 90 }),
    ])
    vi.mocked(poShipmentsRepo.listByPo).mockResolvedValue([
      {
        id: 'sh1',
        status: 'planned',
        note: null,
        lines: [{ po_line_id: 'pl1', qty: 2 }],
      },
      {
        id: 'sh2',
        status: 'planned',
        note: null,
        lines: [
          { po_line_id: 'pl1', qty: 1 },
          { po_line_id: 'pl2', qty: 30 },
        ],
      },
    ] as never)

    await posService.closeShort(staff, 'po1', {
      action: 'close',
      line_id: 'pl1',
      reason: 'NCC hết hàng',
    })

    const patches = vi.mocked(poShipmentsRepo.patch).mock.calls
    expect(patches).toHaveLength(1)
    expect(patches[0][0]).toBe('sh1')
    expect(patches[0][1]).toMatchObject({ status: 'cancelled' })
    expect((patches[0][1] as { note?: string }).note).toContain('[Chốt thiếu]')
  })

  it('reopen: xoá closed_short_*, đơn received quay lại theo sổ (refresh)', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: 'received' } as never)
    vi.mocked(supplyRepo.lineStatus).mockResolvedValue([
      stockLine({ closed_short_at: '2026-08-16T00:00:00Z', qty_open: 0 }),
    ])
    await posService.closeShort(staff, 'po1', { action: 'reopen', line_id: 'pl1' })
    const [, patch] = vi.mocked(posRepo.patchLineClosedShort).mock.calls[0]
    expect(patch).toEqual({
      closed_short_at: null,
      closed_short_by: null,
      closed_short_reason: null,
    })
    expect(supplyRepo.refreshStatusFromReceipts).toHaveBeenCalledWith('po1')
  })

  it('người KHÔNG phụ trách bị chặn (luật 0128)', async () => {
    vi.mocked(usersRepo.findById).mockResolvedValue({
      id: 'u-sup',
      name: 'NV Mua',
    } as never)
    vi.mocked(supplyRepo.lineStatus).mockResolvedValue([stockLine({})])
    await expect(
      posService.closeShort(staff2, 'po1', {
        action: 'close',
        line_id: 'pl1',
        reason: 'x',
      }),
    ).rejects.toMatchObject({ status: 403 })
  })
})

describe('posService.adjust — điều chỉnh đơn đã gửi (0210)', () => {
  const SENT = { ...PO, status: 'ordered', template: 'simple', currency: 'VND', vat_rate: 8, price_includes_vat: false, discount_amount: null, approved_by: 'u-boss' } // prettier-ignore
  const LINE = { id: 'l1', material_id: 'm1', material_code: 'BUL0029', material_name: 'Bulon', material_unit: 'Con', qty_ordered: 100, unit_price: 110, price_basis: 'unit', qty2: null, spec: null, note: null, sort_order: 0, line_name: null, line_unit: null } // prettier-ignore
  beforeEach(() => {
    vi.mocked(posRepo.findById).mockResolvedValue(SENT as never)
    vi.mocked(posRepo.listLines).mockResolvedValue([LINE] as never)
    vi.mocked(supplyRepo.lineStatus).mockResolvedValue([
      { id: 'l1', qty_received: 0 },
    ] as never)
  })
  const input = (over = {}) => ({
    base_seq: 0,
    reason: 'NCC tăng giá',
    cause: 'ncc_doi',
    lsx_ids: ['lsx1', 'lsx1'],
    lines: [{ id: 'l1', material_id: 'm1', qty_ordered: 100, unit_price: 120 }],
    ...over,
  })

  it('áp dụng: gửi dòng theo id sang hàm DB, phát sinh đúng, báo người đã duyệt', async () => {
    const r = await posService.adjust(staff, 'po1', input())
    expect(r).toMatchObject({ seq: 1, delta_total: 1_080 })
    const call = vi.mocked(poAdjustmentsRepo.apply).mock.calls[0][0]
    expect(call.updates).toEqual([
      expect.objectContaining({ id: 'l1', unit_price: 120, sort_order: 0 }),
    ])
    expect(call.inserts).toEqual([])
    // Nguyên nhân + lệnh (0227) đi thẳng xuống hàm DB; lệnh trùng gộp một.
    expect(call).toMatchObject({ cause: 'ncc_doi', lsxIds: ['lsx1'] })
    expect(call.record).toMatchObject({
      delta_by_price: 1_000,
      delta_by_qty: 0,
      total_before: 11_880,
      total_after: 12_960,
    })
    expect(emit).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'po.adjusted', notify_ids: ['u-boss'] }),
    )
  })

  it('bản client đang cầm đã cũ → 409 TRƯỚC mọi lỗi theo dòng', async () => {
    vi.mocked(poAdjustmentsRepo.lastSeq).mockResolvedValueOnce(2)
    await expect(
      posService.adjust(staff, 'po1', input({ lines: [] })),
    ).rejects.toMatchObject({ status: 409 })
    expect(poAdjustmentsRepo.apply).not.toHaveBeenCalled()
  })

  it('đơn đã về đủ (0280): đổi giá đi hàm định giá lại, ảnh chụp phiếu nhập, báo cả Kế toán', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({
      ...SENT,
      status: 'received',
    } as never)
    vi.mocked(supplyRepo.lineStatus).mockResolvedValue([
      { id: 'l1', qty_received: 100 },
    ] as never)
    vi.mocked(rbacRepo.userIdsWithPermission).mockResolvedValue(['u-ketoan'])
    const r = await posService.adjust(staff, 'po1', input())
    expect(r).toMatchObject({ seq: 2, delta_total: 1_080, revalued: 1 })
    expect(poAdjustmentsRepo.apply).not.toHaveBeenCalled()
    const call = vi.mocked(poAdjustmentsRepo.reprice).mock.calls[0][0]
    expect(call).toMatchObject({
      cause: 'ncc_doi',
      prices: [{ id: 'l1', unit_price: 120 }],
    })
    expect(call.record.lines).toEqual([
      expect.objectContaining({
        line_id: 'l1',
        phieu: [
          {
            doc_code: 'PNK-2026-0117',
            direction: 'in',
            qty: 100,
            cost_before: 110,
            cost_after: 120,
          },
        ],
      }),
    ])
    expect(emit).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'po.adjusted',
        chi_gia: true,
        phieu_nhap: ['PNK-2026-0117'],
        notify_ids: ['u-boss', 'u-ketoan'],
      }),
    )
  })

  it('đơn đã về đủ: đổi SL → 400, nói lệch số lượng là việc của Kho, không gọi hàm DB', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({
      ...SENT,
      status: 'received',
    } as never)
    vi.mocked(supplyRepo.lineStatus).mockResolvedValue([
      { id: 'l1', qty_received: 100 },
    ] as never)
    await expect(
      posService.adjust(
        staff,
        'po1',
        input({
          lines: [{ id: 'l1', material_id: 'm1', qty_ordered: 120, unit_price: 110 }],
        }),
      ),
    ).rejects.toMatchObject({
      status: 400,
      message: expect.stringMatching(/xử lý ở Kho/),
    })
    expect(poAdjustmentsRepo.reprice).not.toHaveBeenCalled()
  })

  const vuong = (o = {}) => vi.mocked(poAdjustmentsRepo.rangBuoc).mockResolvedValueOnce({ coHoaDon: false, coThanhToan: false, dongCoHang: [], ...o }) // prettier-ignore
  const NCC_MOI = '11111111-1111-4111-8111-111111111111'
  const giuGia = [{ id: 'l1', material_id: 'm1', qty_ordered: 100, unit_price: 110 }]

  it('0335: đổi nhà cung cấp khi chưa có hoá đơn → gửi hàm DB, sổ và chuông nói cũ → mới', async () => {
    vuong({ dongCoHang: ['l1'] })
    vi.mocked(suppliersRepo.findById).mockImplementation(async (id) => ({ id, name: id === NCC_MOI ? 'NCC Mới' : 'NCC Cũ', is_active: true, can_order: true, is_marketplace: false }) as never) // prettier-ignore
    await posService.adjust(staff, 'po1', input({ dau: { supplier_id: NCC_MOI }, lines: giuGia })) // prettier-ignore
    const call = vi.mocked(poAdjustmentsRepo.apply).mock.calls[0][0]
    expect(call.doi).toMatchObject({ supplier_id: NCC_MOI })
    expect(call.record.header_changes).toEqual({ nha_cung_cap: ['NCC Cũ', 'NCC Mới'] })
    expect(emit).toHaveBeenCalledWith(
      expect.objectContaining({ thay_doi: ['Nhà cung cấp: NCC Cũ → NCC Mới'] }),
    )
  })

  it('0335: có hoá đơn / thanh toán → không đổi nhà cung cấp; có hàng về → không đổi loại tiền', async () => {
    for (const [r, dau] of [
      [{ coHoaDon: true }, { supplier_id: NCC_MOI }],
      [{ coThanhToan: true }, { supplier_id: NCC_MOI }],
      [{ dongCoHang: ['l1'] }, { currency: 'USD', fx_rate: 25000 }],
    ] as const) {
      vuong(r)
      await expect(posService.adjust(staff, 'po1', input({ dau }))).rejects.toMatchObject(
        { status: 400 },
      )
    }
    expect(poAdjustmentsRepo.apply).not.toHaveBeenCalled()
  })

  it('0335: đổi vật tư của dòng đã có phiếu kho → 400', async () => {
    vuong({ dongCoHang: ['l1'] })
    await expect(
      posService.adjust(staff, 'po1', input({ lines: [{ ...giuGia[0], material_id: 'm2' }] })), // prettier-ignore
    ).rejects.toMatchObject({ status: 400, message: expect.stringMatching(/phiếu kho/) })
    expect(poAdjustmentsRepo.apply).not.toHaveBeenCalled()
  })

  it('0335: đơn USD về đủ, chỉ sửa tỷ giá và Thuộc SP → không có giá nào đổi, chỉ gửi ô chữ của dòng sửa', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...SENT, status: 'received', currency: 'USD', fx_rate: 25000 } as never) // prettier-ignore
    vi.mocked(supplyRepo.lineStatus).mockResolvedValue([{ id: 'l1', qty_received: 100 }] as never) // prettier-ignore
    vuong({ dongCoHang: ['l1'] })
    await posService.adjust(staff, 'po1', input({ dau: { fx_rate: 26000 }, lines: [{ ...giuGia[0], for_product: 'SP A' }] })) // prettier-ignore
    const call = vi.mocked(poAdjustmentsRepo.reprice).mock.calls[0][0]
    expect(call).toMatchObject({ prices: [], doi: { fx_rate: 26000 }, updates: [{ id: 'l1', for_product: 'SP A' }] }) // prettier-ignore
    expect(emit).toHaveBeenCalledWith(expect.objectContaining({ chi_gia: false, thay_doi: ['Tỷ giá: 25.000 → 26.000'] })) // prettier-ignore
  })

  it('NV khác không phụ trách đơn → 403', async () => {
    await expect(posService.adjust(staff2, 'po1', input())).rejects.toMatchObject({
      status: 403,
    })
  })

  it('đặt thấp hơn số đã nhận → 400, không gọi hàm DB', async () => {
    vi.mocked(supplyRepo.lineStatus).mockResolvedValue([
      { id: 'l1', qty_received: 150 },
    ] as never)
    await expect(posService.adjust(staff, 'po1', input())).rejects.toMatchObject({
      status: 400,
      message: expect.stringMatching(/đã nhận 150/),
    })
    expect(poAdjustmentsRepo.apply).not.toHaveBeenCalled()
  })

  it('đơn đang về một phần: làm tươi trạng thái theo sổ kho sau khi ghi', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...SENT, status: 'partial' } as never)
    await posService.adjust(staff, 'po1', input())
    expect(supplyRepo.refreshStatusFromReceipts).toHaveBeenCalledWith('po1')
  })
})

describe('P1 (27/09/2026) — hàng rào thật cho NCC khoá đặt và huỷ đơn đã có hàng', () => {
  it('tạo đơn với NCC đang khoá đặt hàng → chặn, nói lý do khoá', async () => {
    vi.mocked(suppliersRepo.findById).mockResolvedValue({ id: 's1', is_active: true, can_order: false, lock_reason: 'Giao sai 3 lần' } as never) // prettier-ignore
    await expect(
      posService.create(staff, {
        production_order_id: null,
        supplier_id: 's1',
        lines: [],
      } as never),
    ).rejects.toThrow(/khoá đặt hàng — Giao sai 3 lần/)
    expect(posRepo.insert).not.toHaveBeenCalled()
  })

  it('NCC bị khoá SAU khi soạn: gửi duyệt bị chặn', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: 'draft' } as never)
    vi.mocked(posRepo.listLines).mockResolvedValue([
      { id: 'l1', unit_price: 1000 },
    ] as never)
    vi.mocked(suppliersRepo.findById).mockResolvedValue({ id: 's1', is_active: true, can_order: false } as never) // prettier-ignore
    await expect(posService.submit(staff, 'po1')).rejects.toThrow(/khoá đặt hàng/)
    expect(posRepo.patch).not.toHaveBeenCalled()
  })

  it('huỷ đơn đã có hàng về (về một phần) → chặn, chỉ đường chốt thiếu', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: 'partial' } as never)
    vi.mocked(supplyRepo.lineStatus).mockResolvedValueOnce([{ id: 'l1', qty_received: 800 }] as never) // prettier-ignore
    await expect(posService.cancel(staff, 'po1', 'NCC không giao nữa')).rejects.toThrow(/Chốt thiếu/) // prettier-ignore
    expect(posRepo.patch).not.toHaveBeenCalled()
  })

  it('huỷ đơn đã gửi chưa về gì → vẫn huỷ được', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: 'ordered' } as never)
    vi.mocked(posRepo.patch).mockResolvedValue({ ...PO, status: 'cancelled' } as never)
    await posService.cancel(staff, 'po1', 'Sản xuất huỷ nhu cầu')
    const patch = vi.mocked(posRepo.patch).mock.calls[0][1] as Record<string, unknown>
    expect(patch).toMatchObject({ status: 'cancelled' })
    // Lý do huỷ CHỈ nằm ở Trao đổi — ô note in lên phiếu gửi NCC.
    expect('note' in patch).toBe(false)
    expect(lastTrace()).toMatchObject({ audience: 'internal', author_id: 'u-sup', body: '[Huỷ] Sản xuất huỷ nhu cầu' }) // prettier-ignore
  })

  it('dời hẹn giao → lý do + ngày cũ→mới vào Trao đổi, note không đổi', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: 'ordered', expected_at: '2026-10-03', note: 'Giao cổng B' } as never) // prettier-ignore
    vi.mocked(posRepo.patch).mockResolvedValue({ ...PO, status: 'ordered' } as never)
    vi.mocked(poShipmentsRepo.listByPo).mockResolvedValue([
      { id: 'd1', status: 'planned', expected_date: '2026-10-03', lines: [] },
      { id: 'd2', status: 'planned', expected_date: '2026-10-13', lines: [] },
      { id: 'd0', status: 'received', expected_date: '2026-09-20', lines: [] },
    ] as never)
    await posService.reschedule(staff, 'po1', {
      expected_at: '2026-10-07',
      reason: 'NCC báo thiếu phôi',
    })
    const patch = vi.mocked(posRepo.patch).mock.calls[0][1] as Record<string, unknown>
    expect(patch).toEqual({ expected_at: '2026-10-07' })
    expect(lastTrace().body).toBe(
      '[Dời hẹn giao] 03/10/2026 → 07/10/2026 · NCC báo thiếu phôi',
    )
    // Đợt chưa giao trượt cùng 4 ngày; đợt đã nhận đứng yên.
    expect(vi.mocked(poShipmentsRepo.patch).mock.calls).toEqual([
      ['d1', { expected_date: '2026-10-07' }],
      ['d2', { expected_date: '2026-10-17' }],
    ])
  })
})

describe('posService — mua trên sàn (0279): tên shop chỉ dính đơn của NCC là sàn', () => {
  const base = {
    production_order_id: null,
    currency: 'VND',
    price_includes_vat: true,
    lines: [{ material_id: 'm1', qty_ordered: 2, unit_price: 50000 }],
    marketplace_shop: ' Shop Vít Rẻ ',
    marketplace_tracking_no: 'SPXVN0123',
    invoice_waived_reason: 'Shop cá nhân, không xuất hoá đơn',
  }

  it('NCC là sàn → ghi tên shop (đã gọt), mã vận đơn, lý do không hoá đơn', async () => {
    vi.mocked(suppliersRepo.findById).mockResolvedValue({ id: 'shopee', is_active: true, can_order: true, is_marketplace: true } as never) // prettier-ignore
    vi.mocked(posRepo.nextCode).mockResolvedValue('PO-2026-0300')
    vi.mocked(posRepo.insert).mockResolvedValue(PO as never)
    await posService.create(staff, { ...base, supplier_id: 'shopee' })
    expect(vi.mocked(posRepo.insert).mock.calls.at(-1)![0]).toMatchObject({
      marketplace_shop: 'Shop Vít Rẻ',
      marketplace_tracking_no: 'SPXVN0123',
      invoice_waived_reason: 'Shop cá nhân, không xuất hoá đơn',
    })
  })

  it('NCC thường → tên shop / mã vận đơn ghi null dù client gửi', async () => {
    vi.mocked(suppliersRepo.findById).mockResolvedValue({ id: 's1', is_active: true, can_order: true, is_marketplace: false } as never) // prettier-ignore
    vi.mocked(posRepo.nextCode).mockResolvedValue('PO-2026-0301')
    vi.mocked(posRepo.insert).mockResolvedValue(PO as never)
    await posService.create(staff, { ...base, supplier_id: 's1' })
    expect(vi.mocked(posRepo.insert).mock.calls.at(-1)![0]).toMatchObject({
      marketplace_shop: null,
      marketplace_tracking_no: null,
    })
  })
})

describe('posService — luồng đơn mua trên sàn (0279)', () => {
  const SAN = { id: 'shopee', is_active: true, can_order: true, is_marketplace: true }
  const approved = {
    ...PO,
    status: 'approved',
    currency: 'VND',
    marketplace_shop: 'Shop Vít Rẻ',
  }
  beforeEach(() => {
    vi.mocked(suppliersRepo.findById).mockResolvedValue(SAN as never)
    vi.mocked(posRepo.listLines).mockResolvedValue([{ material_id: 'm1', unit_price: 1000 }] as never) // prettier-ignore
    vi.mocked(posRepo.patch).mockResolvedValue({
      ...approved,
      status: 'confirmed',
    } as never)
  })

  it('gửi duyệt đơn sàn thiếu tên shop → chặn', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue({ ...PO, status: 'draft', marketplace_shop: null } as never) // prettier-ignore
    await expect(posService.submit(staff, 'po1')).rejects.toThrow(/tên shop/)
    expect(posRepo.patch).not.toHaveBeenCalled()
  })

  it('đơn sàn không đi đường "Gửi NCC"', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue(approved as never)
    await expect(posService.advance(staff, 'po1', 'ordered')).rejects.toThrow(
      /Đặt trên sàn/,
    )
  })

  it('đặt trên sàn thiếu mã đơn / tiền → chặn, không ghi gì', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue(approved as never)
    await expect(posService.confirm(staff, 'po1', { shipments: [] })).rejects.toThrow(
      /mã đơn sàn/,
    )
    await expect(
      posService.confirm(staff, 'po1', {
        shipments: [],
        san: { order_no: '2410AB', method: 'ck' },
      }),
    ).rejects.toThrow(/số tiền/)
    expect(posRepo.patch).not.toHaveBeenCalled()
    expect(payablesRepo.insertPayment).not.toHaveBeenCalled()
  })

  it('trả bằng thẻ công ty → mã đơn sàn vào số tờ, ghi phiếu chi trả trước gắn đơn', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue(approved as never)
    await posService.confirm(staff, 'po1', {
      shipments: [],
      san: {
        order_no: ' 2410AB ',
        tracking_no: 'SPXVN1',
        method: 'the',
        amount: 385_000,
      },
    })
    expect(vi.mocked(posRepo.patch).mock.calls[0][1]).toMatchObject({
      status: 'confirmed',
      supplier_doc_no: '2410AB',
      marketplace_tracking_no: 'SPXVN1',
    })
    expect(payablesRepo.insertPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        supplier_id: 's1',
        po_id: 'po1',
        amount: 385_000,
        method: 'the',
        ref_no: '2410AB',
        kind: 'payment',
        paid_by_user_id: null,
      }),
    )
  })

  it('nhân viên ứng, không chọn ai → người bấm là người ứng', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue(approved as never)
    await posService.confirm(staff, 'po1', { shipments: [], san: { order_no: 'X1', method: 'ung', amount: 90_000 } }) // prettier-ignore
    expect(payablesRepo.insertPayment).toHaveBeenCalledWith(expect.objectContaining({ paid_by_user_id: 'u-sup' })) // prettier-ignore
  })

  it('COD → chưa có phiếu chi (trả khi nhận)', async () => {
    vi.mocked(posRepo.findById).mockResolvedValue(approved as never)
    await posService.confirm(staff, 'po1', {
      shipments: [],
      san: { order_no: 'X2', method: 'cod' },
    })
    expect(posRepo.patch).toHaveBeenCalled()
    expect(payablesRepo.insertPayment).not.toHaveBeenCalled()
  })

  it('NCC thường gửi kèm khối san → bỏ qua, không ghi phiếu chi', async () => {
    vi.mocked(suppliersRepo.findById).mockResolvedValue({ id: 's1', is_active: true, can_order: true, is_marketplace: false } as never) // prettier-ignore
    vi.mocked(posRepo.findById).mockResolvedValue(approved as never)
    await posService.confirm(staff, 'po1', { shipments: [], san: { order_no: 'X3', method: 'ck', amount: 1 } }) // prettier-ignore
    expect('supplier_doc_no' in vi.mocked(posRepo.patch).mock.calls[0][1]).toBe(false)
    expect(payablesRepo.insertPayment).not.toHaveBeenCalled()
  })
})
