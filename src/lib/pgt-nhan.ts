/**
 * NHẬN TÁCH Đạt / Lỗi / Thiếu / Thừa + DÒNG CHÊNH (B2–B3 giao nhận BTP, bản vẽ
 * YGuhv8bp…, duyệt C1–C6 12/12/2026). Thuần — trang phiếu (client) và service
 * (máy chủ) dùng CÙNG hàm, nên thanh chốt đáy và lỗi máy chủ nói một câu.
 *
 * - Đạt lưu ở `received_qty` (C1), Lỗi ở `defect_qty` + `defect_reason`.
 * - Thiếu = max(0, giao − đạt − lỗi), Thừa = max(0, đạt + lỗi − giao): TÍNH.
 * - Lý do lỗi: danh sách cố định (C2). "khác" bắt ghi chữ ở ghi chú dòng.
 */

export const LY_DO_LOI = [
  { ma: 'mop', nhan: 'móp' },
  { ma: 'tray', nhan: 'trầy' },
  { ma: 'sai_kt', nhan: 'sai kích thước' },
  { ma: 'han_hong', nhan: 'hàn hỏng' },
  { ma: 'khac', nhan: 'khác' },
] as const
export type LyDoLoi = (typeof LY_DO_LOI)[number]['ma']
export const laLyDoLoi = (v: unknown): v is LyDoLoi => LY_DO_LOI.some((x) => x.ma === v)
export const nhanLyDo = (v: string | null | undefined) =>
  LY_DO_LOI.find((x) => x.ma === v)?.nhan ?? v ?? ''

const r2 = (n: number) => Math.round(n * 100) / 100

export type DongNhan = {
  id: string
  name: string
  /** Giao. */
  qty: number
  /** Đạt. */
  dat: number
  /** Lỗi. */
  loi: number
  ly_do_loi: string | null
  /** Ghi chú / lý do chênh (Thiếu · Thừa · lỗi "khác"). */
  ghi_chu: string | null
}

export function tachNhan(d: { qty: number; dat: number; loi: number }) {
  const thieu = r2(Math.max(0, d.qty - d.dat - d.loi))
  const thua = r2(Math.max(0, d.dat + d.loi - d.qty))
  return { thieu, thua }
}

export type VuongNhan = {
  id: string
  o: 'dat' | 'loi' | 'ly_do' | 'ghi_chu'
  msg: string
}

/**
 * Dòng nào còn chặn "Xác nhận nhận" (Q7): số âm; Lỗi mà chưa chọn lý do; lỗi
 * "khác" hoặc Thừa mà chưa ghi chú. Thiếu KHÔNG bắt lý do — xử lý ở dòng chênh.
 */
export function vuongNhan(ds: DongNhan[]): VuongNhan[] {
  const out: VuongNhan[] = []
  for (const d of ds) {
    if (!(d.dat >= 0)) {
      out.push({ id: d.id, o: 'dat', msg: `${d.name}: Đạt phải ≥ 0` })
      continue
    }
    if (!(d.loi >= 0)) {
      out.push({ id: d.id, o: 'loi', msg: `${d.name}: Lỗi phải ≥ 0` })
      continue
    }
    if (d.loi > 0 && !laLyDoLoi(d.ly_do_loi)) {
      out.push({
        id: d.id,
        o: 'ly_do',
        msg: `${d.name}: có ${fmtN(d.loi)} Lỗi nhưng chưa chọn lý do`,
      })
      continue
    }
    const ghi = d.ghi_chu?.trim()
    if (d.loi > 0 && d.ly_do_loi === 'khac' && !ghi) {
      out.push({
        id: d.id,
        o: 'ghi_chu',
        msg: `${d.name}: lỗi "khác" — ghi rõ ở ghi chú`,
      })
      continue
    }
    if (tachNhan(d).thua > 0 && !ghi) {
      out.push({
        id: d.id,
        o: 'ghi_chu',
        msg: `${d.name}: nhận thừa ${fmtN(tachNhan(d).thua)} — ghi lý do ở ghi chú`,
      })
    }
  }
  return out
}

export type LoaiChenh = 'loi' | 'thieu' | 'thua'
export const NHAN_LOAI: Record<LoaiChenh, string> = {
  loi: 'Lỗi',
  thieu: 'Thiếu',
  thua: 'Thừa',
}

/** Dòng chênh sinh ra lúc nhận — một dòng phiếu có thể sinh tới hai (Lỗi + Thiếu). */
export function sinhChenh(
  ds: Pick<DongNhan, 'id' | 'qty' | 'dat' | 'loi'>[],
): { transfer_id: string; kind: LoaiChenh; qty: number }[] {
  const out: { transfer_id: string; kind: LoaiChenh; qty: number }[] = []
  for (const d of ds) {
    const { thieu, thua } = tachNhan(d)
    if (d.loi > 0) out.push({ transfer_id: d.id, kind: 'loi', qty: r2(d.loi) })
    if (thieu > 0) out.push({ transfer_id: d.id, kind: 'thieu', qty: thieu })
    if (thua > 0) out.push({ transfer_id: d.id, kind: 'thua', qty: thua })
  }
  return out
}

// ── B3 · bốn cách đóng một dòng chênh ──

export type CachXuLy = 'giao_bu' | 'tra_sua' | 'phe' | 'chap_nhan'
export const CACH: { ma: CachXuLy; nhan: string; mo_ta: string }[] = [
  {
    ma: 'tra_sua',
    nhan: 'Trả về tổ giao sửa',
    mo_ta: 'Lập phiếu trả PTL — hàng về "Lỗi đang sửa" của tổ giao',
  },
  {
    ma: 'giao_bu',
    nhan: 'Giao bù',
    mo_ta: 'Mở Lập phiếu điền sẵn — nhận xong phiếu bù thì dòng này đóng',
  },
  { ma: 'phe', nhan: 'Phế', mo_ta: 'Không sửa được — còn thiếu của lệnh tăng tương ứng' },
  {
    ma: 'chap_nhan',
    nhan: 'Chấp nhận',
    mo_ta: 'Ghi hao hụt cho tổ giao, hiện ở báo cáo chất lượng',
  },
]

/** Cách nào hợp loại chênh nào — null = được; chuỗi = vì sao không. */
export function vuongCach(loai: LoaiChenh, cach: CachXuLy): string | null {
  if (loai === 'loi')
    return cach === 'giao_bu'
      ? 'Chỉ cho dòng Thiếu — hàng lỗi thì trả sửa hoặc phế'
      : null
  if (loai === 'thieu')
    return cach === 'giao_bu' || cach === 'chap_nhan'
      ? null
      : 'Thiếu là hàng không tới — giao bù hoặc chấp nhận'
  return cach === 'chap_nhan'
    ? null
    : 'Thừa chỉ chấp nhận — số đã giao của tổ giao tự tính theo số nhận'
}

const fmtN = (n: number) => r2(n).toLocaleString('de-DE')

/** Lỗi đang sửa của một phiếu trả = trả − đã giao lại (không âm). */
export const dangSuaCuaPhieu = (tra: number, giaoLai: number) =>
  r2(Math.max(0, tra - giaoLai))
