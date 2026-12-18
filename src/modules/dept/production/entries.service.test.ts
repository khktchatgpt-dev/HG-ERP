import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('./entries.repo', () => ({
  entriesRepo: {
    findById: vi.fn(),
    listByLsx: vi.fn(),
    listByDate: vi.fn(),
    listByDoc: vi.fn(),
    insertMany: vi.fn(),
    delete: vi.fn(),
    deleteByDoc: vi.fn(),
    existsForLsx: vi.fn(),
  },
}))
vi.mock('./components.repo', () => ({
  componentsRepo: { listByLsx: vi.fn(), insertOne: vi.fn(), setFinalStages: vi.fn() },
}))
vi.mock('./production.repo', () => ({
  productionRepo: {
    findById: vi.fn(),
    listStages: vi.fn(),
    listActive: vi.fn(),
    patch: vi.fn(),
  },
}))
vi.mock('./jobs.repo', () => ({
  jobsRepo: { listByLsx: vi.fn(), markDoing: vi.fn(), markDone: vi.fn() },
}))
vi.mock('./transfers.repo', () => ({
  transfersRepo: { listRawByLsx: vi.fn() },
}))
// Ô riêng theo công đoạn (0207): không lệnh nào trong các ca dưới đây khai ô
// nào, nên trả rỗng. `fieldsForStage` giữ hàm THẬT — nó thuần, và mock nó thì
// mất luôn phần kiểm "khoá lạ bị loại".
vi.mock('./stage-fields.repo', async (orig) => ({
  ...(await orig<typeof import('./stage-fields.repo')>()),
  stageFieldsRepo: { listActive: vi.fn().mockResolvedValue([]) },
}))
vi.mock('./gia-cong-so-lenh', () => ({
  giaCongCuaLenh: vi
    .fn()
    .mockResolvedValue({ dat: [], dat_ngay: [], ship: [], recv: [], o_diem: [] }),
}))
vi.mock('./outsource.repo', () => ({
  outsourceRepo: { listByLsx: vi.fn() },
}))
vi.mock('./entry-docs.repo', () => ({
  entryDocsRepo: {
    nextDocNo: vi.fn(),
    insert: vi.fn(),
    findById: vi.fn(),
    listByDate: vi.fn(),
    listByLsx: vi.fn(),
    listPhieuSan: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}))
// Biên bản lỗi (0307): xoá phiếu kiểm phiếu có biên bản còn hiệu lực không.
vi.mock('./ncr.repo', () => ({
  ncrRepo: {
    findActiveByDoc: vi.fn(async () => null),
    listByDocs: vi.fn(async () => []),
  },
}))
vi.mock('@/modules/dept/sales/orders.repo', () => ({
  ordersRepo: {
    listLines: vi.fn(),
    listLinesByOrders: vi.fn(),
    listByProductionOrder: vi.fn(),
    patch: vi.fn(),
  },
}))
vi.mock('@/modules/core/rbac/rbac.service', () => ({
  assertAction: vi.fn(),
  hasPermission: vi.fn(),
}))

vi.mock('./lsx-lines.repo', () => ({
  lsxLinesRepo: {
    listLines: vi.fn(),
    listGroups: vi.fn(),
    listLinesBulk: vi.fn(),
    findLine: vi.fn(),
    replaceAll: vi.fn(),
    deleteGroups: vi.fn(),
    markChanged: vi.fn(),
  },
}))
import { lsxLinesRepo } from './lsx-lines.repo'
import { entriesService } from './entries.service'
import { entriesRepo } from './entries.repo'
import { transfersRepo } from './transfers.repo'
import { outsourceRepo } from './outsource.repo'
import { entryDocsRepo } from './entry-docs.repo'
import { componentsRepo } from './components.repo'
import { productionRepo } from './production.repo'
import { jobsRepo } from './jobs.repo'
import { ordersRepo } from '@/modules/dept/sales/orders.repo'
import type { User } from '@/modules/core/users/users.repo'

const thongKe = {
  id: 'u-tk',
  role: 'employee',
  department_id: 'd-tk',
} as unknown as User
const admin = { id: 'u-adm', role: 'admin', department_id: null } as unknown as User

const LSX = {
  id: 'lsx1',
  code: 'LSX-01',
  customer_id: 'c1',
  order_ids: ['o1'],
  order_codes: ['DH-01'],
  status: 'approved',
  note: null,
}

const COMP = {
  id: 'c1',
  production_order_id: 'lsx1',
  production_order_line_id: 'line1',
  cluster: null,
  name: 'TAY+TỰA',
  qty_per_unit: 2,
  dm_kg: null,
  pcs_per_bar: null,
  final_stage: null,
}

const JOB_HAN = {
  id: 'j1',
  production_order_id: 'lsx1',
  production_order_line_id: 'line1',
  stage: 'han',
  seq: 0,
  status: 'todo',
}

const record = (over: Record<string, unknown> = {}) => ({
  stage: 'han',
  entry_date: '2026-07-24',
  team_department_id: 'd-han',
  entries: [{ component_id: 'c1', qty: 30, defect_qty: 0 }],
  ...over,
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(productionRepo.findById).mockResolvedValue(LSX as never)
  vi.mocked(productionRepo.listStages).mockResolvedValue([
    { code: 'phoi', label: 'Phôi' },
    { code: 'han', label: 'Hàn' },
  ])
  vi.mocked(componentsRepo.listByLsx).mockResolvedValue([COMP] as never)
  vi.mocked(lsxLinesRepo.listLines).mockResolvedValue([
    {
      id: 'line1',
      group_id: 'g1',
      qty: 50,
      product_code: 'SP1',
      name_vi: 'Ghế A',
      unit: 'cái',
      specs: {},
    },
  ] as never)
  vi.mocked(lsxLinesRepo.listGroups).mockResolvedValue([
    { id: 'g1', sales_order_id: 'o1', title: 'Đơn DH-01' },
  ] as never)
  vi.mocked(ordersRepo.listByProductionOrder).mockResolvedValue([
    { id: 'o1', code: 'DH-01', status: 'lsx_issued' },
  ] as never)
  vi.mocked(jobsRepo.listByLsx).mockResolvedValue([JOB_HAN] as never)
  vi.mocked(entriesRepo.listByLsx).mockResolvedValue([])
  vi.mocked(transfersRepo.listRawByLsx).mockResolvedValue([])
  vi.mocked(outsourceRepo.listByLsx).mockResolvedValue([])
  vi.mocked(entryDocsRepo.nextDocNo).mockResolvedValue('PBS-2026-0001')
  vi.mocked(entryDocsRepo.insert).mockResolvedValue({
    id: 'doc1',
    doc_no: 'PBS-2026-0001',
  } as never)
  vi.mocked(entryDocsRepo.listByDate).mockResolvedValue([])
  vi.mocked(entryDocsRepo.listPhieuSan).mockResolvedValue([])
})

/** Phiếu đã có cùng khoá với `record({ shift: 1 })` — đích của lượt ghi thêm. */
const phieuSan = (over: Record<string, unknown> = {}) => ({
  id: 'doc-cu',
  doc_no: 'PBS-2026-1111',
  lsx_id: 'lsx1',
  stage: 'han',
  team_id: 'd-han',
  entry_date: '2026-07-24',
  shift: 1,
  status: 'da_xac_nhan',
  nhap_bu: false,
  worker_count: null,
  hours_per_worker: null,
  note: null,
  created_at: '2026-07-24T02:00:00Z',
  ...over,
})

describe('entriesService.record', () => {
  it('ghi sổ hợp lệ → insert + job tự nhích doing + lệnh approved→in_progress', async () => {
    const { warnings } = await entriesService.record(thongKe, 'lsx1', record())
    expect(warnings).toEqual([])
    expect(entriesRepo.insertMany).toHaveBeenCalledWith([
      expect.objectContaining({ component_id: 'c1', stage: 'han', qty: 30 }),
    ])
    expect(jobsRepo.markDoing).toHaveBeenCalledWith('lsx1', 'line1', 'han')
    expect(productionRepo.patch).toHaveBeenCalledWith('lsx1', { status: 'in_progress' })
    // D4 (0223): trạng thái đơn bán không còn đi theo sổ sản lượng.
    expect(ordersRepo.patch).not.toHaveBeenCalled()
  })

  it('ĐỦ SỐ → job tự sang "xong", không cần ai bấm xác nhận (18/09)', async () => {
    // Cần 100 (2 CT/SP × 50 SP). Đã có 70, ghi thêm 30 → vừa đủ.
    vi.mocked(entriesRepo.listByLsx).mockResolvedValue([
      { component_id: 'c1', stage: 'han', qty: 70, defect_qty: 0 } as never,
    ])
    await entriesService.record(thongKe, 'lsx1', record())
    expect(jobsRepo.markDone).toHaveBeenCalledWith('lsx1', 'line1', 'han')
  })

  it('CHƯA đủ số → KHÔNG tự xong', async () => {
    // Đã có 10, ghi thêm 30 = 40 < 100.
    vi.mocked(entriesRepo.listByLsx).mockResolvedValue([
      { component_id: 'c1', stage: 'han', qty: 10, defect_qty: 0 } as never,
    ])
    await entriesService.record(thongKe, 'lsx1', record())
    expect(jobsRepo.markDone).not.toHaveBeenCalled()
  })

  it('dòng CHƯA có bảng chi tiết → KHÔNG tự xong (không có mẫu số thì không kết luận)', async () => {
    // Tự xong ở đây là giấu mất việc chưa ai định hình.
    vi.mocked(componentsRepo.listByLsx).mockResolvedValue([] as never)
    await expect(entriesService.record(thongKe, 'lsx1', record())).rejects.toMatchObject({
      status: 400,
    })
    expect(jobsRepo.markDone).not.toHaveBeenCalled()
  })

  it('dòng CHỈ CÓ PHẾ (qty 0, defect > 0) → vẫn ghi được (0173)', async () => {
    await entriesService.record(
      thongKe,
      'lsx1',
      record({
        entries: [
          { component_id: 'c1', qty: 0, defect_qty: 3, defect_reason: 'móp cạnh' },
        ],
      }),
    )
    expect(entriesRepo.insertMany).toHaveBeenCalledWith([
      expect.objectContaining({ qty: 0, defect_qty: 3, defect_reason: 'móp cạnh' }),
    ])
  })

  it('công đoạn KHÔNG thuộc kế hoạch dòng SP → 400', async () => {
    await expect(
      entriesService.record(thongKe, 'lsx1', record({ stage: 'phoi' })),
    ).rejects.toMatchObject({ status: 400 })
    expect(entriesRepo.insertMany).not.toHaveBeenCalled()
  })

  it('dòng CHƯA lên kế hoạch → nhập tự do (không chặn)', async () => {
    vi.mocked(jobsRepo.listByLsx).mockResolvedValue([])
    await entriesService.record(thongKe, 'lsx1', record({ stage: 'phoi' }))
    expect(entriesRepo.insertMany).toHaveBeenCalled()
  })

  it('nhập vượt tổng cần → KHÔNG chặn, trả warning', async () => {
    // Cần 100 (2 CT/SP × 50); đã có 90, nhập thêm 30 → vượt.
    vi.mocked(entriesRepo.listByLsx).mockResolvedValue([
      { component_id: 'c1', stage: 'han', qty: 90, defect_qty: 0 } as never,
    ])
    const { warnings } = await entriesService.record(thongKe, 'lsx1', record())
    expect(warnings.length).toBe(1)
    expect(entriesRepo.insertMany).toHaveBeenCalled()
  })

  it('hàn cụm vượt số chi tiết con đã xong → vẫn ghi, KHÔNG cảnh báo (gỡ 17/12/2026)', async () => {
    const part = {
      id: 'chan',
      production_order_id: 'lsx1',
      production_order_line_id: 'line1',
      kind: 'part',
      cluster: 'CỤM TỰA',
      name: 'CHÂN',
      qty_per_unit: 2,
      qty_per_assembly: 2,
      first_stage: null,
      final_stage: 'phoi',
      dm_kg: null,
      pcs_per_bar: null,
    }
    const asm = {
      id: 'asm',
      production_order_id: 'lsx1',
      production_order_line_id: 'line1',
      kind: 'assembly',
      cluster: 'CỤM TỰA',
      name: 'CỤM TỰA',
      qty_per_unit: 3, // cần 150 (không vướng cảnh báo vượt tổng)
      qty_per_assembly: null,
      first_stage: 'han',
      final_stage: 'son',
      dm_kg: null,
      pcs_per_bar: null,
    }
    vi.mocked(componentsRepo.listByLsx).mockResolvedValue([part, asm] as never)
    // Chi tiết CHÂN mới xong 150 ở phôi; cần 200 cho 100 cụm.
    vi.mocked(entriesRepo.listByLsx).mockResolvedValue([
      { component_id: 'chan', stage: 'phoi', qty: 150, defect_qty: 0 } as never,
    ])
    const { warnings } = await entriesService.record(
      thongKe,
      'lsx1',
      record({ entries: [{ component_id: 'asm', qty: 100, defect_qty: 0 }] }),
    )
    expect(warnings).toEqual([])
    expect(entriesRepo.insertMany).toHaveBeenCalled()
  })

  // ── CỤM MẶC NHIÊN (lib/default-assembly) — bậc 2 thang đơn vị đếm, 27/08 ──
  const FLAT_PARTS = [
    {
      id: 'p1',
      production_order_id: 'lsx1',
      production_order_line_id: 'line1',
      kind: 'part',
      cluster: null,
      name: 'CHÂN',
      group_code: 'FRAME',
      qty_per_unit: 4,
      qty_per_assembly: null,
      first_stage: null,
      final_stage: null,
      dm_kg: null,
      pcs_per_bar: null,
    },
    {
      id: 'p2',
      production_order_id: 'lsx1',
      production_order_line_id: 'line1',
      kind: 'part',
      cluster: null,
      name: 'TỰA',
      group_code: 'FRAME',
      qty_per_unit: 2,
      qty_per_assembly: null,
      first_stage: null,
      final_stage: null,
      dm_kg: null,
      pcs_per_bar: null,
    },
  ]

  it('ghi id ảo default-asm → VẬT CHẤT HOÁ cụm + chốt final_stage chi tiết, sổ ghi vào dòng thật', async () => {
    vi.mocked(componentsRepo.listByLsx).mockResolvedValue(FLAT_PARTS as never)
    vi.mocked(jobsRepo.listByLsx).mockResolvedValue([]) // chưa lên kế hoạch
    vi.mocked(componentsRepo.insertOne).mockResolvedValue('asm-real')
    await entriesService.record(
      thongKe,
      'lsx1',
      record({
        entries: [{ component_id: 'default-asm:line1', qty: 10, defect_qty: 0 }],
      }),
    )
    expect(componentsRepo.insertOne).toHaveBeenCalledWith(
      expect.objectContaining({
        production_order_line_id: 'line1',
        kind: 'assembly',
        cluster: null,
        group_code: 'FRAME',
        qty_per_unit: 1,
        first_stage: 'han',
        final_stage: 'son',
      }),
    )
    expect(componentsRepo.setFinalStages).toHaveBeenCalledWith([
      { id: 'p1', final_stage: 'phoi' },
      { id: 'p2', final_stage: 'phoi' },
    ])
    expect(entriesRepo.insertMany).toHaveBeenCalledWith([
      expect.objectContaining({ component_id: 'asm-real', stage: 'han', qty: 10 }),
    ])
    expect(jobsRepo.markDoing).toHaveBeenCalledWith('lsx1', 'line1', 'han')
  })

  it('đã có cụm cả dòng (vật chất hoá trước đó) → dùng lại, KHÔNG tạo thêm', async () => {
    const asm = {
      id: 'asm-cu',
      production_order_id: 'lsx1',
      production_order_line_id: 'line1',
      kind: 'assembly',
      cluster: null,
      name: 'Cụm khung (mặc nhiên)',
      group_code: 'FRAME',
      qty_per_unit: 1,
      qty_per_assembly: null,
      first_stage: 'han',
      final_stage: 'son',
      dm_kg: null,
      pcs_per_bar: null,
    }
    vi.mocked(componentsRepo.listByLsx).mockResolvedValue([
      { ...FLAT_PARTS[0], final_stage: 'phoi' },
      asm,
    ] as never)
    vi.mocked(jobsRepo.listByLsx).mockResolvedValue([])
    await entriesService.record(
      thongKe,
      'lsx1',
      record({ entries: [{ component_id: 'default-asm:line1', qty: 5, defect_qty: 0 }] }),
    )
    expect(componentsRepo.insertOne).not.toHaveBeenCalled()
    expect(entriesRepo.insertMany).toHaveBeenCalledWith([
      expect.objectContaining({ component_id: 'asm-cu', qty: 5 }),
    ])
  })

  it('ghi id ảo finish → VẬT CHẤT HOÁ dòng thành phẩm, KHÔNG động vào chi tiết nào', async () => {
    vi.mocked(componentsRepo.listByLsx).mockResolvedValue(FLAT_PARTS as never)
    vi.mocked(jobsRepo.listByLsx).mockResolvedValue([])
    vi.mocked(componentsRepo.insertOne).mockResolvedValue('fin-real')
    await entriesService.record(
      thongKe,
      'lsx1',
      record({
        stage: 'dong_goi',
        entries: [{ component_id: 'finish:line1', qty: 12, defect_qty: 0 }],
      }),
    )
    expect(componentsRepo.insertOne).toHaveBeenCalledWith(
      expect.objectContaining({
        production_order_line_id: 'line1',
        kind: 'assembly',
        cluster: null,
        // Không mang nhóm vật tư: bộ thành phẩm không làm từ vật tư nào cả.
        group_code: null,
        unit: 'cái', // theo dòng lệnh, không còn ghi cứng (19/09)
        qty_per_unit: 1,
        first_stage: 'lap_rap',
        final_stage: 'hoan_thien',
      }),
    )
    // Chặng sau sơn KHÔNG gộp chi tiết nào → không chốt final_stage cho ai.
    expect(componentsRepo.setFinalStages).not.toHaveBeenCalled()
    expect(entriesRepo.insertMany).toHaveBeenCalledWith([
      expect.objectContaining({ component_id: 'fin-real', stage: 'dong_goi', qty: 12 }),
    ])
  })

  it('đã có dòng thành phẩm → dùng lại; cụm khung cùng dòng KHÔNG bị vớ nhầm', async () => {
    // Ca nguy hiểm: cụm mặc nhiên và dòng thành phẩm cùng là assembly/cluster
    // null trên CÙNG một dòng SP. Tra nhầm thì sổ đóng gói rơi vào cụm hàn.
    const asm = {
      id: 'asm-cu',
      production_order_id: 'lsx1',
      production_order_line_id: 'line1',
      kind: 'assembly',
      cluster: null,
      name: 'Cụm khung (mặc nhiên)',
      group_code: 'FRAME',
      qty_per_unit: 1,
      qty_per_assembly: null,
      first_stage: 'han',
      final_stage: 'son',
      dm_kg: null,
      pcs_per_bar: null,
    }
    const fin = {
      ...asm,
      id: 'fin-cu',
      name: 'Thành phẩm',
      group_code: null,
      first_stage: 'lap_rap',
      final_stage: 'hoan_thien',
    }
    vi.mocked(componentsRepo.listByLsx).mockResolvedValue([
      { ...FLAT_PARTS[0], final_stage: 'phoi' },
      asm,
      fin,
    ] as never)
    vi.mocked(jobsRepo.listByLsx).mockResolvedValue([])

    await entriesService.record(
      thongKe,
      'lsx1',
      record({
        stage: 'dong_goi',
        entries: [{ component_id: 'finish:line1', qty: 7, defect_qty: 0 }],
      }),
    )
    expect(componentsRepo.insertOne).not.toHaveBeenCalled()
    expect(entriesRepo.insertMany).toHaveBeenCalledWith([
      expect.objectContaining({ component_id: 'fin-cu', qty: 7 }),
    ])

    // Và chiều ngược lại: ghi cụm khung vẫn rơi vào ĐÚNG dòng cụm.
    vi.mocked(entriesRepo.insertMany).mockClear()
    await entriesService.record(
      thongKe,
      'lsx1',
      record({ entries: [{ component_id: 'default-asm:line1', qty: 5, defect_qty: 0 }] }),
    )
    expect(componentsRepo.insertOne).not.toHaveBeenCalled()
    expect(entriesRepo.insertMany).toHaveBeenCalledWith([
      expect.objectContaining({ component_id: 'asm-cu', qty: 5 }),
    ])
  })

  it('BOM phẳng: ghi CHI TIẾT ở hàn bị chặn — từ hàn trở đi đếm theo cụm/bộ', async () => {
    vi.mocked(componentsRepo.listByLsx).mockResolvedValue(FLAT_PARTS as never)
    vi.mocked(jobsRepo.listByLsx).mockResolvedValue([])
    await expect(
      entriesService.record(
        thongKe,
        'lsx1',
        record({ entries: [{ component_id: 'p1', qty: 10, defect_qty: 0 }] }),
      ),
    ).rejects.toMatchObject({ status: 400 })
    expect(entriesRepo.insertMany).not.toHaveBeenCalled()
    // Ở PHÔI thì chi tiết vẫn ghi bình thường.
    await entriesService.record(
      thongKe,
      'lsx1',
      record({
        stage: 'phoi',
        entries: [{ component_id: 'p1', qty: 10, defect_qty: 0 }],
      }),
    )
    expect(entriesRepo.insertMany).toHaveBeenCalled()
  })

  it('ghi vượt số được BÀN GIAO cho tổ → KHÔNG chặn, trả warning (0090)', async () => {
    // Tổ d-han được giao 60, đã dùng 50 → còn 10; ghi thêm 30 là vượt 20.
    // (Tổng cần 100, sau khi ghi = 80 → không dính cảnh báo vượt tổng cần.)
    vi.mocked(transfersRepo.listRawByLsx).mockResolvedValue([
      {
        component_id: 'c1',
        stage: 'han',
        team_department_id: 'd-han',
        direction: 'issue',
        qty: 60,
      } as never,
    ])
    vi.mocked(entriesRepo.listByLsx).mockResolvedValue([
      {
        component_id: 'c1',
        stage: 'han',
        team_department_id: 'd-han',
        qty: 50,
        defect_qty: 0,
      } as never,
    ])
    const { warnings } = await entriesService.record(thongKe, 'lsx1', record())
    expect(warnings.length).toBe(1)
    expect(warnings[0]).toContain('VƯỢT 20')
    expect(entriesRepo.insertMany).toHaveBeenCalled()
  })

  it('công đoạn SAU vượt số công đoạn TRƯỚC → vẫn ghi, KHÔNG cảnh báo (gỡ 17/12/2026)', async () => {
    // Lộ trình dòng: phôi → hàn. Phôi mới xong 20 mà ghi hàn 30.
    // final_stage do NGƯỜI khai → chi tiết không bị gộp vào cụm mặc nhiên,
    // vẫn được ghi ở hàn (27/08 — lib/default-assembly).
    vi.mocked(componentsRepo.listByLsx).mockResolvedValue([
      { ...COMP, final_stage: 'han' },
    ] as never)
    vi.mocked(jobsRepo.listByLsx).mockResolvedValue([
      { ...JOB_HAN, id: 'j0', stage: 'phoi', seq: 0 },
      { ...JOB_HAN, seq: 1 },
    ] as never)
    vi.mocked(entriesRepo.listByLsx).mockResolvedValue([
      {
        component_id: 'c1',
        stage: 'phoi',
        team_department_id: 'd-phoi',
        qty: 20,
        defect_qty: 0,
      } as never,
    ])
    const { warnings } = await entriesService.record(thongKe, 'lsx1', record())
    expect(warnings).toEqual([])
    expect(entriesRepo.insertMany).toHaveBeenCalled()
  })

  it('công đoạn sau ≤ công đoạn trước → im lặng', async () => {
    vi.mocked(componentsRepo.listByLsx).mockResolvedValue([
      { ...COMP, final_stage: 'han' },
    ] as never)
    vi.mocked(jobsRepo.listByLsx).mockResolvedValue([
      { ...JOB_HAN, id: 'j0', stage: 'phoi', seq: 0 },
      { ...JOB_HAN, seq: 1 },
    ] as never)
    vi.mocked(entriesRepo.listByLsx).mockResolvedValue([
      {
        component_id: 'c1',
        stage: 'phoi',
        team_department_id: 'd-phoi',
        qty: 30,
        defect_qty: 0,
      } as never,
    ])
    const { warnings } = await entriesService.record(thongKe, 'lsx1', record())
    expect(warnings).toEqual([])
  })

  it('kg bỏ trống → backflush ĐM × SL; ghi đè thì giữ nguyên (0090)', async () => {
    vi.mocked(componentsRepo.listByLsx).mockResolvedValue([
      { ...COMP, dm_kg: 0.6 },
    ] as never)
    await entriesService.record(thongKe, 'lsx1', record())
    expect(entriesRepo.insertMany).toHaveBeenCalledWith([
      expect.objectContaining({ kg: 18 }), // 0.6 × 30
    ])
    await entriesService.record(
      thongKe,
      'lsx1',
      record({ entries: [{ component_id: 'c1', qty: 30, defect_qty: 0, kg: 20 }] }),
    )
    expect(entriesRepo.insertMany).toHaveBeenLastCalledWith([
      expect.objectContaining({ kg: 20 }),
    ])
  })

  it('chi tiết không thuộc lệnh → 400', async () => {
    await expect(
      entriesService.record(
        thongKe,
        'lsx1',
        record({ entries: [{ component_id: 'c-la', qty: 1, defect_qty: 0 }] }),
      ),
    ).rejects.toMatchObject({ status: 400 })
  })

  it('LSX chưa duyệt → 400', async () => {
    vi.mocked(productionRepo.findById).mockResolvedValue({
      ...LSX,
      status: 'pending_approval',
    } as never)
    await expect(entriesService.record(thongKe, 'lsx1', record())).rejects.toMatchObject({
      status: 400,
    })
  })
})

describe('entriesService.deleteEntry', () => {
  const ENTRY = {
    id: 'e1',
    production_order_id: 'lsx1',
    team_department_id: 'd-han',
    entry_date: '2026-07-24',
    created_by: 'u-tk',
  }

  it('người tạo xoá được (chốt sổ ngày đã gỡ 08/12/2026)', async () => {
    vi.mocked(entriesRepo.findById).mockResolvedValue(ENTRY as never)
    await entriesService.deleteEntry(thongKe, 'e1')
    expect(entriesRepo.delete).toHaveBeenCalledWith('e1')
  })

  it('người khác (không phải QL) → 403', async () => {
    vi.mocked(entriesRepo.findById).mockResolvedValue({
      ...ENTRY,
      created_by: 'ai-do',
    } as never)
    await expect(entriesService.deleteEntry(thongKe, 'e1')).rejects.toMatchObject({
      status: 403,
    })
  })
})

describe('entriesService.board — bảng nhập toàn xưởng theo công đoạn (GĐ2)', () => {
  it('gom LỆNH → SP → chi tiết theo khoảng công đoạn + số đã ghi trong NGÀY', async () => {
    vi.mocked(productionRepo.listActive).mockResolvedValue([
      { ...LSX, customer_name: 'KH TEST', ship_date: null },
    ] as never)
    vi.mocked(entriesRepo.listByLsx).mockResolvedValue([
      {
        component_id: 'c1',
        stage: 'han',
        entry_date: '2026-07-24',
        qty: 5,
        defect_qty: 1,
        kg: null,
      },
      {
        component_id: 'c1',
        stage: 'han',
        entry_date: '2026-07-23',
        qty: 7,
        defect_qty: 0,
        kg: null,
      },
    ] as never)
    const b = await entriesService.board(admin, '2026-07-24')
    expect(b.lsx).toHaveLength(1)
    const p = b.lsx[0].products[0]
    expect(p.product_code).toBe('SP1')
    const c = p.components[0]
    // Lộ trình dòng = jobs ([han]) → chỉ công đoạn đó xuất hiện.
    expect(Object.keys(c.stages)).toEqual(['han'])
    expect(c.stages['han'].done).toBe(12)
    expect(c.total_needed).toBe(100)
    // "Hôm nay" chỉ đếm đúng ngày đang mở.
    expect(c.today['han']).toEqual({ qty: 5, defect: 1 })
  })

  it('SP chưa định hình chi tiết → không chiếm dòng trong bảng nhập', async () => {
    vi.mocked(productionRepo.listActive).mockResolvedValue([
      { ...LSX, customer_name: 'KH TEST', ship_date: null },
    ] as never)
    vi.mocked(componentsRepo.listByLsx).mockResolvedValue([] as never)
    const b = await entriesService.board(admin, '2026-07-24')
    expect(b.lsx[0].products).toHaveLength(0)
  })
})

describe('entriesService.record — guard ngày + tổ (25/08)', () => {
  it('ngày TƯƠNG LAI → 400', async () => {
    await expect(
      entriesService.record(thongKe, 'lsx1', record({ entry_date: '2999-01-01' })),
    ).rejects.toMatchObject({ status: 400 })
    expect(entriesRepo.insertMany).not.toHaveBeenCalled()
  })

  it('không tổ (và người ghi không thuộc phòng nào) → 400', async () => {
    await expect(
      entriesService.record(admin, 'lsx1', record({ team_department_id: null })),
    ).rejects.toMatchObject({ status: 400 })
    expect(entriesRepo.insertMany).not.toHaveBeenCalled()
  })

  it('không truyền tổ nhưng người ghi CÓ phòng → rơi về phòng của họ (như cũ)', async () => {
    await entriesService.record(thongKe, 'lsx1', record({ team_department_id: null }))
    expect(entriesRepo.insertMany).toHaveBeenCalledWith([
      expect.objectContaining({ team_department_id: 'd-tk' }),
    ])
  })
})

describe('entriesService — PHIẾU BÁO SẢN LƯỢNG (0172)', () => {
  it('record: lập phiếu trước, dòng gắn doc_id, trả số phiếu', async () => {
    const res = await entriesService.record(thongKe, 'lsx1', record())
    expect(res.doc_no).toBe('PBS-2026-0001')
    expect(entryDocsRepo.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        doc_no: 'PBS-2026-0001',
        production_order_id: 'lsx1',
        stage: 'han',
        team_department_id: 'd-han',
        entry_date: '2026-07-24',
      }),
    )
    expect(entriesRepo.insertMany).toHaveBeenCalledWith([
      expect.objectContaining({ doc_id: 'doc1' }),
    ])
  })

  it('deleteDoc: người lập xoá được — xoá DÒNG trước rồi HEADER', async () => {
    vi.mocked(entryDocsRepo.findById).mockResolvedValue({
      id: 'doc1',
      doc_no: 'PBS-2026-0001',
      production_order_id: 'lsx1',
      team_department_id: 'd-han',
      entry_date: '2026-07-24',
      created_by: 'u-tk',
    } as never)
    await entriesService.deleteDoc(thongKe, 'doc1')
    expect(entriesRepo.deleteByDoc).toHaveBeenCalledWith('doc1')
    expect(entryDocsRepo.delete).toHaveBeenCalledWith('doc1')
  })

  it('deleteDoc: không phải người lập / QL → 403', async () => {
    vi.mocked(entryDocsRepo.findById).mockResolvedValue({
      id: 'doc1',
      team_department_id: null,
      created_by: 'ai-do-khac',
    } as never)
    await expect(entriesService.deleteDoc(thongKe, 'doc1')).rejects.toMatchObject({
      status: 403,
    })
    expect(entryDocsRepo.delete).not.toHaveBeenCalled()
  })

  it('submitDoc: phiếu NHÁP → chính thức, người chốt là người bấm (27/08)', async () => {
    vi.mocked(entryDocsRepo.findById).mockResolvedValue({
      id: 'doc1',
      status: 'nhap',
      created_by: 'u-tk',
      team_department_id: 'd-han',
      entry_date: '2026-07-24',
      production_order_id: 'lsx1',
      worker_count: 6,
      hours_per_worker: 8,
    } as never)
    await entriesService.submitDoc(thongKe, 'doc1')
    expect(entryDocsRepo.patch).toHaveBeenCalledWith(
      'doc1',
      expect.objectContaining({ status: 'da_xac_nhan', confirmed_by: 'u-tk' }),
    )
  })

  it('submitDoc: nháp đời cũ chưa có giờ công VẪN vào sổ (08/12); gửi kèm giờ công thì ghi cả hai', async () => {
    vi.mocked(entryDocsRepo.findById).mockResolvedValue({
      id: 'doc1',
      status: 'nhap',
      created_by: 'u-tk',
      team_department_id: 'd-han',
      entry_date: '2026-07-24',
      production_order_id: 'lsx1',
      shift: null,
      worker_count: null,
      hours_per_worker: null,
    } as never)
    await entriesService.submitDoc(thongKe, 'doc1')
    expect(entryDocsRepo.patch).toHaveBeenCalledWith(
      'doc1',
      expect.objectContaining({
        status: 'da_xac_nhan',
        confirmed_by: 'u-tk',
        worker_count: null,
        hours_per_worker: null,
      }),
    )
    // Giờ công gõ SAI thì vẫn đá.
    vi.mocked(entryDocsRepo.patch).mockClear()
    await expect(
      entriesService.submitDoc(thongKe, 'doc1', { worker_count: 2.5 }),
    ).rejects.toMatchObject({ status: 400, message: expect.stringContaining('Giờ công') })
    expect(entryDocsRepo.patch).not.toHaveBeenCalled()

    await entriesService.submitDoc(thongKe, 'doc1', {
      shift: 1,
      worker_count: 4,
      hours_per_worker: 7,
    })
    expect(entryDocsRepo.patch).toHaveBeenCalledWith(
      'doc1',
      expect.objectContaining({
        status: 'da_xac_nhan',
        shift: 1,
        worker_count: 4,
        hours_per_worker: 7,
      }),
    )
  })

  // Chủ dự án chốt 08/12/2026: bỏ nháp. Đo 07/12 — 16 / 17 phiếu thống kê tự gõ
  // kẹt ở 'nhap' vì thiếu giờ công, 15.794 SP không vào Sổ công đoạn / Báo cáo.
  it('record: GHI LÀ VÀO SỔ — thiếu giờ công vẫn lập phiếu CHÍNH THỨC, người chốt là người ghi', async () => {
    await entriesService.record(thongKe, 'lsx1', record())
    expect(entryDocsRepo.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'da_xac_nhan',
        confirmed_by: 'u-tk',
        confirmed_at: expect.any(String),
        worker_count: null,
        hours_per_worker: null,
      }),
    )
  })

  it('record: client cũ còn gửi submit:false ("Lưu nháp") cũng vào sổ — không sinh nháp nữa', async () => {
    await entriesService.record(
      thongKe,
      'lsx1',
      record({ submit: false, worker_count: 6 }) as never,
    )
    expect(entryDocsRepo.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'da_xac_nhan',
        worker_count: 6,
        hours_per_worker: null,
      }),
    )
  })

  it('record: giờ công ghi một lần trên ĐẦU PHIẾU, không lên dòng', async () => {
    await entriesService.record(
      thongKe,
      'lsx1',
      record({ shift: 2, worker_count: 4, hours_per_worker: 7 }),
    )
    expect(entryDocsRepo.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'da_xac_nhan',
        shift: 2,
        worker_count: 4,
        hours_per_worker: 7,
      }),
    )
    const lines = vi.mocked(entriesRepo.insertMany).mock.calls[0][0]
    expect(lines[0]).not.toHaveProperty('worker_count')
  })

  it('record: tổ đã có phiếu cùng ngày · ca · công đoạn mang giờ công → cảnh báo, vẫn ghi', async () => {
    vi.mocked(entryDocsRepo.listByDate).mockResolvedValue([
      {
        doc_no: 'PBS-2026-0007',
        team_department_id: 'd-han',
        stage: 'han',
        shift: 1,
        labor_hours: 48,
      },
    ] as never)
    const res = await entriesService.record(
      thongKe,
      'lsx1',
      record({ shift: 1, worker_count: 6, hours_per_worker: 8 }),
    )
    expect(res.warnings.join(' ')).toContain('PBS-2026-0007 (48 giờ công)')
    expect(entryDocsRepo.insert).toHaveBeenCalled()
  })

  // ── GHI THÊM CỘNG VÀO PHIẾU ĐÃ CÓ (08/12/2026, Q2) ──────────────────────
  it('record: chưa có phiếu cùng khoá → lập phiếu mới, cong_vao = false', async () => {
    const res = await entriesService.record(thongKe, 'lsx1', record({ shift: 1 }))
    expect(entryDocsRepo.listPhieuSan).toHaveBeenCalledWith({
      from: '2026-07-24',
      to: '2026-07-24',
      stage: 'han',
      lsxId: 'lsx1',
      teamId: 'd-han',
    })
    expect(entryDocsRepo.insert).toHaveBeenCalledTimes(1)
    expect(res).toMatchObject({ doc_no: 'PBS-2026-0001', cong_vao: false, so_dong: 1 })
  })

  it('record: đã có phiếu cùng ngày · lệnh · công đoạn · tổ · ca → dòng vào phiếu đó, không cấp số mới', async () => {
    vi.mocked(entryDocsRepo.listPhieuSan).mockResolvedValue([phieuSan()] as never)
    const res = await entriesService.record(thongKe, 'lsx1', record({ shift: 1 }))
    expect(entryDocsRepo.nextDocNo).not.toHaveBeenCalled()
    expect(entryDocsRepo.insert).not.toHaveBeenCalled()
    expect(entryDocsRepo.patch).not.toHaveBeenCalled()
    const lines = vi.mocked(entriesRepo.insertMany).mock.calls[0][0]
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({ doc_id: 'doc-cu', qty: 30, created_by: 'u-tk' })
    expect(res).toMatchObject({ doc_no: 'PBS-2026-1111', cong_vao: true, so_dong: 1 })
  })

  it('record: khác ca → phiếu riêng', async () => {
    vi.mocked(entryDocsRepo.listPhieuSan).mockResolvedValue([phieuSan()] as never)
    const res = await entriesService.record(thongKe, 'lsx1', record({ shift: 2 }))
    expect(entryDocsRepo.insert).toHaveBeenCalledTimes(1)
    expect(res.cong_vao).toBe(false)
  })

  it('record: phiếu nhập bù từ Excel không nhận dòng gõ tay', async () => {
    vi.mocked(entryDocsRepo.listPhieuSan).mockResolvedValue([
      phieuSan({ nhap_bu: true }),
    ] as never)
    const res = await entriesService.record(thongKe, 'lsx1', record({ shift: 1 }))
    expect(entryDocsRepo.insert).toHaveBeenCalledTimes(1)
    expect(res.cong_vao).toBe(false)
  })

  it('record: lượt NHẬP BÙ luôn lập phiếu riêng, không tìm phiếu để cộng', async () => {
    vi.mocked(entryDocsRepo.listPhieuSan).mockResolvedValue([phieuSan()] as never)
    const res = await entriesService.record(thongKe, 'lsx1', record(), {
      nhapBu: true,
    })
    expect(entryDocsRepo.listPhieuSan).not.toHaveBeenCalled()
    expect(entryDocsRepo.insert).toHaveBeenCalledWith(
      expect.objectContaining({ nhap_bu: true }),
    )
    expect(res.cong_vao).toBe(false)
  })

  it('record: phiếu đích chưa có giờ công → nhận giờ công vừa gõ', async () => {
    vi.mocked(entryDocsRepo.listPhieuSan).mockResolvedValue([phieuSan()] as never)
    const res = await entriesService.record(
      thongKe,
      'lsx1',
      record({ shift: 1, worker_count: 2, hours_per_worker: 4 }),
    )
    expect(entryDocsRepo.patch).toHaveBeenCalledWith('doc-cu', {
      worker_count: 2,
      hours_per_worker: 4,
    })
    expect(res.warnings).toEqual([])
  })

  it('record: phiếu đích ĐÃ có giờ công, gõ số khác → không đè, không cộng, nói ra', async () => {
    vi.mocked(entryDocsRepo.listPhieuSan).mockResolvedValue([
      phieuSan({ doc_no: 'PBS-2026-1128', worker_count: 1, hours_per_worker: 3 }),
    ] as never)
    // Chính phiếu đích nằm trong sổ ngày — không được tự cảnh báo "đã có phiếu khác".
    vi.mocked(entryDocsRepo.listByDate).mockResolvedValue([
      {
        id: 'doc-cu',
        doc_no: 'PBS-2026-1128',
        team_department_id: 'd-han',
        stage: 'han',
        shift: 1,
        labor_hours: 3,
      },
    ] as never)
    const res = await entriesService.record(
      thongKe,
      'lsx1',
      record({ shift: 1, worker_count: 1, hours_per_worker: 7 }),
    )
    expect(entryDocsRepo.patch).not.toHaveBeenCalled()
    expect(res.warnings).toHaveLength(1)
    expect(res.warnings[0]).toContain('KHÔNG ghi vào')
    expect(res.warnings[0]).toContain('PBS-2026-1128 đã có 1 CN × 3 giờ = 3 giờ công')
    expect(res.cong_vao).toBe(true)
  })

  it('record: ghi chú lượt ghi thêm nối sau ghi chú của phiếu', async () => {
    vi.mocked(entryDocsRepo.listPhieuSan).mockResolvedValue([
      phieuSan({ note: 'máy 2 hỏng' }),
    ] as never)
    await entriesService.record(thongKe, 'lsx1', record({ shift: 1, note: 'ca chiều' }))
    expect(entryDocsRepo.patch).toHaveBeenCalledWith('doc-cu', {
      note: 'máy 2 hỏng · ca chiều',
    })
  })

  it('record: đọc phiếu ứng viên hỏng → dừng, không ghi dòng nào', async () => {
    vi.mocked(entryDocsRepo.listPhieuSan).mockRejectedValue(new Error('timeout'))
    await expect(
      entriesService.record(thongKe, 'lsx1', record({ shift: 1 })),
    ).rejects.toThrow('timeout')
    expect(entryDocsRepo.insert).not.toHaveBeenCalled()
    expect(entriesRepo.insertMany).not.toHaveBeenCalled()
  })

  it('record: giờ công gõ sai (số người lẻ) → 400, không lập phiếu', async () => {
    await expect(
      entriesService.record(thongKe, 'lsx1', record({ worker_count: 2.5 })),
    ).rejects.toMatchObject({ status: 400 })
    expect(entryDocsRepo.insert).not.toHaveBeenCalled()
  })

  it('submitDoc: phiếu đã chính thức → 400; người ngoài → 403', async () => {
    vi.mocked(entryDocsRepo.findById).mockResolvedValue({
      id: 'doc1',
      status: 'da_xac_nhan',
      created_by: 'u-tk',
      team_department_id: null,
      production_order_id: 'lsx1',
    } as never)
    await expect(entriesService.submitDoc(thongKe, 'doc1')).rejects.toMatchObject({
      status: 400,
    })
    vi.mocked(entryDocsRepo.findById).mockResolvedValue({
      id: 'doc1',
      status: 'nhap',
      created_by: 'ai-do-khac',
      team_department_id: null,
      production_order_id: 'lsx1',
    } as never)
    await expect(entriesService.submitDoc(thongKe, 'doc1')).rejects.toMatchObject({
      status: 403,
    })
    expect(entryDocsRepo.patch).not.toHaveBeenCalled()
  })
})

describe('entriesService.summary — cụm mặc nhiên (27/08, lib/default-assembly)', () => {
  const flat = (id: string, name: string, qtyPerUnit: number) => ({
    id,
    production_order_id: 'lsx1',
    production_order_line_id: 'line1',
    kind: 'part',
    cluster: null,
    name,
    group_code: 'FRAME',
    qty_per_unit: qtyPerUnit,
    qty_per_assembly: null,
    first_stage: null,
    final_stage: null,
    dm_kg: null,
    pcs_per_bar: null,
  })

  it('BOM phẳng: chi tiết dừng ở phôi, dòng cụm ảo đếm theo BỘ từ hàn trở đi', async () => {
    vi.mocked(componentsRepo.listByLsx).mockResolvedValue([
      flat('p1', 'CHÂN', 4),
      flat('p2', 'TỰA', 2),
    ] as never)
    vi.mocked(jobsRepo.listByLsx).mockResolvedValue([]) // chưa lên kế hoạch
    const en = (comp: string, stage: string, qty: number, defect = 0) => ({
      component_id: comp,
      stage,
      entry_date: '2026-07-24',
      qty,
      defect_qty: defect,
      kg: null,
    })
    // Sổ cũ ghi theo CHI TIẾT ở hàn (dữ liệu chuyển tiếp) — cụm ảo phải suy
    // được từ số đó: min(floor(40×50/200)=10, floor(30×50/100)=15) = 10 bộ.
    vi.mocked(entriesRepo.listByLsx).mockResolvedValue([
      en('p1', 'phoi', 200),
      en('p1', 'han', 40),
      en('p2', 'han', 30, 2),
    ] as never)

    const s = await entriesService.summary(admin, 'lsx1')
    const p1 = s.components.find((c) => c.id === 'p1')!
    expect(p1.allowed_stages).toEqual(['phoi'])
    expect(p1.summary.stages.map((x) => x.stage)).toEqual(['phoi'])

    const asm = s.components.find((c) => c.id === 'default-asm:line1')!
    expect(asm.is_virtual).toBe(true)
    expect(asm.kind).toBe('assembly')
    expect(asm.total_needed).toBe(50)
    expect(asm.allowed_stages).toEqual(['han', 'nguoi', 'son'])
    const han = asm.summary.stages.find((x) => x.stage === 'han')!
    expect(han.done).toBe(10)
    expect(han.defect).toBe(2)

    // Đồng bộ SP: cụm chưa qua SƠN → 0 bộ; phôi xong không được đếm là xong SP.
    expect(s.synced_by_line[0].synced_sets).toBe(0)
  })

  it('lệnh có cụm THẬT → không sinh cụm ảo, mọi thứ theo 0088', async () => {
    vi.mocked(componentsRepo.listByLsx).mockResolvedValue([
      { ...flat('p1', 'CHÂN', 4), final_stage: 'phoi' },
      {
        ...flat('asm1', 'CỤM KHUNG', 1),
        kind: 'assembly',
        first_stage: 'han',
        final_stage: 'son',
      },
    ] as never)
    vi.mocked(jobsRepo.listByLsx).mockResolvedValue([])
    const s = await entriesService.summary(admin, 'lsx1')
    // Không sinh CỤM MẶC NHIÊN. (Dòng thành phẩm vẫn có — nó thuộc chặng sau
    // sơn, độc lập với chuyện lệnh khai cụm hay không; xem finish-stages.)
    expect(s.components.some((c) => c.id.startsWith('default-asm:'))).toBe(false)
    const asm = s.components.find((c) => c.id === 'asm1')!
    // Cụm thật kế thừa nhóm FRAME → lộ trình suy được, cắt từ hàn.
    expect(asm.summary.stages.map((x) => x.stage)).toEqual(['han', 'nguoi', 'son'])
  })
})

describe('entriesService.summary — chặng thành phẩm (18/09, lib/finish-stages)', () => {
  const flat = (id: string, name: string, qtyPerUnit: number) => ({
    id,
    production_order_id: 'lsx1',
    production_order_line_id: 'line1',
    kind: 'part',
    cluster: null,
    name,
    group_code: 'FRAME',
    qty_per_unit: qtyPerUnit,
    qty_per_assembly: null,
    first_stage: null,
    final_stage: null,
    dm_kg: null,
    pcs_per_bar: null,
  })

  it('mọi dòng SP có một dòng "Thành phẩm" ảo, đơn vị THEO DÒNG LỆNH, cần = SL đặt', async () => {
    vi.mocked(componentsRepo.listByLsx).mockResolvedValue([
      flat('p1', 'CHÂN', 4),
    ] as never)
    vi.mocked(jobsRepo.listByLsx).mockResolvedValue([])
    vi.mocked(entriesRepo.listByLsx).mockResolvedValue([] as never)

    const s = await entriesService.summary(admin, 'lsx1')
    const fin = s.components.find((c) => c.id === 'finish:line1')!
    expect(fin.is_virtual).toBe(true)
    expect(fin.kind).toBe('assembly')
    // Dòng lệnh trong fixture mang đơn vị 'cái' → dòng thành phẩm phải theo
    // nó. Trước 19/09 chỗ này ghi cứng 'bộ', sai với 88% dòng lệnh thật.
    expect(fin.unit).toBe('cái')
    expect(fin.total_needed).toBe(50)
    expect(fin.allowed_stages).toEqual(['lap_rap', 'bao_bi', 'dong_goi', 'hoan_thien'])
  })

  it('chưa ai ghi → bốn bước đứng 0 (KHÔNG suy từ chi tiết đã sơn)', async () => {
    vi.mocked(componentsRepo.listByLsx).mockResolvedValue([
      flat('p1', 'CHÂN', 4),
    ] as never)
    vi.mocked(jobsRepo.listByLsx).mockResolvedValue([])
    // Chi tiết sơn xong sạch — nhưng chưa ai lắp ráp thì thành phẩm vẫn là 0.
    vi.mocked(entriesRepo.listByLsx).mockResolvedValue([
      {
        component_id: 'p1',
        stage: 'son',
        entry_date: '2026-07-24',
        qty: 200,
        defect_qty: 0,
        kg: null,
      },
    ] as never)

    const s = await entriesService.summary(admin, 'lsx1')
    const fin = s.components.find((c) => c.id === 'finish:line1')!
    for (const st of fin.summary.stages) expect(st.done).toBe(0)
  })

  it('dòng thành phẩm ĐÃ vật chất hoá → hết dòng ảo, số đọc từ sổ của nó', async () => {
    vi.mocked(componentsRepo.listByLsx).mockResolvedValue([
      flat('p1', 'CHÂN', 4),
      {
        ...flat('fin1', 'Bộ thành phẩm', 1),
        kind: 'assembly',
        group_code: null,
        first_stage: 'lap_rap',
        final_stage: 'hoan_thien',
      },
    ] as never)
    vi.mocked(jobsRepo.listByLsx).mockResolvedValue([])
    vi.mocked(entriesRepo.listByLsx).mockResolvedValue([
      {
        component_id: 'fin1',
        stage: 'dong_goi',
        entry_date: '2026-07-24',
        qty: 12,
        defect_qty: 0,
        kg: null,
      },
    ] as never)

    const s = await entriesService.summary(admin, 'lsx1')
    expect(s.components.some((c) => c.id === 'finish:line1')).toBe(false)
    const fin = s.components.find((c) => c.id === 'fin1')!
    // Không có group_code → nếu thiếu lộ trình ép thì dòng này rơi khỏi mọi tab.
    expect(fin.allowed_stages).toEqual(['lap_rap', 'bao_bi', 'dong_goi', 'hoan_thien'])
    expect(fin.summary.stages.find((x) => x.stage === 'dong_goi')!.done).toBe(12)
  })

  it('đồng bộ SP KHÔNG tính dòng thành phẩm — nó là đầu RA, không phải đầu vào', async () => {
    // Chi tiết xong trọn vòng (200/200 qua tới sơn) → đồng bộ phải là 50 bộ,
    // dù chưa ai lắp ráp bộ nào. Dòng thành phẩm ở đây ĐÃ vật chất hoá và
    // đang đứng 0 — nếu nó lọt vào phép min thì đồng bộ tụt về 0 và mọi màn
    // tiến độ báo xưởng chưa làm gì.
    vi.mocked(componentsRepo.listByLsx).mockResolvedValue([
      { ...flat('p1', 'CHÂN', 4), final_stage: 'son' },
      {
        ...flat('fin1', 'Bộ thành phẩm', 1),
        kind: 'assembly',
        group_code: null,
        first_stage: 'lap_rap',
        final_stage: 'hoan_thien',
      },
    ] as never)
    vi.mocked(jobsRepo.listByLsx).mockResolvedValue([])
    vi.mocked(entriesRepo.listByLsx).mockResolvedValue([
      {
        component_id: 'p1',
        stage: 'son',
        entry_date: '2026-07-24',
        qty: 200,
        defect_qty: 0,
        kg: null,
      },
    ] as never)

    const s = await entriesService.summary(admin, 'lsx1')
    expect(s.synced_by_line[0].synced_sets).toBe(50)
  })

  it('hàng MUA (ngũ kim, lộ trình rỗng) không vào đồng bộ — không thì lệnh xong 100% vẫn 0 bộ', async () => {
    // Lệnh TEST 10/11/2026: 23 dòng vít · bulon không qua công đoạn nào kéo
    // "Đồng bộ 0 / 20" dù mọi công đoạn 100%.
    vi.mocked(componentsRepo.listByLsx).mockResolvedValue([
      { ...flat('p1', 'CHÂN', 4), final_stage: 'son' },
      { ...flat('vit', 'Vít 4x15', 8), group_code: 'NGU_KIM' },
    ] as never)
    vi.mocked(jobsRepo.listByLsx).mockResolvedValue([])
    vi.mocked(entriesRepo.listByLsx).mockResolvedValue([
      {
        component_id: 'p1',
        stage: 'son',
        entry_date: '2026-07-24',
        qty: 200,
        defect_qty: 0,
        kg: null,
      },
    ] as never)

    const s = await entriesService.summary(admin, 'lsx1')
    expect(s.synced_by_line[0].synced_sets).toBe(50)
  })
})
