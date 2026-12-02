import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('./transfer-docs.repo', () => ({
  transferDocsRepo: {
    listByLsxBulk: vi.fn(),
    nextDocNo: vi.fn(),
    insert: vi.fn(),
    insertLines: vi.fn(),
    findById: vi.fn(),
    findByDocNo: vi.fn(),
    listLines: vi.fn(),
    patch: vi.fn(),
    setReceived: vi.fn(),
    setReceivedMany: vi.fn(),
  },
}))
vi.mock('./transfers.repo', () => ({
  transfersRepo: { listRawByLsx: vi.fn(), listRawByLsxBulk: vi.fn() },
}))
vi.mock('./components.repo', () => ({
  componentsRepo: {
    listByLsx: vi.fn(),
    listByLsxBulk: vi.fn(),
    insertOne: vi.fn(),
    setFinalStages: vi.fn(),
  },
}))
vi.mock('./production.repo', () => ({
  productionRepo: { findById: vi.fn(), listActive: vi.fn(), listStages: vi.fn() },
}))
vi.mock('./entries.repo', () => ({
  entriesRepo: { listByLsxWithStatusBulk: vi.fn() },
}))
vi.mock('./jobs.repo', () => ({ jobsRepo: { listByLsx: vi.fn() } }))
vi.mock('./lsx-lines.repo', () => ({
  lsxLinesRepo: { listLines: vi.fn(), listLinesBulk: vi.fn() },
}))
vi.mock('@/modules/core/departments/departments.repo', () => ({
  departmentsRepo: { list: vi.fn() },
}))
vi.mock('@/modules/core/users/users.repo', () => ({
  usersRepo: { displayNamesByIds: vi.fn() },
}))
vi.mock('@/modules/core/rbac/rbac.service', () => ({ assertAction: vi.fn() }))

import { transferDocsService } from './transfer-docs.service'
import { transferDocsRepo } from './transfer-docs.repo'
import { transfersRepo } from './transfers.repo'
import { componentsRepo } from './components.repo'
import { productionRepo } from './production.repo'
import { entriesRepo } from './entries.repo'
import { jobsRepo } from './jobs.repo'
import { lsxLinesRepo } from './lsx-lines.repo'
import { departmentsRepo } from '@/modules/core/departments/departments.repo'
import { usersRepo } from '@/modules/core/users/users.repo'
import { DEFAULT_ASSEMBLY_NAME, defaultAssemblyId } from '@/lib/default-assembly'
import type { User } from '@/modules/core/users/users.repo'

const tk = { id: 'u-tk', role: 'employee', department_id: 'd-han' } as unknown as User

const U = {
  lsx: '11111111-1111-4111-8111-111111111111',
  line: '22222222-2222-4222-8222-222222222222',
  p1: '33333333-3333-4333-8333-333333333333',
  p2: '44444444-4444-4444-8444-444444444444',
  dHan: '55555555-5555-4555-8555-555555555555',
  dNguoi: '66666666-6666-4666-8666-666666666666',
}
const VIRTUAL = defaultAssemblyId(U.line)

const LSX = { id: U.lsx, code: 'LSX-01', status: 'approved' }
const LINE = { id: U.line, product_code: 'GH-01', qty: 10, unit: 'bộ' }
const LINE_SP = LINE
// BOM PHẲNG nhóm khung: p1 cần 4/SP, p2 cần 2/SP; không kế hoạch → lộ trình
// FRAME = phôi → hàn → nguội → sơn; cụm mặc nhiên phủ hàn → sơn.
const part = (id: string, name: string, qty_per_unit: number) => ({
  id,
  production_order_id: U.lsx,
  production_order_line_id: U.line,
  kind: 'part' as const,
  cluster: null,
  name,
  group_code: 'FRAME',
  unit: 'cái',
  qty_per_unit,
  dm_kg: null,
  pcs_per_bar: null,
  first_stage: null,
  final_stage: null,
  stages: null,
})
const official = (component_id: string, stage: string, qty: number) => ({
  component_id,
  stage,
  qty,
  doc_status: 'da_xac_nhan',
})

const createInput = (lines: { component_id: string; qty: number }[]) => ({
  production_order_id: U.lsx,
  from_stage: 'han',
  from_team_id: U.dHan,
  to_stage: 'nguoi',
  to_team_id: U.dNguoi,
  entry_date: '2026-11-06',
  note: null,
  lines,
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(productionRepo.findById).mockResolvedValue(LSX as never)
  vi.mocked(productionRepo.listStages).mockResolvedValue([
    { code: 'phoi', label: 'Phôi' },
    { code: 'han', label: 'Hàn' },
    { code: 'nguoi', label: 'Nguội' },
    { code: 'son', label: 'Sơn' },
  ] as never)
  vi.mocked(componentsRepo.listByLsx).mockResolvedValue([
    part(U.p1, 'Chân', 4),
    part(U.p2, 'Mê', 2),
  ] as never)
  vi.mocked(lsxLinesRepo.listLines).mockResolvedValue([LINE] as never)
  vi.mocked(jobsRepo.listByLsx).mockResolvedValue([])
  // Tổ Hàn đã ghi: 40 chân (= 10 bộ), 10 mê (= 5 bộ) → cụm suy 5 bộ.
  vi.mocked(entriesRepo.listByLsxWithStatusBulk).mockResolvedValue([
    official(U.p1, 'phoi', 40),
    official(U.p2, 'phoi', 20),
    official(U.p1, 'han', 40),
    official(U.p2, 'han', 10),
  ] as never)
  vi.mocked(transferDocsRepo.listByLsxBulk).mockResolvedValue([])
  vi.mocked(transfersRepo.listRawByLsx).mockResolvedValue([])
  vi.mocked(departmentsRepo.list).mockResolvedValue([
    { id: U.dHan, name: 'Tổ Hàn', workspace_id: 'production' },
    { id: U.dNguoi, name: 'Tổ Nguội', workspace_id: 'production' },
  ] as never)
  vi.mocked(transferDocsRepo.nextDocNo).mockResolvedValue('PGT-0001')
  vi.mocked(transferDocsRepo.insert).mockResolvedValue({
    id: 'doc1',
    doc_no: 'PGT-0001',
  } as never)
  vi.mocked(componentsRepo.insertOne).mockResolvedValue('asm-new')
})

describe('transferDocsService.source — cụm mặc nhiên giao được trước lượt ghi đầu (06/11/2026)', () => {
  it('tại hàn: bày cụm mặc nhiên với xong SUY từ sổ chi tiết (min chi tiết chậm nhất)', async () => {
    const rows = await transferDocsService.source(tk, U.lsx, 'han')
    expect(rows).toEqual([
      expect.objectContaining({
        component_id: VIRTUAL,
        name: DEFAULT_ASSEMBLY_NAME,
        kind: 'assembly',
        unit: 'bộ',
        product_code: 'GH-01',
        done: 5,
        shipped: 0,
        on_hand: 5,
        next_stage: 'nguoi',
        virtual: true,
      }),
    ])
  })

  it('tại phôi: chi tiết bị gộp có "đến" = hàn (lộ trình riêng bị cắt không có nghĩa là hết)', async () => {
    const rows = await transferDocsService.source(tk, U.lsx, 'phoi')
    expect(rows.map((r) => [r.component_id, r.done, r.next_stage])).toEqual([
      [U.p1, 40, 'han'],
      [U.p2, 20, 'han'],
    ])
  })

  it('cụm THẬT: chi tiết hết lộ trình riêng ở phôi có "đến" = công đoạn đầu của cụm cùng tên (02/12/2026)', async () => {
    vi.mocked(componentsRepo.listByLsx).mockResolvedValue([
      {
        ...part('asm-1', 'Cụm chân', 1),
        kind: 'assembly',
        cluster: 'Cụm chân',
        stages: ['han', 'nguoi'],
      },
      { ...part(U.p1, 'Chân', 4), cluster: 'cụm chân', stages: ['phoi'] },
      { ...part(U.p2, 'Giằng rời', 2), stages: ['phoi'] },
    ] as never)
    const rows = await transferDocsService.source(tk, U.lsx, 'phoi')
    expect(rows.map((r) => [r.component_id, r.next_stage])).toEqual([
      [U.p1, 'han'],
      [U.p2, null],
    ])
  })
})

describe('transferDocsService.create — vật chất hoá cụm mặc nhiên lúc lập phiếu', () => {
  it('giao cụm ảo: sinh dòng thật, phiếu trỏ id thật, cảnh báo vượt tồn tính trên số SUY', async () => {
    const r = await transferDocsService.create(
      tk,
      createInput([{ component_id: VIRTUAL, qty: 6 }]),
    )
    expect(r.doc_no).toBe('PGT-0001')
    expect(r.warnings).toEqual([
      `${DEFAULT_ASSEMBLY_NAME}: giao 6 nhưng tồn tại Hàn chỉ 5 (xong 5 − đã giao 0)`,
    ])
    expect(componentsRepo.insertOne).toHaveBeenCalledWith(
      expect.objectContaining({
        production_order_line_id: U.line,
        kind: 'assembly',
        first_stage: 'han',
        final_stage: 'son',
      }),
    )
    expect(componentsRepo.setFinalStages).toHaveBeenCalledWith([
      { id: U.p1, final_stage: 'phoi' },
      { id: U.p2, final_stage: 'phoi' },
    ])
    expect(transferDocsRepo.insertLines).toHaveBeenCalledWith([
      expect.objectContaining({
        component_id: 'asm-new',
        stage: 'nguoi',
        team_department_id: U.dNguoi,
        direction: 'issue',
        qty: 6,
        doc_id: 'doc1',
      }),
    ])
  })

  it('dòng thật không qua công đoạn giao → 400 nói tên dòng; id lạ → 400', async () => {
    await expect(
      transferDocsService.create(tk, createInput([{ component_id: U.p1, qty: 1 }])),
    ).rejects.toMatchObject({ status: 400, message: expect.stringContaining('"Chân"') })
    await expect(
      transferDocsService.create(
        tk,
        createInput([{ component_id: '77777777-7777-4777-8777-777777777777', qty: 1 }]),
      ),
    ).rejects.toMatchObject({ status: 400 })
    expect(transferDocsRepo.insert).not.toHaveBeenCalled()
  })
})

describe('B1 lập phiếu trang riêng (02/12/2026)', () => {
  it('ghi người giao / nhận + ghi chú dòng; giao ngoài lộ trình chỉ cảnh báo', async () => {
    // Hàn → Sơn (bỏ Nguội): cụm mặc nhiên có lộ trình hàn → nguội → sơn.
    const r = await transferDocsService.create(tk, {
      ...createInput([{ component_id: VIRTUAL, qty: 5, note: ' tổ đếm lại ' }] as never),
      to_stage: 'son',
      giver_name: ' Đồng Văn Đạt ',
      receiver_name: '',
    })
    expect(r.warnings).toEqual([
      '1 dòng không đi tiếp sang Sơn ngay sau Hàn (ngoài lộ trình)',
    ])
    const head = vi.mocked(transferDocsRepo.insert).mock.calls[0][0]
    expect(head).toMatchObject({ giver_name: 'Đồng Văn Đạt' })
    // Không có chữ thì KHÔNG gửi cột — lập được cả khi 0310 chưa áp.
    expect(head).not.toHaveProperty('receiver_name')
    expect(transferDocsRepo.insertLines).toHaveBeenCalledWith([
      expect.objectContaining({ stage: 'son', note: 'tổ đếm lại' }),
    ])
  })

  it('nguồn có "cần" theo định mức × SL dòng SP', async () => {
    const rows = await transferDocsService.source(tk, U.lsx, 'phoi')
    expect(rows.map((x) => [x.name, x.need])).toEqual([
      ['Chân', 40],
      ['Mê', 20],
    ])
  })

  it('lapPhieuMeta: tổ trưởng là tài khoản "Thống kê …" không làm mặc định người giao', async () => {
    vi.mocked(productionRepo.listActive).mockResolvedValue([
      { id: U.lsx, code: 'LSX-01', customer_name: 'K', ship_date: null },
    ] as never)
    vi.mocked(departmentsRepo.list).mockResolvedValue([
      {
        id: U.dHan,
        name: 'Tổ Hàn',
        workspace_id: 'production',
        stage_code: 'han',
        head_user_id: 'u1',
      },
      {
        id: U.dNguoi,
        name: 'Tổ May',
        workspace_id: 'production',
        stage_code: 'nguoi',
        head_user_id: 'u2',
      },
    ] as never)
    vi.mocked(usersRepo.displayNamesByIds).mockResolvedValue(
      new Map([
        ['u1', 'Đồng Văn Đạt'],
        ['u2', 'Thống kê Tổ May'],
      ]),
    )
    const m = await transferDocsService.lapPhieuMeta(tk, { lsxId: U.lsx })
    expect(m.teams.map((t) => [t.name, t.head])).toEqual([
      ['Tổ Hàn', 'Đồng Văn Đạt'],
      ['Tổ May', null],
    ])
    // tk thuộc phòng ngoài xưởng → không có tổ của tôi
    expect(m.me).toBeNull()
    expect(m.lsx_chon).toBe(U.lsx)
  })
})

describe('B2 nhận hộ + chi tiết (02/12/2026)', () => {
  const DOC = {
    id: 'doc9',
    doc_no: 'PGT-0009',
    production_order_id: U.lsx,
    from_stage: 'han',
    from_team_id: U.dHan,
    to_stage: 'nguoi',
    to_team_id: U.dNguoi,
    entry_date: '2026-12-02',
    status: 'da_giao',
    note: null,
    cancel_reason: null,
    reverses_doc_id: null,
    created_by: 'u-tk',
    created_at: '2026-12-02T01:00:00Z',
    received_by: null,
    received_at: null,
    giver_name: 'Đạt',
    receiver_name: null,
  }
  const LINE = {
    id: 't1',
    component_id: U.p1,
    qty: 10,
    received_qty: null,
    diff_reason: null,
    note: null,
  }
  beforeEach(() => {
    vi.mocked(transferDocsRepo.findById).mockResolvedValue(DOC as never)
    vi.mocked(transferDocsRepo.findByDocNo).mockResolvedValue(DOC as never)
    vi.mocked(transferDocsRepo.listLines).mockResolvedValue([LINE] as never)
  })

  it('người ngoài tổ nhận: không ghi tên → 400; ghi tên → nhận và lưu tên người nhận', async () => {
    // tk thuộc d-han, phiếu về Tổ Nguội → nhận hộ.
    await expect(
      transferDocsService.act(tk, 'doc9', { action: 'nhan' }),
    ).rejects.toMatchObject({ status: 400, message: expect.stringContaining('Nhận hộ') })
    expect(transferDocsRepo.patch).not.toHaveBeenCalled()

    await transferDocsService.act(tk, 'doc9', { action: 'nhan', receiver_name: ' Alex ' })
    expect(transferDocsRepo.patch).toHaveBeenCalledWith(
      'doc9',
      expect.objectContaining({ status: 'da_nhan', receiver_name: 'Alex' }),
    )
  })

  it('người của tổ nhận: không bắt tên', async () => {
    const nguoi = { ...tk, department_id: U.dNguoi } as User
    await transferDocsService.act(nguoi, 'doc9', { action: 'nhan' })
    expect(transferDocsRepo.patch).toHaveBeenCalledWith(
      'doc9',
      expect.not.objectContaining({ receiver_name: expect.anything() }),
    )
  })

  it('detail: dòng mang đợt + quy cách; người xem ngoài tổ nhận → se_nhan_ho', async () => {
    vi.mocked(transferDocsRepo.listByLsxBulk).mockResolvedValue([DOC] as never)
    vi.mocked(lsxLinesRepo.listLines).mockResolvedValue([
      { ...LINE_SP, ship_label: 'Xuất 11.11', ship_date: null },
    ] as never)
    vi.mocked(usersRepo.displayNamesByIds).mockResolvedValue(new Map([['u-tk', 'Loan']]))
    const r = await transferDocsService.detail(tk, 'PGT-0009')
    expect(r).toMatchObject({
      doc_no: 'PGT-0009',
      created_by_name: 'Loan',
      giver_name: 'Đạt',
      se_nhan_ho: true,
      can: { nhan: true, huy: true, dao: false },
      to: { team: 'Tổ Nguội', stage_label: 'Nguội' },
    })
    expect(r!.lines[0]).toMatchObject({
      product_code: 'GH-01',
      dot: 'Xuất 11.11',
      name: 'Chân',
      qty: 10,
    })
  })
})
