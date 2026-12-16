// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type {
  PgtDetail,
  PgtDetailLine,
} from '@/modules/dept/production/transfer-docs.service'
import { PhieuScreen } from './PhieuScreen'

/**
 * TRANG PHIẾU GIAO — nhận tách Đạt / Lỗi / Thiếu / Thừa (B2, bản vẽ YGuhv8bp…
 * khung 1–2). Phiếu mẫu dựng trên tên chi tiết thật của 02 ROSCO (DB chưa có
 * phiếu giao thật nào lúc viết — 12/12/2026).
 */
const push = vi.fn()
const refresh = vi.fn()
const goi = vi.fn()
vi.mock('@/lib/api', async (orig) => ({
  ...(await orig<typeof import('@/lib/api')>()),
  api: (...a: unknown[]) => goi(...a),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh, replace: vi.fn() }),
  usePathname: () => '/thongke/giao-nhan/PGT-2026-0007',
}))

beforeEach(() => {
  push.mockReset()
  refresh.mockReset()
  goi.mockReset()
  goi.mockResolvedValue({ doc_no: 'PGT-2026-0007' })
})
afterEach(cleanup)

const dong = (id: string, name: string, qty: number): PgtDetailLine => ({
  id,
  component_id: `c-${id}`,
  product_code: 'BN0229HG-IR',
  dot: null,
  cluster: null,
  name,
  spec: null,
  unit: 'cái',
  qty,
  received_qty: null,
  defect_qty: 0,
  defect_reason: null,
  diff_reason: null,
  note: null,
  sua_vet: null,
})

const PHIEU: PgtDetail = {
  id: 'D7',
  doc_no: 'PGT-2026-0007',
  status: 'da_giao',
  lsx: { id: 'L1', code: '02/26-27 - ROSCO', customer_name: 'ROSCO', ship_date: null },
  from: { team_id: 'T-PHOI', team: 'Tổ Phôi', stage: 'phoi', stage_label: 'Phôi' },
  to: { team_id: 'T-HAN', team: 'Tổ Hàn', stage: 'han', stage_label: 'Hàn' },
  entry_date: '2026-12-12',
  note: null,
  cancel_reason: null,
  giver_name: 'Nguyễn Văn Tài',
  receiver_name: null,
  created_by_name: 'Thống kê Loan',
  created_at: '2026-12-12T01:00:00Z',
  received_by_name: null,
  received_at: null,
  nhan_ho: false,
  reverses: null,
  reversed_by: [],
  lines: [dong('a', 'Thanh dọc mê', 1000), dong('b', 'Viền mê dưới', 200)],
  can: { nhan: true, huy: true, dao: false, sua: true },
  se_nhan_ho: false,
  to_head: 'Lê Văn Hùng',
  kind: 'giao',
  chenh: [],
  ke_tiep: 'PGT-2026-0008',
  tra_loi: null,
  noi: null,
}

const go = (label: string, v: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value: v } })

describe('Trang phiếu — nhận tách (B2)', () => {
  it('Đạt mặc định = Giao; nhận đủ gửi Đạt = Giao, Lỗi 0', () => {
    render(<PhieuScreen data={PHIEU} />)
    expect(screen.getByLabelText<HTMLInputElement>('Đạt Thanh dọc mê').value).toBe('1000')
    fireEvent.click(screen.getAllByRole('button', { name: 'Xác nhận nhận' })[0])
    const body = goi.mock.calls[0][1].body
    expect(body.action).toBe('nhan')
    expect(body.lines[0]).toMatchObject({
      transfer_id: 'a',
      received_qty: 1000,
      defect_qty: 0,
    })
  })

  it('có Lỗi mà chưa chọn lý do → thanh chốt chặn, nói đúng dòng; Thiếu tự tính', () => {
    render(<PhieuScreen data={PHIEU} />)
    go('Đạt Thanh dọc mê', '970')
    go('Lỗi Thanh dọc mê', '12')
    expect(screen.getByText(/Thanh dọc mê: có 12 Lỗi nhưng chưa chọn lý do/)).toBeTruthy()
    // Thiếu = 1000 − 970 − 12 = 18 (cột tự tính, không ô gõ).
    expect(screen.getAllByText('18').length).toBeGreaterThan(0)
    expect(screen.getByText(/sẽ mở 2 dòng chênh/)).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: 'Xác nhận nhận' })[1])
    expect(goi).not.toHaveBeenCalled()
  })

  it('chọn lý do → gửi Đạt + Lỗi + mã lý do', () => {
    render(<PhieuScreen data={PHIEU} />)
    go('Đạt Thanh dọc mê', '970')
    go('Lỗi Thanh dọc mê', '12')
    go('Lý do lỗi Thanh dọc mê', 'sai_kt')
    expect(screen.queryByText(/chưa chọn lý do/)).toBeNull()
    fireEvent.click(screen.getAllByRole('button', { name: 'Xác nhận nhận' })[1])
    expect(goi.mock.calls[0][1].body.lines[0]).toMatchObject({
      received_qty: 970,
      defect_qty: 12,
      defect_reason: 'sai_kt',
    })
  })

  it('nhận thừa bắt ghi chú', () => {
    render(<PhieuScreen data={PHIEU} />)
    go('Đạt Viền mê dưới', '205')
    expect(
      screen.getByText(/Viền mê dưới: nhận thừa 5 — ghi lý do ở ghi chú/),
    ).toBeTruthy()
    go('Ghi chú Viền mê dưới', 'tổ Phôi đếm thiếu lúc lập')
    expect(screen.queryByText(/nhận thừa/)).toBeNull()
  })

  it('phiếu đã nhận có chênh: tab Chênh đếm số dòng, lưới chỉ đọc', () => {
    render(
      <PhieuScreen
        data={{
          ...PHIEU,
          status: 'da_nhan',
          can: { nhan: false, huy: false, dao: true, sua: false },
          lines: [
            {
              ...dong('a', 'Thanh dọc mê', 1000),
              received_qty: 970,
              defect_qty: 12,
              defect_reason: 'sai_kt',
            },
          ],
          chenh: [
            {
              id: 'x1',
              transfer_id: 'a',
              kind: 'loi',
              qty: 12,
              status: 'mo',
              cach: null,
              reason: null,
              ref_doc_no: null,
            },
            {
              id: 'x2',
              transfer_id: 'a',
              kind: 'thieu',
              qty: 18,
              status: 'mo',
              cach: null,
              reason: null,
              ref_doc_no: null,
            },
          ],
        }}
      />,
    )
    expect(screen.queryByLabelText('Đạt Thanh dọc mê')).toBeNull()
    expect(screen.getByText('sai kích thước')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: /Chênh/ }))
    expect(screen.getAllByRole('link', { name: 'Xử lý ›' })).toHaveLength(2)
  })

  it('phiếu bù nói bù cho phiếu nào; thanh đáy theo trạng thái', () => {
    render(
      <PhieuScreen
        data={{
          ...PHIEU,
          status: 'da_nhan',
          can: { nhan: false, huy: false, dao: true, sua: false },
          noi: { loai: 'bu', doc_no: 'PGT-2026-0005' },
        }}
      />,
    )
    expect(screen.getByText(/Giao bù dòng Thiếu của/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'PGT-2026-0005' })).toBeTruthy()
    expect(screen.getByText(/Đã nhận: không sửa/)).toBeTruthy()
  })
})
