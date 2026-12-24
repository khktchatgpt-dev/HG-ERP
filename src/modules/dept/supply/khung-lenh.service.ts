import { gomKhung, type KhungDong, type KhungTong } from '@/lib/khung-quy-cach'
import { khungLenhRepo } from './khung-lenh.repo'

/**
 * TỔNG KHUNG THEO QUY CÁCH CỦA MỘT LỆNH (24/12/2026) — Cung ứng xem khi đặt sắt, nhôm.
 * Số lấy từ bảng chi tiết của lệnh (Thống kê định hình), KHÔNG từ định mức hồ sơ: bảng
 * chi tiết là thứ xưởng đang cắt thật. Chỉ ĐỌC, chỉ để tham khảo — xem chú thích đầu
 * `lib/khung-quy-cach` về việc không so cần – đặt.
 *
 * Vật liệu của một chi tiết, theo thứ tự: (1) ghi trên dòng; (2) vật liệu khung của hồ
 * sơ sản phẩm; (3) vật liệu mà các dòng khung KHÁC của cùng sản phẩm ghi, khi chúng chỉ
 * ghi đúng MỘT thứ. Không rơi vào đâu thì để "chưa ghi vật liệu" — không đoán theo mã
 * sản phẩm. (Đo 24/12: chỉ 37% dòng khung tự ghi vật liệu.)
 */

export type KhungSp = {
  /** Khoá dùng trong `tong` — id hồ sơ, hoặc `dong:<id dòng lệnh>` khi không gắn hồ sơ. */
  key: string
  code: string
  ten: string
  /** Tổng số lượng sản phẩm trên lệnh (cộng mọi dòng lệnh của sản phẩm). */
  sl: number
  /** Bảng chi tiết của lệnh đã có dòng khung cho sản phẩm này chưa. */
  coKhung: boolean
}

export type KhungLenh = {
  tong: KhungTong
  /** Mọi sản phẩm của lệnh, theo thứ tự trên lệnh. Tổng CHỈ gồm sản phẩm `coKhung`. */
  sps: KhungSp[]
}

const khoaSp = (d: { id: string; product_id: string | null }) =>
  d.product_id ?? `dong:${d.id}`

export async function loadKhungLenh(lsxId: string): Promise<KhungLenh> {
  const [chiTiet, dongLenh] = await Promise.all([
    khungLenhRepo.chiTiet(lsxId),
    khungLenhRepo.dongLenh(lsxId),
  ])
  const hoSo = await khungLenhRepo.hoSo([
    ...new Set(dongLenh.map((d) => d.product_id).filter((x): x is string => !!x)),
  ])
  const dongById = new Map(dongLenh.map((d) => [d.id, d]))

  // Vật liệu các dòng khung của từng sản phẩm tự ghi — để suy cho dòng để trống.
  const tuGhi = new Map<string, Set<string>>()
  for (const c of chiTiet) {
    const dl = c.line_id ? dongById.get(c.line_id) : undefined
    if (!dl || !c.vat_lieu) continue
    const sp = khoaSp(dl)
    tuGhi.set(sp, (tuGhi.get(sp) ?? new Set()).add(c.vat_lieu.trim().toUpperCase()))
  }
  const motVatLieu = (sp: string): string | null => {
    const s = tuGhi.get(sp)
    return s && s.size === 1 ? [...s][0] : null
  }

  const dongs: KhungDong[] = []
  const coKhung = new Set<string>()
  for (const c of chiTiet) {
    // Dòng chi tiết không gắn dòng lệnh thì không biết nhân với bao nhiêu sản phẩm.
    const dl = c.line_id ? dongById.get(c.line_id) : undefined
    const sp = dl ? khoaSp(dl) : 'khong-dong'
    if (dl) coKhung.add(sp)
    dongs.push({
      sp,
      slSp: dl?.qty ?? 0,
      ten: c.ten,
      cum: c.cum,
      vatLieu:
        c.vat_lieu ??
        (dl?.product_id ? hoSo.get(dl.product_id)?.vatLieuKhung : null) ??
        motVatLieu(sp),
      a: c.a,
      b: c.b,
      day: c.day,
      dai: c.dai,
      ctSp: c.ct_sp,
    })
  }

  const sps = new Map<string, KhungSp>()
  for (const d of dongLenh) {
    const key = khoaSp(d)
    const cu = sps.get(key)
    if (cu) {
      cu.sl += d.qty
      continue
    }
    const hs = d.product_id ? hoSo.get(d.product_id) : undefined
    const code = hs?.code || d.product_code
    sps.set(key, {
      key,
      code,
      ten: d.ten || hs?.ten || code,
      sl: d.qty,
      coKhung: coKhung.has(key),
    })
  }

  return { tong: gomKhung(dongs), sps: [...sps.values()] }
}
