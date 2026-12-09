// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { DEFAULT_DOC_TEMPLATES } from '@/lib/doc-templates'
import type { VatTuTon } from '@/lib/kho-chon-vat-tu'
import { XuatScreen } from './XuatScreen'

/**
 * XUẤT THEO ĐƠN VỊ KHÁC (0314, 09/12/2026 — PNK-2026-0299: long đền mua theo Kg, tổ xin
 * theo Con). Mã có đơn vị khác thì ô Lần này kèm ô chọn đơn vị; gõ 300 Con thì sổ ghi
 * 0,25 Kg. Mã không khai thì không có ô chọn — màn như cũ.
 */

const api = vi.fn()
vi.mock('@/lib/api', async (orig) => ({
  ...(await orig<typeof import('@/lib/api')>()),
  api: (...a: unknown[]) => api(...a),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))
afterEach(() => {
  cleanup()
  api.mockReset()
})

const TON: VatTuTon[] = [
  { id: 'm42', code: 'NK-0042', name: 'LĐN 6x16x5, đen', unit: 'Kg', qty_ok: 1, ke: null, nhom: 'Bu lông' }, // prettier-ignore
  { id: 'm3', code: 'VIT0012', name: 'Vít đầu dù 4x15', unit: 'Con', qty_ok: 3000, ke: null, nhom: 'Bu lông' }, // prettier-ignore
]

function themDong(q: string) {
  const o = screen.getByRole('combobox', { name: 'Tìm vật tư để thêm dòng' })
  fireEvent.focus(o)
  fireEvent.change(o, { target: { value: q } })
  fireEvent.keyDown(o, { key: 'Enter' })
}

describe('Xuất hàng · đơn vị khác', () => {
  it('chọn Con, gõ 300 → sổ ghi 0,25 Kg; đổi về Kg là gõ thẳng số kg', () => {
    render(
      <XuatScreen
        noiNhan={[{ id: 'n-kho', name: 'Kho', grp: 'khac', department_id: null }]}
        gan={[]}
        tonSan={TON}
        donViKhac={{ m42: [{ unit: 'Con', factor: 1 / 1200 }] }}
        canKhaiDv={false}
        dvQuen={{}}
        today="2026-12-09"
        nguoiLap="Thủ kho"
        canEdit
        company={{}}
        tpl={DEFAULT_DOC_TEMPLATES.PXK}
      />,
    )
    themDong('NK-0042')
    themDong('VIT0012')
    // Mã không khai đơn vị khác: không có ô chọn.
    expect(screen.queryByRole('combobox', { name: 'Đơn vị VIT0012' })).toBeNull()

    const dv = screen.getByRole('combobox', {
      name: 'Đơn vị NK-0042',
    }) as HTMLSelectElement
    fireEvent.change(dv, { target: { value: 'Con' } })
    const so = document.getElementById('xuat-qty-0') as HTMLInputElement
    fireEvent.change(so, { target: { value: '300' } })
    fireEvent.keyDown(so, { key: 'Enter' })
    // Cột Sổ ghi (theo ĐVT kho) + tồn quy ra con ở cột Tồn (Q3).
    // Con ↔ Kg là hệ số cân đo → "≈" (0316, luật 2).
    expect(screen.getByText('≈0,25 Kg')).toBeTruthy()
    expect(screen.getByText(/≈1.200/)).toBeTruthy()
    // Chân tổng tách theo ĐVT kho, không cộng lẫn.
    expect(screen.getByText('Sổ ghi theo ĐVT kho: 0,25 Kg')).toBeTruthy()

    // 1.500 con = 1,25 kg > tồn 1 kg → báo thiếu theo ĐVT kho.
    fireEvent.change(so, { target: { value: '1.500' } })
    fireEvent.keyDown(so, { key: 'Enter' })
    expect(screen.getByText('≈1,25 Kg')).toBeTruthy()
    expect(screen.getByText(/thiếu 0,25/)).toBeTruthy()

    fireEvent.change(dv, { target: { value: 'Kg' } })
    // Về Kg: số đang gõ hiểu là kg, tồn không còn quy ra con.
    expect(screen.getByText('1.500 Kg')).toBeTruthy()
    expect(screen.queryByText(/≈/)).toBeNull()
  })

  it('khai đơn vị NGAY trên dòng: "1 Kg = 650 Con" → lưu danh mục, chọn được luôn', async () => {
    api.mockResolvedValue({ units: [{ unit: 'Con', factor: 1 / 650 }] })
    render(
      <XuatScreen
        noiNhan={[{ id: 'n-kho', name: 'Kho', grp: 'khac', department_id: null }]}
        gan={[]}
        tonSan={[
          { ...TON[0], id: 'm234', code: 'NK-0234', name: 'LĐN 10x20x7', qty_ok: 2 },
        ]}
        donViKhac={{}}
        canKhaiDv
        dvQuen={{}}
        today="2026-12-09"
        nguoiLap="Thủ kho"
        canEdit
        company={{}}
        tpl={DEFAULT_DOC_TEMPLATES.PXK}
      />,
    )
    themDong('NK-0234')
    const dv = screen.getByRole('combobox', { name: 'Đơn vị NK-0234' })
    fireEvent.change(dv, { target: { value: '__them__' } })
    // Q5: đang khai dở thì chưa ghi sổ được — câu chặn nói dòng nào.
    expect(screen.getByText(/NK-0234 đang khai đơn vị/)).toBeTruthy()
    const ten = screen.getByRole('textbox', { name: 'Đơn vị mới NK-0234' })
    fireEvent.change(ten, { target: { value: 'Con' } })
    fireEvent.blur(ten)
    const so = screen.getByRole('textbox', { name: 'Số quy đổi NK-0234' })
    fireEvent.change(so, { target: { value: '650' } })
    fireEvent.blur(so)
    fireEvent.click(screen.getByRole('button', { name: 'Lưu đơn vị' }))
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Lưu đơn vị' })).toBeNull(),
    )
    expect(api).toHaveBeenCalledWith('/api/dept/warehouse/materials/m234/units', {
      method: 'PUT',
      body: { dong: [{ unit: 'Con', n: '650', ve: 'Kg', dao: true, loai: 'uoc_luong' }] },
    })
    expect((dv as HTMLSelectElement).value).toBe('Con')
    const o = document.getElementById('xuat-qty-0') as HTMLInputElement
    fireEvent.change(o, { target: { value: '1.300' } })
    fireEvent.keyDown(o, { key: 'Enter' })
    expect(screen.getByText('≈2 Kg')).toBeTruthy()
  })

  it('không có quyền sửa danh mục: mã chưa khai thì không có ô chọn đơn vị', () => {
    render(
      <XuatScreen
        noiNhan={[{ id: 'n-kho', name: 'Kho', grp: 'khac', department_id: null }]}
        gan={[]}
        tonSan={TON}
        donViKhac={{}}
        canKhaiDv={false}
        dvQuen={{}}
        today="2026-12-09"
        nguoiLap="Thủ kho"
        canEdit
        company={{}}
        tpl={DEFAULT_DOC_TEMPLATES.PXK}
      />,
    )
    themDong('NK-0042')
    expect(screen.queryByRole('combobox', { name: 'Đơn vị NK-0042' })).toBeNull()
  })
})
