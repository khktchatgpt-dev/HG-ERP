/**
 * SỬA SỐ LƯỢNG PHIẾU NHẬP TẠI CHỖ (09/12/2026, chủ dự án: "khi chỉnh sửa phiếu nhập
 * chỉ có thể đảo phiếu chứ không cho sửa trực tiếp") — và PHIẾU XUẤT (12/12/2026,
 * chủ dự án: "Có, làm phiếu xuất", cùng cách với phiếu nhập).
 *
 * Luật thuần, dùng chung cho hộp sửa (client) và máy chủ: so số gõ với dòng sổ, ra
 * danh sách đổi + câu "đã đổi gì" + câu chặn. Số đổi NGAY trên dòng sổ của phiếu
 * (không phiếu đảo, không phiếu điều chỉnh); số gốc chỉ còn ở lịch sử sửa (0317).
 */
import { parseNum } from './cut-plan/paste'

/** Loại phiếu sửa tại chỗ được. */
export type LoaiSua = 'receipt' | 'issue'

/** Chiều dòng sổ của loại phiếu: phiếu nhập ghi 'in', phiếu xuất ghi 'out'. */
export const chieuCua = (loai: LoaiSua): 'in' | 'out' =>
  loai === 'receipt' ? 'in' : 'out'

/** Dòng sổ gốc của phiếu xuất — đủ để biết phiếu do người lập hay do máy sinh. */
export type DongXuatGoc = {
  direction: string
  ref_type: string
  po_line_id?: string | null
  stock_status?: string | null
}

/**
 * Phiếu xuất nào sửa tại chỗ được: chỉ phiếu NGƯỜI LẬP ở màn Xuất hàng (dòng
 * `ref_type` 'daily' = xuất lẻ, 'lsx' = xuất theo lệnh). Phiếu do máy sinh thì sửa
 * ở nơi sinh ra nó — sửa tại chỗ là hai sổ lệch nhau. Trả câu chặn, hoặc null.
 */
export function vuongSuaXuat(dong: readonly DongXuatGoc[]): string | null {
  if (dong.length === 0) return 'Phiếu không có dòng nào'
  if (dong.some((d) => d.direction !== 'out'))
    return 'Phiếu có cả dòng nhập — không sửa tại chỗ được, dùng Đảo phiếu'
  if (dong.some((d) => d.po_line_id))
    return 'Phiếu trả hàng NCC — số đã vào đối chiếu đơn mua, dùng Đảo phiếu rồi lập lại'
  if (dong.some((d) => (d.stock_status ?? 'ok') !== 'ok'))
    return 'Phiếu xuất từ khu chờ — xử ở màn Hàng chờ'
  if (dong.some((d) => d.ref_type !== 'daily' && d.ref_type !== 'lsx'))
    return 'Phiếu do máy sinh (điều chỉnh / kiểm kê / đảo) — sửa ở nơi đã sinh ra nó, hoặc Đảo phiếu'
  return null
}

export type DongSua = {
  /** id dòng sổ (warehouse_movements.id) */
  id: string
  code: string
  name: string
  unit: string
  qty: number
  /** Hàng QC loại trên dòng — có thì không sửa được dòng đó (đã vào đối chiếu NCC). */
  qty_rejected?: number
}

export type DoiDong = {
  id: string
  code: string
  name: string
  unit: string
  truoc: number
  sau: number
}

const lam6 = (n: number) => Math.round(n * 1e6) / 1e6
const soVn = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 6 })

/** Đọc ô gõ: trống = giữ số cũ; gõ sai = NaN. */
export function docO(s: string | undefined): number | null {
  if (s == null || s.trim() === '') return null
  const n = parseNum(s.trim())
  return n == null || !Number.isFinite(n) ? Number.NaN : lam6(n)
}

export function soSanhSua(
  dong: DongSua[],
  go: Record<string, string>,
): { doi: DoiDong[]; chan: string | null; tomTat: string } {
  const doi: DoiDong[] = []
  for (const d of dong) {
    const n = docO(go[d.id])
    if (n == null) continue
    if (Number.isNaN(n)) return { doi: [], chan: `${d.code}: số gõ không đọc được`, tomTat: '' } // prettier-ignore
    if (n < 0) return { doi: [], chan: `${d.code}: số lượng không được âm`, tomTat: '' }
    if (Math.abs(n - d.qty) < 1e-9) continue
    if ((d.qty_rejected ?? 0) > 0)
      return {
        doi: [],
        chan: `${d.code}: dòng có hàng QC loại — xử bằng phiếu trả NCC, không sửa tại chỗ`,
        tomTat: '',
      }
    doi.push({ id: d.id, code: d.code, name: d.name, unit: d.unit, truoc: d.qty, sau: n })
  }
  if (doi.length === 0) return { doi, chan: 'Chưa đổi số dòng nào', tomTat: '' }
  const conLai = dong.filter((d) => {
    const x = doi.find((c) => c.id === d.id)
    return (x ? x.sau : d.qty) > 0
  })
  if (conLai.length === 0)
    return {
      doi,
      chan: 'Mọi dòng về 0 — muốn bỏ cả phiếu thì dùng Đảo phiếu',
      tomTat: '',
    }
  return { doi, chan: null, tomTat: tomTatDoi(doi) }
}

/** "NK-0236: 2 → 0 Kg · NK-0042: 1 → 1,5 Cây" — câu ghi vào lịch sử sửa. */
export function tomTatDoi(doi: DoiDong[]): string {
  return doi.map((d) => `${d.code}: ${soVn(d.truoc)} → ${soVn(d.sau)} ${d.unit}`.trim()).join(' · ') // prettier-ignore
}

/**
 * Phần LẤY THÊM RA KHỎI KHO theo vật tư — máy chủ kiểm tồn còn đủ để trừ.
 * Phiếu nhập: phần BỚT (hàng đã xuất dùng thì không bớt được). Phiếu xuất: phần
 * TĂNG (kho phải còn đủ hàng để xuất thêm). Chiều ngược lại là hàng quay về tồn,
 * không cần kiểm.
 */
export function phanLayRa(
  doi: (DoiDong & { material_id: string })[],
  loai: LoaiSua,
): Map<string, number> {
  const m = new Map<string, number>()
  for (const d of doi) {
    const ra = loai === 'receipt' ? d.truoc - d.sau : d.sau - d.truoc
    if (ra > 1e-9) m.set(d.material_id, lam6((m.get(d.material_id) ?? 0) + ra))
  }
  return m
}

/** Phần bớt của phiếu nhập — `phanLayRa(doi, 'receipt')`. */
export const phanBot = (doi: (DoiDong & { material_id: string })[]) =>
  phanLayRa(doi, 'receipt')

/*
 * ─── SỬA THÔNG TIN PHIẾU XUẤT (12/12/2026, chủ dự án: "Có, làm thêm") ───
 * Đo: 1/4 phiếu xuất từng bị đảo chỉ vì ghi sai NƠI NHẬN (PXK-2026-0058 → 0079: 3 dòng
 * giữ nguyên số, chỉ đổi "Kho · …" thành "Khoán Thúy · …"). Sửa được: nơi nhận, người
 * lấy, ghi chú — không đổi tồn, không đổi giá. KHÔNG sửa ngày (đổi kỳ, đổi giá xuất bình
 * quân) và mã lý do (đổi nơi tiền đi: giá thành lệnh / chi phí chung).
 *
 * "Bên nhận" in trên mẫu 02-VT = "Nơi nhận · Người lấy" — cùng cách màn Xuất hàng ghép.
 */

/** Ghép bên nhận như màn Xuất hàng: `[nơi, người lấy].filter(Boolean).join(' · ')`. */
export function ghepBenNhan(noi: string | null, nguoiLay: string): string | null {
  return [noi?.trim(), nguoiLay.trim()].filter(Boolean).join(' · ') || null
}

/** Tách bên nhận đang ghi: đoạn đầu là nơi nhận (chữ in trên phiếu), phần còn lại là người lấy. */
export function tachBenNhan(counterparty: string | null): {
  noi: string
  nguoi_lay: string
} {
  const [noi = '', ...con] = (counterparty ?? '').split(' · ')
  return { noi: noi.trim(), nguoi_lay: con.join(' · ').trim() }
}

/** Dấu máy ghi trên phiếu CŨ khi xuất lấn phần giữ cho lệnh (luật bỏ 28/12/2026) — sửa ghi chú không được làm mất. */
const DAU_VUOT = /\[Vượt khả dụng\].*$/

export function tachGhiChu(note: string | null): { tu_do: string; dau: string | null } {
  const s = (note ?? '').trim()
  const dau = s.match(DAU_VUOT)?.[0].trim() ?? null
  const tuDo = dau ? s.slice(0, s.length - dau.length).replace(/\s*·\s*$/, '') : s
  return { tu_do: tuDo.trim(), dau }
}

export function ghepGhiChu(tuDo: string, dau: string | null): string | null {
  return [tuDo.trim(), dau].filter(Boolean).join(' · ') || null
}

export type DauXuat = {
  recipient_id: string | null
  /** Tên nơi nhận in trên phiếu. */
  noi: string
  nguoi_lay: string
  note: string | null
}

export type DoiThongTin = { label: string; truoc: string | null; sau: string | null }

const giong = (a: string | null, b: string | null) =>
  (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase()

/** Những ô đã đổi, theo thứ tự trên hộp. Máy chủ và hộp sửa dùng CHUNG hàm này. */
export function doiThongTinXuat(truoc: DauXuat, sau: DauXuat): DoiThongTin[] {
  const ra: DoiThongTin[] = []
  const rong = (s: string | null) => s?.trim() || null
  if (truoc.recipient_id !== sau.recipient_id || !giong(truoc.noi, sau.noi))
    ra.push({ label: 'Nơi nhận', truoc: rong(truoc.noi), sau: rong(sau.noi) })
  if (!giong(truoc.nguoi_lay, sau.nguoi_lay))
    ra.push({
      label: 'Người lấy',
      truoc: rong(truoc.nguoi_lay),
      sau: rong(sau.nguoi_lay),
    })
  if ((truoc.note ?? '').trim() !== (sau.note ?? '').trim())
    ra.push({ label: 'Ghi chú', truoc: rong(truoc.note), sau: rong(sau.note) })
  return ra
}

export function tomTatThongTin(doi: DoiThongTin[]): string {
  return doi.map((d) => `${d.label}: ${d.truoc ?? '—'} → ${d.sau ?? '—'}`).join(' · ')
}
