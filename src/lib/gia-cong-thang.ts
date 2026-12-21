import { nhanLyDoTra, soTheoPhuongAn, type DongPhieuSo } from '@/lib/gia-cong-so'

/**
 * Báo cáo gia công THÁNG cho Kế toán (B4, bản vẽ FwvnF3ERcwu8R19AUf71qZ, duyệt 21/12/2026).
 *
 * Chép khuôn giấy chị Loan đang gửi Kế toán: mỗi khoản (phương án) một dòng — còn
 * đầu tháng · giao theo từng ngày · đạt về theo từng ngày · lỗi / trả / chuyển · còn
 * cuối tháng. Mọi số đi qua CÙNG `soTheoPhuongAn` của Sổ gia công, chỉ cắt dòng phiếu
 * theo ngày: còn đầu = Ở điểm của các phiếu TRƯỚC tháng, còn cuối = Ở điểm của các
 * phiếu TỚI HẾT tháng. Xuất tháng hiện tại thì "còn cuối" = cột Ở điểm của sổ.
 */

/** "YYYY-MM" → ngày đầu / cuối tháng (YYYY-MM-DD). */
export function khoangThang(thang: string): { tu: string; den: string } {
  const [y, m] = thang.split('-').map(Number)
  const cuoi = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const mm = String(m).padStart(2, '0')
  return { tu: `${y}-${mm}-01`, den: `${y}-${mm}-${String(cuoi).padStart(2, '0')}` }
}

/** Tháng mặc định (B4-5): tháng trước nếu hôm nay còn ≤ ngày 5, còn lại tháng này. */
export function thangMacDinh(today: string): string {
  const [y, m, d] = today.split('-').map(Number)
  if (d > 5) return `${y}-${String(m).padStart(2, '0')}`
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

/** "2026-11" → "11/2026". */
export const chuThang = (thang: string) => thang.split('-').reverse().join('/')

/** Dòng phiếu kèm lý do trả (chỉ để viết ghi chú). */
export type DongThang = DongPhieuSo & { return_reason?: string | null }

export type KhoanThang = {
  plan_id: string
  con_dau: number
  /** Ngày (YYYY-MM-DD) → số VÀO điểm: giao + nhận chuyển tới. */
  giao_ngay: Record<string, number>
  giao: number
  /** Ngày → đạt về (nhận đạt + chuyển "làm xong" tính đạt cho điểm đi). */
  dat_ngay: Record<string, number>
  dat: number
  loi_ve: number
  tra_nguyen: number
  /** Chuyển đi nguyên trạng + thiếu khi chuyển. */
  chuyen_di: number
  con_cuoi: number
  ghi_chu: string[]
}

const cong = (r: Record<string, number>, k: string, v: number) => {
  if (v) r[k] = (r[k] ?? 0) + v
}

/**
 * Số tháng của từng khoản. Khoản vào báo cáo khi còn đầu ≠ 0 hoặc có phiếu trong tháng.
 * `tenDiem(planId)` dùng cho ghi chú chuyển điểm.
 */
export function soThang(
  lines: DongThang[],
  thang: string,
  tenDiem: (planId: string) => string,
): KhoanThang[] {
  const { tu, den } = khoangThang(thang)
  const truoc = soTheoPhuongAn(lines.filter((l) => l.entry_date < tu))
  const toiHet = soTheoPhuongAn(lines.filter((l) => l.entry_date <= den))
  const trong = lines
    .filter((l) => l.entry_date >= tu && l.entry_date <= den)
    .sort((a, b) => a.entry_date.localeCompare(b.entry_date))
  const soTrong = soTheoPhuongAn(trong)

  const out = new Map<string, KhoanThang>()
  const lay = (id: string) => {
    let k = out.get(id)
    if (!k) {
      const t = soTrong.get(id)
      k = {
        plan_id: id,
        con_dau: truoc.get(id)?.o_diem ?? 0,
        giao_ngay: {},
        giao: t?.giao ?? 0,
        dat_ngay: {},
        dat: t?.dat ?? 0,
        loi_ve: t?.loi_ve ?? 0,
        tra_nguyen: t?.tra_nguyen ?? 0,
        chuyen_di: (t?.chuyen_di ?? 0) + (t?.thieu_chuyen ?? 0),
        con_cuoi: toiHet.get(id)?.o_diem ?? 0,
        ghi_chu: [],
      }
      out.set(id, k)
    }
    return k
  }
  const so = (v: number) => v.toLocaleString('vi-VN')
  const ngay = (d: string) => d.slice(8, 10) + '/' + d.slice(5, 7)
  const phieu = (l: DongThang) => (l.doc_no ? ` (${l.doc_no})` : '')

  for (const l of trong) {
    const a = lay(l.plan_id)
    if (l.kind === 'giao') cong(a.giao_ngay, l.entry_date, l.qty)
    else if (l.kind === 'nhan') {
      cong(a.dat_ngay, l.entry_date, l.qty)
      if (l.defect_qty)
        a.ghi_chu.push(`${ngay(l.entry_date)} lỗi về ${so(l.defect_qty)}${phieu(l)}`)
      if (l.returned_qty) {
        const ly = nhanLyDoTra(l.return_reason)
        a.ghi_chu.push(
          `${ngay(l.entry_date)} trả nguyên ${so(l.returned_qty)}${ly ? ` — ${ly}` : ''}${phieu(l)}`,
        )
      }
    } else {
      const ky = l.signed_qty ?? l.qty
      if (l.move_kind === 'lam_xong') cong(a.dat_ngay, l.entry_date, ky)
      const den = l.to_plan_id ? tenDiem(l.to_plan_id) : '?'
      a.ghi_chu.push(
        `${ngay(l.entry_date)} chuyển ${l.move_kind === 'lam_xong' ? 'làm xong' : 'nguyên trạng'} ${so(ky)} → ${den}${l.qty > ky ? `, thiếu ${so(l.qty - ky)}` : ''}${phieu(l)}`,
      )
      if (l.to_plan_id) {
        const b = lay(l.to_plan_id)
        cong(b.giao_ngay, l.entry_date, ky)
        b.ghi_chu.push(
          `${ngay(l.entry_date)} nhận chuyển từ ${tenDiem(l.plan_id)} ${so(ky)}${phieu(l)}`,
        )
      }
    }
  }
  for (const [id, s] of truoc) if (s.o_diem !== 0) lay(id)
  return [...out.values()]
}

/** Ngày có số trong các khoản (để dựng cột ngày như giấy). */
export function ngayCo(ks: KhoanThang[], f: 'giao_ngay' | 'dat_ngay'): string[] {
  return [...new Set(ks.flatMap((k) => Object.keys(k[f])))].sort()
}

/** Chi tiết / cụm của một dòng lệnh, đủ để tính kg định mức. */
export type CompKg = {
  kind: 'part' | 'assembly'
  name: string
  cluster: string | null
  dm_kg: number | null
  qty_per_unit: number
  qty_per_assembly: number | null
}

const coKg = (v: number | null | undefined): v is number => v != null && v > 0

/**
 * Kg định mức của một khoản (B4-3). Cụm: kg của cụm; thiếu thì Σ kg chi tiết × SL/cụm
 * (thiếu một chi tiết là thiếu cả). Cả SP: Σ kg cụm × SL cụm/SP + chi tiết rời × SL/SP.
 * null = không đủ số — file bày "?" và đếm vào "khoản thiếu kg".
 */
export function kgDinhMuc(comps: CompKg[], cluster: string | null): number | null {
  const kgCum = (ten: string): number | null => {
    const cum = comps.find((c) => c.kind === 'assembly' && c.name === ten)
    const k = cum?.dm_kg
    if (coKg(k)) return k
    const con = comps.filter((c) => c.kind === 'part' && c.cluster === ten)
    if (!con.length || !con.every((c) => coKg(c.dm_kg))) return null
    return r3(
      con.reduce(
        (s, c) => s + (c.dm_kg ?? 0) * (c.qty_per_assembly ?? c.qty_per_unit),
        0,
      ),
    )
  }
  if (cluster != null) return kgCum(cluster)
  const cums = comps.filter((c) => c.kind === 'assembly')
  const roi = comps.filter(
    (c) =>
      c.kind === 'part' && (c.cluster == null || !cums.some((a) => a.name === c.cluster)),
  )
  if (!cums.length && !roi.length) return null
  let tong = 0
  for (const a of cums) {
    const k = kgCum(a.name)
    if (k == null) return null
    tong += k * (a.qty_per_unit || 1)
  }
  for (const c of roi) {
    if (!coKg(c.dm_kg)) return null
    tong += c.dm_kg * c.qty_per_unit
  }
  return r3(tong)
}

const r3 = (v: number) => Math.round(v * 1000) / 1000
