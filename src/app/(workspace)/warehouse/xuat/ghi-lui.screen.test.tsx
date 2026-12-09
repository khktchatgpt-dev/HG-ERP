// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { DEFAULT_DOC_TEMPLATES } from '@/lib/doc-templates'
import type { VatTuTon } from '@/lib/kho-chon-vat-tu'
import { XuatScreen } from './XuatScreen'

/**
 * NHẬP BÙ PHIẾU XUẤT VIẾT TAY (25/11/2026): phiếu xuất dưới xưởng từ 03/10 chỉ nằm
 * trên giấy. Kho nhập cả xấp cùng ngày → ghi sổ một tờ GHI LÙI xong, ngày phải giữ
 * nguyên cho tờ kế; nút "Làm mới" mới đưa ngày về hôm nay.
 */
const api = vi.fn()
vi.mock('@/lib/api', async (orig) => ({
  ...(await orig<typeof import('@/lib/api')>()),
  api: (...a: unknown[]) => api(...a),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(''),
}))
afterEach(() => {
  cleanup()
  api.mockReset()
  // Câu lý do vừa ghi được nhớ ở localStorage — không để test trước lọt sang test sau.
  localStorage.clear()
})

const TON: VatTuTon[] = [
  { id: 'm206', code: 'MUT0206', name: 'Mút D20 725X695X140', unit: 'Tấm', qty_ok: 620, ke: null, nhom: 'Mút' }, // prettier-ignore
]
const dung = () =>
  render(
    <XuatScreen
      noiNhan={[{ id: 'n-kho', name: 'Kho', grp: 'khac', department_id: null }]}
      gan={[]}
      tonSan={TON}
      donViKhac={{}}
      canKhaiDv={false}
      dvQuen={{}}
      today="2026-11-25"
      nguoiLap="Hà Nguyễn Nữ"
      canEdit
      company={{}}
      tpl={DEFAULT_DOC_TEMPLATES.PXK}
    />,
  )
const ngay = () =>
  screen.getByRole('textbox', { name: 'Ngày chứng từ' }) as HTMLInputElement

const oLyDo = () =>
  screen.getByRole('combobox', { name: 'Lý do xuất' }) as HTMLInputElement
/** Gõ vào ô Lý do rồi Enter — lấy dòng gợi ý đầu tiên. */
function goLyDo(chu: string) {
  fireEvent.focus(oLyDo())
  fireEvent.change(oLyDo(), { target: { value: chu } })
  fireEvent.keyDown(oLyDo(), { key: 'Enter' })
}
const guiDi = () =>
  (api.mock.calls.find((c) => c[1]?.method === 'POST')![1] as { body: { reason_code: string; reason: string } }).body // prettier-ignore

async function ghiMotTo(so: string, lyDo: string | null = 'sửa chữa máy') {
  if (lyDo) goLyDo(lyDo)
  const bp = screen.getByRole('combobox', { name: 'Nơi nhận' })
  fireEvent.focus(bp)
  fireEvent.change(bp, { target: { value: 'Kho' } })
  fireEvent.keyDown(bp, { key: 'Enter' })
  const tim = screen.getByRole('combobox', { name: 'Tìm vật tư để thêm dòng' })
  fireEvent.focus(tim)
  fireEvent.change(tim, { target: { value: 'MUT0206' } })
  fireEvent.keyDown(tim, { key: 'Enter' })
  const o = document.getElementById('xuat-qty-0') as HTMLInputElement
  fireEvent.change(o, { target: { value: so } })
  fireEvent.blur(o)
  const thanh = screen.getByRole('group', { name: 'Ghi sổ phiếu xuất' })
  fireEvent.click(within(thanh).getByRole('button', { name: 'Ghi sổ' }))
  await screen.findByText(/PXK-2026-00/)
}

describe('Xuất hàng · nhập bù phiếu viết tay', () => {
  it('ghi lùi 15/10 → ghi sổ xong ngày vẫn 15/10, phiếu gửi đúng ngày; Làm mới → hôm nay', async () => {
    let n = 31
    api.mockImplementation((_url: string, init?: { method?: string }) =>
      init?.method === 'POST'
        ? Promise.resolve({ id: `d${n}`, code: `PXK-2026-00${n++}` })
        : Promise.resolve({ rows: [] }),
    )
    dung()
    fireEvent.change(ngay(), { target: { value: '15/10/2026' } })
    await ghiMotTo('40')
    const body = guiDi() as unknown as { doc_date: string }
    expect(body.doc_date).toBe('2026-10-15')
    await waitFor(() => expect(ngay().value).toBe('15/10/2026'))

    fireEvent.click(screen.getByRole('button', { name: 'Làm mới' }))
    await waitFor(() => expect(ngay().value).toBe('25/11/2026'))
  })

  // 09/12/2026 — lý do ĐIỀN SẴN: 32/33 phiếu gõ tay là cấp cho tổ sản xuất mà ô Lý do
  // bắt chọn lại mỗi phiếu giữa hai mã không mã nào đúng.
  it('phiếu mở ra đã mang lý do "Cấp cho sản xuất"; đổi lý do rồi ghi sổ → phiếu sau về lại mặc định', async () => {
    api.mockImplementation(
      (_url: string, init?: { method?: string }) =>
      init?.method === 'POST' ? Promise.resolve({ id: 'd1', code: 'PXK-2026-0031' }) : Promise.resolve({ rows: [] }), // prettier-ignore
    )
    dung()
    expect(oLyDo().value).toBe('Cấp cho sản xuất')
    expect(screen.getByText(/loại Sản xuất/)).toBeTruthy()
    await ghiMotTo('10') // gõ "sửa chữa máy" → câu gợi ý của loại dùng chung · sửa chữa
    expect(guiDi()).toMatchObject({
      reason_code: 'X6',
      reason: 'X6 · Xuất dùng chung · sửa chữa — Sửa chữa máy',
    })
    await waitFor(() => expect(oLyDo().value).toBe('Cấp cho sản xuất'))
  })

  it('không đụng ô Lý do vẫn ghi sổ được — gửi X8 kèm chữ "X8 · Cấp cho sản xuất"', async () => {
    api.mockImplementation(
      (_url: string, init?: { method?: string }) =>
      init?.method === 'POST' ? Promise.resolve({ id: 'd1', code: 'PXK-2026-0031' }) : Promise.resolve({ rows: [] }), // prettier-ignore
    )
    dung()
    await ghiMotTo('5', null)
    expect(guiDi()).toMatchObject({ reason_code: 'X8', reason: 'X8 · Cấp cho sản xuất' })
  })

  // 09/12/2026 lần hai — Lý do + Diễn giải GỘP MỘT Ô gõ thẳng (chủ dự án: "phần lý do
  // có cho nhập tay không"; đo 0/33 phiếu có diễn giải khi còn là hai ô).
  it('bấm vào ô: xổ cả danh sách, mỗi câu kèm loại; không có "Xuất khác" trần', () => {
    api.mockImplementation(
      (_url: string, init?: { method?: string }) =>
      init?.method === 'POST' ? Promise.resolve({ id: 'd1', code: 'PXK-2026-0031' }) : Promise.resolve({ rows: [] }), // prettier-ignore
    )
    dung()
    fireEvent.focus(oLyDo())
    const dong = within(screen.getByRole('listbox', { name: 'Lý do xuất' }))
      .getAllByRole('option')
      .map((o) => o.textContent)
    expect(dong.slice(0, 3)).toEqual([
      'Cấp cho sản xuấtSản xuất',
      'Cấp bù hao hụtSản xuất',
      'Cấp đổi hàng lỗiSản xuất',
    ])
    expect(dong).toContain('Sửa chữa máyDùng chung · sửa chữa')
    expect(dong).toContain('Làm mẫuKhác')
    expect(dong.some((d) => d?.startsWith('Xuất khác'))).toBe(false)
  })

  it('gõ câu chưa có rồi Enter → ghi đúng câu đó; lần sau câu ấy đứng trong gợi ý', async () => {
    api.mockImplementation(
      (_url: string, init?: { method?: string }) =>
      init?.method === 'POST' ? Promise.resolve({ id: 'd1', code: 'PXK-2026-0031' }) : Promise.resolve({ rows: [] }), // prettier-ignore
    )
    dung()
    await ghiMotTo('3', 'cấp sơn bù ghế Ibiza đợt 2')
    expect(guiDi()).toMatchObject({
      reason_code: 'X8',
      reason: 'X8 · Cấp cho sản xuất — cấp sơn bù ghế Ibiza đợt 2',
    })
    await waitFor(() => expect(oLyDo().value).toBe('Cấp cho sản xuất'))
    fireEvent.focus(oLyDo())
    const dong = within(screen.getByRole('listbox', { name: 'Lý do xuất' }))
      .getAllByRole('option')
      .map((o) => o.textContent)
    expect(dong.slice(0, 2)).toEqual([
      'Cấp cho sản xuấtSản xuất',
      'cấp sơn bù ghế Ibiza đợt 2Sản xuất',
    ])
  })

  it('câu gõ tay có chữ "sửa" → đoán loại dùng chung · sửa chữa; ↓ đổi sang loại khác được', () => {
    api.mockImplementation(
      (_url: string, init?: { method?: string }) =>
      init?.method === 'POST' ? Promise.resolve({ id: 'd1', code: 'PXK-2026-0031' }) : Promise.resolve({ rows: [] }), // prettier-ignore
    )
    dung()
    fireEvent.focus(oLyDo())
    fireEvent.change(oLyDo(), { target: { value: 'sửa quạt hút bụi chuyền 2' } })
    const dong = () =>
      within(screen.getByRole('listbox', { name: 'Lý do xuất' }))
        .getAllByRole('option')
        .map((o) => o.textContent)
    expect(dong()).toEqual([
      'Ghi “sửa quạt hút bụi chuyền 2”Dùng chung · sửa chữa',
      'Ghi “sửa quạt hút bụi chuyền 2”Sản xuất',
      'Ghi “sửa quạt hút bụi chuyền 2”Khác',
    ])
    fireEvent.keyDown(oLyDo(), { key: 'ArrowDown' })
    fireEvent.keyDown(oLyDo(), { key: 'Enter' })
    expect(oLyDo().value).toBe('sửa quạt hút bụi chuyền 2')
    expect(screen.getByText(/loại Sản xuất/)).toBeTruthy()
  })

  it('gõ dở rồi Tab sang ô khác → câu vẫn được nhận (không mất chữ vừa gõ)', () => {
    api.mockImplementation(
      (_url: string, init?: { method?: string }) =>
      init?.method === 'POST' ? Promise.resolve({ id: 'd1', code: 'PXK-2026-0031' }) : Promise.resolve({ rows: [] }), // prettier-ignore
    )
    dung()
    fireEvent.focus(oLyDo())
    fireEvent.change(oLyDo(), { target: { value: 'thay nhám máy chà 3' } })
    fireEvent.blur(oLyDo(), {
      relatedTarget: screen.getByRole('combobox', { name: 'Nơi nhận' }),
    })
    expect(oLyDo().value).toBe('thay nhám máy chà 3')
    expect(screen.queryByRole('listbox', { name: 'Lý do xuất' })).toBeNull()
    expect(screen.getByText(/loại Sản xuất/)).toBeTruthy()
  })

  it('xoá trắng ô rồi bấm ra ngoài → trả về lý do đang có, phiếu không bao giờ trống lý do', () => {
    api.mockImplementation(
      (_url: string, init?: { method?: string }) =>
      init?.method === 'POST' ? Promise.resolve({ id: 'd1', code: 'PXK-2026-0031' }) : Promise.resolve({ rows: [] }), // prettier-ignore
    )
    dung()
    fireEvent.focus(oLyDo())
    fireEvent.change(oLyDo(), { target: { value: '' } })
    fireEvent.mouseDown(document.body)
    expect(oLyDo().value).toBe('Cấp cho sản xuất')
  })

  it('phiếu ghi hôm nay: ghi sổ xong ngày vẫn là hôm nay (không giữ gì lạ)', async () => {
    api.mockImplementation(
      (_url: string, init?: { method?: string }) =>
      init?.method === 'POST' ? Promise.resolve({ id: 'd1', code: 'PXK-2026-0031' }) : Promise.resolve({ rows: [] }), // prettier-ignore
    )
    dung()
    await ghiMotTo('10')
    expect(ngay().value).toBe('25/11/2026')
  })
})
