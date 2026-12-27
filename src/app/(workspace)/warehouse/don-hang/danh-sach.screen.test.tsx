// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { DhLenh } from '@/lib/kho-don-hang'
import { DonHangScreen } from './DonHangScreen'

/**
 * Danh sách "Đơn mua theo lệnh" sau khi bỏ rổ "Ra kho chưa phiếu" (27/12/2026):
 * còn ba nút, số trên nút = số dòng, đủ cột ở hai khổ, link cũ `?ro=ra_kho` mở được.
 */
const { nguon } = vi.hoisted(() => ({ nguon: { lenh: [] as unknown[] } }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/warehouse/don-hang',
}))
vi.mock('@/modules/core/auth/auth.service', () => ({
  authService: { requirePageUser: async () => ({ id: 'u1', role: 'employee' }) },
}))
vi.mock('@/modules/dept/warehouse/don-hang.service', () => ({
  loadDonHang: async () => ({ lenh: nguon.lenh, rows: [], ma: {} }),
}))
vi.mock('@/modules/dept/warehouse/phu-trach.service', () => ({
  phamViCuaToi: async () => ({ macDinh: false, nhom: null }),
}))

const don = (
  po: string,
  tinh: DhLenh['dons'][number]['tinh'],
  nhoms: string[],
  tre: number | null = null,
): DhLenh['dons'][number] => ({
  po_id: po,
  po_code: po,
  supplier: 'NCC',
  tinh,
  tre,
  nhoms,
})
const lenh = (id: string, dons: DhLenh['dons'], ra: DhLenh['ra'] = []): DhLenh => ({
  id,
  code: `LSX-${id}`,
  ship_date: null,
  khach: 'ROSCO',
  chay: true,
  status: 'in_progress',
  phieu_cuoi: null,
  dons,
  ra,
})
const LENH = [
  lenh('tre', [don('PO-1', 'mot_phan', ['Bao bì'], 3)]),
  lenh('cho', [don('PO-2', 'chua_ve', ['Bao bì'])]),
  lenh('du', [don('PO-3', 'du', ['Bao bì'])]),
  // Hàng về không qua đơn mua của nhóm Vải: chỉ còn vết ở mã "Đã về".
  lenh('dave', [don('PO-4', 'du', ['Bao bì'])], ['Vải']),
]
const dung = (p: Partial<Parameters<typeof DonHangScreen>[0]> = {}) =>
  render(
    <DonHangScreen
      lenh={LENH}
      tim={{}}
      today="2026-12-27"
      ro="cho"
      pham="chay"
      khach=""
      nhom=""
      nhomMacDinh=""
      nhomToi={null}
      nhomOptions={['Bao bì', 'Vải']}
      chon={null}
      {...p}
    />,
  )
const rong = (px: number) =>
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(px)
const soDong = () =>
  screen.queryAllByRole('row').filter((r) => r.classList.contains('d')).length

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Danh sách đơn mua theo lệnh', () => {
  it('ba nút; số trên nút = số dòng bấm vào thấy', () => {
    dung()
    const nut = screen.getAllByRole('radio')
    expect(nut.map((n) => n.textContent)).toEqual(['Chờ hàng 2', 'Trễ hẹn 1', 'Tất cả 4'])
    for (const n of nut) {
      fireEvent.click(n)
      expect(soDong()).toBe(Number(n.textContent!.match(/\d+$/)![0]))
    }
    expect(document.body.textContent).not.toMatch(/xuất bù|chưa phiếu|ra kho/i)
  })

  it.each([
    [1200, 7],
    [800, 5],
  ])('khung %ipx: col, tiêu đề, thân, chân cùng %i cột', (px, cot) => {
    rong(px)
    dung({ ro: 'all' })
    const bang = screen.getByRole('table')
    expect(bang.querySelectorAll('col')).toHaveLength(cot)
    expect(within(bang).getAllByRole('columnheader')).toHaveLength(cot)
    for (const tr of bang.querySelectorAll('tbody tr'))
      expect(tr.children).toHaveLength(cot)
    expect(bang.querySelector('tfoot td')!.getAttribute('colspan')).toBe(String(cot))
  })

  it('lọc nhóm: lệnh chỉ còn mã "Đã về" thuộc nhóm vẫn ở Tất cả', () => {
    dung({ ro: 'all', nhom: 'Vải' })
    expect(soDong()).toBe(1)
    expect(screen.getByRole('link', { name: 'LSX-dave' })).toBeTruthy()
  })

  it('link cũ ?ro=ra_kho mở về "Chờ hàng"', async () => {
    nguon.lenh = LENH
    const { default: Page } = await import('./page')
    render(await Page({ searchParams: Promise.resolve({ ro: 'ra_kho' }) }))
    expect(
      screen.getByRole('radio', { name: /Chờ hàng/ }).getAttribute('aria-checked'),
    ).toBe('true')
    expect(soDong()).toBe(2)
  })
})
