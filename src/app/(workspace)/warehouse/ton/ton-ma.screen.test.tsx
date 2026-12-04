// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { TonKhoScreen, type TonRow } from './TonKhoScreen'
import type { RoTon } from './ro-ton'

/**
 * TỒN KHO · THEO MÃ — B3 "Kho cho người mới" (bản vẽ B1, 27/10/2026): một ô Lọc
 * thay tám ô rổ, lưới 6 cột, khung mã đang chọn bên phải. Dữ liệu rút từ màn thật
 * 14/10/2026: BAO0205 (của lệnh 02-ROSCO), BAO0326 dưới mức.
 */
const push = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/warehouse/ton',
  useSearchParams: () => new URLSearchParams(''),
}))
const api = vi.fn()
// Khối giá của khung mã (B2) gọi `…/gia` riêng — trả rỗng để các ca cũ giữ nguyên thứ tự gọi.
vi.mock('@/lib/api', () => ({
  api: (...a: unknown[]) =>
    String(a[0]).endsWith('/gia')
      ? Promise.resolve({ dong: [], mac_dinh: null, nhat_ky: [], co_the_sua: false })
      : api(...a),
  apiErrorText: (_e: unknown, f: string) => f,
  ApiError: class extends Error {},
}))
afterEach(() => {
  cleanup()
  push.mockReset()
  api.mockReset()
})

const row = (p: Partial<TonRow> & Pick<TonRow, 'material_id' | 'code'>): TonRow => ({
  name: 'tên ' + p.code,
  unit: 'Cái',
  qty_ok: 100,
  on_hand: p.qty_ok ?? 100,
  qty_qc: 0,
  qty_blocked: 0,
  reserved: 0,
  available: 100,
  shelf_location: 'BB-H',
  is_low: false,
  min_stock: 0,
  don_gia: 1000,
  gia_tri: (p.qty_ok ?? 100) * 1000,
  nguon: null,
  ...p,
})
const ROWS = [
  row({ material_id: 'a', code: 'BAO0205', qty_ok: 200, available: 200 }),
  row({ material_id: 'b', code: 'BAO0326', qty_ok: 20, available: 20, is_low: true, min_stock: 30, don_gia: null, gia_tri: null }), // prettier-ignore
]
const COUNTS: Record<RoTon, number> = { has: 169, chung: 10, low: 5, out: 13312, qc: 0, blocked: 0, short: 39, all: 13481, chua_gia: 34 } // prettier-ignore

const TONG = { gia_tri: 13_868_412_000, co_gia: 1724, chua_gia: 34, homNay: '2026-12-02' }

const dung = (laTruong = true) =>
  render(
    <TonKhoScreen
      rows={ROWS}
      tong={TONG}
      cuaLenh={{ a: [{ lsx_id: 'l1', code: '02/26-27 - ROSCO', qty: 150 }] }}
      counts={COUNTS}
      total={169}
      trang={1}
      soTrang={4}
      ro="has"
      q=""
      nhom=""
      nhomOptions={['Bao bì - đóng gói - tem nhãn']}
      laTruong={laTruong}
      canEdit
    />,
  )

describe('TonKhoScreen (B3 Tồn kho gọn)', () => {
  it('chín rổ gom vào MỘT ô Lọc kèm số; đổi lọc đổi URL', () => {
    dung()
    expect(screen.queryByRole('group', { name: 'Rổ tồn kho' })).toBeNull()
    const loc = screen.getByRole('combobox', { name: 'Lọc tồn kho' }) as HTMLSelectElement
    expect(loc.options).toHaveLength(9)
    expect(loc.options[0].text).toBe('Đang có tồn (169)')
    fireEvent.change(loc, { target: { value: 'low' } })
    expect(push).toHaveBeenCalledWith('/warehouse/ton?ro=low', { scroll: false })
  })

  it('lưới 6 cột, không nút trên dòng; chọn dòng thì nút Xuất / Cập nhật mở đúng mã', () => {
    api.mockResolvedValue({ ke: [], bienDong: [] })
    dung()
    const bang = screen.getByRole('table', { name: 'Tồn kho theo mã' })
    expect(
      within(bang)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual([
      'Mã',
      'Tên vật tư',
      'ĐVT',
      'Kệ',
      'Dùng được',
      'Đơn giá',
      'Giá trị',
      'Của lệnh',
    ])
    expect(within(bang).queryByRole('button')).toBeNull()
    const pane = screen.getByRole('toolbar', { name: 'Thao tác' })
    expect(within(pane).getByRole('button', { name: /Xuất mã này/ }).getAttribute('aria-disabled')).toBe('true') // prettier-ignore
    fireEvent.click(within(bang).getByText('BAO0205'))
    expect(within(pane).getByRole('link', { name: /Xuất BAO0205/ }).getAttribute('href')).toBe('/warehouse/xuat?ma=BAO0205') // prettier-ignore
    // 28/10/2026: Cập nhật số thực tế mở NGAY trong khung mã, không sang màn khác.
    fireEvent.click(within(pane).getByRole('button', { name: /Cập nhật số thực tế/ }))
    expect(screen.getByRole('form', { name: 'Cập nhật số thực tế BAO0205' })).toBeTruthy()
    expect(push).not.toHaveBeenCalled()
  })

  it('mã dưới mức: Dùng được đỏ kèm "dưới 30"', () => {
    dung()
    expect(screen.getByText('dưới 30')).toBeTruthy()
  })

  it('khung phải: chưa chọn thì nói chọn gì; chọn thì bày kệ, của lệnh, biến động gộp theo phiếu', async () => {
    api.mockResolvedValue({
      ke: [{ material_id: 'a', bin_id: 'k', bin_code: 'BB-H', bin_name: null, bin_kind: null, stock_status: 'ok', qty: 200 }], // prettier-ignore
      bienDong: [
        { id: '1', created_at: '2026-10-11T03:00:00Z', direction: 'in', qty: 120, stock_status: 'ok', reason_code: 'N1', doc_id: 'd1', doc_code: 'PNK-2026-0126', lenh_code: null }, // prettier-ignore
        { id: '2', created_at: '2026-10-11T03:00:00Z', direction: 'in', qty: 80, stock_status: 'ok', reason_code: 'N1', doc_id: 'd1', doc_code: 'PNK-2026-0126', lenh_code: null }, // prettier-ignore
      ],
    })
    dung()
    expect(screen.getByText('Chọn một mã trong bảng')).toBeTruthy()
    fireEvent.click(screen.getByText('BAO0205'))
    expect(api).toHaveBeenCalledWith('/api/dept/warehouse/stock/a')
    const khung = screen.getByRole('complementary', { name: 'Mã đang chọn BAO0205' })
    expect(await within(khung).findByRole('link', { name: 'PNK-2026-0126' })).toBeTruthy()
    expect(within(khung).getByText('+200')).toBeTruthy() // 120 + 80 gộp một phiếu
    expect(within(khung).getByText('02/26-27 - ROSCO')).toBeTruthy()
    // 200 − 150 của lệnh = 50 tồn chung
    expect(within(khung).getByText('Tồn chung').nextSibling?.textContent).toBe('50')
    // Kho không đi theo lệnh (05/12/2026): chỉ còn nút xuất theo mã
    expect(within(khung).getByRole('link', { name: 'Xuất mã này' }).getAttribute('href')).toBe('/warehouse/xuat?ma=BAO0205') // prettier-ignore
  })
})

/**
 * CẬP NHẬT SỐ THỰC TẾ NGAY TRONG KHUNG MÃ (28/10/2026 — chủ dự án: "sao không cho
 * cập nhật trực tiếp tại màn này"). Cùng luật + cùng route với màn riêng.
 */
describe('TonKhoScreen · cập nhật số thực tế trong khung mã', () => {
  const moKhoi = () => {
    fireEvent.click(screen.getByText('BAO0205'))
    const khung = screen.getByRole('complementary', { name: 'Mã đang chọn BAO0205' })
    fireEvent.click(within(khung).getByRole('button', { name: 'Cập nhật số thực tế' }))
    return screen.getByRole('form', { name: 'Cập nhật số thực tế BAO0205' })
  }
  const go = (f: HTMLElement, v: string) =>
    fireEvent.change(within(f).getByLabelText('Đếm được BAO0205'), {
      target: { value: v },
    })

  it('đếm thiếu hàng của lệnh → hỏi tổ đã lấy (chọn sẵn lệnh); ghi gửi đúng route, báo phiếu tại khung', async () => {
    api.mockImplementation((url: string, init?: { method?: string }) =>
      init?.method === 'POST'
        ? Promise.resolve({ trang_thai: 'da_ghi', code: 'KK-2026-0010', doc_code: 'KK-2026-0011', xuat_bu: [{ code: 'PXK-2026-0030', lsx_code: '02/26-27 - ROSCO' }] }) // prettier-ignore
        : Promise.resolve({ ke: [], bienDong: [] }),
    )
    dung()
    const f = moKhoi()
    go(f, '150')
    expect(within(f).getByText('−50')).toBeTruthy()
    expect((within(f).getByLabelText('Tổ đã lấy BAO0205 cho 02/26-27 - ROSCO') as HTMLInputElement).value).toBe('50') // prettier-ignore
    expect(within(f).getByRole('button', { name: 'Ghi — đổi tồn ngay' })).toBeTruthy()
    fireEvent.submit(f)
    const khung = screen.getByRole('complementary', { name: 'Mã đang chọn BAO0205' })
    expect(await within(khung).findByText(/Đã ghi KK-2026-0011 và phiếu xuất bù PXK-2026-0030 cho 02\/26-27 - ROSCO/)).toBeTruthy() // prettier-ignore
    expect(api).toHaveBeenCalledWith('/api/dept/warehouse/cap-nhat-ton', {
      method: 'POST',
      body: {
        ly_do_chung: 'giao_kho',
        ghi_chu: null,
        lines: [{ material_id: 'a', counted_qty: 150, ly_do: null, ghi_chu: null, xuat_bu: [{ lsx_id: 'l1', qty: 50 }] }], // prettier-ignore
      },
    })
    expect(screen.queryByRole('form', { name: 'Cập nhật số thực tế BAO0205' })).toBeNull()
  })

  it('chưa gõ / khớp máy thì chặn tại chỗ, không gửi; không phải trưởng kho thì nút nói "Gửi trưởng kho duyệt"', () => {
    api.mockResolvedValue({ ke: [], bienDong: [] })
    dung(false)
    const f = moKhoi()
    expect(within(f).getByRole('button', { name: 'Gửi trưởng kho duyệt' })).toBeTruthy()
    fireEvent.submit(f)
    expect(within(f).getByRole('alert').textContent).toBe('Chưa gõ số thực tế')
    go(f, '200')
    fireEvent.submit(f)
    expect(within(f).getByRole('alert').textContent).toBe(
      'Khớp với máy — không có gì để ghi',
    )
    expect(api).not.toHaveBeenCalledWith(
      '/api/dept/warehouse/cap-nhat-ton',
      expect.anything(),
    )
  })
})

/**
 * NHÓM CỦA TÔI (bước 2 phụ trách nhóm vật tư, 24/11/2026): nhân viên Kho đã được gán
 * mở là "Nhóm của tôi"; chọn "Mọi nhóm" phải ghi rõ `nhom=tat-ca` (bỏ tham số = mặc định).
 */
describe('Tồn kho · nhóm của tôi', () => {
  const dungToi = () =>
    render(
      <TonKhoScreen
        rows={ROWS}
        tong={TONG}
        cuaLenh={{}}
        counts={COUNTS}
        total={169}
        trang={1}
        soTrang={1}
        ro="has"
        q=""
        nhom="toi"
        nhomOptions={['Bao bì - đóng gói - tem nhãn']}
        laTruong={false}
        canEdit
        nhomMacDinh="toi"
        soNhomToi={6}
      />,
    )
  const oNhom = () =>
    screen.getByRole('combobox', { name: 'Nhóm vật tư' }) as HTMLSelectElement

  it('mở sẵn "Nhóm của tôi (6 nhóm)", không tính là đang lọc', () => {
    dungToi()
    expect(oNhom().value).toBe('toi')
    expect(oNhom().selectedOptions[0].textContent).toBe('Nhóm của tôi (6 nhóm)')
    expect(screen.queryByRole('button', { name: 'Bỏ lọc' })).toBeNull()
  })

  it('chọn "Mọi nhóm" → nhom=tat-ca; chọn lại của tôi → bỏ tham số', () => {
    dungToi()
    fireEvent.change(oNhom(), { target: { value: '' } })
    expect(push).toHaveBeenLastCalledWith('/warehouse/ton?nhom=tat-ca', { scroll: false })
    fireEvent.change(oNhom(), { target: { value: 'toi' } })
    expect(push).toHaveBeenLastCalledWith('/warehouse/ton', { scroll: false })
  })
})

/** GIÁ TRỊ TỒN (B1, bản vẽ SWXCvdRe… 02/12/2026). */
describe('Tồn kho · giá trị', () => {
  it('dải tổng của cả rổ, mã chưa giá đứng riêng; bấm sang rổ Chưa có giá', () => {
    dung()
    expect(document.body.textContent).toContain('13.868.412.000')
    expect(document.body.textContent).toContain('1.724 mã có giá')
    fireEvent.click(screen.getByRole('button', { name: /34 mã chưa có giá/ }))
    expect(push).toHaveBeenLastCalledWith('/warehouse/ton?ro=chua_gia', { scroll: false })
  })

  it('cột Đơn giá / Giá trị; mã chưa giá ghi chữ, không ghi 0', () => {
    dung()
    const dongA = screen.getByText('BAO0205').closest('tr') as HTMLElement
    expect(within(dongA).getByText('200.000')).toBeTruthy()
    const dongB = screen.getByText('BAO0326').closest('tr') as HTMLElement
    expect(within(dongB).getByText('chưa giá')).toBeTruthy()
  })

  it('Excel giá trị tồn đi theo bộ lọc đang xem', () => {
    dung()
    const a = screen.getByRole('link', { name: 'Xuất Excel giá trị tồn' })
    expect(a.getAttribute('href')).toBe('/api/dept/warehouse/stock/gia-tri')
  })
})
