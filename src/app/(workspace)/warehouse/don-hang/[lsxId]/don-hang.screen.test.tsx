// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { KdDong, KdDonLenh, KdTinh } from '@/lib/kho-don-theo-lenh'
import { maCuaDon, type DhKho, type DhLenh } from '@/lib/kho-don-hang'
import { DonHangChiTietScreen } from './DonHangChiTietScreen'

/**
 * Trang một lệnh — bản vẽ 3 (01/12/2026): mở ở tab Đơn mua, ngăn "Chờ hàng";
 * lọc NCC; "Nhận hàng" chỉ mở khi
 * biết đúng MỘT đơn; cột "Kho giữ" của trang lệnh cũ (phụ trách nhóm, 0305).
 */
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/warehouse/don-hang/l1',
}))
afterEach(cleanup)

const dong = (ma: string, dat: number, ve: number): KdDong => ({
  id: `d-${ma}`,
  ma,
  ten: `Tên ${ma}`,
  dvt: 'Cái',
  dat,
  ve,
  thieu: Math.max(dat - ve, 0),
  closed: false,
  chia: false,
})
const don = (
  po: string,
  tinh: KdTinh,
  ds: KdDong[],
  supplier = 'NCC',
  tre: number | null = null,
): KdDonLenh => ({
  key: `l1:${po}`,
  lsx_id: 'l1',
  po_id: po,
  po_code: po,
  status: tinh === 'chua_dat' ? 'draft' : 'confirmed',
  supplier,
  hen: '2026-11-30',
  tinh,
  tre,
  dong_du: 0,
  dong_tong: ds.length,
  chot_thieu: false,
  gop: [],
  lenh_chinh: null,
  phieu: [],
  dong: ds,
})
const kho = (code: string, ve: number, chia: number): DhKho => ({
  material_id: `m-${code}`,
  code,
  name: `Tên ${code}`,
  unit: 'Cái',
  ve,
  xuat: 0,
  con: ve,
  chia,
})

const ROWS = [
  don('PO-2026-0048', 'du', [dong('VAI0262', 100, 100)], 'Vipora'),
  don('PO-2026-0198', 'chua_ve', [dong('XM-0119', 50, 0)], 'Tân Hoàng Long', 1),
  don('PO-2026-0275', 'du', [dong('BB-0090', 10, 10)], 'Cường Vĩnh Phát'),
  don('PO-2026-0270', 'chua_dat', [dong('BUL0608', 400, 0)]),
]
const MA = maCuaDon(ROWS, [kho('VAI0262', 100, 0), kho('BB-0090', 10, 10)])
const LENH: DhLenh = {
  id: 'l1',
  code: '01/26-27 - ROSCO',
  ship_date: '2027-01-11',
  khach: 'ROSCO',
  chay: true,
  status: 'in_progress',
  phieu_cuoi: null,
  dons: [],
  ra: ['Vải'],
}
const dung = (p: Partial<Parameters<typeof DonHangChiTietScreen>[0]> = {}) =>
  render(
    <DonHangChiTietScreen
      lenh={LENH}
      ma={MA}
      rows={ROWS}
      today="2026-12-01"
      canEdit
      tab={null}
      {...p}
    />,
  )
const radio = (ten: RegExp) => screen.getByRole('radio', { name: ten })

describe('Trang một lệnh · bản 3', () => {
  it('mở ở tab Đơn mua, ngăn Chờ hàng; không có ngày xuất hàng', () => {
    dung()
    expect(
      screen.getAllByRole('tab').find((t) => t.getAttribute('aria-selected') === 'true')
        ?.textContent,
    ).toContain('Đơn mua')
    expect(radio(/Chờ hàng/).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('link', { name: 'PO-2026-0198' })).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/xuất hàng|còn \d+ ngày/)
  })

  it('không mời ghi phiếu xuất bù; "Đã về" không đỏ, không có nút lọc (27/12/2026)', () => {
    dung({ tab: 'vat-tu' })
    expect(screen.queryByRole('status')).toBeNull()
    expect(document.body.textContent).not.toMatch(/xuất bù|chưa có phiếu xuất|chưa phiếu/)
    expect(screen.queryByRole('radio', { name: /Đã về/ })).toBeNull()
    const tr = screen.getByRole('link', { name: 'VAI0262' }).closest('tr')!
    expect(tr.textContent).toContain('Đã về')
    expect(tr.querySelector('.kh-stop')).toBeNull()
  })

  it('bấm mã → Tồn kho lọc đúng mã, không chọn dòng', () => {
    dung({ tab: 'vat-tu' })
    const a = screen.getByRole('link', { name: 'VAI0262' })
    expect(a.getAttribute('href')).toBe('/warehouse/ton?ro=all&q=VAI0262')
    fireEvent.keyDown(a, { key: 'Enter' })
    expect(a.closest('tr')!.getAttribute('aria-selected')).toBe('false')
  })

  it.each([1200, 800, 500])(
    'khung %ipx: bấm / Enter trên mã không chọn dòng, bấm chỗ khác thì chọn; mã có ký tự đặc biệt',
    (px) => {
      const rong = vi
        .spyOn(HTMLElement.prototype, 'clientWidth', 'get')
        .mockReturnValue(px)
      try {
        const la = 'A&B #1/2+3%'
        dung({
          tab: 'vat-tu',
          ma: maCuaDon([don('PO-X', 'mot_phan', [dong(la, 100, 40)], 'NCC', 3)], [kho(la, 40, 0)]), // prettier-ignore
        })
        const a = screen.getByRole('link', { name: la })
        const url = new URL(a.getAttribute('href')!, 'http://x')
        expect([
          url.pathname,
          url.searchParams.get('ro'),
          url.searchParams.get('q'),
        ]).toEqual(['/warehouse/ton', 'all', la])
        const o = a.closest<HTMLElement>('tr, [role=listitem]')!
        expect(o.tagName).toBe(px < 600 ? 'DIV' : 'TR')
        expect(o.textContent).toContain('Chờ về')
        expect(o.textContent).toContain('trễ 3 ngày')
        a.addEventListener('click', (e) => e.preventDefault())
        fireEvent.click(a)
        fireEvent.keyDown(a, { key: 'Enter' })
        expect(o.getAttribute('aria-selected')).toBe('false')
        fireEvent.click(within(o).getByText(`Tên ${la}`))
        expect(o.getAttribute('aria-selected')).toBe('true')
      } finally {
        rong.mockRestore()
      }
    },
  )

  it('chọn đơn chờ → "Mở đơn <đơn>" sang TRANG ĐƠN (nhận hàng ở đó, 03/12/2026); không còn ngăn Chưa đặt', () => {
    dung()
    fireEvent.click(screen.getByRole('link', { name: 'PO-2026-0198' }).closest('tr')!)
    expect(
      screen.getByRole('link', { name: /Mở đơn PO-2026-0198/ }).getAttribute('href'),
    ).toMatch(/^\/warehouse\/don-mua\/PO-2026-0198/)
    expect(screen.queryByRole('link', { name: /Nhận hàng/ })).toBeNull()
    expect(screen.queryByRole('radio', { name: /Chưa đặt/ })).toBeNull()
  })

  it('lọc NCC thu số trên nút ngăn', () => {
    dung()
    fireEvent.change(screen.getByRole('combobox', { name: 'Nhà cung cấp' }), {
      target: { value: 'Vipora' },
    })
    expect(radio(/Chờ hàng/).textContent).toContain('0')
    expect(radio(/Về đủ/).textContent).toContain('1')
  })

  it('tab Vật tư: mã đã về đủ không có đơn chờ → nói lý do tại chỗ', () => {
    dung({ tab: 'vat-tu' })
    fireEvent.click(screen.getByRole('link', { name: 'BB-0090' }).closest('tr')!)
    expect(screen.getByText(/BB-0090 không còn đơn mua nào đang chờ hàng/)).toBeTruthy()
  })
})

describe('Trang một lệnh · tab Đơn mua giữ cột Kho giữ', () => {
  it('đơn của người Kho khác chữ nhạt (kd-khac), đơn của tôi không', () => {
    dung({
      giu: {
        'PO-2026-0198': { ten: 'Hà Nguyễn Nữ', khac: false },
        'PO-2026-0048': { ten: 'Lê Khắc Hào', khac: true },
      },
    })
    fireEvent.click(radio(/Về đủ/))
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toContain(
      'Kho giữ',
    )
    const tr = (ma: string) => screen.getByRole('link', { name: ma }).closest('tr')!
    expect(tr('PO-2026-0048').className).toContain('kd-khac')
    expect(tr('PO-2026-0048').textContent).toContain('Lê Khắc Hào')
  })

  it('chưa có người Kho: không có cột', () => {
    dung()
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).not.toContain(
      'Kho giữ',
    )
  })
})
