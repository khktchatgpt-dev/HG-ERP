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
    setQtyMany: vi.fn(),
    deleteLines: vi.fn(),
    // B2–B3 (0318): mặc định rỗng — ca nào cần thì tự đặt.
    setDefectMany: vi.fn(async () => {}),
    insertDiffs: vi.fn(async () => {}),
    listDiffs: vi.fn(async () => []),
    findDiff: vi.fn(async () => null),
    patchDiff: vi.fn(async () => true),
    closeDiffsOfDoc: vi.fn(async () => {}),
    listChoNhanCuaTo: vi.fn(async () => []),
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
vi.mock('./jobs.repo', () => ({
  jobsRepo: { listByLsx: vi.fn(), listByLsxBulk: vi.fn() },
}))
vi.mock('./lsx-lines.repo', () => ({
  lsxLinesRepo: { listLines: vi.fn(), listLinesBulk: vi.fn() },
}))
vi.mock('@/modules/core/departments/departments.repo', () => ({
  departmentsRepo: { list: vi.fn() },
}))
vi.mock('@/modules/core/users/users.repo', () => ({
  usersRepo: { displayNamesByIds: vi.fn() },
}))
vi.mock('@/modules/core/rbac/rbac.service', () => ({
  assertAction: vi.fn(),
  canAction: vi.fn().mockResolvedValue(true),
}))

import { transferDocsService, suaSoGiao } from './transfer-docs.service'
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
import { FINISH_ROW_NAME, finishRowId } from '@/lib/finish-stages'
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

  it('nhận ngay (10/12/2026): phiếu ra đời đã nhận, số nhận = số giao', async () => {
    await transferDocsService.create(tk, {
      ...createInput([{ component_id: U.p1, qty: 10 }]),
      from_stage: 'phoi',
      to_stage: 'han',
      receiver_name: ' Lâm ',
      nhan_ngay: true,
    })
    expect(vi.mocked(transferDocsRepo.insert).mock.calls[0][0]).toMatchObject({
      status: 'da_nhan',
      received_by: 'u-tk',
      receiver_name: 'Lâm',
    })
    expect(transferDocsRepo.insertLines).toHaveBeenCalledWith([
      expect.objectContaining({ qty: 10, received_qty: 10, diff_reason: null }),
    ])
  })

  it('nhận ngay hộ tổ khác mà không ghi tên người nhận → 400, không ghi gì', async () => {
    await expect(
      transferDocsService.create(tk, {
        ...createInput([{ component_id: U.p1, qty: 10 }]),
        from_stage: 'phoi',
        to_stage: 'han',
        to_team_id: U.dNguoi,
        nhan_ngay: true,
      }),
    ).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining('Nhận luôn'),
    })
    expect(transferDocsRepo.insert).not.toHaveBeenCalled()
  })

  it('không nhận ngay: như cũ — chờ nhận, số nhận trống', async () => {
    await transferDocsService.create(tk, {
      ...createInput([{ component_id: U.p1, qty: 10 }]),
      from_stage: 'phoi',
      to_stage: 'han',
    })
    expect(vi.mocked(transferDocsRepo.insert).mock.calls[0][0]).not.toHaveProperty(
      'status',
    )
    expect(transferDocsRepo.insertLines).toHaveBeenCalledWith([
      expect.objectContaining({ received_qty: null }),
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

  it('nhận đủ nhiều phiếu: phiếu lỗi không chặn phiếu khác; tên chỉ điền phiếu CHƯA ghi (B2 03/12/2026)', async () => {
    const coTen = { ...DOC, id: 'doc8', doc_no: 'PGT-0008', receiver_name: 'Bé' }
    const daNhan = { ...DOC, id: 'doc7', doc_no: 'PGT-0007', status: 'da_nhan' }
    const by: Record<string, unknown> = { doc9: DOC, doc8: coTen, doc7: daNhan }
    vi.mocked(transferDocsRepo.findById).mockImplementation(async (id) => by[id] as never)
    const r = await transferDocsService.nhanDuNhieu(tk, ['doc7', 'doc8', 'doc9'], 'Alex')
    expect(r.ok).toEqual(['PGT-0008', 'PGT-0009'])
    expect(r.loi).toEqual([
      { doc_no: 'PGT-0007', msg: 'Phiếu không ở trạng thái chờ nhận' },
    ])
    const p = vi.mocked(transferDocsRepo.patch).mock.calls
    expect(p.find((c) => c[0] === 'doc8')?.[1]).not.toHaveProperty('receiver_name')
    expect(p.find((c) => c[0] === 'doc9')?.[1]).toMatchObject({ receiver_name: 'Alex' })
    // Nhận ĐỦ: số nhận = số giao mọi dòng.
    expect(transferDocsRepo.setReceivedMany).toHaveBeenCalledWith([
      { id: 't1', received_qty: 10, diff_reason: null },
    ])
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

describe('Sửa số giao khi chờ nhận (03/12/2026)', () => {
  const L = [
    { id: 'a', qty: 10, reason: null },
    { id: 'b', qty: 5, reason: '01/12 sửa giao 6 → 5: đếm lại' },
    { id: 'c', qty: 4, reason: null },
  ]

  it('đổi số ghi vết vào dòng, 0 là bỏ dòng, số không đổi thì bỏ qua', () => {
    const r = suaSoGiao(
      L,
      [
        { transfer_id: 'a', qty: 8 },
        { transfer_id: 'b', qty: 0 },
        { transfer_id: 'c', qty: 4 },
      ],
      'giao trước 8',
      '2026-12-03',
    )
    expect(r.doi).toEqual([
      { id: 'a', qty: 8, reason: '03/12 sửa giao 10 → 8: giao trước 8' },
    ])
    expect(r.bo).toEqual(['b'])
    expect(r.tomTat).toContain('1 dòng đổi số')
    expect(r.tomTat).toContain('bỏ 1 dòng')
  })

  it('vết mới nối sau vết cũ', () => {
    const r = suaSoGiao(L, [{ transfer_id: 'b', qty: 3 }], 'thiếu', '2026-12-03')
    expect(r.doi[0].reason).toBe(
      '01/12 sửa giao 6 → 5: đếm lại · 03/12 sửa giao 5 → 3: thiếu',
    )
  })

  it('không đổi gì / bỏ hết / dòng lạ → 400', () => {
    expect(() =>
      suaSoGiao(L, [{ transfer_id: 'a', qty: 10 }], 'x x', '2026-12-03'),
    ).toThrow('Chưa đổi')
    expect(() =>
      suaSoGiao(
        L,
        L.map((l) => ({ transfer_id: l.id, qty: 0 })),
        'x x',
        '2026-12-03',
      ),
    ).toThrow('Huỷ phiếu')
    expect(() =>
      suaSoGiao(L, [{ transfer_id: 'z', qty: 1 }], 'x x', '2026-12-03'),
    ).toThrow()
  })

  it('act sua: phiếu đã nhận thì chặn, không ghi gì', async () => {
    vi.mocked(transferDocsRepo.findById).mockResolvedValue({
      id: 'doc9',
      doc_no: 'PGT-0009',
      status: 'da_nhan',
      reverses_doc_id: null,
      note: null,
    } as never)
    vi.mocked(transferDocsRepo.listLines).mockResolvedValue(L as never)
    await expect(
      transferDocsService.act(tk, 'doc9', {
        action: 'sua',
        reason: 'giao trước',
        lines: [{ transfer_id: 'a', qty: 8 }],
      }),
    ).rejects.toMatchObject({ status: 400 })
    expect(transferDocsRepo.setQtyMany).not.toHaveBeenCalled()
  })

  it('act sua: phiếu chờ nhận → đổi số, bỏ dòng, ghi chú phiếu có tên người sửa', async () => {
    vi.mocked(transferDocsRepo.findById).mockResolvedValue({
      id: 'doc9',
      doc_no: 'PGT-0009',
      status: 'da_giao',
      reverses_doc_id: null,
      note: 'cũ',
    } as never)
    vi.mocked(transferDocsRepo.listLines).mockResolvedValue(L as never)
    const r = await transferDocsService.act({ ...tk, name: 'Loan' } as User, 'doc9', {
      action: 'sua',
      reason: 'giao trước',
      lines: [
        { transfer_id: 'a', qty: 8 },
        { transfer_id: 'c', qty: 0 },
      ],
    })
    expect(r).toMatchObject({ doc_no: 'PGT-0009' })
    expect(transferDocsRepo.setQtyMany).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'a', qty: 8 }),
    ])
    expect(transferDocsRepo.deleteLines).toHaveBeenCalledWith(['c'])
    expect(transferDocsRepo.patch).toHaveBeenCalledWith('doc9', {
      note: expect.stringMatching(/^cũ \| .*Loan$/),
    })
  })
})

describe('Bộ thành phẩm giao được trước lượt ghi đầu (03/12/2026)', () => {
  const STAGES = [
    { code: 'son', label: 'Sơn' },
    { code: 'lap_rap', label: 'Lắp ráp' },
    { code: 'bao_bi', label: 'Bao bì' },
    { code: 'dong_goi', label: 'Đóng gói' },
    { code: 'hoan_thien', label: 'Hoàn thiện' },
  ]

  it('tại lắp ráp: bày bộ thành phẩm ảo, đơn vị của dòng SP, đến = bước sau', async () => {
    vi.mocked(productionRepo.listStages).mockResolvedValue(STAGES as never)
    const rows = await transferDocsService.source(tk, U.lsx, 'lap_rap')
    expect(rows).toEqual([
      expect.objectContaining({
        component_id: finishRowId(U.line),
        name: FINISH_ROW_NAME,
        unit: 'bộ',
        need: 10,
        done: 0,
        on_hand: 0,
        next_stage: 'bao_bi',
        virtual: true,
      }),
    ])
  })

  it('lập phiếu với id ảo: sinh dòng thành phẩm thật bắt đầu ở lắp ráp, phiếu trỏ id thật', async () => {
    vi.mocked(productionRepo.listStages).mockResolvedValue(STAGES as never)
    vi.mocked(componentsRepo.insertOne).mockResolvedValue('fin-new')
    const r = await transferDocsService.create(tk, {
      ...createInput([{ component_id: finishRowId(U.line), qty: 6 }]),
      from_stage: 'lap_rap',
      to_stage: 'bao_bi',
    })
    expect(componentsRepo.insertOne).toHaveBeenCalledWith(
      expect.objectContaining({
        name: FINISH_ROW_NAME,
        kind: 'assembly',
        unit: 'bộ',
        first_stage: 'lap_rap',
      }),
    )
    expect(transferDocsRepo.insertLines).toHaveBeenCalledWith([
      expect.objectContaining({ component_id: 'fin-new', qty: 6, stage: 'bao_bi' }),
    ])
    // Chưa ghi sổ lắp ráp → giao 6 là vượt tồn 0: chỉ cảnh báo.
    expect(r.warnings.join(' ')).toContain('Thành phẩm')
  })
})

describe('Xem trước phiếu in lúc lập (03/12/2026)', () => {
  it('dựng tờ như phiếu đã gửi từ nguồn lập phiếu, không ghi gì', async () => {
    const p = await transferDocsService.xemTruoc(tk, {
      ...createInput([{ component_id: VIRTUAL, qty: 3 }]),
      giver_name: ' Đạt ',
    } as never)
    expect(p).toMatchObject({
      doc_no: '(cấp khi gửi)',
      status: 'da_giao',
      from: { team: 'Tổ Hàn', stage_label: 'Hàn' },
      to: { team: 'Tổ Nguội', stage_label: 'Nguội' },
      giver_name: 'Đạt',
    })
    expect(p.lines).toEqual([
      expect.objectContaining({ name: DEFAULT_ASSEMBLY_NAME, qty: 3, unit: 'bộ' }),
    ])
    expect(componentsRepo.insertOne).not.toHaveBeenCalled()
    expect(transferDocsRepo.insert).not.toHaveBeenCalled()
  })

  it('dòng không đi qua công đoạn giao → 400', async () => {
    await expect(
      transferDocsService.xemTruoc(
        tk,
        createInput([{ component_id: U.p1, qty: 1 }]) as never,
      ),
    ).rejects.toMatchObject({ status: 400 })
  })
})

describe('Tab Chờ giao — lệnh × công đoạn còn tồn (03/12/2026)', () => {
  it('đếm mục + tồn bằng đúng nguồn lưới Lập phiếu; bỏ công đoạn hết tồn', async () => {
    vi.mocked(productionRepo.listActive).mockResolvedValue([
      { ...LSX, customer_name: 'KH', ship_date: '2026-12-20' },
    ] as never)
    vi.mocked(componentsRepo.listByLsxBulk).mockResolvedValue([
      part(U.p1, 'Chân', 4),
      part(U.p2, 'Mê', 2),
    ] as never)
    vi.mocked(lsxLinesRepo.listLinesBulk).mockResolvedValue([
      { ...LINE, production_order_id: U.lsx },
    ] as never)
    vi.mocked(jobsRepo.listByLsxBulk).mockResolvedValue([])
    vi.mocked(entriesRepo.listByLsxWithStatusBulk).mockResolvedValue(
      [
        official(U.p1, 'phoi', 40),
        official(U.p2, 'phoi', 20),
        official(U.p1, 'han', 40),
        official(U.p2, 'han', 10),
      ].map((e, i) => ({
        ...e,
        production_order_id: U.lsx,
        entry_date: `2026-12-0${i + 1}`,
      })) as never,
    )
    vi.mocked(transfersRepo.listRawByLsxBulk).mockResolvedValue([])
    const rows = await transferDocsService.choGiao()
    expect(rows.map((r) => [r.stage, r.muc, r.ton, r.next_stage, r.ghi_cuoi])).toEqual([
      ['phoi', 2, [['cái', 60]], 'han', '2026-12-02'],
      // Hàn: cụm mặc nhiên suy 5 bộ (chi tiết chậm nhất), chưa giao lần nào.
      ['han', 1, [['bộ', 5]], 'nguoi', '2026-12-04'],
    ])
    expect(rows[0]).toMatchObject({ lsx_code: 'LSX-01', giao_cuoi: null })
  })
})
