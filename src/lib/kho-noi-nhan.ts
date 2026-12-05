import { searchMatcher } from '@/lib/search-text'

/**
 * NƠI NHẬN khi xuất / hoàn kho (0311, bản vẽ https://claude.ai/artifact/XPaESqZXtiSYfWvDcP5QHf,
 * chủ dự án duyệt 05/12/2026). Logic thuần — client dùng chung với server.
 *
 * Ba nhóm: tổ sản xuất · khoán · khác. Sổ xuất theo nơi nhận gom MỌI phiếu mang
 * `recipient_id`; phiếu đã bị đảo gạch ngang và KHÔNG cộng vào tổng.
 */
export type NhomNoiNhan = 'to' | 'khoan' | 'khac'

export const NHOM_NOI_NHAN: Record<NhomNoiNhan, string> = {
  to: 'Tổ sản xuất',
  khoan: 'Khoán',
  khac: 'Khác',
}
export const THU_TU_NHOM: readonly NhomNoiNhan[] = ['to', 'khoan', 'khac']

export type NoiNhan = {
  id: string
  name: string
  grp: NhomNoiNhan
  department_id: string | null
}

/** Một dòng của sổ. `qty` CÓ DẤU: xuất dương, hoàn kho âm (hàng về lại kho). */
export type DongSoXuat = {
  doc_id: string
  doc_code: string
  doc_date: string
  kind: 'issue' | 'return'
  material_id: string
  code: string
  name: string
  unit: string
  qty: number
  /** Đơn giá bình quân (null = chưa có giá). */
  don_gia: number | null
  note: string | null
  /** Phiếu này đã bị đảo — gạch ngang, không cộng. */
  da_dao: boolean
}

export const thanhTien = (r: Pick<DongSoXuat, 'qty' | 'don_gia'>): number | null =>
  r.don_gia == null ? null : r.qty * r.don_gia

export function tongSoXuat(rows: readonly DongSoXuat[]): {
  so_dong: number
  so_vat_tu: number
  tien: number
  thieu_gia: number
} {
  const song = rows.filter((r) => !r.da_dao)
  let tien = 0
  let thieu_gia = 0
  for (const r of song) {
    const t = thanhTien(r)
    if (t == null) thieu_gia++
    else tien += t
  }
  return {
    so_dong: song.length,
    so_vat_tu: new Set(song.map((r) => r.material_id)).size,
    tien,
    thieu_gia,
  }
}

export type DongTheoVatTu = {
  material_id: string
  code: string
  name: string
  unit: string
  qty: number
  so_lan: number
  tien: number | null
  lan_cuoi: string
}

/** Tab "Theo vật tư": cộng NET (xuất − hoàn) từng mã, bỏ phiếu đã đảo. */
export function gomTheoVatTu(rows: readonly DongSoXuat[]): DongTheoVatTu[] {
  const m = new Map<string, DongTheoVatTu>()
  for (const r of rows) {
    if (r.da_dao) continue
    const t = thanhTien(r)
    const cu = m.get(r.material_id)
    if (!cu) {
      m.set(r.material_id, {
        material_id: r.material_id,
        code: r.code,
        name: r.name,
        unit: r.unit,
        qty: r.qty,
        so_lan: 1,
        tien: t,
        lan_cuoi: r.doc_date,
      })
    } else {
      cu.qty += r.qty
      cu.so_lan++
      cu.tien = t == null ? cu.tien : (cu.tien ?? 0) + t
      if (r.doc_date > cu.lan_cuoi) cu.lan_cuoi = r.doc_date
    }
  }
  return [...m.values()].sort(
    (a, b) => (b.tien ?? 0) - (a.tien ?? 0) || a.name.localeCompare(b.name, 'vi'),
  )
}

export type DongTheoThang = { thang: string; so_dong: number; tien: number }

/** Tab "Tháng": số dòng + tiền từng tháng (yyyy-mm), mới nhất trước. */
export function gomTheoThang(rows: readonly DongSoXuat[]): DongTheoThang[] {
  const m = new Map<string, DongTheoThang>()
  for (const r of rows) {
    if (r.da_dao) continue
    const k = r.doc_date.slice(0, 7)
    const cu = m.get(k) ?? { thang: k, so_dong: 0, tien: 0 }
    cu.so_dong++
    cu.tien += thanhTien(r) ?? 0
    m.set(k, cu)
  }
  return [...m.values()].sort((a, b) => b.thang.localeCompare(a.thang))
}

/** Lọc + xếp theo nhóm cho ô chọn: nhóm theo THU_TU_NHOM, trong nhóm theo tên. */
export function locNoiNhan(ds: readonly NoiNhan[], q: string): NoiNhan[] {
  const khop = q.trim() ? searchMatcher(q) : null
  return ds
    .filter((n) => !khop || khop([n.name, NHOM_NOI_NHAN[n.grp]]))
    .sort(
      (a, b) =>
        THU_TU_NHOM.indexOf(a.grp) - THU_TU_NHOM.indexOf(b.grp) ||
        a.name.localeCompare(b.name, 'vi'),
    )
}

/** Nhóm gợi ý khi người dùng thêm nơi mới từ chữ gõ: có chữ "khoán" thì Khoán, còn lại Khác. */
export function doanNhom(ten: string): NhomNoiNhan {
  const t = ten.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd')
  if (/\bkhoan\b/.test(t)) return 'khoan'
  if (/^to\s/.test(t)) return 'to'
  return 'khac'
}

/** Khoảng ngày (gồm cả hai đầu) của kỳ `yyyy-mm` hoặc `tat-ca` (từ đầu sổ tới hôm nay). */
export function khoangSo(ky: string, today: string): { tu: string; den: string } {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ky)) return { tu: '2020-01-01', den: today }
  const [y, m] = ky.split('-').map(Number)
  const cuoi = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return { tu: `${ky}-01`, den: `${ky}-${String(cuoi).padStart(2, '0')}` }
}
