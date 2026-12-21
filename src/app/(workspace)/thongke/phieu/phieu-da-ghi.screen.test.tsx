// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { gomPhieu, LOC_RONG, type PdgDocIn, type PdgLineIn } from '@/lib/phieu-da-ghi'
import type { PhieuDaGhiPayload } from '@/modules/dept/production/phieu-da-ghi.service'
import { a11yViolations } from '@/test/a11y'
import { PhieuDaGhiScreen } from './PhieuDaGhiScreen'

/**
 * PHIẾU ĐÃ GHI (bản vẽ 08/12/2026 Artboard B). Dữ liệu dựng theo hình phiếu thật tuần
 * 02–07/12: phiếu Phôi có giờ công, phiếu Hàn thiếu giờ công, một phiếu nạp bù tháng cũ.
 */
const push = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/thongke/phieu',
}))

beforeEach(() => push.mockReset())
afterEach(cleanup)

const doc = (o: Partial<PdgDocIn> & { id: string }): PdgDocIn => ({
  doc_no: `PBS-2026-${o.id}`,
  entry_date: '2026-12-05',
  created_at: '2026-12-05T02:00:00Z',
  production_order_id: 'L1',
  lsx_code: '02/26-27 - ROSCO',
  stage: 'phoi',
  team_department_id: 'T-PHOI',
  team_name: 'Tổ Phôi',
  created_by: 'U-LOAN',
  created_by_name: 'Nguyễn Thị Kim Loan',
  labor_hours: null,
  nhap_bu: false,
  ...o,
})
const line = (o: Partial<PdgLineIn> & { id: string; doc_id: string }): PdgLineIn => ({
  qty: 100,
  kg: null,
  defect_qty: 0,
  rework_qty: 0,
  created_at: '2026-12-05T02:00:00Z',
  component_name: 'Ống chân',
  component_cluster: null,
  component_sort: 1,
  product_code: '2723876-A',
  ...o,
})

function payload(over: Partial<PhieuDaGhiPayload> = {}): PhieuDaGhiPayload {
  const rows = gomPhieu(
    [
      doc({ id: '1127', labor_hours: 2 }),
      doc({
        id: '1126',
        stage: 'han',
        team_department_id: 'T-HAN',
        team_name: 'Tổ Hàn',
        created_at: '2026-12-05T01:00:00Z',
      }),
      doc({
        id: '1125',
        entry_date: '2026-12-04',
        created_at: '2026-12-04T03:00:00Z',
      }),
      doc({
        id: '1090',
        entry_date: '2026-12-01',
        created_at: '2026-11-30T03:00:00Z',
        nhap_bu: true,
        created_by: 'U-ADMIN',
        created_by_name: 'Quản trị viên',
      }),
    ],
    [
      line({ id: 'a1', doc_id: '1127', qty: 431, kg: 385.8 }),
      line({
        id: 'b1',
        doc_id: '1126',
        qty: 431,
        component_name: 'Chân giữa',
        component_cluster: 'Cụm chân giữa',
      }),
      line({ id: 'c1', doc_id: '1125', qty: 2000, kg: 2000.5, product_code: '2722875' }),
      line({
        id: 'c2',
        doc_id: '1125',
        qty: 456,
        kg: 365.1,
        defect_qty: 3,
        rework_qty: 2,
        product_code: '2722875',
        component_name: 'Giằng chân',
        component_sort: 9,
      }),
      line({ id: 'd1', doc_id: '1090', qty: 50, product_code: 'BN0229HG-IR' }),
    ],
    new Set(['c2']),
  )
  return {
    today: '2026-12-08',
    tu: '2026-12-01',
    den: '2026-12-08',
    cat: false,
    rows,
    stages: [
      { code: 'phoi', label: 'Phôi', level: 'part' },
      { code: 'han', label: 'Hàn', level: 'cluster' },
    ],
    cap_nhat: '16:40 · 08/12/2026',
    ...over,
  }
}

const dung = (p = payload()) =>
  render(<PhieuDaGhiScreen p={p} init={{ tab: 'all', loc: LOC_RONG }} />)
const hangPhieu = () =>
  screen.getAllByRole('row').filter((r) => within(r).queryByText(/^PBS-/) != null)
const soTab = (ten: string) => {
  const t = screen.getByRole('tab', { name: new RegExp(`^${ten}`) })
  return Number(t.textContent!.replace(ten, '').replace(/\D/g, ''))
}

describe('Phiếu đã ghi', () => {
  it('một phiếu một hàng, gom dưới hàng ngày; nạp bù ghi "nhập bù", thiếu giờ ghi "chưa có"', () => {
    dung()
    expect(hangPhieu()).toHaveLength(4)
    expect(screen.getByText(/Thứ Bảy 05\/12\/2026/)).toBeTruthy()
    expect(screen.getByText('· 2 phiếu · 2 dòng')).toBeTruthy()
    const r1126 = screen.getByText('PBS-2026-1126').closest('tr')!
    expect(within(r1126).getByText('chưa có')).toBeTruthy()
    const r1090 = screen.getByText('PBS-2026-1090').closest('tr')!
    expect(within(r1090).getByText('nhập bù')).toBeTruthy()
    // Phiếu đã có dòng bị sửa mang dấu "sửa".
    expect(
      within(screen.getByText('PBS-2026-1125').closest('tr')!).getByText('sửa'),
    ).toBeTruthy()
  })

  it('số trên mỗi tab = số hàng tab đó bày', () => {
    dung()
    for (const ten of ['Tất cả', 'Thiếu giờ công', 'Có lỗi / sửa lại', 'Đã sửa']) {
      fireEvent.click(screen.getByRole('tab', { name: new RegExp(`^${ten}`) }))
      expect(hangPhieu()).toHaveLength(soTab(ten))
    }
    expect(soTab('Thiếu giờ công')).toBe(2)
  })

  it('chân bảng: khác bậc đếm thì Đạt không cộng và nói vì sao; lọc một công đoạn thì cộng', () => {
    dung()
    const chan = () => screen.getAllByRole('row').at(-1)!
    expect(chan().textContent).toContain(
      'Phôi đếm chi tiết, Hàn đếm cụm nên Đạt không cộng',
    )
    fireEvent.change(screen.getByLabelText('Lọc theo công đoạn'), {
      target: { value: 'han' },
    })
    expect(hangPhieu()).toHaveLength(1)
    expect(chan().textContent).not.toContain('không cộng')
    expect(within(chan()).getByText('431')).toBeTruthy()
    // Tab đếm lại theo ô lọc.
    expect(soTab('Tất cả')).toBe(1)
  })

  it('ô tìm soi cả dòng KHÔNG nằm ở cột bày, không phân biệt dấu', () => {
    dung()
    fireEvent.change(screen.getByLabelText('Tìm số phiếu, mã hàng, chi tiết'), {
      target: { value: 'giang chan' },
    })
    expect(hangPhieu()).toHaveLength(1)
    expect(screen.getByText('PBS-2026-1125')).toBeTruthy()
  })

  it('không khớp gì: một hàng nói vì sao + Bỏ lọc trả lại đủ phiếu', () => {
    dung()
    fireEvent.change(screen.getByLabelText('Tìm số phiếu, mã hàng, chi tiết'), {
      target: { value: 'khongco' },
    })
    expect(hangPhieu()).toHaveLength(0)
    const rong = screen.getByText(/Không phiếu nào từ 01\/12 đến 08\/12\/2026/)
    expect(rong.textContent).toContain('có “khongco”')
    fireEvent.click(within(rong.closest('tr')!).getByRole('button', { name: 'Bỏ lọc' }))
    expect(hangPhieu()).toHaveLength(4)
  })

  it('kỳ một ngày đã qua không có phiếu: mời ghi cho ĐÚNG ngày đó', () => {
    dung(payload({ tu: '2026-12-06', den: '2026-12-06', rows: [] }))
    const ghi = screen.getByRole('link', { name: /Ghi cho ngày 06\/12/ })
    expect(ghi.getAttribute('href')).toBe('/thongke/ghi?date=2026-12-06')
  })

  it('bấm một dòng mở phiếu; "Hôm nay" đổi kỳ qua URL', () => {
    dung()
    // Bấm vào một ô KHÔNG phải link của hàng (ô Đạt).
    fireEvent.click(screen.getByText('PBS-2026-1126').closest('tr')!.children[5])
    expect(push).toHaveBeenCalledWith('/thongke/phieu/PBS-2026-1126')
    fireEvent.click(screen.getByRole('button', { name: 'Hôm nay' }))
    expect(push).toHaveBeenLastCalledWith('/thongke/phieu?tu=2026-12-08&den=2026-12-08')
  })

  it('đổi ô ngày chưa tải lại — phải bấm Xem', () => {
    dung()
    expect(screen.queryByRole('button', { name: 'Xem' })).toBeNull()
    fireEvent.change(screen.getByRole('textbox', { name: 'Từ ngày' }), {
      target: { value: '01/11/2026' },
    })
    expect(push).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Xem' }))
    expect(push).toHaveBeenCalledWith('/thongke/phieu?tu=2026-11-01&den=2026-12-08')
  })

  it('không vi phạm a11y', async () => {
    const { container } = dung()
    expect(await a11yViolations(container)).toEqual([])
  })
})
