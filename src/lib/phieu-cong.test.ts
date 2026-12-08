import { describe, expect, it } from 'vitest'
import {
  cauGioCong,
  gopGhiChu,
  gopGioCong,
  nhanGhiThem,
  timPhieuCong,
  type KhoaPhieu,
  type PhieuSan,
} from './phieu-cong'

const KHOA: KhoaPhieu = {
  lsx_id: 'lsx1',
  stage: 'phoi',
  team_id: 't-phoi',
  entry_date: '2026-12-02',
  shift: 1,
}

const phieu = (over: Partial<PhieuSan> = {}): PhieuSan => ({
  id: 'd1',
  doc_no: 'PBS-2026-1111',
  ...KHOA,
  status: 'da_xac_nhan',
  nhap_bu: false,
  worker_count: null,
  hours_per_worker: null,
  note: null,
  created_at: '2026-12-02T10:47:00Z',
  ...over,
})

describe('timPhieuCong — phiếu mà lượt ghi sẽ cộng vào', () => {
  it('chưa có phiếu nào cùng khoá → lập phiếu mới', () => {
    expect(timPhieuCong([], KHOA)).toBeNull()
  })

  it('cùng ngày · lệnh · công đoạn · tổ · ca → phiếu đó', () => {
    expect(timPhieuCong([phieu()], KHOA)?.doc_no).toBe('PBS-2026-1111')
  })

  it.each([
    ['khác ngày', { entry_date: '2026-12-03' }],
    ['khác lệnh', { lsx_id: 'lsx2' }],
    ['khác công đoạn', { stage: 'han' }],
    ['khác tổ', { team_id: 't-han' }],
    ['khác ca', { shift: 2 }],
    ['phiếu không ghi ca', { shift: null }],
  ])('%s → không cộng', (_ten, over) => {
    expect(timPhieuCong([phieu(over)], KHOA)).toBeNull()
  })

  it('ca trống khớp ca trống', () => {
    const k = { ...KHOA, shift: null }
    expect(timPhieuCong([phieu({ shift: null })], k)?.id).toBe('d1')
  })

  it('phiếu nhập bù từ Excel không nhận dòng gõ tay', () => {
    expect(timPhieuCong([phieu({ nhap_bu: true })], KHOA)).toBeNull()
    expect(nhanGhiThem({ status: 'da_xac_nhan', nhap_bu: true })).toBe(false)
  })

  it.each(['nhap', 'cho_xac_nhan', 'tu_choi'])(
    'phiếu đời cũ còn "%s" đứng riêng',
    (status) => {
      expect(timPhieuCong([phieu({ status })], KHOA)).toBeNull()
    },
  )

  it('nhiều phiếu cùng khoá (02/12 có 5) → phiếu lập SỚM NHẤT, không theo thứ tự mảng', () => {
    const ds = [
      phieu({ id: 'd5', doc_no: 'PBS-2026-1115', created_at: '2026-12-02T11:35:00Z' }),
      phieu({ id: 'd2', doc_no: 'PBS-2026-1112', created_at: '2026-12-02T11:32:00Z' }),
      phieu(),
      phieu({
        id: 'dx',
        doc_no: 'PBS-2026-1100',
        nhap_bu: true,
        created_at: '2026-12-01T00:00:00Z',
      }),
    ]
    expect(timPhieuCong(ds, KHOA)?.doc_no).toBe('PBS-2026-1111')
  })

  it('lập cùng một khắc → số phiếu nhỏ hơn', () => {
    const ds = [
      phieu({ id: 'b', doc_no: 'PBS-2026-1113' }),
      phieu({ id: 'a', doc_no: 'PBS-2026-1112' }),
    ]
    expect(timPhieuCong(ds, KHOA)?.id).toBe('a')
  })
})

describe('gopGioCong — giờ công ghi một chỗ', () => {
  const P = { doc_no: 'PBS-2026-1128', worker_count: 1, hours_per_worker: 3 }
  const RONG = { doc_no: 'PBS-2026-1111', worker_count: null, hours_per_worker: null }

  it('lượt ghi thêm không gõ giờ công → phiếu giữ nguyên', () => {
    expect(gopGioCong(P, { worker_count: null, hours_per_worker: null })).toEqual({
      ghi: null,
      lech: null,
    })
  })

  it('phiếu chưa có giờ công → nhận số vừa gõ', () => {
    expect(gopGioCong(RONG, { worker_count: 2, hours_per_worker: 4 })).toEqual({
      ghi: { worker_count: 2, hours_per_worker: 4 },
      lech: null,
    })
  })

  it('phiếu mới có một vế → điền vế còn thiếu, giữ vế đã có', () => {
    expect(
      gopGioCong(
        { doc_no: 'P', worker_count: 3, hours_per_worker: null },
        { worker_count: null, hours_per_worker: 8 },
      ).ghi,
    ).toEqual({ worker_count: 3, hours_per_worker: 8 })
  })

  it('gõ lại ĐÚNG số phiếu đang có → không đổi, không cảnh báo', () => {
    expect(gopGioCong(P, { worker_count: 1, hours_per_worker: 3 })).toEqual({
      ghi: null,
      lech: null,
    })
  })

  it('gõ số KHÁC (06/12: 1×3 rồi 1×7) → giữ số của phiếu, KHÔNG cộng, nói ra', () => {
    const r = gopGioCong(P, { worker_count: 1, hours_per_worker: 7 })
    expect(r.ghi).toBeNull()
    expect(r.lech).toContain('1 CN × 7 giờ = 7 giờ công')
    expect(r.lech).toContain('PBS-2026-1128 đã có 1 CN × 3 giờ = 3 giờ công')
    expect(r.lech).toContain('trang phiếu')
  })

  it('chỉ gõ một vế, khác phiếu → cũng không nhận', () => {
    const r = gopGioCong(P, { worker_count: 4, hours_per_worker: null })
    expect(r.ghi).toBeNull()
    expect(r.lech).toContain('4 CN × ? giờ')
  })
})

describe('cauGioCong', () => {
  it('đủ hai vế, số lẻ kiểu VN', () => {
    expect(cauGioCong({ worker_count: 2, hours_per_worker: 3.5 })).toBe(
      '2 CN × 3,5 giờ = 7 giờ công',
    )
  })
  it('trống → chuỗi rỗng', () => {
    expect(cauGioCong({ worker_count: null, hours_per_worker: null })).toBe('')
  })
})

describe('gopGhiChu', () => {
  it('không gõ ghi chú → không đổi', () => {
    expect(gopGhiChu('máy 2 hỏng', null)).toBeNull()
    expect(gopGhiChu('máy 2 hỏng', '  ')).toBeNull()
  })
  it('phiếu chưa có ghi chú → nhận câu mới', () => {
    expect(gopGhiChu(null, ' ca chiều ')).toBe('ca chiều')
  })
  it('đã có → nối bằng " · "', () => {
    expect(gopGhiChu('máy 2 hỏng', 'ca chiều')).toBe('máy 2 hỏng · ca chiều')
  })
  it('câu vừa gõ đã nằm trong ghi chú → không lặp', () => {
    expect(gopGhiChu('Máy 2 hỏng · ca chiều', 'ca chiều')).toBeNull()
  })
  it('không vượt 500 ký tự', () => {
    expect(gopGhiChu('a'.repeat(490), 'b'.repeat(50))).toHaveLength(500)
  })
})
