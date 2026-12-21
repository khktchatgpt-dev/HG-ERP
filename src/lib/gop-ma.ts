/**
 * GỘP MÃ VẬT TƯ (B1 bản vẽ Tu9K1Epu63Qn5F1nerD22P, duyệt Q1–Q8 21/12/2026).
 *
 * Hình dữ liệu hộp "Gộp n mã" + luật thuần dùng chung client / server. Điều kiện
 * CHẶN nằm ở DB (`warehouse_merge_checks`, 0326) — một danh sách cho cả hộp xem
 * trước lẫn hàm gộp. Ở đây chỉ còn phần trình bày: tên gợi ý (Q1), mã nào được
 * chọn làm mã giữ (Q5), số dòng chuyển, câu báo xong.
 */
import type { MaterialUsage } from './material-usage'

/** Trần số mã một lượt gộp — gộp là việc trên một món, không phải dọn hàng loạt. */
export const GOP_TOI_DA = 20

/** Một điều kiện của `warehouse_merge_checks`. */
export type GopKiem = { key: string; ok: boolean; cau: string; cach: string | null }

export type GopChuyen = {
  don_mua: { n: number; ma: string[] }
  so_kho: { n: number; ma: { ma: string; chieu: string; sl: number; ngay: string }[] }
  dot_kiem: { n: number; ma: { ma: string; tt: string; cong: boolean }[] }
  dinh_muc_sp: { n: number; ma: string[] }
  bom_lenh: { n: number; ma: string[] }
  khac: {
    gia_ncc: number
    de_nghi: number
    lenh: number
    dinh_muc_khac: number
    lich_su_gia: number
    dvt_phu: number
  }
}

export type GopMa = {
  id: string
  code: string
  name: string
  unit: string
  is_active: boolean
  /** Tồn (view `warehouse_stock`, như màn Tồn kho). */
  ton: number
  /** Chỗ dùng — đúng hàm hộp Ngừng dùng / xoá (`usageMany`). */
  usage: MaterialUsage
  /** Dòng định mức SP / BOM lệnh ghi mã chữ (`codeRefCounts`). */
  refs: { parts: number; boms: number }
  /** Tổng dòng trỏ tới mã (DB `warehouse_material_ref_count`) — luật ĐVT dùng số này. */
  dung: number
}

/** Kết quả `GET …/materials/merge`. */
export type GopXem = {
  /** Mã giữ đang xem (chọn sẵn = `goi_y`). */
  keep: string
  /** Mã "nên giữ" — luật `nenGiu` của tab Có thể trùng. */
  goi_y: string
  ma: GopMa[]
  checks: GopKiem[]
  /** Tên đang in trên đơn mua gần nhất trong các mã đã tích (Q1); null = chưa mã nào lên đơn. */
  ten_don: { ten: string; don: string; ma: string } | null
  /** Thứ của các mã bỏ sẽ chuyển sang mã giữ. */
  chuyen: GopChuyen
}

/** Kết quả `POST …/materials/merge` (hàm `warehouse_merge_materials_many`). */
export type GopKetQua = {
  keep_code: string
  drop_codes: string[]
  moved: number
  ton_chuyen: number
  name: string
}

const dvt = (u: string) => u.trim().toLowerCase()
const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 6 })

/**
 * Vì sao mã này KHÔNG chọn làm mã giữ được (null = được). Cùng luật DB chặn (Q5):
 * mã khác ĐVT đã có số thì số đó đổi sang ĐVT mã giữ — không cho.
 */
export function khongGiuDuoc(ma: readonly GopMa[], id: string): string | null {
  const k = ma.find((m) => m.id === id)
  if (!k) return null
  if (!k.is_active) return `${k.code} đang ở Ngừng dùng`
  const lech = ma.find((m) => m.id !== id && dvt(m.unit) !== dvt(k.unit) && m.dung > 0)
  if (!lech) return null
  const sl = lech.ton !== 0 ? `${so(lech.ton)} ${lech.unit}` : `số (${lech.unit})`
  return `giữ ${k.code} (${k.unit}) thì ${sl} của ${lech.code} thành ${k.unit}`
}

export type TenLuaChon = { key: string; ten: string; ghi: string }

/**
 * Các tên chọn được sau gộp (Q1): tên trên đơn mua gần nhất đứng đầu và chọn
 * sẵn; rồi tên từng mã (bỏ tên trùng). "Gõ tên khác" do hộp tự thêm.
 */
export function tenLuaChon(x: Pick<GopXem, 'ma' | 'ten_don' | 'keep'>): TenLuaChon[] {
  const out: TenLuaChon[] = []
  const da = new Set<string>()
  const them = (key: string, ten: string, ghi: string) => {
    const k = ten.trim().toLowerCase()
    if (!k || da.has(k)) return
    da.add(k)
    out.push({ key, ten: ten.trim(), ghi })
  }
  if (x.ten_don) them('don', x.ten_don.ten, `tên đang in trên đơn mua ${x.ten_don.don}`)
  const giu = x.ma.find((m) => m.id === x.keep)
  if (giu) them(giu.id, giu.name, `tên của ${giu.code} (mã giữ)`)
  for (const m of x.ma) if (m.id !== x.keep) them(m.id, m.name, `tên của ${m.code}`)
  return out
}

/** Số dòng sẽ chuyển — cộng đúng các bảng hàm gộp đếm (`moved`). */
export function soDongChuyen(c: GopChuyen): number {
  const k = c.khac
  return (
    c.don_mua.n +
    c.so_kho.n +
    c.dot_kiem.n +
    c.dinh_muc_sp.n +
    c.bom_lenh.n +
    k.gia_ncc +
    k.de_nghi +
    k.lenh +
    k.dinh_muc_khac +
    k.lich_su_gia +
    k.dvt_phu
  )
}

/** Câu báo trên thanh trạng thái sau khi gộp xong. */
export function cauDaGop(kq: GopKetQua, tonSau: number, unit: string): string {
  const bo = kq.drop_codes.length === 1 ? kq.drop_codes[0] : `${kq.drop_codes.length} mã (${kq.drop_codes.join(', ')})` // prettier-ignore
  return `Đã gộp ${bo} vào ${kq.keep_code} · ${so(kq.moved)} dòng chuyển sang · tồn ${so(tonSau)} ${unit} · tên giữ “${kq.name}”.`
}
