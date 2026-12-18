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
import { VatTuKhoScreen, type VatTuRow } from './VatTuKhoScreen'

/**
 * DANH MỤC VẬT TƯ bản Kho trên khung lối ERP (B4, bản vẽ K-5). Mã rút từ màn thật
 * 14/10/2026: ba mã bao bì. Bước "Chờ Kho rà" đã bỏ 14/10 — không còn rổ, nút, ô rà.
 */
const refresh = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh }),
  usePathname: () => '/warehouse/vat-tu',
  useSearchParams: () => new URLSearchParams(''),
}))
const api = vi.fn()
vi.mock('@/lib/api', async (orig) => ({
  ...(await orig<typeof import('@/lib/api')>()),
  api: (...a: unknown[]) => api(...a),
}))
afterEach(() => {
  cleanup()
  api.mockReset()
  refresh.mockReset()
})

const row = (id: string, code: string, p: Partial<VatTuRow> = {}): VatTuRow => ({
  id,
  code,
  name: 'BB ' + code,
  unit: 'Cái',
  group_name: 'Bao bì - đóng gói - tem nhãn',
  sub_group: null,
  shelf_location: null,
  min_stock: 0,
  is_active: true,
  ...p,
})
const ROWS = [row('a', 'BAO0687'), row('b', 'BAO0688'), row('c', 'BAO0689')]

const dung = () =>
  render(
    <VatTuKhoScreen
      rows={ROWS}
      counts={{ no_min: 13476, no_shelf: 495, all: 13481, off: 0 }}
      total={3}
      trang={1}
      soTrang={1}
      ro="no_shelf"
      q=""
      nhom=""
      nhomOptions={['Bao bì - đóng gói - tem nhãn']}
      dvtOptions={['Cái', 'Kg', 'Thùng']}
      keOptions={['BB-H', 'GO-K']}
      canEdit
      canCreate
      canRetire
    />,
  )
const doi = (label: string, v: string) => {
  const o = screen.getByLabelText(label)
  fireEvent.change(o, { target: { value: v } })
  fireEvent.blur(o)
}

const KHONG_CHAN = { don: [], ton: 0 }

describe('VatTuKhoScreen (khung Kho lối ERP)', () => {
  it('tab theo việc: Chưa có kệ → Chưa khai ngưỡng → Tất cả (không còn "Chờ Kho rà")', () => {
    dung()
    const tl = screen.getByRole('tablist', { name: 'Việc trên danh mục' })
    expect(
      within(tl)
        .getAllByRole('tab')
        .map((t) => t.textContent),
      // "Có thể trùng" (17/12/2026): người bỏ được mã mới thấy, không số trên màn này.
    ).toEqual(['Chưa có kệ495', 'Chưa khai ngưỡng13.476', 'Tất cả13.481', 'Có thể trùng'])
    expect(screen.queryByRole('button', { name: /Đã rà xong/ })).toBeNull()
  })

  it('B4: ô ĐVT chỉ mở ở dòng đang chọn; tab "Chưa có kệ" giữ ô Kệ trên mọi dòng', () => {
    dung()
    expect(screen.queryByLabelText('Đơn vị tính BAO0687')).toBeNull()
    expect(screen.getByLabelText('Kệ gợi ý BAO0688')).toBeTruthy()
    fireEvent.click(screen.getByText('BAO0687'))
    expect(screen.getByLabelText('Đơn vị tính BAO0687')).toBeTruthy()
    expect(screen.queryByLabelText('Đơn vị tính BAO0688')).toBeNull()
  })

  it('ĐVT gõ "kg" → lưu đúng chữ trong danh sách "Kg"', async () => {
    api.mockResolvedValue({})
    dung()
    fireEvent.click(screen.getByText('BAO0687'))
    doi('Đơn vị tính BAO0687', 'kg')
    await waitFor(() => expect(api).toHaveBeenCalled())
    expect(api).toHaveBeenCalledWith('/api/dept/warehouse/materials/a', {
      method: 'PATCH',
      body: { unit: 'Kg' },
    })
  })

  it('ĐVT lạ → hỏi trước khi lưu; "Giữ" thì không gửi gì', () => {
    dung()
    fireEvent.click(screen.getByText('BAO0687'))
    doi('Đơn vị tính BAO0687', 'Bo')
    const hop = screen.getByRole('dialog')
    expect(within(hop).getByText(/chưa có trong danh sách/)).toBeTruthy()
    fireEvent.click(within(hop).getByRole('button', { name: /Giữ “Cái”/ }))
    expect(api).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('ô tích chọn NHIỀU mã; bỏ tích còn một thì nút "Sửa" theo mã đó', () => {
    dung()
    fireEvent.click(screen.getByLabelText('Chọn BAO0687'))
    fireEvent.click(screen.getByLabelText('Chọn BAO0688'))
    expect((screen.getByLabelText('Chọn BAO0687') as HTMLInputElement).checked).toBe(true)
    expect(screen.getByRole('button', { name: /Ngừng dùng \/ xoá 2 mã/ })).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Chọn BAO0687'))
    expect(screen.getByRole('button', { name: /Sửa BAO0688/ })).toBeTruthy()
  })

  it('đặt kệ / ngưỡng NHIỀU mã: ô trống giữ nguyên, PATCH từng mã, lưới cập nhật', async () => {
    api.mockResolvedValue({ material: {} })
    dung()
    fireEvent.click(screen.getByLabelText('Chọn BAO0687'))
    fireEvent.click(screen.getByLabelText('Chọn BAO0688'))
    fireEvent.click(screen.getByRole('button', { name: /Đặt kệ \/ ngưỡng 2 mã/ }))
    const hop = screen.getByRole('dialog', { name: 'Đặt kệ / ngưỡng cho 2 mã' })
    expect((within(hop).getByRole('button', { name: /^Ghi/ }) as HTMLButtonElement).disabled).toBe(true) // prettier-ignore
    fireEvent.change(within(hop).getByLabelText('Ngưỡng tối thiểu'), { target: { value: 'abc' } }) // prettier-ignore
    expect(within(hop).getByText('Ngưỡng phải là số ≥ 0')).toBeTruthy()
    fireEvent.change(within(hop).getByLabelText('Ngưỡng tối thiểu'), { target: { value: '1.500' } }) // prettier-ignore
    fireEvent.change(within(hop).getByLabelText('Kệ gợi ý'), {
      target: { value: 'K-A1' },
    })
    fireEvent.click(within(hop).getByRole('button', { name: 'Ghi 2 mã' }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(api.mock.calls.map((c) => [c[0], (c[1] as { body: unknown }).body])).toEqual([
      ['/api/dept/warehouse/materials/a', { shelf_location: 'K-A1', min_stock: 1500 }],
      ['/api/dept/warehouse/materials/b', { shelf_location: 'K-A1', min_stock: 1500 }],
    ])
    expect(screen.getByRole('status').textContent).toMatch(/^Đã đặt kệ K-A1 · ngưỡng 1\.500 cho 2 mã/) // prettier-ignore
    expect(screen.getAllByDisplayValue('K-A1')).toHaveLength(2)
  })

  it('xoá NHIỀU mã: chưa dùng → DELETE, đã dùng → ngừng dùng với một lý do chung', async () => {
    api.mockImplementation((url: string) => {
      if (url === '/api/dept/warehouse/materials/a/usage')
        return Promise.resolve({ usage: { po: 1, stock: 0, bom: 0, prices: 0, other: 0, de_nghi: 0 }, chan: KHONG_CHAN }) // prettier-ignore
      if (url.endsWith('/usage'))
        return Promise.resolve({ usage: { po: 0, stock: 0, bom: 0, prices: 0, other: 0, de_nghi: 0 }, chan: KHONG_CHAN }) // prettier-ignore
      return Promise.resolve({ material: {} })
    })
    dung()
    fireEvent.click(screen.getByLabelText('Chọn cả trang'))
    fireEvent.click(screen.getByRole('button', { name: /Ngừng dùng \/ xoá 3 mã/ }))
    const hop = await screen.findByRole('dialog', { name: 'Ngừng dùng / xoá 3 mã' })
    const nut = await within(hop).findByRole('button', { name: 'Làm 3 mã' })
    fireEvent.click(nut)
    expect(within(hop).getByText(/lý do ngừng dùng/)).toBeTruthy()
    fireEvent.change(within(hop).getByRole('textbox'), {
      target: { value: 'trùng mã BAO0699' },
    })
    fireEvent.click(nut)
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    const goi = api.mock.calls.filter((c) => (c[1] as { method?: string })?.method)
    expect(goi.map((c) => `${(c[1] as { method: string }).method} ${c[0]}`)).toEqual([
      'DELETE /api/dept/warehouse/materials/b',
      'DELETE /api/dept/warehouse/materials/c',
      'POST /api/dept/warehouse/materials/a/active',
    ])
    expect(screen.queryByText('BAO0688')).toBeNull()
    expect(screen.getByRole('status').textContent).toMatch(
      /^Đã xoá 2 mã · đã ngừng dùng 1 mã/,
    )
  })

  it('B7a: nhấp đúp dòng → hộp Sửa; Lưu KHÔNG gửi giá / NCC / cờ rà', async () => {
    const M = {
      id: 'a', code: 'BAO0687', name: 'BB BAO0687', unit: 'Cái', spec: null,
      group_name: 'Bao bì - đóng gói - tem nhãn', sub_group: null, price_unit: null,
      unit2_factor: null, kg_per_m: null, default_bar_length_m: null, kg_per_unit: null,
      material_grade: null, pack_size: null, pack_unit: null, open_style: null,
      pcs_per_ctn: null, finish: null, shelf_location: null, min_stock: 0, barcode: null,
      needs_review: true, needs_review_fields: [], is_active: true,
      last_purchase_price: 12000, default_supplier_id: 's1', over_tolerance_pct: 5,
    } // prettier-ignore
    api.mockImplementation((url: string, opt?: { method?: string }) => {
      if (opt?.method === 'PATCH') return Promise.resolve({ material: { ...M, needs_review: false, shelf_location: 'BB-H' } }) // prettier-ignore
      if (url === '/api/dept/warehouse/materials/a')
        return Promise.resolve({ material: M })
      if (url.includes('/changes')) return Promise.resolve({ changes: [] })
      if (url.includes('/price-history')) return Promise.resolve({ prices: [] })
      if (url.includes('material-taxonomy'))
        return Promise.resolve({ units: ['Cái', 'Kg'], groups: [{ name: 'Bao bì - đóng gói - tem nhãn', subs: [], grades: [], finishes: [], po_template: null }], packUnits: [] }) // prettier-ignore
      return Promise.resolve({ rows: [], similar: [] })
    })
    dung()
    fireEvent.doubleClick(screen.getByText('BAO0687'))
    const hop = await screen.findByRole('dialog', { name: 'Sửa mã BAO0687' })
    expect(within(hop).queryByText(/Rà mã|đã rà/)).toBeNull()
    expect(within(hop).getByText(/Cung ứng giữ · chỉ xem/)).toBeTruthy()
    const ke = within(hop).getByLabelText('Kệ gợi ý')
    fireEvent.change(ke, { target: { value: 'BB-H' } })
    fireEvent.blur(ke)
    fireEvent.click(within(hop).getByRole('button', { name: 'Lưu' }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    const patch = api.mock.calls.find(
      (c) => (c[1] as { method?: string })?.method === 'PATCH',
    )!
    expect(patch[0]).toBe('/api/dept/warehouse/materials/a')
    const body = (patch[1] as { body: Record<string, unknown> }).body
    expect(body).toMatchObject({
      shelf_location: 'BB-H',
      min_stock: 0,
    })
    for (const k of [
      'last_purchase_price',
      'default_supplier_id',
      'over_tolerance_pct',
      'code',
      'needs_review',
    ])
      expect(k in body).toBe(false)
    expect(screen.getByRole('status').textContent).toMatch(/^Đã lưu BAO0687.$/)
  })

  it('B7b: Thêm mã — xem trước mã tự cấp; gần giống chưa tích thì không gửi; tích rồi POST code null + kệ', async () => {
    const NHOM = 'Sắt thép - tôn - tấm'
    api.mockImplementation((url: string, opt?: { method?: string; body?: unknown }) => {
      if (opt?.method === 'POST')
        return Promise.resolve({ material: { id: 'n', code: 'SAT1238', name: 'Thép ống kẽm phi 15.9x0.8x6m' } }) // prettier-ignore
      if (url.includes('material-taxonomy'))
        return Promise.resolve({ units: ['Cây', 'Kg'], groups: [{ name: NHOM, subs: [], grades: [], finishes: [], po_template: null }], packUnits: [] }) // prettier-ignore
      if (url.includes('/next-code')) return Promise.resolve({ code: 'SAT1238' })
      if (url.includes('/similar'))
        return Promise.resolve({ materials: [{ code: 'SAT0516', name: 'Thép ống kẽm 15.9x0.8' }] }) // prettier-ignore
      return Promise.resolve({ rows: [], materials: [] })
    })
    dung()
    fireEvent.click(screen.getByRole('button', { name: 'Thêm mã' }))
    const hop = await screen.findByRole('dialog', { name: 'Thêm mã vật tư' })
    expect(within(hop).queryByText(/Cung ứng giữ · chỉ xem/)).toBeNull()
    // Chờ danh mục nhóm tải xong: chọn trước khi có <option> thì lượt chọn rơi mất
    // (chập chờn khi cả bộ test chạy song song, 19/10/2026).
    await within(hop).findByRole('option', { name: NHOM }, { timeout: 5000 })
    fireEvent.change(within(hop).getByLabelText('Nhóm'), { target: { value: NHOM } })
    expect(
      await within(hop).findByText('SAT1238 · tự cấp', {}, { timeout: 5000 }),
    ).toBeTruthy()
    const go = (label: string, v: string) => {
      const o = within(hop).getByLabelText(label)
      fireEvent.change(o, { target: { value: v } })
      fireEvent.blur(o)
    }
    go('Tên vật tư', 'Thép ống kẽm phi 15.9x0.8x6m')
    go('ĐVT', 'Cây')
    go('Kệ gợi ý', 'A-01')
    expect(await within(hop).findByText('SAT0516', {}, { timeout: 5000 })).toBeTruthy()
    fireEvent.click(within(hop).getByRole('button', { name: 'Thêm mã' }))
    expect(
      await within(hop).findByText(
        /tích “đã đối chiếu” 1 mã gần giống/,
        {},
        { timeout: 5000 },
      ),
    ).toBeTruthy()
    expect(api.mock.calls.some((c) => (c[1] as { method?: string })?.method === 'POST')).toBe(false) // prettier-ignore
    fireEvent.click(within(hop).getByLabelText(/Đã đối chiếu/))
    fireEvent.click(within(hop).getByRole('button', { name: 'Thêm mã' }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    const post = api.mock.calls.find(
      (c) => (c[1] as { method?: string })?.method === 'POST',
    )!
    expect(post[0]).toBe('/api/dept/warehouse/materials')
    const body = (post[1] as { body: Record<string, unknown> }).body
    expect(body).toMatchObject({
      code: null,
      group_name: NHOM,
      unit: 'Cây',
      shelf_location: 'A-01',
    })
    expect('needs_review' in body).toBe(false)
    // Hai dòng trạng thái cùng lúc là đúng (08/12/2026): câu "Đã thêm…" và "Đang
    // tìm…" — ô tìm vừa được điền mã mới, bảng chưa về tới mã đó.
    expect(screen.getAllByRole('status').map((s) => s.textContent ?? '')).toContainEqual(
      expect.stringMatching(/^Đã thêm SAT1238/),
    )
    expect((screen.getByLabelText('Tìm mã hoặc tên vật tư') as HTMLInputElement).value).toBe('SAT1238') // prettier-ignore
  }, 20_000)

  it('B7c: tab "Ngừng dùng" ẩn khi chưa có mã ngừng (Q4)', () => {
    dung()
    expect(screen.queryByRole('tab', { name: /Ngừng dùng/ })).toBeNull()
  })

  it('B7c: mã ĐÃ DÙNG → chỉ Ngừng dùng, bắt lý do rõ ràng rồi mới gửi', async () => {
    api.mockImplementation((url: string, opt?: { method?: string }) => {
      if (url.endsWith('/usage'))
        return Promise.resolve({ usage: { po: 2, stock: 2, bom: 0, prices: 0, other: 0, de_nghi: 0 }, chan: KHONG_CHAN }) // prettier-ignore
      if (opt?.method === 'POST') return Promise.resolve({ material: {} })
      return Promise.resolve({})
    })
    dung()
    fireEvent.click(screen.getByLabelText('Chọn BAO0687'))
    fireEvent.click(screen.getByRole('button', { name: /Ngừng dùng \/ xoá/ }))
    const hop = await screen.findByRole('dialog', { name: 'Ngừng dùng BAO0687' })
    expect(within(hop).getByText(/không xoá được/)).toBeTruthy()
    fireEvent.click(within(hop).getByRole('button', { name: 'Ngừng dùng' }))
    expect(within(hop).getByText(/lý do ngừng dùng/)).toBeTruthy()
    fireEvent.change(within(hop).getByRole('textbox'), { target: { value: 'không' } })
    fireEvent.click(within(hop).getByRole('button', { name: 'Ngừng dùng' }))
    expect(api.mock.calls.some((c) => (c[1] as { method?: string })?.method === 'POST')).toBe(false) // prettier-ignore
    fireEvent.change(within(hop).getByRole('textbox'), { target: { value: 'trùng mã BAO0688' } }) // prettier-ignore
    fireEvent.click(within(hop).getByRole('button', { name: 'Ngừng dùng' }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    const post = api.mock.calls.find((c) => (c[1] as { method?: string })?.method === 'POST')! // prettier-ignore
    expect(post[0]).toBe('/api/dept/warehouse/materials/a/active')
    expect((post[1] as { body: unknown }).body).toEqual({ active: false, reason: 'trùng mã BAO0688' }) // prettier-ignore
    expect(screen.getByRole('status').textContent).toMatch(/^Đã ngừng dùng BAO0687/)
  })

  it('18/12: mã còn trên đơn mua đang chạy / còn tồn → không ngừng dùng được, nói đơn nào', async () => {
    api.mockImplementation((url: string) => {
      if (url.endsWith('/usage'))
        return Promise.resolve({ usage: { po: 2, stock: 2, bom: 0, prices: 0, other: 0, de_nghi: 0 }, chan: { don: ['PO-2026-0279'], ton: 4 } }) // prettier-ignore
      return Promise.resolve({})
    })
    dung()
    fireEvent.click(screen.getByLabelText('Chọn BAO0687'))
    fireEvent.click(screen.getByRole('button', { name: /Ngừng dùng \/ xoá/ }))
    const hop = await screen.findByRole('dialog', { name: 'Ngừng dùng BAO0687' })
    expect(await within(hop).findByText(/PO-2026-0279/)).toBeTruthy()
    expect(within(hop).getByText(/Còn tồn 4/)).toBeTruthy()
    expect(within(hop).queryByRole('textbox')).toBeNull()
    expect((within(hop).getByRole('button', { name: 'Ngừng dùng' }) as HTMLButtonElement).disabled).toBe(true) // prettier-ignore
  })

  it('B7c: mã CHƯA DÙNG → Xoá mã (DELETE), dòng biến khỏi lưới', async () => {
    api.mockImplementation((url: string, opt?: { method?: string }) => {
      if (url.endsWith('/usage'))
        return Promise.resolve({ usage: { po: 0, stock: 0, bom: 0, prices: 0, other: 0, de_nghi: 0 }, chan: KHONG_CHAN }) // prettier-ignore
      return Promise.resolve({})
    })
    dung()
    fireEvent.click(screen.getByLabelText('Chọn BAO0689'))
    fireEvent.click(screen.getByRole('button', { name: /Ngừng dùng \/ xoá/ }))
    const hop = await screen.findByRole('dialog', { name: 'Xoá mã BAO0689' })
    fireEvent.click(within(hop).getByRole('button', { name: 'Xoá mã' }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    const del = api.mock.calls.find((c) => (c[1] as { method?: string })?.method === 'DELETE')! // prettier-ignore
    expect(del[0]).toBe('/api/dept/warehouse/materials/c')
    expect(screen.queryByText('BAO0689')).toBeNull()
  })

  it('B7c: chọn mã đang ngừng → nút "Dùng lại" gửi active=true', async () => {
    api.mockResolvedValue({ material: {} })
    render(
      <VatTuKhoScreen
        rows={[row('x', 'BAO0700', { is_active: false, ngung: { at: '2026-10-14T03:00:00Z', by: 'Thủ kho', reason: 'trùng mã' } })]} // prettier-ignore
        counts={{ no_min: 0, no_shelf: 0, all: 0, off: 1 }}
        total={1}
        trang={1}
        soTrang={1}
        ro="off"
        q=""
        nhom=""
        nhomOptions={[]}
        dvtOptions={['Cái']}
        canEdit
        canRetire
      />,
    )
    expect(screen.getByRole('tab', { name: /Ngừng dùng/ })).toBeTruthy()
    expect(screen.getByText(/14\/10\/2026 · Thủ kho · “trùng mã”/)).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Chọn BAO0700'))
    fireEvent.click(screen.getByRole('button', { name: 'Dùng lại BAO0700' }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(api).toHaveBeenCalledWith('/api/dept/warehouse/materials/x/active', { method: 'POST', body: { active: true } }) // prettier-ignore
  })

  it('cột Tồn bày số "Dùng được" (bấm sang Tồn kho); dưới ngưỡng thì đỏ; đọc tồn hỏng thì về link cũ', () => {
    render(
      <VatTuKhoScreen
        rows={[
          row('a', 'BAO0687', { ton: { ok: 1250, on_hand: 1250 } }),
          row('b', 'BAO0688', { min_stock: 50, ton: { ok: 20, on_hand: 30 } }),
          row('c', 'BAO0689', { ton: null }),
        ]}
        counts={{ no_min: 3, no_shelf: 3, all: 3, off: 0 }}
        total={3}
        trang={1}
        soTrang={1}
        ro="all"
        q=""
        nhom=""
        nhomOptions={[]}
        dvtOptions={['Cái']}
        canEdit
      />,
    )
    const a = screen.getByRole('link', { name: 'Tồn BAO0687' })
    expect(a.textContent).toBe('1.250')
    expect(a.getAttribute('href')).toBe('/warehouse/ton?ro=all&q=BAO0687')
    const b = screen.getByRole('link', { name: 'Tồn BAO0688' })
    expect(b.textContent).toBe('20')
    expect(b.className).toBe('kh-stop')
    expect(b.getAttribute('title')).toBe(
      'Dùng được 20 Cái · cả kho 30 (kể chờ kiểm, khoá) · dưới ngưỡng 50',
    )
    expect(screen.getByRole('link', { name: 'Tồn BAO0689' }).textContent).toBe('tồn ›')
  })
})
