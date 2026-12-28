import { chieuDong, giaVnd, type DongNxt, type DongSo } from './kho-nxt'

/**
 * NHẬP – XUẤT – TỒN cho người mua (28/12/2026). Số lấy từ đúng phép tính của Báo cáo
 * tháng bên Kho (`kho-nxt.ts`), thêm phần "đang về" từ đơn mua. Thuần, có test.
 */
export type DongNxtMua = {
  id: string
  code: string
  name: string
  unit: string
  nhom: string
  dau: number
  nhap: number
  /** Phần của `nhap` do kiểm kê thừa, KHÔNG phải hàng mua (tồn đầu 11/2026 nạp kiểu này). */
  kiemKe: number
  xuat: number
  cuoi: number
  /** Giá trị VND; null = chưa có giá để tính. */
  gtDau: number | null
  gtNhap: number | null
  /** Phần của `gtNhap` do kiểm kê thừa. */
  gtKiemKe: number | null
  gtXuat: number | null
  gtCuoi: number | null
  /** Đã đặt, đã duyệt, chưa về — số HIỆN NAY, không theo kỳ. */
  ve: number
  eta: string | null
  po: { id: string; code: string; soDon: number } | null
}

export const CHUA_NHOM = '(chưa phân nhóm)'

type Vt = { code: string; name: string; unit: string; group_name: string | null }
type Ve = {
  ordered: number
  eta: string | null
  po_code: string | null
  po_id: string | null
  po_count: number
}

/** Kiểm kê thừa trong kỳ của một mã: tiền của dòng có giá + số lượng của dòng chưa có giá. */
export type KiemKeMa = { tien: number; slChuaGia: number }

/**
 * Gom dòng kiểm kê thừa trong kỳ theo mã. Báo cáo của Kho chỉ có TỔNG tiền nhập nên phần
 * kiểm kê phải tính lại từ dòng sổ, cùng luật `tinhGia`: dòng ghi giá theo giá đó, dòng
 * không ghi giá theo bình quân kỳ (nhân ở `ghepNxtMua`, nơi có đơn giá).
 */
export function gomKiemKe(
  dong: readonly DongSo[],
  tu: string,
  den: string,
): Map<string, KiemKeMa> {
  const out = new Map<string, KiemKeMa>()
  for (const d of dong) {
    if (d.ngay < tu || d.ngay > den) continue
    const c = chieuDong(d)
    if (c.cot !== 'kkThua') continue
    const x = out.get(d.material_id) ?? { tien: 0, slChuaGia: 0 }
    const gia = giaVnd(d)
    if (gia == null) x.slChuaGia += c.sl
    else x.tien += c.sl * gia
    out.set(d.material_id, x)
  }
  return out
}

/** Ghép sổ kho với hàng đang về; mã đang về mà chưa từng có sổ kho vẫn có dòng (tồn 0). */
export function ghepNxtMua(
  so: readonly DongNxt[],
  vt: ReadonlyMap<string, Vt>,
  ve: ReadonlyMap<string, Ve>,
  kk: ReadonlyMap<string, KiemKeMa>,
): DongNxtMua[] {
  const theoMa = new Map(so.map((r) => [r.material_id, r]))
  const dangVe = [...ve].filter(([, v]) => v.ordered > 0).map(([id]) => id)
  const ids = [...new Set([...theoMa.keys(), ...dangVe])]
  return ids
    .map((id): DongNxtMua => {
      const r = theoMa.get(id)
      const m = vt.get(id)
      const v = ve.get(id)
      const k = kk.get(id)
      const coVe = !!v && v.ordered > 0
      return {
        id,
        code: m?.code ?? '?',
        name: m?.name ?? '(vật tư không còn trong danh mục)',
        unit: m?.unit ?? '',
        nhom: m?.group_name ?? CHUA_NHOM,
        dau: r?.ton_dau ?? 0,
        nhap: r?.cong_nhap ?? 0,
        kiemKe: r?.nhap.kkThua ?? 0,
        xuat: r?.cong_xuat ?? 0,
        cuoi: r?.ton_cuoi ?? 0,
        gtDau: r ? r.gt_dau : 0,
        gtNhap: r ? r.gt_nhap : 0,
        gtKiemKe: !k || !r ? 0 : r.don_gia == null ? null : k.tien + k.slChuaGia * r.don_gia, // prettier-ignore
        gtXuat: r ? r.gt_xuat : 0,
        gtCuoi: r ? r.gt_cuoi : 0,
        ve: coVe ? v.ordered : 0,
        eta: coVe ? v.eta : null,
        po: coVe && v.po_id && v.po_code ? { id: v.po_id, code: v.po_code, soDon: v.po_count } : null, // prettier-ignore
      }
    })
    .sort((a, b) => a.nhom.localeCompare(b.nhom, 'vi') || a.code.localeCompare(b.code, 'vi')) // prettier-ignore
}

export type TongNhom = {
  nhom: string
  soMa: number
  maNhap: number
  maXuat: number
  maTon: number
  maHet: number
  maVe: number
  gtDau: number
  gtNhap: number
  /** Phần của `gtNhap` do kiểm kê, không phải hàng mua. */
  gtKiemKe: number
  gtXuat: number
  gtCuoi: number
  /** Mã có số lượng nhưng chưa có giá — tiền của nhóm chưa gồm các mã này. */
  thieuGia: number
}

/** Xuất trong kỳ mà nay hết sạch — thứ người mua cần nhìn trước. */
export const daHet = (r: DongNxtMua) => r.xuat > 0 && r.cuoi <= 0
export const coPhatSinh = (r: DongNxtMua) => r.nhap !== 0 || r.xuat !== 0

const thieu = (r: DongNxtMua) =>
  (r.dau !== 0 && r.gtDau == null) ||
  (r.nhap !== 0 && r.gtNhap == null) ||
  (r.xuat !== 0 && r.gtXuat == null) ||
  (r.cuoi !== 0 && r.gtCuoi == null)

/** Cộng một tập dòng. Chỉ cộng TIỀN và đếm MÃ: số lượng mỗi mã một ĐVT, cộng lại vô nghĩa. */
export function congNhom(nhom: string, rows: readonly DongNxtMua[]): TongNhom {
  const dem = (f: (r: DongNxtMua) => boolean) => rows.filter(f).length
  const tien = (k: 'gtDau' | 'gtNhap' | 'gtKiemKe' | 'gtXuat' | 'gtCuoi') =>
    rows.reduce((s, r) => s + (r[k] ?? 0), 0)
  return {
    nhom,
    soMa: rows.length,
    maNhap: dem((r) => r.nhap !== 0),
    maXuat: dem((r) => r.xuat !== 0),
    maTon: dem((r) => r.cuoi > 0),
    maHet: dem(daHet),
    maVe: dem((r) => r.ve > 0),
    gtDau: tien('gtDau'),
    gtNhap: tien('gtNhap'),
    gtKiemKe: tien('gtKiemKe'),
    gtXuat: tien('gtXuat'),
    gtCuoi: tien('gtCuoi'),
    thieuGia: dem(thieu),
  }
}

export function tongTheoNhom(rows: readonly DongNxtMua[]): TongNhom[] {
  const m = new Map<string, DongNxtMua[]>()
  for (const r of rows) {
    const ds = m.get(r.nhom)
    if (ds) ds.push(r)
    else m.set(r.nhom, [r])
  }
  return [...m].map(([k, ds]) => congNhom(k, ds))
}
