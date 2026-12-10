// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { gomTheoMaHang } from '@/lib/ghi-gom-dot'
import { defaultStageMeta } from '@/lib/stage-config'
import type {
  EntrySheetGroup,
  EntrySheetLine,
} from '@/modules/dept/production/worklist.service'
import { GhiScreen } from './GhiScreen'
import type { Sheet } from './ghi.shared'
import type { PhieuSan } from '@/lib/phieu-cong'

/**
 * GHI LÀ VÀO SỔ (chủ dự án chốt 08/12/2026, bản vẽ WufCimq4… Bước 1).
 *
 * Đo 07/12: 16 / 17 phiếu thống kê tự gõ kẹt ở NHÁP (15.794 SP không vào Sổ công
 * đoạn) vì "Ghi sổ chính thức" bắt giờ công, thiếu thì chỉ còn "Lưu nháp". Màn
 * nay một nút "Ghi sổ", giờ công trống không chặn. Dòng dựng theo lệnh thật
 * 02/26-27 - ROSCO, mã 2723876-A, chi tiết "Ống chân".
 */

const api = vi.fn()
vi.mock('@/lib/api', async (orig) => ({
  ...(await orig<typeof import('@/lib/api')>()),
  api: (...a: unknown[]) => api(...a),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/thongke/ghi',
}))

beforeEach(() => {
  localStorage.clear()
  api.mockReset().mockResolvedValue({ warnings: [], doc_no: 'PBS-2026-1128' })
})
afterEach(cleanup)

const TEAM = 'team-phoi'
const dong: EntrySheetLine = {
  component_id: 'c-ong',
  kind: 'part',
  is_virtual: false,
  cluster: 'Chân giữa',
  name: 'Ống chân',
  unit: 'cái',
  dm_kg: 0.895,
  qty_per_unit: 2,
  spec: null,
  cum_ct: null,
  cum_khai: null,
  needed: 3728,
  done: 431,
  pending: 0,
  remaining: 3297,
  today_qty: 0,
  days: [],
  available: null,
}
const nhom: EntrySheetGroup = {
  order_line_id: 'ol1',
  lsx_id: 'rosco2',
  lsx_code: '02/26-27 - ROSCO',
  customer_name: 'ROSCO',
  product_code: '2723876-A',
  product_name: 'IBIZA Sofa',
  qty: 1864,
  unit: 'cái',
  image_src: null,
  dot: null,
  ship_date: '2027-01-15',
  dot_sort: 0,
  lines: [dong],
}
const sheet: Sheet = {
  lsx: {
    id: 'rosco2',
    code: '02/26-27 - ROSCO',
    customer_name: 'ROSCO',
    ship_date: '2027-01-15',
    status: 'in_progress',
  },
  stage: 'phoi',
  stage_label: 'Phôi',
  stages: [{ code: 'phoi', label: 'Phôi', n: 1, n_by_sp: { '2723876-A': 1 } }],
  stage_cfg: defaultStageMeta('phoi'),
  teams: [{ id: TEAM, name: 'Tổ Phôi', stage_code: 'phoi' }],
  targets: [],
  groups: gomTheoMaHang<EntrySheetLine, EntrySheetGroup>([nhom]).map((g) => ({
    ...g,
    han: null,
  })),
  suggested: [],
  recent_defect_reasons: [],
  defect_codes: [],
  truncated: 0,
  stage_fields: [],
  today: '2026-12-08',
  can_record: true,
}

const dung = (over: Partial<Parameters<typeof GhiScreen>[0]> = {}) =>
  render(<GhiScreen sheet={sheet} userTeamId={TEAM} lsxOptions={[]} {...over} />)

const goDat = (so: string) => {
  const o = screen.getByLabelText('Đạt Ống chân')
  fireEvent.change(o, { target: { value: so } })
  fireEvent.blur(o)
}

describe('Ghi sản lượng — ghi là vào sổ (08/12/2026)', () => {
  it('không còn nút "Lưu nháp"; nút chính là "Ghi sổ"; giờ công nói rõ không bắt buộc', () => {
    dung()
    expect(screen.queryByText('Lưu nháp')).toBeNull()
    expect(screen.queryByText('Ghi sổ chính thức')).toBeNull()
    expect(screen.getByRole('button', { name: 'Ghi sổ' })).toBeTruthy()
    expect(screen.getByText(/giờ công\s*· không bắt buộc/)).toBeTruthy()
  })

  it('THIẾU giờ công vẫn ghi được: gửi một lượt, không cờ submit, giờ công null', async () => {
    dung()
    goDat('120')
    const nut = screen.getByRole('button', { name: 'Ghi sổ' })
    expect(nut.getAttribute('aria-disabled')).toBeNull()
    expect(screen.getByText(/giờ công: chưa có/)).toBeTruthy()
    fireEvent.click(nut)
    await waitFor(() => expect(api).toHaveBeenCalledTimes(1))
    const [url, opt] = api.mock.calls[0] as [string, { body: Record<string, unknown> }]
    expect(url).toBe('/api/dept/production/lsx/rosco2/entries')
    expect(opt.body).not.toHaveProperty('submit')
    expect(opt.body).toMatchObject({
      stage: 'phoi',
      entry_date: '2026-12-08',
      team_department_id: TEAM,
      worker_count: null,
      hours_per_worker: null,
      entries: [expect.objectContaining({ component_id: 'c-ong', qty: 120 })],
    })
    // Câu báo nói "ghi sổ" (không còn "lưu nháp" / "ghi chính thức") + ngày của phiếu.
    expect(
      await screen.findByText(
        /Đã ghi 1 dòng vào phiếu mới PBS-2026-1128 cho ngày 08\/12\/2026/,
      ),
    ).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Mở phiếu ›' }).getAttribute('href')).toBe(
      '/thongke/phieu/PBS-2026-1128',
    )
  })

  it('CÓ giờ công thì đi theo phiếu (4 người × 7 giờ)', async () => {
    dung()
    goDat('120')
    fireEvent.change(screen.getByLabelText('Số công nhân'), { target: { value: '4' } })
    fireEvent.change(screen.getByLabelText('Giờ mỗi người'), { target: { value: '7' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ghi sổ' }))
    await waitFor(() => expect(api).toHaveBeenCalledTimes(1))
    expect((api.mock.calls[0] as [string, { body: unknown }])[1].body).toMatchObject({
      worker_count: 4,
      hours_per_worker: 7,
    })
  })

  it('giờ công gõ SAI (2,5 người) thì chặn tại chỗ, không gửi', () => {
    dung()
    goDat('120')
    fireEvent.change(screen.getByLabelText('Số công nhân'), { target: { value: '2,5' } })
    const nut = screen.getByRole('button', { name: 'Ghi sổ' })
    expect(nut.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(nut)
    expect(api).not.toHaveBeenCalled()
    expect(screen.getByText(/Chưa ghi sổ được: giờ công: số công nhân/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Sửa giờ công' })).toBeTruthy()
  })

  it('bấm Huỷ thì câu đỏ của lượt bấm trước không ở lại (soi màn thật 08/12/2026)', () => {
    dung()
    goDat('120')
    fireEvent.change(screen.getByLabelText('Số công nhân'), { target: { value: '2,5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ghi sổ' }))
    expect(screen.getByText(/Chưa ghi sổ được/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Huỷ' }))
    expect(screen.queryByText(/Chưa ghi sổ được/)).toBeNull()
    expect(api).not.toHaveBeenCalled()
  })
})

/**
 * GHI THÊM CỘNG VÀO PHIẾU ĐÃ CÓ (bản vẽ WufCimq4… Q2, Bước 5 — 08/12/2026).
 * Đo: ngày 02/12 Tổ Phôi gõ 5 phiếu cho cùng một lệnh, cách nhau vài phút. Màn nói
 * TRƯỚC lượt này vào phiếu nào bằng đúng hàm máy chủ dùng (lib/phieu-cong).
 */
describe('Ghi sản lượng — ghi thêm cộng vào phiếu đã có (08/12/2026)', () => {
  const phieu = (over: Partial<PhieuSan> = {}): PhieuSan => ({
    id: 'doc-cu',
    doc_no: 'PBS-2026-1111',
    lsx_id: 'rosco2',
    stage: 'phoi',
    team_id: TEAM,
    entry_date: '2026-12-08',
    shift: 1,
    status: 'da_xac_nhan',
    nhap_bu: false,
    worker_count: null,
    hours_per_worker: null,
    note: null,
    created_at: '2026-12-08T02:00:00Z',
    lines: 2,
    ...over,
  })
  const coPhieu = (over: Partial<PhieuSan> = {}) =>
    dung({ phieuSan: [phieu(over)], phieuSanTu: '2026-11-25' })
  /** Dải xanh trên lưới — nơi màn nói lượt này cộng vào phiếu nào. */
  const thanh = () => document.querySelector('.sx-note.ok')?.textContent ?? ''

  it('đã có phiếu cùng ngày · lệnh · công đoạn · tổ · ca → dải xanh nói "cộng vào PBS-…"', () => {
    coPhieu()
    expect(thanh()).toBe(
      'Lượt này cộng vào PBS-2026-1111 (đã có 2 dòng), không lập phiếu mớiXem ở Phiếu đã ghi ›',
    )
    // Thanh chốt đáy KHÔNG thêm chữ — thêm là xuống hai dòng ở 1280 (đo 08/12/2026).
    expect(document.querySelector('.sx-cb')!.textContent).not.toContain('PBS-')
    expect(screen.getByRole('link', { name: 'PBS-2026-1111' }).getAttribute('href')).toBe(
      '/thongke/phieu/PBS-2026-1111',
    )
  })

  it('chưa có phiếu nào cùng khoá → lập phiếu mới là mặc định, màn không nói gì thêm', () => {
    dung({ phieuSan: [], phieuSanTu: '2026-11-25' })
    expect(thanh()).toBe('')
  })

  it('đổi ca là sang phiếu khác', () => {
    coPhieu()
    expect(thanh()).toContain('cộng vào')
    fireEvent.change(screen.getByLabelText(/^Ca/), { target: { value: '2' } })
    expect(thanh()).toBe('')
  })

  it('ngày nằm ngoài khoảng đã tải → không hứa gì', () => {
    dung({ phieuSan: [phieu()], phieuSanTu: '2026-11-25', initialDate: '2026-11-01' })
    expect(thanh()).toBe('')
  })

  it('không có danh sách phiếu (đọc hỏng) → không hứa gì', () => {
    dung()
    expect(thanh()).toBe('')
  })

  it('ghi xong: dải xanh nói ghi THÊM vào phiếu đã có + lối mở phiếu', async () => {
    api.mockResolvedValue({
      warnings: [],
      doc_no: 'PBS-2026-1111',
      cong_vao: true,
      so_dong: 1,
    })
    coPhieu()
    goDat('84')
    fireEvent.click(screen.getByRole('button', { name: 'Ghi sổ' }))
    expect(
      await screen.findByText(
        /Đã ghi thêm 1 dòng vào PBS-2026-1111 \(phiếu đã có\) cho ngày 08\/12\/2026/,
      ),
    ).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Mở phiếu ›' }).getAttribute('href')).toBe(
      '/thongke/phieu/PBS-2026-1111',
    )
  })

  it('phiếu đích ĐÃ có giờ công → hai ô bày số của phiếu và khoá, không gửi lại giờ công', async () => {
    coPhieu({ worker_count: 1, hours_per_worker: 3.5 })
    const cn = screen.getByLabelText('Số công nhân') as HTMLInputElement
    const gio = screen.getByLabelText('Giờ mỗi người') as HTMLInputElement
    expect([cn.value, cn.disabled]).toEqual(['1', true])
    expect([gio.value, gio.disabled]).toEqual(['3,5', true])
    expect(document.querySelector('.gc')!.textContent).toContain(
      '3,5 giờ công của phiếu PBS-2026-1111',
    )
    expect(screen.queryByText(/giờ công: chưa có/)).toBeNull()
    goDat('84')
    fireEvent.click(screen.getByRole('button', { name: 'Ghi sổ' }))
    await waitFor(() => expect(api).toHaveBeenCalledTimes(1))
    expect((api.mock.calls[0] as [string, { body: unknown }])[1].body).toMatchObject({
      shift: 1,
      worker_count: null,
      hours_per_worker: null,
    })
  })

  it('phiếu đích CHƯA có giờ công → vẫn gõ được, gửi theo lượt này', async () => {
    coPhieu()
    const cn = screen.getByLabelText('Số công nhân') as HTMLInputElement
    expect(cn.disabled).toBe(false)
    goDat('84')
    fireEvent.change(cn, { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('Giờ mỗi người'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ghi sổ' }))
    await waitFor(() => expect(api).toHaveBeenCalledTimes(1))
    expect((api.mock.calls[0] as [string, { body: unknown }])[1].body).toMatchObject({
      worker_count: 2,
      hours_per_worker: 4,
    })
  })

  it('"Ghi thêm dòng" từ trang phiếu ca 2 → mở đúng ca 2', () => {
    dung({ initialShift: 2, phieuSan: [phieu({ shift: 2 })], phieuSanTu: '2026-11-25' })
    expect((screen.getByLabelText(/^Ca/) as HTMLSelectElement).value).toBe('2')
    expect(thanh()).toContain('cộng vào PBS-2026-1111')
  })
})

/**
 * THỐNG KÊ THEO TỔNG ĐƠN HÀNG, KHÔNG CHIA ĐỢT (chủ dự án 10/12/2026: "thống kê không
 * thể chia đợt … chỉ cần thống kê sản lượng theo tổng đơn hàng"). Lệnh vẫn lưu theo dòng
 * giao hàng (mã × đợt), nhưng màn gõ không bày chữ "đợt" ở đâu — kể cả tooltip; máy tự
 * chia số cho đợt xuất sớm trước (`chiaDot`).
 */
describe('Ghi sản lượng — theo tổng đơn hàng, không bày đợt (10/12/2026)', () => {
  /** Mọi chữ người dùng đọc được: nội dung + tooltip + nhãn trợ năng. */
  const chuNguoiDoc = (el: HTMLElement) =>
    [
      el.textContent ?? '',
      ...[...el.querySelectorAll('[title]')].map((x) => x.getAttribute('title') ?? ''),
      ...[...el.querySelectorAll('[aria-label]')].map(
        (x) => x.getAttribute('aria-label') ?? '',
      ),
    ].join('\n')

  const haiDot: Sheet = {
    ...sheet,
    groups: gomTheoMaHang<EntrySheetLine, EntrySheetGroup>([
      {
        ...nhom,
        order_line_id: 'ol1',
        qty: 54,
        dot: 'Xuất 11.11',
        ship_date: '2026-11-11',
        dot_sort: 0,
        lines: [
          { ...dong, component_id: 'c-ong-1', needed: 108, done: 0, remaining: 108 },
        ],
      },
      {
        ...nhom,
        order_line_id: 'ol2',
        qty: 1810,
        dot: 'Xuất 15.01',
        ship_date: '2027-01-15',
        dot_sort: 1,
        lines: [
          { ...dong, component_id: 'c-ong-2', needed: 3620, done: 0, remaining: 3620 },
        ],
      },
    ]).map((g) => ({ ...g, han: null })),
  }

  it('mã hai đợt: một dòng, "phải làm" là tổng cả lệnh, không chữ "đợt"; gõ 120 máy tự chia 108 + 12', async () => {
    const { container } = dung({ sheet: haiDot })
    expect(screen.getAllByLabelText('Đạt Ống chân')).toHaveLength(1)
    expect(container.textContent).toContain('1.864')
    goDat('120')
    expect(chuNguoiDoc(container)).not.toMatch(/đợt/i)

    fireEvent.click(screen.getByRole('button', { name: 'Ghi sổ' }))
    await waitFor(() => expect(api).toHaveBeenCalledTimes(1))
    const body = (
      api.mock.calls[0] as [
        string,
        { body: { entries: { component_id: string; qty: number }[] } },
      ]
    )[1].body
    expect(body.entries.map((e) => [e.component_id, e.qty])).toEqual([
      ['c-ong-1', 108],
      ['c-ong-2', 12],
    ])
  })
})
