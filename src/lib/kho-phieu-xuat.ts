/**
 * PHIẾU XUẤT THEO THỰC TẾ LẤY — logic thuần của form `/warehouse/xuat`
 * (Bước 2 Kho). Không so định mức (chủ dự án chốt 16/09/2026): sổ chỉ cần
 * biết xuất mã gì, bao nhiêu, cho lệnh hay tổ nào. Server
 * (`stockService.createIssueDoc`) vẫn là người quyết: guard trạng thái lệnh,
 * guard tồn, guard giữ chỗ, mã X1 tự gắn cho lệnh.
 */

import { maTheoHuong, type MaLyDoKho } from './kho-ma-ly-do'

export type LoaiXuat = 'lsx' | 'daily'

const soVn = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 4 })

/** Vật tư vừa chọn từ ô tìm — phần tối thiểu màn cần, không kéo cả hồ sơ. */
export type VatTuChon = {
  id: string
  code: string
  name: string
  unit: string
}

export type DongXuat = VatTuChon & {
  /** Tồn dùng được (`qty_ok`) lúc thêm dòng — null = chưa tra được. */
  qty_ok: number | null
  qty: number
  note: string
}

/**
 * Mã lý do cho XUẤT LẺ: hướng ra, không cần duyệt, không phải cấp theo lệnh
 * (X1 — đường "Cho lệnh SX" đã gắn tự động), không phải trả NCC / kiểm kê
 * (hai đường đó có màn riêng). Còn lại: X2 bù hao ngoài định mức (vẫn gắn
 * lệnh), X6 dùng chung / sửa chữa, X7 khác.
 */
export const LY_DO_XUAT_LE: readonly MaLyDoKho[] = maTheoHuong('out').filter(
  (x) =>
    x.ma !== 'X1' &&
    !x.canDuyet &&
    !x.doiUng.includes('po_line') &&
    !x.doiUng.includes('stocktake'),
)

/**
 * Trạng thái lệnh XUẤT vật tư được — một tập cho cả ô chọn lệnh của màn lẫn
 * guard của `stockService.createIssueDoc`, lệch nhau là "cho chọn rồi mới báo".
 *
 * 'completed' mở 27/10/2026 (chủ dự án: "lệnh đã hoàn thành nhưng chưa có dữ
 * liệu vẫn cho nhập để hoàn thiện như thực tế"): Kho vào nhịp trễ hơn xưởng, lệnh
 * đóng rồi mới ghi bù phần tổ đã lấy. Guard tồn + giữ chỗ vẫn chặn như thường —
 * lệnh đã xong không giữ chỗ, nên lấn hàng của lệnh đang chạy phải ghi lý do.
 */
export const LSX_XUAT_DUOC = ['approved', 'in_progress', 'completed'] as const

/** Nhãn trạng thái lệnh trên phiếu xuất. */
export function nhanTrangThaiLenh(status: string): string {
  if (status === 'in_progress') return 'đang SX'
  if (status === 'completed') return 'đã xong · ghi bù'
  return 'đã duyệt'
}

/** Mã lý do này có đòi gắn LỆNH không (X2 có, X6/X7 không). */
export function lyDoCanLenh(ma: string | null): boolean {
  return !!ma && LY_DO_XUAT_LE.some((x) => x.ma === ma && x.doiUng.includes('lsx'))
}

/** Mã lý do đòi ghi diễn giải (X7 "Xuất khác" — không thì "Khác" nuốt mọi phiếu). */
export function canDienGiai(ma: string | null): boolean {
  return !!ma && LY_DO_XUAT_LE.some((x) => x.ma === ma && x.doiUng.includes('reason'))
}

/**
 * GỢI Ý DIỄN GIẢI theo mã (05/12/2026, chủ dự án: "cho phép nhập lý do tuỳ ý hoặc
 * gợi ý"). Mã X* vẫn giữ để báo cáo gom được; diễn giải là chữ tự do, gợi ý chỉ để
 * gõ nhanh. Câu chính máy này gõ gần đây đứng trước câu soạn sẵn.
 */
export const GOI_Y_DIEN_GIAI: Readonly<Record<string, readonly string[]>> = {
  X6: [
    'Sửa chữa máy',
    'Bảo trì máy định kỳ',
    'Sửa nhà xưởng',
    'Bảo hộ lao động',
    'Vệ sinh xưởng',
    'Dùng chung cho tổ',
  ],
  X7: ['Làm mẫu', 'Hàng mẫu gửi khách', 'Dùng văn phòng', 'Cho mượn'],
}

export function goiYDienGiai(ma: string, ganDay: readonly string[]): string[] {
  const out: string[] = []
  const da = new Set<string>()
  for (const c of [...ganDay, ...(GOI_Y_DIEN_GIAI[ma] ?? [])]) {
    const t = c.trim()
    const k = t.toLowerCase()
    if (t && !da.has(k)) {
      da.add(k)
      out.push(t)
    }
  }
  return out
}

/** Chữ ghi vào `reason` của phiếu: "X6 · Xuất dùng chung · sửa chữa — thay nhám máy chà". */
export function lyDoGhiSo(ma: string, dienGiai: string): string | null {
  const x = LY_DO_XUAT_LE.find((l) => l.ma === ma)
  if (!x) return dienGiai.trim() || null
  const d = dienGiai.trim()
  return `${x.ma} · ${x.nhan}${d ? ` — ${d}` : ''}`
}

/** Nhớ câu vừa ghi lên đầu danh sách gần đây (tối đa `max`, không trùng). */
export function nhoDienGiai(ganDay: readonly string[], cau: string, max = 12): string[] {
  const t = cau.trim()
  if (!t) return [...ganDay]
  return [t, ...ganDay.filter((c) => c.trim().toLowerCase() !== t.toLowerCase())].slice(
    0,
    max,
  )
}

/**
 * Thêm một mã vào lưới. MỘT MÃ MỘT DÒNG: chọn lại mã đã có thì không đẻ dòng
 * thứ hai (hai dòng cùng mã là hai lần trừ tồn mà người đọc chỉ thấy một) —
 * trả về chỉ số dòng cũ để màn nhảy tới ô số của nó.
 */
export function themDong(
  rows: DongXuat[],
  vt: VatTuChon,
  qty_ok: number | null,
): { rows: DongXuat[]; index: number; trung: boolean } {
  const i = rows.findIndex((r) => r.id === vt.id)
  if (i >= 0) return { rows, index: i, trung: true }
  return {
    rows: [...rows, { ...vt, qty_ok, qty: 0, note: '' }],
    index: rows.length,
    trung: false,
  }
}

export function tinhTongXuat(rows: DongXuat[]): { so_dong: number; tong: number } {
  let so_dong = 0
  let tong = 0
  for (const r of rows) {
    if (r.qty > 0) {
      so_dong++
      tong += r.qty
    }
  }
  return { so_dong, tong }
}

export type DauPhieuXuat = {
  loai: LoaiXuat
  lsx_id: string
  ly_do: string
  /** Tổ lấy (cho lệnh) hoặc bộ phận nhận (xuất lẻ). */
  to: string
  /** Nơi nhận trong danh mục (0311) — null khi chưa chọn. */
  recipient_id: string | null
  nguoi_lay: string
  /** Diễn giải gõ tự do kèm mã lý do (05/12/2026) — "thay nhám máy chà 3"… */
  dien_giai: string
  doc_date: string
}

export type KiemXuat =
  | { ok: true }
  | {
      ok: false
      reason:
        | 'thieu_lenh'
        | 'thieu_ly_do'
        | 'thieu_dien_giai'
        | 'thieu_to'
        | 'khong_dong'
        | 'so_khong_hop_le'
        | 'vuot_ton'
      message: string
      /** Ô phải sửa: tên ô đầu phiếu, hoặc chỉ số dòng. */
      focus: 'lenh' | 'ly_do' | 'dien_giai' | 'to' | number
    }

/**
 * Vì sao CHƯA ghi sổ được — theo thứ tự câu hỏi của đầu phiếu (1 xuất cho →
 * 2 lệnh / lý do → 3 tổ) rồi tới lưới. Câu nào cũng chỉ được tới ô phải sửa.
 * Vượt tồn chặn ở đây vì server cũng chặn (không có đường "xuất âm").
 */
export function kiemTruocGhiSoXuat(head: DauPhieuXuat, rows: DongXuat[]): KiemXuat {
  if (head.loai === 'daily' && !head.ly_do) {
    return {
      ok: false,
      reason: 'thieu_ly_do',
      message: 'Chưa chọn lý do xuất lẻ',
      focus: 'ly_do',
    }
  }
  if (head.loai === 'lsx' || lyDoCanLenh(head.ly_do)) {
    if (!head.lsx_id) {
      return {
        ok: false,
        reason: 'thieu_lenh',
        message: 'Chưa chọn lệnh sản xuất',
        focus: 'lenh',
      }
    }
  }
  if (head.loai === 'daily' && canDienGiai(head.ly_do) && !head.dien_giai.trim()) {
    return {
      ok: false,
      reason: 'thieu_dien_giai',
      message: 'Lý do "Xuất khác" phải ghi diễn giải — gõ hoặc chọn câu gợi ý',
      focus: 'dien_giai',
    }
  }
  if (!head.to.trim()) {
    return {
      ok: false,
      reason: 'thieu_to',
      message: head.loai === 'lsx' ? 'Chưa chọn tổ lấy' : 'Chưa chọn bộ phận nhận',
      focus: 'to',
    }
  }
  const iSai = rows.findIndex((r) => !Number.isFinite(r.qty) || r.qty < 0)
  if (iSai >= 0) {
    return {
      ok: false,
      reason: 'so_khong_hop_le',
      message: `Dòng ${iSai + 1} ${rows[iSai].code}: số Lần này không hợp lệ`,
      focus: iSai,
    }
  }
  if (!rows.some((r) => r.qty > 0)) {
    return {
      ok: false,
      reason: 'khong_dong',
      message:
        rows.length === 0
          ? 'Chưa có dòng nào — tìm mã ở ô cuối lưới'
          : 'Chưa dòng nào có số Lần này',
      focus: rows.length === 0 ? -1 : 0,
    }
  }
  const iVuot = rows.findIndex((r) => thieuTon(r) != null)
  if (iVuot >= 0) {
    const r = rows[iVuot]
    return {
      ok: false,
      reason: 'vuot_ton',
      // Số kiểu VN như mọi chỗ khác (thử 28/10/2026: "xuất 999999 nhưng tồn 753").
      message: `${r.code} xuất ${soVn(r.qty)} nhưng tồn dùng được ${soVn(r.qty_ok ?? 0)} — sửa số hoặc bỏ dòng`,
      focus: iVuot,
    }
  }
  return { ok: true }
}

/** Xuất quá tồn dùng được — trả phần thiếu, null khi đủ hoặc chưa tra được tồn. */
export function thieuTon(r: Pick<DongXuat, 'qty' | 'qty_ok'>): number | null {
  if (r.qty_ok == null) return null
  return r.qty > r.qty_ok ? r.qty - r.qty_ok : null
}

/**
 * Đưa NHIỀU mã vào lưới cùng lúc — "Lấy hàng của lệnh" (Kho đợt 2 · Bước 4).
 * Mã đã có trong lưới thì GIỮ dòng cũ (người dùng có thể đã sửa số), không đè,
 * không đẻ dòng thứ hai — trả số mã bị bỏ qua để màn nói ra.
 */
export function themTuLenh(
  rows: DongXuat[],
  chon: (VatTuChon & { qty_ok: number | null; qty: number })[],
): { rows: DongXuat[]; them: number; trung: number } {
  let out = rows
  let them = 0
  let trung = 0
  for (const c of chon) {
    const r = themDong(
      out,
      { id: c.id, code: c.code, name: c.name, unit: c.unit },
      c.qty_ok,
    )
    if (r.trung) {
      trung++
      continue
    }
    out = r.rows.map((x, i) => (i === r.index ? { ...x, qty: c.qty } : x))
    them++
  }
  return { rows: out, them, trung }
}
