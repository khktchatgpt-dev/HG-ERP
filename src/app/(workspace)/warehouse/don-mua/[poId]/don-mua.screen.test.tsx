// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { HangCuaDonData } from '../../nhap/tai-hang-cua-don'
import { DonMuaScreen, type PhanLenh } from './DonMuaScreen'

/**
 * KHO · TRANG MỘT ĐƠN (23/11/2026, thay hộp "Hàng của đơn"). Dữ liệu đóng băng
 * PO-2026-0100 lấy từ DB thật 12/10/2026 — cùng ca hộp cũ đã canh.
 */
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/warehouse/don-mua/id-PO-2026-0100',
}))
afterEach(cleanup)

const TODAY = '2026-10-12'
const PO100: HangCuaDonData = {
  po: {
    id: 'id-PO-2026-0100',
    code: 'PO-2026-0100',
    status: 'partial',
    supplier_name: 'CÔNG TY TNHH SX & TM DV TÂN THÀNH LONG',
    lsx_code: '09/26-27 - MX',
    lsx_id: 'l09',
    extra_lsx: ['10/26-27 - MX'],
    expected_at: '2026-10-12',
    assignee_name: 'Đặng Thị Thanh Nga',
    phu_trach: { ten: 'Đặng Thị Thanh Nga', chuc: 'mua hàng', sdt: null },
    ordered_at: '2026-10-02',
    contract_no: '01.2026',
    supplier_doc_no: null,
    note: 'Trước khi chạy hàng đại trà, cần xác nhận lại mẫu.',
    giao_tai: 'Lô C3, Cụm CN Cát Nhơn',
    thoi_han: 'Từ 7 đến 10 ngày',
    currency: 'VND',
    gom_vat: false,
  },
  lines: [
    { id: 'l1', code: 'NK-0143', name: 'Pat nhựa gắn sắt', unit: 'Cái', ordered: 816, received: 816, open: 0, khu_cho: 0, closed_short: false, dots: [1], phieu: [], spec: null, line_note: null, unit_price: null }, // prettier-ignore
    { id: 'l4', code: 'PKN0404', name: 'Nút chân 30x60x10, nâu', unit: 'Cái', ordered: 500, received: 0, open: 500, khu_cho: 0, closed_short: false, dots: [2], phieu: [], spec: null, line_note: null, unit_price: null }, // prettier-ignore
  ],
  free_lines: 0,
  shipments: [
    { id: 'dot-1', seq: 1, date: '2026-10-12', status: 'planned', note: null, lines: [{ po_line_id: 'l1', qty: 816 }] }, // prettier-ignore
    { id: 'dot-2', seq: 2, date: '2026-10-22', status: 'planned', note: null, lines: [{ po_line_id: 'l4', qty: 500 }] }, // prettier-ignore
  ],
  issues: [],
  batches: [],
  khu_cho_vao: {},
  anh: [],
  docs: [{ doc_id: 'd99', code: 'PNK-2026-0099', kind: 'receipt', at: '2026-10-06', qty_total: 4969, units: ['Cái'], reversed_by: null, so_ncc: null, nguoi_lap: 'NV Kho' }], // prettier-ignore
}

function dung(them: Partial<Parameters<typeof DonMuaScreen>[0]> = {}) {
  render(
    <DonMuaScreen
      data={PO100}
      phan={null}
      lenhLink={null}
      tab="dong"
      today={TODAY}
      canEdit
      {...them}
    />,
  )
}
const pane = () => screen.getByRole('toolbar', { name: 'Thao tác' })
const tab = (ten: RegExp) => fireEvent.click(screen.getByRole('tab', { name: ten }))

describe('Kho · trang một đơn', () => {
  it('Nhận hàng mở đúng đợt kế tiếp (đợt 1 đã nhập đủ trước)', () => {
    dung()
    const nhan = within(pane()).getByRole('link', { name: /Nhận hàng/ })
    expect(nhan.getAttribute('href')).toBe('/warehouse/nhap/id-PO-2026-0100?dot=dot-2')
    // Bản vẽ 3 (Q16): thông tin đơn gói vào MỘT dòng dưới tên.
    expect(document.body.textContent).toContain('đợt kế 2 · 22/10')
    expect(screen.getByText('Về một phần')).toBeTruthy()
  })

  it('mở ở "Tất cả" (dòng còn chờ trước); "Còn chờ" lọc; cột "Đã nhận ở phiếu" trỏ phiếu thật', () => {
    dung({
      data: {
        ...PO100,
        lines: PO100.lines.map((l) => (l.id === 'l1' ? { ...l, phieu: ['d99'] } : l)),
      },
    })
    const ma = () => screen.getAllByRole('row').map((r) => r.textContent ?? '')
    expect(ma().findIndex((t) => t.includes('PKN0404'))).toBeLessThan(
      ma().findIndex((t) => t.includes('NK-0143')),
    )
    fireEvent.click(screen.getByRole('radio', { name: /Còn chờ/ }))
    expect(screen.queryByText('NK-0143')).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: /Tất cả/ }))
    const bang = screen.getByRole('table', { name: /Dòng hàng/ })
    expect(
      within(bang).getByRole('link', { name: 'PNK-0099' }).getAttribute('href'),
    ).toBe('/warehouse/phieu/d99')
  })

  it('mở từ Theo mặt hàng: tô đúng dòng vừa tìm, vẫn mở lịch sử được', () => {
    dung({ dongTim: 'l4', tuMon: true })
    const tr = screen.getByText('món vừa tìm').closest('tr')!
    expect(tr.textContent).toContain('PKN0404')
    expect([...tr.classList]).toEqual(['d', 'dm-tim'])
    fireEvent.click(tr)
    expect([...tr.classList]).toEqual(['d', 'on', 'dm-tim'])
    expect(screen.getByRole('link', { name: 'Theo mặt hàng' }).getAttribute('href')).toBe(
      '/warehouse/nhap/mat-hang',
    )
  })

  it('Nhận một món: đúng đợt chở món đó, con trỏ đứng sẵn; dòng đã đủ không có nút', () => {
    dung({ dongTim: 'l4' })
    const u = '/warehouse/nhap/id-PO-2026-0100?dot=dot-2&dong=l4'
    const link = (ten: string) => screen.getByRole('link', { name: ten }).getAttribute('href') // prettier-ignore
    expect(link('Nhận Nút chân 30x60x10, nâu')).toBe(u)
    expect(link('Nhận hàng')).toBe(u)
    expect(screen.queryByRole('link', { name: 'Nhận Pat nhựa gắn sắt' })).toBeNull()
  })

  it('không có quyền ghi kho: không có nút Nhận ở dòng', () => {
    dung({ canEdit: false })
    expect(screen.queryByRole('link', { name: /^Nhận / })).toBeNull()
  })

  it('tab Đợt giao: đợt 1 "đã nhập đủ trước hạn"; tab Phiếu: ngày theo giờ VN', () => {
    dung()
    tab(/^Đợt giao/)
    expect(screen.getByText('đã nhập đủ trước hạn')).toBeTruthy()
    tab(/^Phiếu kho/)
    expect(screen.getByRole('link', { name: 'PNK-2026-0099' })).toBeTruthy()
    expect(screen.getByText('06/10')).toBeTruthy()
  })

  it('mở từ trang lệnh: cột phần của lệnh + đường quay về lệnh', () => {
    const phan: PhanLenh = {
      lsx_id: 'l09',
      code: '09/26-27 - MX',
      lenh_chinh: null,
      gop: ['10/26-27 - MX'],
      dong: {
        l1: { dat: 816, ve: 816, chia: false },
        l4: { dat: 200, ve: 0, chia: true },
      },
    }
    dung({ phan, lenhLink: { id: 'l09', code: '09/26-27 - MX' } })
    fireEvent.click(screen.getByRole('radio', { name: /Tất cả/ }))
    expect(screen.getByRole('columnheader', { name: 'Phần của 09-MX' })).toBeTruthy()
    expect(screen.getByText('cả dòng')).toBeTruthy()
    expect(screen.getByText(/200 đặt · 0 nhận/)).toBeTruthy()
    // Crumb và chuỗi chứng từ cùng trỏ trang lệnh.
    for (const a of screen.getAllByRole('link', { name: '09/26-27 - MX' }))
      expect(a.getAttribute('href')).toBe('/warehouse/don-hang/l09')
  })

  it('bày thông tin đơn, ghi chú đơn, quy cách + giá dòng và giá trị cả đơn', () => {
    dung({
      data: {
        ...PO100,
        lines: PO100.lines.map((l) =>
          l.id === 'l4' ? { ...l, spec: '30x60x10', unit_price: 1200 } : l,
        ),
      },
    })
    const band = screen.getByRole('group', { name: 'Thông tin đơn' })
    expect(band.textContent).toContain('01.2026')
    expect(band.textContent).toContain('Lô C3')
    expect(screen.getByText(/cần xác nhận lại mẫu/)).toBeTruthy()
    expect(screen.getByText('quy cách 30x60x10')).toBeTruthy()
    expect(document.body.textContent).toContain('giá trị đơn 600.000 chưa VAT')
  })

  it('"Phần của lệnh" ẩn khi mọi dòng là cả dòng; nhận ở xưởng nhà thì không bày "Nhận hàng tại"', () => {
    dung({
      data: {
        ...PO100,
        po: { ...PO100.po, giao_tai: 'CÔNG TY TNHH SX-TM HOÀNG GIA - Lô C3' },
      },
      phan: {
        lsx_id: 'l09',
        code: '09/26-27 - MX',
        lenh_chinh: null,
        gop: [],
        dong: {
          l1: { dat: 816, ve: 816, chia: false },
          l4: { dat: 500, ve: 0, chia: false },
        },
      },
      lenhLink: { id: 'l09', code: '09/26-27 - MX' },
    })
    expect(screen.queryByRole('columnheader', { name: /Phần của/ })).toBeNull()
    expect(screen.queryByText('Nhận hàng tại')).toBeNull()
  })

  it('không có quyền ghi kho: Nhận hàng khoá, nói phòng giữ quyền', () => {
    dung({ canEdit: false })
    const nut = within(pane()).getByRole('button', { name: /Nhận hàng/ })
    expect(nut.getAttribute('aria-disabled')).toBe('true')
    expect(nut.getAttribute('title')).toMatch(/Chỉ phòng Kho/)
  })

  it('B2: mỗi phiếu một cột (DCK = Mở khoá), Khu chờ + Dư, bấm dòng bung lịch sử', () => {
    dung({
      data: {
        ...PO100,
        lines: [
          { ...PO100.lines[0], id: "s1", code: "SON0112", ordered: 500, received: 420, open: 80, khu_cho: 80 }, // prettier-ignore
          { ...PO100.lines[1], id: "o1", code: "OC0450", ordered: 2000, received: 2150, open: 0 }, // prettier-ignore
        ],
        shipments: [],
        docs: [
          { doc_id: "p1", code: "PNK-2026-0240", kind: "receipt", at: "2026-10-01", qty_total: 2530, units: ["kg", "con"], reversed_by: null, so_ncc: "BB-1", nguoi_lap: "NV Kho" }, // prettier-ignore
          { doc_id: "k1", code: "DCK-2026-0012", kind: "receipt", at: "2026-10-03", qty_total: 40, units: ["kg"], reversed_by: null, so_ncc: null, nguoi_lap: "NV Kho" }, // prettier-ignore
        ],
        batches: [
          { date: "2026-10-01", doc_id: "p1", doc_code: "PNK-2026-0240", supplier_doc_no: "BB-1", by_line: { s1: { qty: 380, rejected: 0 }, o1: { qty: 2150, rejected: 0 } } }, // prettier-ignore
          { date: "2026-10-03", doc_id: "k1", doc_code: "DCK-2026-0012", supplier_doc_no: null, by_line: { s1: { qty: 40, rejected: 0 } } }, // prettier-ignore
        ],
        khu_cho_vao: { p1: { s1: 120 } },
      },
    })
    const cot = screen.getAllByRole('columnheader').map((c) => c.textContent)
    expect(cot).toContain('PNK-0240 01/10')
    expect(cot.some((c) => c?.startsWith('Mở khoá'))).toBe(true)
    expect(cot).toContain('Khu chờ')
    expect(cot).toContain('Dư')
    expect(cot).not.toContain('Đã nhận ở phiếu')
    expect(screen.getByText(/[+]120 K/)).toBeTruthy()
    const dong = screen
      .getAllByRole('row')
      .find((r) => r.textContent?.includes('OC0450'))!
    expect(dong.textContent).toContain('150')
    // bung → gập
    const son = screen
      .getAllByRole('row')
      .find((r) => r.textContent?.includes('SON0112'))!
    fireEvent.click(son)
    const ls = screen.getByRole('list', { name: /Lịch sử nhận SON0112/ })
    expect(ls.textContent).toContain('120 vào khu chờ')
    expect(ls.textContent).toContain('BB-1')
    expect(ls.textContent).toContain('mở khoá 40')
    fireEvent.click(son)
    expect(screen.queryByRole('list', { name: /Lịch sử nhận/ })).toBeNull()
  })

  it('B2: từ 7 phiếu gộp về một cột Đã nhận ở phiếu', () => {
    const batches = Array.from({ length: 7 }, (_, i) => ({ date: `2026-10-0${i + 1}`, doc_id: `b${i}`, doc_code: `PNK-2026-010${i}`, supplier_doc_no: null, by_line: { l1: { qty: 1, rejected: 0 } } })) // prettier-ignore
    dung({ data: { ...PO100, batches } })
    const cot = screen.getAllByRole('columnheader').map((c) => c.textContent)
    expect(cot).toContain('Đã nhận ở phiếu')
    expect(cot.some((c) => c?.startsWith('PNK-0100'))).toBe(false)
  })

  it('B2: tab Phiếu kho có số NCC (chưa ghi xám), người ghi, Xem · In; crumb về sổ Đơn mua', () => {
    dung({
      data: { ...PO100, anh: [{ id: 'a1', filename: 'PNK-2026-0099 · giao.jpg' }] },
    })
    expect(screen.getByRole('link', { name: 'Đơn mua' }).getAttribute('href')).toBe(
      '/warehouse/don-mua',
    )
    tab(/^Phiếu kho/)
    expect(screen.getByText('chưa ghi').className).toContain('kh-empty')
    expect(screen.getByText('NV Kho')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Xem ảnh' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'In' }).getAttribute('href')).toBe(
      '/print/warehouse/d99',
    )
    expect(document.body.textContent).toContain('4.969 Cái')
  })
})
