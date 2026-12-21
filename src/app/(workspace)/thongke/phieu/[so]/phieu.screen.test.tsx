// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import type { TpDoc, TpLine } from '@/lib/trang-phieu'
import type { PhieuPayload } from '@/modules/dept/production/phieu.service'
import { a11yViolations } from '@/test/a11y'
import { KhongCoPhieu, PhieuScreen } from './PhieuScreen'

/**
 * TRANG PHIẾU (bản vẽ 08/12/2026 Artboard C, Bước 4). Dữ liệu theo hình phiếu thật
 * PBS-2026-1127 (Tổ Phôi, 05/12): bốn dòng chi tiết, 2 giờ công.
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
  usePathname: () => '/thongke/phieu/PBS-2026-1127',
}))

beforeEach(() => {
  push.mockReset()
  refresh.mockReset()
  goi.mockReset()
  goi.mockResolvedValue({ doi: 1 })
})
afterEach(cleanup)

const DOC: TpDoc = {
  id: 'D1',
  doc_no: 'PBS-2026-1127',
  lsx_id: 'L1',
  lsx_code: '02/26-27 - ROSCO',
  lsx_status: 'in_progress',
  stage: 'phoi',
  stage_label: 'Phôi',
  count_label: 'chi tiết',
  team_id: 'T-PHOI',
  team_name: 'Tổ Phôi',
  entry_date: '2026-12-05',
  shift: 1,
  worker_count: 1,
  hours_per_worker: 2,
  labor_hours: 2,
  note: null,
  nhap_bu: false,
  created_by: 'U-LOAN',
  created_by_name: 'Nguyễn Thị Kim Loan',
  created_at: '2026-12-05T08:38:00Z',
}
const line = (o: Partial<TpLine> & { id: string; name: string }): TpLine => ({
  component_id: `C-${o.id}`,
  product_code: '2723876-A',
  product_name: 'IBIZA Sofa',
  cluster: null,
  sort: 1,
  needed: 300,
  done: 100,
  // Mã một dòng lệnh: số cả lệnh = số của dòng (ca nhiều đợt tự ghi đè).
  needed_ma: o.needed !== undefined ? o.needed : 300,
  done_ma: o.done !== undefined ? o.done : 100,
  shipped: 0,
  qty: 100,
  defect: 0,
  rework: 0,
  kg: 80,
  dm_kg: 0.8,
  note: '',
  defect_code: null,
  defect_reason: '',
  ...o,
})

function payload(over: Partial<PhieuPayload> = {}): PhieuPayload {
  return {
    today: '2026-12-08',
    doc: DOC,
    lines: [
      line({ id: 'a', name: 'Ống chân trước' }),
      line({ id: 'b', name: 'Ống chân sau', qty: 131, done: 131, kg: 104.8 }),
      line({ id: 'c', name: 'Thanh ngang', needed: 150, done: 140, kg: 96 }),
      line({ id: 'd', name: 'Tay vịn', kg: 105.04 }),
    ],
    teams: [
      { id: 'T-PHOI', name: 'Tổ Phôi' },
      { id: 'T-PHOI2', name: 'Tổ Phôi 2' },
    ],
    defect_labels: { cong: 'Cong vênh' },
    ly_do: ['Cong vênh', 'Cắt sai kích thước'],
    ncr: [],
    lich_su: [],
    ke: { truoc: 'PBS-2026-1126', sau: null },
    closed: false,
    quyen: { sua: true, xoa: true },
    lap_san: false,
    ...over,
  }
}

const o = (label: string) => screen.getByLabelText(label) as HTMLInputElement
/** Ô ngày dd/mm/yyyy (`_erp/o-ngay`, 21/12/2026): ô chữ có tên, ô lịch ẩn cạnh nó thì không. */
const ngay = () =>
  screen.getByRole('textbox', { name: 'Ngày ghi sổ' }) as HTMLInputElement
const thanh = () => screen.getByRole('region', { name: 'Thay đổi chưa lưu' })

describe('Trang phiếu — theo tổng đơn hàng, không bày đợt (10/12/2026)', () => {
  /** Mọi chữ người dùng đọc được: nội dung + tooltip + nhãn trợ năng. */
  const chuNguoiDoc = (el: HTMLElement) =>
    [
      el.textContent ?? '',
      ...[...el.querySelectorAll('[title]')].map((x) => x.getAttribute('title') ?? ''),
      ...[...el.querySelectorAll('[aria-label]')].map(
        (x) => x.getAttribute('aria-label') ?? '',
      ),
    ].join('\n')

  it('một chi tiết nằm ở hai dòng lệnh: hai dòng sổ cùng Cần / Đã làm của cả lệnh, không chữ "đợt"', () => {
    const { container } = render(
      <PhieuScreen
        p={payload({
          lines: [
            line({
              id: 'a1',
              name: 'Ống chân',
              qty: 108,
              needed: 108,
              done: 108,
              needed_ma: 3728,
              done_ma: 120,
            }),
            line({
              id: 'a2',
              name: 'Ống chân',
              qty: 12,
              needed: 3620,
              done: 12,
              needed_ma: 3728,
              done_ma: 120,
            }),
          ],
        })}
      />,
    )
    const o2 = (tr: Element) =>
      [...tr.querySelectorAll('td')].slice(2, 4).map((td) => td.textContent)
    const dong = [...container.querySelectorAll('table.sx-tp tbody tr')]
    expect(dong.map(o2)).toEqual([
      ['3.728', '120'],
      ['3.728', '120'],
    ])
    // Dòng lệnh đầu đã đủ (108/108) nhưng cả lệnh còn thiếu → không tô vượt.
    expect(container.querySelector('td.vuot')).toBeNull()
    expect(chuNguoiDoc(container)).not.toMatch(/đợt/i)
  })
})

describe('Trang phiếu', () => {
  it('bày đầu phiếu, bốn dòng, chân tổng — và sạch a11y', async () => {
    const { container } = render(<PhieuScreen p={payload()} />)
    expect(screen.getByRole('heading', { name: 'PBS-2026-1127' })).toBeTruthy()
    expect(ngay().value).toBe('05/12/2026')
    expect((screen.getByLabelText('Tổ') as HTMLSelectElement).value).toBe('T-PHOI')
    expect(container.querySelector('.tp-dau .gc')!.textContent).toBe('= 2 giờ công')

    const luoi = container.querySelector('table.sx-tp')!
    expect(luoi.querySelectorAll('tbody tr')).toHaveLength(4)
    const chan = luoi.querySelector('tfoot')!
    expect(chan.textContent).toContain('4 dòng')
    expect(chan.textContent).toContain('IBIZA Sofa')
    expect(chan.textContent).toContain('431')
    expect(chan.textContent).toContain('385,84')
    // 385,84 kg / 2 giờ công
    expect(chan.textContent).toContain('192,9')

    // Chưa đổi gì → không có thanh chốt đáy.
    expect(screen.queryByRole('region', { name: 'Thay đổi chưa lưu' })).toBeNull()
    // Phiếu trước có, phiếu sau không.
    expect(
      screen
        .getByRole('link', { name: 'Phiếu trước: PBS-2026-1126' })
        .getAttribute('href'),
    ).toBe('/thongke/phieu/PBS-2026-1126')
    expect(screen.getByRole('link', { name: 'Không có phiếu sau' })).toBeTruthy()
    expect(await a11yViolations(container)).toEqual([])
  })

  it('sửa ô Đạt: thanh đáy nói trước → sau, số Đã làm / Kg / chân tổng đổi theo', () => {
    const { container } = render(<PhieuScreen p={payload()} />)
    fireEvent.change(o('Đạt · Ống chân trước'), { target: { value: '120' } })

    expect(thanh().textContent).toContain('Đã đổi 1 chỗ')
    expect(thanh().textContent).toContain('Ống chân trước · Đạt')
    expect(thanh().textContent).toContain('100 → 120')
    const td = o('Đạt · Ống chân trước').closest('td')!
    expect(td.className).toContain('chg')
    const dong = td.closest('tr')!
    // Đã làm 100 − 100 + 120; kg 80 → 96 theo định mức 0,8.
    expect(dong.children[3].textContent).toBe('120')
    expect(dong.children[7].textContent).toBe('96,00')
    expect(container.querySelector('table.sx-tp tfoot')!.textContent).toContain('451')

    fireEvent.click(within(thanh()).getByRole('button', { name: 'Bỏ thay đổi' }))
    expect(screen.queryByRole('region', { name: 'Thay đổi chưa lưu' })).toBeNull()
    expect(o('Đạt · Ống chân trước').value).toBe('100')
  })

  it('gõ lại đúng số cũ thì không tính là đổi', () => {
    render(<PhieuScreen p={payload()} />)
    fireEvent.change(o('Đạt · Tay vịn'), { target: { value: '100' } })
    expect(screen.queryByRole('region', { name: 'Thay đổi chưa lưu' })).toBeNull()
  })

  it('ô gõ sai: câu chặn chỉ đúng dòng, "Tới ô" đưa con trỏ tới, Lưu không gọi máy chủ', async () => {
    render(<PhieuScreen p={payload()} />)
    fireEvent.change(o('Đạt · Ống chân sau'), { target: { value: '12a' } })

    expect(thanh().textContent).toContain('Chưa lưu được: dòng 2 ô Đạt không phải số')
    expect(o('Đạt · Ống chân sau').closest('td')!.className).toContain('err')
    expect(o('Đạt · Ống chân sau').getAttribute('aria-invalid')).toBe('true')

    fireEvent.click(within(thanh()).getByRole('button', { name: 'Lưu thay đổi' }))
    expect(goi).not.toHaveBeenCalled()
    fireEvent.click(within(thanh()).getByRole('button', { name: 'Tới ô' }))
    await waitFor(() => expect(document.activeElement).toBe(o('Đạt · Ống chân sau')))
  })

  it('có Lỗi mà chưa ghi lý do thì chặn; ghi lý do rồi lưu được', async () => {
    render(<PhieuScreen p={payload()} />)
    fireEvent.change(o('Lỗi · Thanh ngang'), { target: { value: '3' } })
    expect(thanh().textContent).toContain('dòng 3 có Lỗi / Sửa lại thì phải ghi lý do')

    fireEvent.change(o('Lý do lỗi · Thanh ngang'), { target: { value: 'Cong vênh' } })
    expect(thanh().textContent).toContain('Đã đổi 2 chỗ')
    fireEvent.change(screen.getByLabelText('Lý do sửa (không bắt buộc)'), {
      target: { value: ' đếm lại ' },
    })
    fireEvent.click(within(thanh()).getByRole('button', { name: 'Lưu thay đổi' }))

    await waitFor(() => expect(goi).toHaveBeenCalledTimes(1))
    expect(goi).toHaveBeenCalledWith('/api/dept/production/phieu/D1', {
      method: 'PUT',
      body: {
        dau: {},
        edits: [{ id: 'c', defect_qty: 3, text: 'Cong vênh' }],
        deletes: [],
        reason: 'đếm lại',
      },
    })
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(screen.getByRole('status').textContent).toContain('Đã lưu 2 thay đổi')
  })

  it('sửa đầu phiếu: đổi ngày + tổ, ngày sau hôm nay thì chặn', async () => {
    render(<PhieuScreen p={payload()} />)
    fireEvent.change(ngay(), { target: { value: '09/12/2026' } })
    expect(thanh().textContent).toContain('ngày ghi sổ không được sau hôm nay')

    fireEvent.change(ngay(), { target: { value: '04/12/2026' } })
    fireEvent.change(screen.getByLabelText('Tổ'), { target: { value: 'T-PHOI2' } })
    expect(thanh().textContent).toContain('Đã đổi 2 chỗ')
    expect(thanh().textContent).toContain('05/12/2026 → 04/12/2026')
    // Xoá giờ công KHÔNG chặn (Q1: giờ công không bắt buộc).
    fireEvent.change(o('Giờ mỗi người'), { target: { value: '' } })
    expect(thanh().textContent).toContain('Đã đổi 3 chỗ')
    expect(screen.getByText('chưa có giờ công · không bắt buộc')).toBeTruthy()

    fireEvent.click(within(thanh()).getByRole('button', { name: 'Lưu thay đổi' }))
    await waitFor(() => expect(goi).toHaveBeenCalledTimes(1))
    expect(goi.mock.calls[0][1].body).toEqual({
      dau: {
        entry_date: '2026-12-04',
        team_department_id: 'T-PHOI2',
        hours_per_worker: null,
      },
      edits: [],
      deletes: [],
      reason: undefined,
    })
  })

  it('xoá dòng hai nhịp, chân tổng trừ dòng sẽ xoá; xoá hết thì chỉ sang Xoá phiếu', () => {
    const { container } = render(
      <PhieuScreen p={payload({ lines: [line({ id: 'a', name: 'Ống chân trước' })] })} />,
    )
    const nut = () => container.querySelector('button.sx-xo') as HTMLButtonElement
    fireEvent.click(nut())
    expect(nut().textContent).toBe('Xoá?')
    expect(screen.queryByRole('region', { name: 'Thay đổi chưa lưu' })).toBeNull()
    fireEvent.click(nut())
    expect(nut().textContent).toBe('Bỏ xoá')
    expect(thanh().textContent).toContain(
      'Chưa lưu được: xoá hết dòng là xoá phiếu — dùng nút Xoá phiếu',
    )
    fireEvent.click(nut())
    expect(screen.queryByRole('region', { name: 'Thay đổi chưa lưu' })).toBeNull()
  })

  it('xoá một trong bốn dòng thì lưu gửi đúng dòng đó', async () => {
    const { container } = render(<PhieuScreen p={payload()} />)
    const nut = () => container.querySelectorAll('button.sx-xo')[3] as HTMLButtonElement
    fireEvent.click(nut())
    fireEvent.click(nut())
    expect(container.querySelector('table.sx-tp tfoot')!.textContent).toContain(
      'không gồm 1 dòng sẽ xoá',
    )
    expect(thanh().textContent).toContain('đạt 100 → xoá dòng')
    fireEvent.click(within(thanh()).getByRole('button', { name: 'Lưu thay đổi' }))
    await waitFor(() => expect(goi).toHaveBeenCalledTimes(1))
    expect(goi.mock.calls[0][1].body.deletes).toEqual(['d'])
  })

  it('Xoá phiếu hai nhịp: nhịp một chỉ đổi chữ, nhịp hai mới gọi máy chủ rồi về danh sách ngày đó', async () => {
    render(<PhieuScreen p={payload()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Xoá phiếu' }))
    expect(goi).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Bấm lần nữa để xoá 4 dòng' }))
    await waitFor(() =>
      expect(goi).toHaveBeenCalledWith('/api/dept/production/phieu/D1', {
        method: 'DELETE',
      }),
    )
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith('/thongke/phieu?tu=2026-12-05&den=2026-12-05'),
    )
  })

  it('không phải người ghi: Xoá phiếu khoá và nói ai xoá được; đã giao tổ sau cũng khoá', () => {
    const { unmount } = render(
      <PhieuScreen p={payload({ quyen: { sua: true, xoa: false } })} />,
    )
    expect(screen.getByText('chỉ Kim Loan và quản trị xoá được')).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: 'Xoá phiếu', hidden: false }),
    ).toBeTruthy()
    unmount()

    render(
      <PhieuScreen
        p={payload({
          lines: [line({ id: 'a', name: 'Ống chân trước', done: 100, shipped: 60 })],
        })}
      />,
    )
    expect(
      screen.getByText('đã giao tổ sau 60 Ống chân trước — đảo phiếu giao trước'),
    ).toBeTruthy()
  })

  it('lệnh đã hoàn thành: chỉ xem — không ô gõ, không Ghi thêm / Xoá phiếu', async () => {
    const { container } = render(
      <PhieuScreen
        p={payload({
          closed: true,
          quyen: { sua: false, xoa: false },
          doc: { ...DOC, lsx_status: 'completed' },
        })}
      />,
    )
    expect(screen.getByText('Lệnh đã hoàn thành')).toBeTruthy()
    expect(container.querySelectorAll('table.sx-tp input')).toHaveLength(0)
    expect(container.querySelectorAll('.tp-dau input, .tp-dau select')).toHaveLength(0)
    expect(screen.queryByText('Xoá phiếu')).toBeNull()
    expect(screen.queryByText('Ghi thêm dòng')).toBeNull()
    expect(screen.queryByText('Ghi phiếu khác cùng ngày')).toBeNull()
    expect(screen.getByRole('link', { name: 'In' })).toBeTruthy()
    expect(await a11yViolations(container)).toEqual([])
  })

  it('vượt phải làm: không chặn, nói tại chỗ', () => {
    render(<PhieuScreen p={payload()} />)
    fireEvent.change(o('Đạt · Thanh ngang'), { target: { value: '200' } })
    // Đã làm 140 − 100 + 200 = 240 / phải làm 150.
    expect(
      screen.getByText('Thanh ngang — đã làm 240 / phải làm 150, vượt 90', {
        exact: false,
      }),
    ).toBeTruthy()
    expect(thanh().textContent).toContain('Đã đổi 1 chỗ')
  })

  it('tab Lịch sử sửa: bày từng lượt; bảng nhật ký chưa bật thì tab khoá', () => {
    const { unmount } = render(
      <PhieuScreen
        p={payload({
          lich_su: [
            {
              id: 'h1',
              at: '2026-12-07T09:44:00Z',
              actor: 'Trần Thị Hằng',
              reason: 'đếm lại',
              changes: [{ nhan: 'Ống chân trước · Đạt', truoc: '90', sau: '100' }],
            },
          ],
        })}
      />,
    )
    fireEvent.click(screen.getByRole('tab', { name: /Lịch sử sửa/ }))
    const bang = document.querySelector('table.sx-tpl')!
    expect(bang.textContent).toContain('07/12/2026 16:44')
    expect(bang.textContent).toContain('Ống chân trước · Đạt')
    expect(bang.textContent).toContain('đếm lại')
    expect(bang.querySelector('tfoot')!.textContent).toContain('1 lượt sửa')
    unmount()

    render(<PhieuScreen p={payload({ lich_su: null })} />)
    const tab = screen.getByText('Lịch sử sửa').closest('[aria-disabled="true"]')
    expect(tab).toBeTruthy()
  })

  it('phiếu có lỗi chưa có biên bản: nút Lập biên bản lỗi; đang sửa dở thì bảo lưu trước', () => {
    render(
      <PhieuScreen
        p={payload({
          lines: [
            line({
              id: 'a',
              name: 'Ống chân trước',
              defect: 2,
              defect_code: 'cong',
            }),
          ],
        })}
      />,
    )
    expect(screen.getByText('chưa lập biên bản lỗi')).toBeTruthy()
    expect(o('Lý do lỗi · Ống chân trước').value).toBe('Cong vênh')
    fireEvent.click(screen.getByRole('button', { name: 'Lập biên bản lỗi' }))
    expect(
      screen.getByRole('group', { name: 'Lập biên bản lỗi cho PBS-2026-1127' }),
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Thôi' }))

    fireEvent.change(o('Đạt · Ống chân trước'), { target: { value: '90' } })
    expect(screen.getByText('lưu thay đổi trước')).toBeTruthy()
  })

  it('số phiếu không có: nói lý do + lối về danh sách', () => {
    render(<KhongCoPhieu docNo="PBS-2026-9999" />)
    expect(screen.getByText('Không có phiếu số PBS-2026-9999')).toBeTruthy()
    expect(
      screen
        .getByRole('link', { name: 'Về danh sách Phiếu đã ghi ›' })
        .getAttribute('href'),
    ).toBe('/thongke/phieu')
  })
})

/** Bước 5 (08/12/2026): dòng ghi thêm cộng vào CHÍNH phiếu này — nút phải mở đúng khoá. */
describe('Trang phiếu — Ghi thêm dòng (08/12/2026)', () => {
  it('phiếu tự gõ: "Ghi thêm dòng" mở Ghi sản lượng đúng lệnh · công đoạn · ngày · tổ · ca', () => {
    render(<PhieuScreen p={payload({ doc: { ...DOC, shift: 2 } })} />)
    const href = screen.getByRole('link', { name: 'Ghi thêm dòng' }).getAttribute('href')!
    const q = new URLSearchParams(href.split('?')[1])
    expect(href.startsWith('/thongke/ghi?')).toBe(true)
    expect(Object.fromEntries(q)).toEqual({
      lsx: 'L1',
      stage: 'phoi',
      date: '2026-12-05',
      team: 'T-PHOI',
      ca: '2',
    })
  })

  it('phiếu nhập bù từ Excel không nhận dòng gõ tay → nút nói "phiếu khác"', () => {
    render(<PhieuScreen p={payload({ doc: { ...DOC, nhap_bu: true, shift: null } })} />)
    expect(screen.queryByText('Ghi thêm dòng')).toBeNull()
    const nut = screen.getByRole('link', { name: 'Ghi phiếu khác cùng ngày' })
    expect(nut.getAttribute('title')).toContain('nhập bù')
    expect(nut.getAttribute('href')).not.toContain('ca=')
  })

  it('phiếu chưa ghi ca → cũng là phiếu khác, nói cách gỡ', () => {
    render(<PhieuScreen p={payload({ doc: { ...DOC, shift: null } })} />)
    expect(
      screen
        .getByRole('link', { name: 'Ghi phiếu khác cùng ngày' })
        .getAttribute('title'),
    ).toContain('chọn ca ở đầu phiếu')
  })
})
