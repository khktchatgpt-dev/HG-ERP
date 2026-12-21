/**
 * SỐ GIA CÔNG (B2, 0324 — bản vẽ https://claude.ai/artifact/CqEaovg9cit5uZL1ZyqpsR).
 *
 * MỘT hàm cho mọi chỗ bày số gia công: sổ gia công theo điểm, lưới ghi phiếu, trang
 * phiếu, tab Làm ngoài, Tiến độ / Sổ công đoạn. Màn nào tự cộng lại là lỗi.
 *
 * Đơn vị là đơn vị của phương án (cụm, hoặc bộ khi cả SP — B2-2). Nghĩa từng dòng phiếu:
 *   giao                  → phương án: giao += qty
 *   nhan                  → phương án: dat += qty, loi_ve += defect_qty,
 *                           tra_nguyen += returned_qty (B3, 0328 — hàng CHƯA làm trả
 *                           về: không đạt; xưởng: "đã giao ra điểm" giảm, giao_xuong ròng)
 *   chuyen · lam_xong     → A: dat += ký (Q15), thieu_chuyen += báo − ký
 *                           B: giao += ký
 *   chuyen · nguyen_trang → A: chuyen_di += ký, thieu_chuyen += báo − ký (không đạt)
 *                           B: giao += ký
 * Ở điểm = giao − đạt − lỗi về − trả nguyên − chuyển đi nguyên trạng − thiếu khi chuyển.
 * Ký nhiều hơn báo: thiếu = 0, đạt = số ký → ở điểm của A âm (lên tab Lệch, B3 xử lý).
 */

export type LoaiPhieu = 'giao' | 'nhan' | 'chuyen'
export type KieuChuyen = 'lam_xong' | 'nguyen_trang'

export type DongPhieuSo = {
  kind: LoaiPhieu
  move_kind: KieuChuyen | null
  entry_date: string
  plan_id: string
  to_plan_id: string | null
  qty: number
  defect_qty: number
  /** Trả nguyên (B3) — chỉ phiếu nhận; thiếu = 0. */
  returned_qty?: number
  signed_qty: number | null
  /** Số phiếu PGC — chỉ để dẫn lối (ngăn Sổ công đoạn "sửa ở PGC-… ›"), không vào số. */
  doc_no?: string
  /** Lý do trả nguyên — chỉ để viết ghi chú báo cáo tháng (B4), không vào số. */
  return_reason?: string | null
}

export type SoPhuongAn = {
  giao: number
  dat: number
  loi_ve: number
  /** Hàng chưa làm điểm trả về (B3). */
  tra_nguyen: number
  chuyen_di: number
  thieu_chuyen: number
  o_diem: number
  /** Ngày nhận / chuyển đi gần nhất (hàng RỜI điểm); null = chưa lần nào. */
  lan_nhan_cuoi: string | null
  /** Ngày giao / nhận chuyển tới gần nhất (hàng VÀO điểm). */
  lan_giao_cuoi: string | null
  /**
   * "Ở điểm từ" (gia công UX vòng 1, U-2): ngày của lượt hàng VÀO sớm nhất còn nằm ở
   * điểm, tính kiểu vào trước ra trước — hàng rời điểm trừ dần từ lượt giao cũ nhất.
   * null khi không còn gì ở điểm.
   */
  o_diem_tu: string | null
  so_phieu: number
}

const rong = (): SoPhuongAn => ({
  giao: 0,
  dat: 0,
  loi_ve: 0,
  tra_nguyen: 0,
  chuyen_di: 0,
  thieu_chuyen: 0,
  o_diem: 0,
  lan_nhan_cuoi: null,
  lan_giao_cuoi: null,
  o_diem_tu: null,
  so_phieu: 0,
})

const muon = (a: string | null, b: string) => (a == null || b > a ? b : a)

/** Số của từng phương án từ mọi dòng phiếu (thứ tự không quan trọng). */
export function soTheoPhuongAn(lines: DongPhieuSo[]): Map<string, SoPhuongAn> {
  const out = new Map<string, SoPhuongAn>()
  /** Lượt hàng VÀO điểm của từng phương án (giao, nhận chuyển tới) — cho o_diem_tu. */
  const vao = new Map<string, { ngay: string; qty: number }[]>()
  const ghiVao = (id: string, ngay: string, qty: number) => {
    const a = vao.get(id) ?? []
    a.push({ ngay, qty })
    vao.set(id, a)
  }
  const lay = (id: string) => {
    let s = out.get(id)
    if (!s) out.set(id, (s = rong()))
    return s
  }
  for (const l of lines) {
    const a = lay(l.plan_id)
    a.so_phieu += 1
    if (l.kind === 'giao') {
      a.giao += l.qty
      a.lan_giao_cuoi = muon(a.lan_giao_cuoi, l.entry_date)
      ghiVao(l.plan_id, l.entry_date, l.qty)
    } else if (l.kind === 'nhan') {
      a.dat += l.qty
      a.loi_ve += l.defect_qty
      a.tra_nguyen += l.returned_qty ?? 0
      a.lan_nhan_cuoi = muon(a.lan_nhan_cuoi, l.entry_date)
    } else {
      const ky = l.signed_qty ?? l.qty
      if (l.move_kind === 'lam_xong') a.dat += ky
      else a.chuyen_di += ky
      a.thieu_chuyen += Math.max(0, l.qty - ky)
      a.lan_nhan_cuoi = muon(a.lan_nhan_cuoi, l.entry_date)
      if (l.to_plan_id) {
        const b = lay(l.to_plan_id)
        b.so_phieu += 1
        b.giao += ky
        b.lan_giao_cuoi = muon(b.lan_giao_cuoi, l.entry_date)
        ghiVao(l.to_plan_id, l.entry_date, ky)
      }
    }
  }
  for (const [id, s] of out) {
    s.o_diem = s.giao - s.dat - s.loi_ve - s.tra_nguyen - s.chuyen_di - s.thieu_chuyen
    if (s.o_diem <= 0) continue
    // Vào trước ra trước: phần đã rời điểm trừ dần từ lượt vào cũ nhất.
    let roi = s.giao - s.o_diem
    for (const v of [...(vao.get(id) ?? [])].sort((x, y) =>
      x.ngay.localeCompare(y.ngay),
    )) {
      if (roi < v.qty) {
        s.o_diem_tu = v.ngay
        break
      }
      roi -= v.qty
    }
  }
  return out
}

export const soCua = (m: Map<string, SoPhuongAn>, planId: string): SoPhuongAn =>
  m.get(planId) ?? rong()

export type TinhTrang = 'chua_giao' | 'dang' | 'lau' | 'lech' | 'du'

/** Số ngày không nhận gì thì khoản lên tab "Lâu chưa nhận" (bản vẽ Màn 1). */
export const NGAY_LAU = 14

function truNgay(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - n)
  return d.toISOString().slice(0, 10)
}

/** Số ngày hàng đã nằm ở điểm (từ `o_diem_tu` tới hôm nay); null khi không còn hàng. */
export function ngayODiem(
  s: Pick<SoPhuongAn, 'o_diem_tu'>,
  today: string,
): number | null {
  if (!s.o_diem_tu) return null
  const a = Date.parse(`${s.o_diem_tu}T00:00:00Z`)
  const b = Date.parse(`${today}T00:00:00Z`)
  return Math.max(0, Math.round((b - a) / 86_400_000))
}

/**
 * Tình trạng của một khoản — MỘT hàm cho tab, badge menu và chữ trên dòng.
 * "Lâu" = còn hàng ở điểm mà lượt hàng vào sớm nhất CÒN NẰM Ở ĐIỂM (`o_diem_tu`) đã quá
 * NGAY_LAU ngày (U-2, 21/12/2026 — trước đó tính từ lần nhận cuối, nên điểm trả lai rai
 * vài cái là lô cũ không bao giờ lên tab). Lệch = ở điểm âm (nhận / ký vượt giao).
 */
export function tinhTrang(s: SoPhuongAn, today: string): TinhTrang {
  if (s.o_diem < 0) return 'lech'
  if (s.so_phieu === 0 || (s.giao === 0 && s.o_diem === 0)) return 'chua_giao'
  if (s.o_diem === 0) return 'du'
  if (s.o_diem_tu != null && s.o_diem_tu < truNgay(today, NGAY_LAU)) return 'lau'
  return 'dang'
}

export type KhoanPhuongAn = {
  id: string
  production_order_id: string
  product_code: string
  cluster_name: string | null
  stage_from: string
  stage_to: string
  supplier_id: string
}

/**
 * Đạt gia công cộng vào sản lượng: MỖI công đoạn trong khoảng của phương án nhận đủ số
 * đạt (Q7). Khoá `lsx|mã|cụm ('' = cả SP)|công đoạn`. Không gắn tổ nào (không vào
 * Năng suất tổ). `khoangCua` là `khoang()` của lib/lam-ngoai, truyền vào để test gọn.
 */
export function datTheoCongDoan(
  plans: KhoanPhuongAn[],
  so: Map<string, SoPhuongAn>,
  khoangCua: (from: string, to: string) => string[],
): Map<string, number> {
  const out = new Map<string, number>()
  for (const p of plans) {
    const dat = so.get(p.id)?.dat ?? 0
    if (!dat) continue
    for (const st of khoangCua(p.stage_from, p.stage_to)) {
      const k = `${p.production_order_id}|${p.product_code}|${p.cluster_name ?? ''}|${st}`
      out.set(k, (out.get(k) ?? 0) + dat)
    }
  }
  return out
}

/** Ở điểm cộng theo điểm (cả lệnh) — Màn 5 và câu chặn ngừng dùng điểm (B2-10). */
export function oDiemTheoDiem(
  plans: { id: string; supplier_id: string }[],
  so: Map<string, SoPhuongAn>,
): Map<string, number> {
  const out = new Map<string, number>()
  for (const p of plans) {
    const o = so.get(p.id)?.o_diem ?? 0
    if (o > 0) out.set(p.supplier_id, (out.get(p.supplier_id) ?? 0) + o)
  }
  return out
}

const fmt = (n: number) => n.toLocaleString('vi-VN')

/**
 * Câu chặn ngừng dùng / xoá một điểm (B2-10). Rỗng = ngừng được. Dùng chung cho Màn 5
 * (Thống kê) và Danh mục NCC (Cung ứng).
 */
export function chanNgungDiem(v: {
  o_diem: number
  phuong_an_mo: number
  lenh: string[]
}): string | null {
  if (v.o_diem <= 0 && v.phuong_an_mo === 0) return null
  const o = v.o_diem > 0 ? `còn ${fmt(v.o_diem)} ở điểm, ` : ''
  const lenh = v.lenh.length ? ` trên lệnh ${v.lenh.slice(0, 3).join(', ')}` : ''
  return `Chưa ngừng dùng được: ${o}${v.phuong_an_mo} phương án mở${lenh} — nhận hết, chuyển sang điểm khác hoặc rút về rồi mới ngừng.`
}

// ─── Kiểm một phiếu trước khi lưu (bản vẽ: "Bị chặn — lưu") ───────────────────────

export type PhieuNhap = {
  kind: LoaiPhieu
  move_kind: KieuChuyen | null
  supplier_id: string | null
  to_supplier_id: string | null
  entry_date: string
  lines: {
    qty: number
    defect_qty: number
    returned_qty?: number
    return_reason?: string | null
    signed_qty: number | null
  }[]
}

export type CauChan = {
  o: 'diem' | 'diem_den' | 'ngay' | 'dong'
  cau: string
  /** Chỉ số dòng (0-based) khi câu chặn nằm trên một dòng — nhảy tới ô. */
  dong?: number
}

/** Lý do trả nguyên (B3-3, 0328) — mã lưu DB → nhãn. */
export const LY_DO_TRA = [
  { key: 'phoi_loi', label: 'Phôi lỗi xưởng' },
  { key: 'thieu_phoi', label: 'Thiếu phôi ghép' },
  { key: 'rut_ve', label: 'Rút về xưởng làm' },
  { key: 'khac', label: 'Khác' },
] as const
export type LyDoTra = (typeof LY_DO_TRA)[number]['key']
export const nhanLyDoTra = (k: string | null | undefined) =>
  LY_DO_TRA.find((x) => x.key === k)?.label ?? ''

/** Câu chặn của một phiếu. Rỗng = lưu được. Vượt số chỉ CẢNH BÁO (B2-4), không ở đây. */
export function chanPhieu(v: PhieuNhap, today: string): CauChan[] {
  const out: CauChan[] = []
  if (!v.supplier_id)
    out.push({ o: 'diem', cau: v.kind === 'chuyen' ? 'Chọn điểm đi' : 'Chọn điểm' })
  if (v.kind === 'chuyen') {
    if (!v.to_supplier_id) out.push({ o: 'diem_den', cau: 'Chọn điểm đến' })
    else if (v.to_supplier_id === v.supplier_id)
      out.push({ o: 'diem_den', cau: 'Điểm đến trùng điểm đi' })
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.entry_date)) out.push({ o: 'ngay', cau: 'Nhập ngày' })
  else if (v.entry_date > today)
    out.push({
      o: 'ngay',
      cau: `Ngày ${v.entry_date.split('-').reverse().join('/')} sau hôm nay`,
    })
  const coSo = v.lines.some(
    (l) =>
      l.qty > 0 ||
      l.defect_qty > 0 ||
      (l.returned_qty ?? 0) > 0 ||
      (l.signed_qty ?? 0) > 0,
  )
  if (!coSo) out.push({ o: 'dong', cau: 'Chưa dòng nào có số' })
  v.lines.forEach((l, i) => {
    if ((l.returned_qty ?? 0) > 0 && !l.return_reason)
      out.push({
        o: 'dong',
        dong: i,
        cau: `Dòng ${i + 1}: có Trả nguyên thì chọn lý do trả`,
      })
  })
  return out
}

/** Số gõ của một dòng lưới Ghi phiếu (NaN = gõ sai, signed null = để trống). */
export type SoGo = { qty: number; defect: number; signed: number | null; tra?: number }

/**
 * Số RỜI điểm (A) của một dòng phiếu — cùng luật với soTheoPhuongAn: nhận = đạt + lỗi về;
 * chuyển = ký nhận + thiếu (báo − ký) = max(báo, ký), để trống ô ký thì = báo; giao = 0.
 */
export function rutKhoiDiem(loai: LoaiPhieu, x: SoGo): number {
  if (loai === 'giao') return 0
  if (loai === 'nhan') return x.qty + x.defect + (x.tra ?? 0)
  return x.signed !== null ? Math.max(x.qty, x.signed) : x.qty
}

/**
 * Cột "Còn sau phiếu" của lưới Ghi phiếu (gia công UX vòng 1, U2): ở điểm hiện tại +
 * giao − rút. Ô gõ sai thì null (không bày số đoán).
 */
export function conSauPhieu(loai: LoaiPhieu, con: number, x: SoGo): number | null {
  const v = loai === 'giao' ? con + x.qty : con - rutKhoiDiem(loai, x)
  return Number.isNaN(v) ? null : v
}

/** Cảnh báo vượt (vàng, không chặn — B2-4). `con` = ở điểm hiện tại của phương án. */
export function vuotODiem(con: number, rut: number): number {
  return rut > con ? rut - Math.max(con, 0) : 0
}

/**
 * Khoảng tự tạo cho phương án của điểm ĐẾN khi chuyển mà B chưa có phương án (B2-6,
 * N16): làm xong → công đoạn ngay sau khoảng của A; nguyên trạng → cùng khoảng với A.
 * A đã ở công đoạn cuối (không còn công đoạn sau) → null: phải khai phương án B tay.
 */
export function khoangNoiTiep(
  stages: { code: string }[],
  a: { stage_from: string; stage_to: string },
  kieu: KieuChuyen,
): { stage_from: string; stage_to: string } | null {
  if (kieu === 'nguyen_trang') return { stage_from: a.stage_from, stage_to: a.stage_to }
  const i = stages.findIndex((s) => s.code === a.stage_to)
  const sau = i >= 0 ? stages[i + 1] : undefined
  return sau ? { stage_from: sau.code, stage_to: sau.code } : null
}

export type XuongPhuongAn = {
  /**
   * Σ giao từ xưởng (phiếu giao) TRỪ trả nguyên (B3-2: hàng chưa làm về lại công đoạn
   * liền trước khoảng) — hàng chuyển từ điểm khác tới không tính.
   */
  giao_xuong: number
  /** Σ đạt nhận về xưởng (phiếu nhận). */
  ve_xuong: number
  /** Ngày → đạt (nhận + chuyển "làm xong, chuyển tiếp"). */
  dat_ngay: Record<string, number>
}

/** Phần giao / nhận của XƯỞNG từng phương án (B2 bước 3b — tồn theo phiếu). */
export function xuongTheoPhuongAn(lines: DongPhieuSo[]): Map<string, XuongPhuongAn> {
  const out = new Map<string, XuongPhuongAn>()
  const lay = (id: string) => {
    let s = out.get(id)
    if (!s) out.set(id, (s = { giao_xuong: 0, ve_xuong: 0, dat_ngay: {} }))
    return s
  }
  const cong = (s: XuongPhuongAn, ngay: string, q: number) => {
    if (q) s.dat_ngay[ngay] = (s.dat_ngay[ngay] ?? 0) + q
  }
  for (const l of lines) {
    const a = lay(l.plan_id)
    if (l.kind === 'giao') a.giao_xuong += l.qty
    else if (l.kind === 'nhan') {
      a.giao_xuong -= l.returned_qty ?? 0
      a.ve_xuong += l.qty
      cong(a, l.entry_date, l.qty)
    } else if (l.move_kind === 'lam_xong') cong(a, l.entry_date, l.signed_qty ?? l.qty)
  }
  return out
}

/**
 * Ngày → các phiếu PGC đem ĐẠT về cho các phương án `planIds` (phiếu nhận, phiếu chuyển
 * "làm xong"). Cùng luật với `xuongTheoPhuongAn.dat_ngay` — ngăn sửa Sổ công đoạn trỏ
 * người dùng tới đúng phiếu phải sửa.
 */
export function phieuDatTheoNgay(
  lines: DongPhieuSo[],
  planIds: Set<string>,
): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const l of lines) {
    if (!l.doc_no || !planIds.has(l.plan_id)) continue
    const dat =
      (l.kind === 'nhan' && l.qty > 0) ||
      (l.kind === 'chuyen' && l.move_kind === 'lam_xong')
    if (!dat) continue
    const a = (out[l.entry_date] ??= [])
    if (!a.includes(l.doc_no)) a.push(l.doc_no)
  }
  for (const a of Object.values(out)) a.sort()
  return out
}
