import { MATERIAL_KIND_OPTIONS } from '@/lib/bom-calc'

/**
 * TỔNG KHUNG THEO QUY CÁCH (24/12/2026) — gom dòng CHI TIẾT khung của bảng chi tiết
 * lệnh (Thống kê định hình) theo vật liệu + tiết diện, ra tổng mét phải cắt. Thuần,
 * không DB; `khung-lenh.service` nạp dữ liệu rồi gọi vào đây.
 *
 * CHỈ ĐỂ THAM KHẢO khi Cung ứng đặt sắt, nhôm — KHÔNG so cần – đặt, không báo thiếu /
 * đủ, không gắn mã kho (chủ dự án 21/11/2026: chi tiết khung là để định hình sản phẩm,
 * đặt hàng không đặt giống BOM được). Đừng nối hàm này vào số "còn phải đặt".
 *
 * Vì sao bày MÉT mà không bày kg: sắt, nhôm trên đơn mua đặt theo cây và tấm (đo
 * 24/12: 192/223 dòng đơn là "Cây"), mét là thứ so được bằng mắt với "cây × dài cây".
 * Cột kg của bảng chi tiết (`dm_kg`) lẫn hai nghĩa — chỗ là kg MỘT chi tiết, chỗ là kg
 * cả sản phẩm (chép từ `weight_kg` của định mức hồ sơ) — nên cộng lên ra số sai; không
 * dùng.
 */

/** Một dòng CHI TIẾT khung của bảng chi tiết lệnh (không phải dòng cụm). */
export type KhungDong = {
  /** Khoá sản phẩm — id hồ sơ, hoặc khoá riêng của dòng lệnh không gắn hồ sơ. */
  sp: string
  /** Số lượng sản phẩm của DÒNG LỆNH mang chi tiết này. */
  slSp: number
  ten: string
  cum: string | null
  /** Mã vật liệu (AL / IR / IN …): của dòng, thiếu thì vật liệu khung của hồ sơ. */
  vatLieu: string | null
  /** Hai cạnh tiết diện (mm) — `spec_thickness_mm`, `spec_width_mm` của bảng chi tiết. */
  a: number | null
  b: number | null
  /** Độ dày thành (mm). */
  day: number | null
  /** Chiều dài cắt (mm). */
  dai: number | null
  /** Số chi tiết trên MỘT sản phẩm. */
  ctSp: number
}

/** Các chi tiết gộp vào một quy cách — để bung ra xem tổng mét gồm những gì. */
export type KhungChiTiet = {
  sp: string
  ten: string
  cum: string | null
  /** mm */
  dai: number
  soLuong: number
}

export type KhungQuyCach = {
  key: string
  /** "20×40×0,75" — hai cạnh, thêm độ dày khi nó không trùng một cạnh (la, tấm). */
  quyCach: string
  /** Tổng số chi tiết phải cắt. */
  soLuong: number
  /** Tổng mét = Σ số chi tiết × dài cắt. KHÔNG gồm hao hụt, mạch cắt, đầu thừa. */
  met: number
  /**
   * Tổng m² = mét × bề rộng — chỉ có ở la / tấm (độ dày trùng một cạnh). Chi tiết cắt
   * từ TẤM thì đây mới là số so được với đơn; hộp, ống thì null.
   */
  m2: number | null
  /** Chi tiết dài nhất (mm) — cây đặt về không được ngắn hơn số này. */
  daiMax: number
  /** Sản phẩm dùng quy cách này, theo thứ tự gặp. */
  sp: string[]
  /** Dài trước; cùng dài thì theo tên. */
  chiTiet: KhungChiTiet[]
}

export type KhungNhom = {
  /** null = dòng lẫn hồ sơ sản phẩm đều chưa ghi vật liệu. */
  vatLieu: string | null
  nhan: string
  quyCach: KhungQuyCach[]
}

export type KhungLyDoThieu = 'so_luong' | 'tiet_dien' | 'dai'

/**
 * Chi tiết KHÔNG cộng được vào tổng mét, và vì sao. Một sản phẩm nằm trên nhiều dòng
 * lệnh thì bảng chi tiết có nhiều bản chép của cùng chi tiết — ở đây gộp lại một dòng.
 */
export type KhungThieu = {
  sp: string
  ten: string
  cum: string | null
  soLuong: number
  lyDo: KhungLyDoThieu
}

export type KhungTong = {
  /** Số dòng chi tiết khung đã đọc (cả dòng không cộng được). */
  dong: number
  /** Trong `dong`, số dòng không cộng được vào mét. */
  dongThieu: number
  nhom: KhungNhom[]
  thieu: KhungThieu[]
}

/**
 * Nhóm LỚN của danh mục vật tư chứa sắt, nhôm, inox — để bày đơn kim loại của lệnh cạnh
 * bảng tổng khung. Tên nhóm là dữ liệu của danh mục Kho; đổi tên nhóm ở đó thì sửa ở đây.
 */
export const NHOM_KIM_LOAI: readonly string[] = [
  'Sắt thép - tôn - tấm',
  'Nhôm định hình - tấm',
  'Inox',
]

export const laNhomKimLoai = (nhomLon: string | null | undefined): boolean =>
  !!nhomLon && NHOM_KIM_LOAI.includes(nhomLon.trim())

export const NHAN_CHUA_GHI_VAT_LIEU = 'Chưa ghi vật liệu'

export const LY_DO_THIEU: Record<KhungLyDoThieu, string> = {
  so_luong: 'chưa có số lượng',
  tiet_dien: 'chưa ghi tiết diện',
  dai: 'chưa ghi chiều dài cắt',
}

const pos = (v: number | null | undefined): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0

const round4 = (n: number) => Math.round(n * 10_000) / 10_000
const round1 = (n: number) => Math.round(n * 10) / 10

/**
 * 0.75 → "0,75". Giữ HAI số lẻ: `fmtMm` của quy cắt làm tròn một số lẻ nên 0,75 thành
 * 0,8 — hai độ dày khác nhau ra cùng một nhãn và bị gộp làm một quy cách.
 */
const soMm = (v: number) => String(Math.round(v * 100) / 100).replace('.', ',')

/** Bề rộng (mm) của la / tấm: cạnh còn lại khi độ dày trùng một cạnh; không phải thì null. */
function beRongDet(d: Pick<KhungDong, 'a' | 'b' | 'day'>): number | null {
  if (!pos(d.day) || !pos(d.a) || !pos(d.b) || d.a === d.b) return null
  if (d.day === d.a) return d.b
  if (d.day === d.b) return d.a
  return null
}

const THU_TU_VAT_LIEU = new Map(MATERIAL_KIND_OPTIONS.map((o, i) => [o.code, i]))
const NHAN_VAT_LIEU = new Map(MATERIAL_KIND_OPTIONS.map((o) => [o.code, o.label]))

const maVatLieu = (v: string | null | undefined): string | null => {
  const s = (v ?? '').trim().toUpperCase()
  return s === '' ? null : s
}

/**
 * Nhãn tiết diện: "20×40×0,75" (hộp), "16×16" (đặc / chưa ghi dày), "5×40" (la — độ
 * dày trùng một cạnh thì không lặp lại), "25,4×0,7" (chỉ một cạnh: ống tròn). Rỗng khi
 * không có cạnh nào — dòng đó không gom được.
 */
export function nhanQuyCach(d: Pick<KhungDong, 'a' | 'b' | 'day'>): string {
  const canh = [d.a, d.b].filter(pos)
  if (canh.length === 0) return ''
  const day = pos(d.day) && !canh.includes(d.day) ? [d.day] : []
  return [...canh, ...day].map(soMm).join('×')
}

function lyDoThieu(d: KhungDong, soLuong: number): KhungLyDoThieu | null {
  if (!(soLuong > 0)) return 'so_luong'
  if (nhanQuyCach(d) === '') return 'tiet_dien'
  if (!pos(d.dai)) return 'dai'
  return null
}

type Gom = {
  vatLieu: string | null
  quyCach: string
  xep: [number, number, number]
  soLuong: number
  mm: number
  /** Bề rộng la / tấm (mm); null = hộp, ống. */
  rong: number | null
  daiMax: number
  sp: string[]
  chiTiet: Map<string, KhungChiTiet>
}

export function gomKhung(dongs: readonly KhungDong[]): KhungTong {
  const theoKhoa = new Map<string, Gom>()
  const thieu = new Map<string, KhungThieu>()
  let dongThieu = 0

  for (const d of dongs) {
    const soLuong = round4((Number(d.ctSp) || 0) * (Number(d.slSp) || 0))
    const ten = d.ten.trim()
    const lyDo = lyDoThieu(d, soLuong)
    if (lyDo) {
      dongThieu += 1
      const sl = Math.max(0, soLuong)
      const khoaThieu = `${d.sp}|${ten.toLowerCase()}|${d.cum ?? ''}|${lyDo}`
      const cu = thieu.get(khoaThieu)
      if (cu) cu.soLuong = round4(cu.soLuong + sl)
      else thieu.set(khoaThieu, { sp: d.sp, ten, cum: d.cum, soLuong: sl, lyDo })
      continue
    }
    const dai = d.dai as number
    const vatLieu = maVatLieu(d.vatLieu)
    const quyCach = nhanQuyCach(d)
    const khoa = `${vatLieu ?? ''}|${quyCach}`
    let g = theoKhoa.get(khoa)
    if (!g) {
      const canh = [d.a, d.b].filter(pos)
      g = {
        vatLieu,
        quyCach,
        xep: [canh[0] ?? 0, canh[1] ?? 0, pos(d.day) ? d.day : 0],
        soLuong: 0,
        mm: 0,
        rong: beRongDet(d),
        daiMax: 0,
        sp: [],
        chiTiet: new Map(),
      }
      theoKhoa.set(khoa, g)
    }
    g.soLuong = round4(g.soLuong + soLuong)
    g.mm += soLuong * dai
    g.daiMax = Math.max(g.daiMax, dai)
    if (!g.sp.includes(d.sp)) g.sp.push(d.sp)
    const khoaCt = `${d.sp}|${ten.toLowerCase()}|${d.cum ?? ''}|${dai}`
    const ct = g.chiTiet.get(khoaCt)
    if (ct) ct.soLuong = round4(ct.soLuong + soLuong)
    else g.chiTiet.set(khoaCt, { sp: d.sp, ten, cum: d.cum, dai, soLuong })
  }

  const nhom = new Map<string, KhungNhom>()
  const theoQuyCach = (x: Gom, y: Gom) =>
    x.xep[0] - y.xep[0] || x.xep[1] - y.xep[1] || x.xep[2] - y.xep[2]
  for (const g of [...theoKhoa.values()].sort(theoQuyCach)) {
    const khoa = g.vatLieu ?? ''
    let n = nhom.get(khoa)
    if (!n) {
      n = {
        vatLieu: g.vatLieu,
        nhan: g.vatLieu
          ? (NHAN_VAT_LIEU.get(g.vatLieu) ?? g.vatLieu)
          : NHAN_CHUA_GHI_VAT_LIEU,
        quyCach: [],
      }
      nhom.set(khoa, n)
    }
    n.quyCach.push({
      key: `${khoa}|${g.quyCach}`,
      quyCach: g.quyCach,
      soLuong: g.soLuong,
      met: round1(g.mm / 1000),
      m2: g.rong == null ? null : round1((g.mm * g.rong) / 1_000_000),
      daiMax: g.daiMax,
      sp: g.sp,
      chiTiet: [...g.chiTiet.values()].sort(
        (x, y) => y.dai - x.dai || x.ten.localeCompare(y.ten, 'vi'),
      ),
    })
  }

  // Vật liệu theo thứ tự danh mục; mã lạ đứng sau; "chưa ghi vật liệu" đứng cuối.
  const thuTu = (v: string | null) =>
    v == null ? Number.MAX_SAFE_INTEGER : (THU_TU_VAT_LIEU.get(v) ?? 1000)
  return {
    dong: dongs.length,
    dongThieu,
    nhom: [...nhom.values()].sort(
      (x, y) =>
        thuTu(x.vatLieu) - thuTu(y.vatLieu) ||
        (x.vatLieu ?? '').localeCompare(y.vatLieu ?? ''),
    ),
    thieu: [...thieu.values()],
  }
}
