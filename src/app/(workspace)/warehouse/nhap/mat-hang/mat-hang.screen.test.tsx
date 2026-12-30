// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { MonCho } from '@/lib/kho-mon-cho'
import { MatHangScreen } from './MatHangScreen'

const push = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/warehouse/nhap/mat-hang',
}))
afterEach(() => {
  cleanup()
  push.mockReset()
})

const mon = (p: Partial<MonCho> & Pick<MonCho, 'id' | 'po_id' | 'po_code'>): MonCho => ({
  ncc: 'Công ty TNHH An Bình',
  lsx_code: null,
  material_id: 'vt1',
  ma: 'XOP0001',
  ten: 'Xốp D8',
  dvt: 'Tấm',
  quy_cach: '1000*800*50mm',
  ghi_chu: null,
  con: 2816,
  hen: '2026-12-25',
  cho_xac_nhan: false,
  ...p,
})
const MONS = [
  mon({ id: 'l1', po_id: 'p1', po_code: 'PO-1' }),
  mon({ id: 'l2', po_id: 'p2', po_code: 'PO-2', hen: '2027-01-05' }),
  mon({ id: 'l3', po_id: 'p3', po_code: 'PO-3', material_id: 'vt2', ma: 'VIT01', ten: 'Vít', ncc: 'Minh Tâm' }), // prettier-ignore
]
const dung = () => render(<MatHangScreen mons={MONS} today="2026-12-30" truncatedAt={null} />) // prettier-ignore
const go = (v: string) => fireEvent.change(screen.getByRole('searchbox'), { target: { value: v } }) // prettier-ignore

it('tìm ra món, bấm dòng mở đúng đơn kèm dòng cần tô sáng', () => {
  dung()
  go('minh tam vit')
  const tr = screen.getByRole('link', { name: /PO-3/ }).closest('tr')!
  expect(screen.queryByText('PO-1')).toBeNull()
  fireEvent.click(tr)
  expect(push).toHaveBeenCalledWith('/warehouse/don-mua/p3?dong=l3&tu=mon')
})

it('món nằm ở hai đơn: nói rõ, đơn hẹn sớm đứng trên', () => {
  dung()
  go('xop')
  const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1)
  expect(rows.map((r) => within(r).getByRole('link').textContent)).toEqual(['PO-1', 'PO-2']) // prettier-ignore
  expect(within(rows[0]).getByText('ở 2 đơn')).toBeTruthy()
})

it('không khớp: có đường đi tiếp', () => {
  dung()
  go('khong co mon nay')
  expect(screen.getByRole('link', { name: 'Nhận không theo đơn' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Xem cả 3 món' }))
  expect(screen.getAllByRole('link', { name: /^Mở PO-/ })).toHaveLength(3)
})
