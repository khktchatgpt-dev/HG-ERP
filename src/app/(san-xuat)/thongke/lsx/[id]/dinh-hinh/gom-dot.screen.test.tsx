// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { DinhHinhScreen } from './DinhHinhScreen'
import type { DinhHinhProps, InitialRow } from './dinh-hinh.shared'

/**
 * MỖI MÃ MỘT BẢNG kể cả khi các đợt đang LỆCH (10/12/2026, lib/gom-dot-ma) — trên màn
 * THẬT, dữ liệu GIẢ theo ca lệnh 02 ROSCO: ghế Sofa đã dọn ở đợt đầu, hai đợt sau còn
 * bảng cũ. Canh: một nhóm mỗi mã với TỔNG số lượng cả lệnh, màn KHÔNG nhắc chữ "đợt"
 * (chủ dự án 10/12: thống kê làm theo tổng đơn hàng, không chia đợt), đổi tên cho trùng
 * là nhập làm một, Lưu gửi id của ĐÚNG từng dòng giao hàng, mã không ai sửa gửi lại nguyên.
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

const dong = (line: string, id: string, name: string): InitialRow => ({
  id,
  production_order_line_id: line,
  kind: 'part',
  cluster: null,
  name,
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
})
const line = (id: string, ma: string, qty: number) => ({
  id,
  product_code: ma,
  product_name: ma === 'SOFA' ? 'IBIZA Sofa' : 'Bàn',
  qty,
  unit: 'bộ',
  group_title: '',
  has_profile: true,
})
const props = (): DinhHinhProps => ({
  lsx: { id: 'l1', code: '02/26-27', customer_name: 'ROSCO', status: 'in_progress' },
  orderLines: [
    line('d1', 'SOFA', 126),
    line('d2', 'SOFA', 42),
    line('d3', 'SOFA', 42),
    line('x1', 'BAN', 10),
    line('x2', 'BAN', 10),
  ],
  initialRows: [
    dong('d1', 'a1', 'Ống chân'),
    dong('d1', 'a2', 'Viền mê ngoài'),
    dong('d2', 'b1', 'Ống chân'),
    dong('d2', 'b2', 'Viền mê ngồi'),
    dong('d3', 'c1', 'Ống chân'),
    dong('d3', 'c2', 'Viền mê ngồi'),
    dong('x1', 'm1', 'Mặt'),
    dong('x1', 'm2', 'Diềm'),
    dong('x2', 'n1', 'Mặt'),
  ],
  groups: [{ code: 'FRAME', label: 'Khung' }],
  stageCfg: [],
  lockedByEntries: true,
  usedIds: ['b2', 'c2'],
  usedStages: { b2: ['phoi'], c2: ['phoi'] },
  usedCounts: { b2: 3, c2: 4 },
  pbsCount: 2,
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

const oTen = (n: number) =>
  screen.getByLabelText(`Tên chi tiết dòng ${n}`) as HTMLInputElement
/** Mọi chữ người dùng đọc được: nội dung + tooltip + nhãn trợ năng. */
const chuNguoiDoc = (el: HTMLElement) =>
  [
    el.textContent ?? '',
    ...[...el.querySelectorAll('[title]')].map((x) => x.getAttribute('title') ?? ''),
    ...[...el.querySelectorAll('[aria-label]')].map(
      (x) => x.getAttribute('aria-label') ?? '',
    ),
  ].join('\n')
const tenTrenLuoi = () =>
  screen.getAllByLabelText(/^Tên chi tiết dòng/).map((i) => (i as HTMLInputElement).value)

describe('Bảng chi tiết — mỗi mã một bảng dù các đợt đang lệch', () => {
  it('9 dòng của 5 dòng giao hàng bày thành HAI nhóm theo mã, số lượng là TỔNG cả lệnh, không nhắc "đợt"', () => {
    const { container } = render(<DinhHinhScreen {...props()} />)
    // Màn mở một mã một lúc (15/12/2026 Q1) — chọn "tất cả" để thấy cả hai nhóm.
    expect(container.querySelectorAll('tr.grp')).toHaveLength(1)
    fireEvent.change(screen.getByLabelText('Chọn mã hàng'), { target: { value: '' } })
    expect(container.querySelectorAll('tr.grp')).toHaveLength(2)
    expect(tenTrenLuoi()).toEqual([
      'Ống chân',
      'Viền mê ngồi',
      'Viền mê ngoài',
      'Mặt',
      'Diềm',
    ])
    const chu = container.textContent ?? ''
    expect(chu).toContain('SOFA · IBIZA Sofa · × 210 bộ')
    expect(chu).toContain('BAN · Bàn · × 20 bộ')
    expect(chuNguoiDoc(container)).not.toMatch(/đợt/i)
    // Chưa sửa gì thì chưa có gì để lưu.
    expect(chu).toContain('Chưa đổi gì')
  })

  it('đổi tên dòng cũ cho TRÙNG dòng mới → báo "nhập"; Lưu gửi id đúng từng đợt, mã khác giữ nguyên', async () => {
    const { container } = render(<DinhHinhScreen {...props()} />)
    fireEvent.change(oTen(2), { target: { value: 'Viền mê ngoài' } })
    fireEvent.blur(oTen(2))
    expect(screen.getByText('nhập')).toBeTruthy()
    expect(screen.getByText('nhập').getAttribute('title')).toContain(
      'Trùng cụm + tên với dòng "Viền mê ngoài"',
    )
    expect(container.textContent).toContain('nhập 1 dòng trùng tên làm một')

    fireEvent.click(screen.getAllByRole('button', { name: 'Lưu bảng định hình' })[0])
    await waitFor(() => expect(apiMock).toHaveBeenCalledTimes(1))
    const [url, opt] = apiMock.mock.calls[0] as [
      string,
      {
        method: string
        body: {
          delete_numbers: boolean
          lines: { id: string | null; production_order_line_id: string; name: string }[]
        }
      },
    ]
    expect(url).toBe('/api/dept/production/lsx/l1/components')
    expect(opt.method).toBe('PUT')
    expect(opt.body.delete_numbers).toBe(false)
    expect(
      opt.body.lines.map((l) => `${l.production_order_line_id}:${l.name}:${l.id ?? '-'}`),
    ).toEqual([
      // Sofa: mỗi đợt hai dòng, id là dòng ĐANG CÓ ở đợt đó — số của b2 / c2 ở lại.
      'd1:Ống chân:a1',
      'd1:Viền mê ngoài:a2',
      'd2:Ống chân:b1',
      'd2:Viền mê ngoài:b2',
      'd3:Ống chân:c1',
      'd3:Viền mê ngoài:c2',
      // Bàn không ai sửa: nguyên bộ gốc, KHÔNG tự thêm "Diềm" cho đợt 12.11.
      'x1:Mặt:m1',
      'x1:Diềm:m2',
      'x2:Mặt:n1',
    ])
  })

  it('bỏ dòng có số: câu cảnh báo nói số dòng sổ sẽ mất (cả lệnh), Lưu gửi delete_numbers', async () => {
    const { container } = render(<DinhHinhScreen {...props()} />)
    const xoa = () => screen.getByRole('button', { name: /Viền mê ngồi/ })
    expect(xoa().textContent).toBe('Xoá + số')
    expect(xoa().getAttribute('title')).toContain('Dòng đã có số')
    fireEvent.click(xoa())
    fireEvent.click(xoa())
    const chu = container.textContent ?? ''
    expect(chu).toContain('Lưu sẽ xoá luôn số đã ghi của 1 dòng đã bỏ')
    expect(chu).toContain('7 dòng sổ')
    expect(chu).toContain('Viền mê ngồi (phoi)')
    expect(chuNguoiDoc(container)).not.toMatch(/đợt/i)

    fireEvent.click(screen.getAllByRole('button', { name: 'Lưu bảng định hình' })[0])
    await waitFor(() => expect(apiMock).toHaveBeenCalledTimes(1))
    const body = (
      apiMock.mock.calls[0] as [
        string,
        { body: { delete_numbers: boolean; lines: { id: string | null }[] } },
      ]
    )[1].body
    expect(body.delete_numbers).toBe(true)
    const ids = body.lines.map((l) => l.id)
    expect(ids).not.toContain('b2')
    expect(ids).not.toContain('c2')
    // Hai dòng giao hàng sau nhận thêm "Viền mê ngoài" (id trống = thêm mới) — máy tự lo.
    expect(ids.filter((x) => x == null)).toHaveLength(2)
  })
})
