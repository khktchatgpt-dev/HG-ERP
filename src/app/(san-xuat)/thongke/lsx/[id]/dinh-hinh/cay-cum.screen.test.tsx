// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { DinhHinhScreen } from './DinhHinhScreen'
import { resolveStageConfigs } from '@/lib/stage-config'
import type { DinhHinhProps, InitialRow } from './dinh-hinh.shared'

/**
 * Bảng chi tiết DẠNG CÂY (bản vẽ 15/12/2026 WScZrpDSyD99QucxpyXKWb, Q2–Q3), dữ liệu giả
 * theo mã TB0298HG của lệnh 01 GIGA. Canh: chi tiết bày dưới dòng CỤM, SL / cụm suy
 * đúng, ô Cụm là ô chọn — "+ Cụm mới…" tạo luôn dòng CỤM (không còn dải "Tạo n dòng
 * cụm"), chi tiết vào cụm dừng ở Phôi trong payload Lưu; khung rời của mã có cụm tô vàng.
 */

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/thongke/lsx/l1/dinh-hinh',
}))
const apiMock = vi.fn()
vi.mock('@/lib/api', async (orig) => ({
  ...(await orig<typeof import('@/lib/api')>()),
  api: (...a: unknown[]) => apiMock(...a),
}))

const dong = (x: Partial<InitialRow> & { id: string; name: string }): InitialRow => ({
  production_order_line_id: 'd1',
  kind: 'part',
  cluster: null,
  group_code: 'FRAME',
  material_id: null,
  material_type: null,
  spec_thickness_mm: null,
  spec_width_mm: null,
  spec_length_mm: null,
  wall_thickness_mm: null,
  unit: 'cái',
  qty_per_unit: 1,
  dm_kg: null,
  pcs_per_bar: null,
  qty_per_assembly: null,
  first_stage: null,
  final_stage: null,
  stages: null,
  note: null,
  ...x,
})
const props = (): DinhHinhProps => ({
  lsx: { id: 'l1', code: '01/26-27', customer_name: 'GIGA', status: 'in_progress' },
  orderLines: [
    {
      id: 'd1',
      product_code: 'TB0298HG-AL',
      product_name: 'Bàn khung nhôm',
      qty: 162,
      unit: 'bộ',
      group_title: '',
      has_profile: true,
    },
  ],
  initialRows: [
    dong({ id: 'c1', name: 'Giằng bàn', qty_per_unit: 1 }),
    dong({
      id: 'a1',
      name: 'CỤM CHÂN',
      kind: 'assembly',
      cluster: 'CỤM CHÂN',
      unit: 'cụm',
      qty_per_unit: 2,
      first_stage: 'han',
    }),
    dong({
      id: 'p1',
      name: 'Chân',
      cluster: 'CỤM CHÂN',
      qty_per_unit: 4,
      final_stage: 'phoi',
    }),
    dong({ id: 'p2', name: 'Viền bàn', qty_per_unit: 2 }),
    dong({ id: 'n1', name: 'Tán rút', group_code: 'NGU_KIM', qty_per_unit: 7 }),
  ],
  groups: [
    { code: 'FRAME', label: 'Khung' },
    { code: 'NGU_KIM', label: 'Ngũ kim' },
  ],
  stageCfg: [],
  lockedByEntries: false,
  usedIds: [],
  usedStages: {},
  pbsCount: 0,
  lsxClosed: false,
  canEdit: true,
  gomTheoMa: true,
})

beforeEach(() => {
  apiMock.mockReset()
  apiMock.mockResolvedValue({
    seeded: [],
    seed_skipped: [],
    routes_synced: [],
    routes_skipped: [],
    routes_missing: [],
  })
})
afterEach(cleanup)

const tenTrenLuoi = () =>
  screen
    .getAllByLabelText(/^(Tên chi tiết|Tên cụm) dòng/)
    .map((i) => (i as HTMLInputElement).value)
const oCum = (ten: string) =>
  screen.getByLabelText(`Cụm của dòng ${ten}`) as HTMLSelectElement

describe('Bảng chi tiết dạng cây', () => {
  it('dòng CỤM đứng đầu khối, chi tiết dưới nó; SL / cụm suy; khung rời tô vàng', () => {
    const { container } = render(<DinhHinhScreen {...props()} />)
    expect(tenTrenLuoi()).toEqual(['CỤM CHÂN', 'Chân', 'Giằng bàn', 'Viền bàn'])
    const chan = container.querySelector('tr.d.con')!
    expect(chan.textContent).toContain('2') // 4 chân / SP ÷ 2 cụm / SP
    expect(chan.textContent).toContain('vào CỤM CHÂN')
    expect(container.querySelectorAll('tr.d.vang')).toHaveLength(2)
    expect(container.textContent).toContain('Khung rời · 2')
    expect(container.textContent).not.toMatch(/Tạo \d+ dòng cụm/)
    // Ô Cụm là ô chọn: rời · cụm của mã · + Cụm mới…
    expect([...oCum('Giằng bàn').options].map((o) => o.text)).toEqual([
      '— rời —',
      'CỤM CHÂN',
      '+ Cụm mới…',
    ])
  })

  it('chọn cụm có sẵn → chi tiết vào dưới cụm, Lưu gửi cụm + dừng ở Phôi', async () => {
    render(<DinhHinhScreen {...props()} />)
    fireEvent.change(oCum('Giằng bàn'), { target: { value: 'CỤM CHÂN' } })
    expect(tenTrenLuoi()).toEqual(['CỤM CHÂN', 'Chân', 'Giằng bàn', 'Viền bàn'])
    fireEvent.click(screen.getAllByRole('button', { name: 'Lưu bảng định hình' })[0])
    await waitFor(() => expect(apiMock).toHaveBeenCalledTimes(1))
    const body = (
      apiMock.mock.calls[0] as [
        string,
        {
          body: {
            lines: { name: string; cluster: string | null; final_stage: string | null }[]
          }
        },
      ]
    )[1].body
    const giang = body.lines.find((l) => l.name === 'Giằng bàn')!
    expect([giang.cluster, giang.final_stage]).toEqual(['CỤM CHÂN', 'phoi'])
  })

  it('"+ Cụm mới…" → gõ tên → máy tạo dòng CỤM (1 cụm / SP, viền kiểm) và đưa chi tiết vào', async () => {
    const { container } = render(<DinhHinhScreen {...props()} />)
    fireEvent.change(oCum('Viền bàn'), { target: { value: '__cum_moi__' } })
    const o = screen.getByLabelText(/tên cụm mới/) as HTMLInputElement
    fireEvent.change(o, { target: { value: 'Cụm mặt bàn' } })
    fireEvent.keyDown(o, { key: 'Enter' })
    expect(tenTrenLuoi()).toEqual([
      'CỤM CHÂN',
      'Chân',
      'Cụm mặt bàn',
      'Viền bàn',
      'Giằng bàn',
    ])
    expect(container.querySelectorAll('td.kiem')).toHaveLength(1)
    expect(container.textContent).toContain('Đã tạo cụm "Cụm mặt bàn"')

    fireEvent.click(screen.getAllByRole('button', { name: 'Lưu bảng định hình' })[0])
    await waitFor(() => expect(apiMock).toHaveBeenCalledTimes(1))
    const body = (
      apiMock.mock.calls[0] as [
        string,
        {
          body: {
            lines: {
              kind: string
              name: string
              cluster: string | null
              final_stage: string | null
              qty_per_unit: number
            }[]
          }
        },
      ]
    )[1].body
    const cum = body.lines.find((l) => l.kind === 'assembly' && l.name === 'Cụm mặt bàn')!
    expect(cum.qty_per_unit).toBe(1)
    const vien = body.lines.find((l) => l.name === 'Viền bàn')!
    expect([vien.cluster, vien.final_stage]).toEqual(['Cụm mặt bàn', 'phoi'])
  })

  it('đổi tên cụm ở ô Tên → chi tiết của cụm đi theo tên mới', () => {
    render(<DinhHinhScreen {...props()} />)
    const ten = screen.getByLabelText('Tên cụm dòng 1') as HTMLInputElement
    fireEvent.change(ten, { target: { value: 'Cụm chân bàn' } })
    fireEvent.blur(ten)
    expect(oCum('Chân').value).toBe('Cụm chân bàn')
  })
})

describe('Bảng chi tiết — thanh mã, Sổ sẽ bày, chọn nhiều dòng (bước 3)', () => {
  const haiMa = (): DinhHinhProps => {
    const p = props()
    return {
      ...p,
      orderLines: [
        ...p.orderLines,
        {
          ...p.orderLines[0],
          id: 'd2',
          product_code: 'CH0289HG-AL',
          product_name: 'Ghế',
        },
      ],
      initialRows: [
        ...p.initialRows,
        dong({ id: 'x1', name: 'Tựa', production_order_line_id: 'd2' }),
      ],
    }
  }

  it('mở sẵn mã đầu; ‹ › chuyển mã; ô chọn nói mã nào còn khung rời', () => {
    render(<DinhHinhScreen {...haiMa()} />)
    const chon = screen.getByLabelText('Chọn mã hàng') as HTMLSelectElement
    expect(chon.value).toBe('d1')
    expect([...chon.options].map((o) => o.text)).toEqual([
      'tất cả (2 mã)',
      'TB0298HG-AL · có khung rời',
      'CH0289HG-AL',
    ])
    expect(tenTrenLuoi()).toEqual(['CỤM CHÂN', 'Chân', 'Giằng bàn', 'Viền bàn'])
    fireEvent.click(screen.getByRole('button', { name: 'Mã sau' }))
    expect(tenTrenLuoi()).toEqual(['Tựa'])
    expect(
      (screen.getByRole('button', { name: 'Mã sau' }) as HTMLButtonElement).disabled,
    ).toBe(true)
  })

  it('dải "Sổ sẽ bày" nói Phôi chi tiết → Hàn cụm, và cảnh báo khung rời hiện lẻ', () => {
    // Danh mục công đoạn như màn thật (thứ tự + nhãn); thiếu thì dải bày mã thô.
    const stageCfg = resolveStageConfigs(
      [
        ['phoi', 'Phôi'],
        ['han', 'Hàn'],
        ['nguoi', 'Nguội'],
        ['son', 'Sơn'],
        ['lap_rap', 'Lắp ráp'],
        ['hoan_thien', 'Hoàn thiện'],
        ['bao_bi', 'Bao bì'],
        ['dong_goi', 'Đóng gói'],
      ].map(([code, label]) => ({ code, label, meta: null })),
    )
    const { container } = render(<DinhHinhScreen {...props()} stageCfg={stageCfg} />)
    const dai = container.querySelector('.sx-sosebay')!
    expect(dai.textContent).toContain('Sổ sẽ bày')
    expect(dai.textContent).toMatch(/Phôi[^→]*3 chi tiết/)
    expect(dai.textContent).toMatch(/1 cụm[^→]*CỤM CHÂN ×2/)
    expect(dai.textContent).toMatch(/2 chi tiết khung chưa vào cụm sẽ hiện lẻ ở Hàn/)
    expect(dai.textContent).toMatch(/Hàn · Nguội · Sơn 2 chi tiết \+ 1 cụm/)
    expect(dai.classList.contains('w')).toBe(true)
  })

  it('tick hai dòng → "Cụm mới" tên + 2 / SP → dòng CỤM mang 2, không viền kiểm', async () => {
    const { container } = render(<DinhHinhScreen {...props()} />)
    fireEvent.click(screen.getByLabelText('Chọn dòng Giằng bàn'))
    fireEvent.click(screen.getByLabelText('Chọn dòng Viền bàn'))
    fireEvent.change(screen.getByLabelText('Tên cụm mới'), {
      target: { value: 'Cụm mặt' },
    })
    fireEvent.change(screen.getByLabelText('Số cụm trên một SP'), {
      target: { value: '2' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Tạo' }))
    expect(tenTrenLuoi()).toEqual([
      'CỤM CHÂN',
      'Chân',
      'Cụm mặt',
      'Giằng bàn',
      'Viền bàn',
    ])
    expect(container.querySelectorAll('td.kiem')).toHaveLength(0)
    expect(container.textContent).toContain('Đã tạo cụm "Cụm mặt" — 2 cụm / SP')
    expect(container.querySelectorAll('tr.d.vang')).toHaveLength(0)

    fireEvent.click(screen.getAllByRole('button', { name: 'Lưu bảng định hình' })[0])
    await waitFor(() => expect(apiMock).toHaveBeenCalledTimes(1))
    const body = (
      apiMock.mock.calls[0] as [
        string,
        {
          body: {
            lines: {
              kind: string
              name: string
              qty_per_unit: number
              final_stage: string | null
            }[]
          }
        },
      ]
    )[1].body
    expect(
      body.lines.find((l) => l.kind === 'assembly' && l.name === 'Cụm mặt')!.qty_per_unit,
    ).toBe(2)
    expect(body.lines.find((l) => l.name === 'Viền bàn')!.final_stage).toBe('phoi')
  })
})
