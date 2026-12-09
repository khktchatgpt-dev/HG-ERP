/**
 * ĐƠN VỊ KHÁC của một mã vật tư (0314, 09/12/2026) — luật thuần, client + server dùng chung.
 *
 * Mô hình: ĐVT kho (`warehouse_materials.unit`) là đơn vị DUY NHẤT của sổ. Mỗi đơn vị
 * khác lưu một dòng `{ unit, factor }` nghĩa là "1 unit = factor ĐVT kho". Đổi giữa hai
 * đơn vị bất kỳ là một phép chia — không xích đơn vị qua đơn vị.
 *
 * Người gõ thì gõ theo chiều quen tay và được phép quy về một đơn vị khác đã khai:
 *   "1 Kg = 1.200 Con"         (ĐVT kho là Kg — chiều ĐẢO: đơn vị mới đứng bên phải)
 *   "1 Thùng = 20 Bì"          (Bì là đơn vị khác đã khai ở dòng trên)
 * `giaiDong` quy hết về factor theo ĐVT kho trước khi lưu; `dongTuLuu` dựng ngược lại
 * để mở form ra thấy đúng chiều dễ đọc.
 */
import { normalizeUnit } from './unit'

/**
 * LOẠI HỆ SỐ (0316, luật 2 đã duyệt 09/12/2026):
 *   · 'co_dinh'   — theo quy cách / định nghĩa: 1 Thùng = 24 Hộp, 1 Kg = 1.000 g. Đúng mãi.
 *   · 'uoc_luong' — theo cân đo: 1 Kg ≈ 650 Con, 1 Cây ≈ 6,5 Kg. Đổi theo lô (đo 90 ngày:
 *     13/156 mã thép mua cây tính kg lệch > 2% giữa các đơn). Màn bày "≈".
 */
export type LoaiHeSo = 'co_dinh' | 'uoc_luong'

/** `loai` vắng (dữ liệu trước 0316) = ước lượng — phía an toàn. */
export type DonViKhac = { unit: string; factor: number; loai?: LoaiHeSo }

/** Một dòng trên form: `dao=false` → "1 unit = n ve"; `dao=true` → "1 ve = n unit". */
export type DongDonVi = {
  unit: string
  n: string
  ve: string
  dao: boolean
  loai?: LoaiHeSo
}

const key = (u: string) => normalizeUnit(u).toLowerCase()

/** Đơn vị ĐO (cân / đo dài / diện tích / thể tích) — khác với đơn vị ĐẾM (con, thùng…). */
const DO_LUONG = new Set(
  ['kg', 'g', 'gam', 'gram', 'gr', 'lạng', 'yến', 'tạ', 'tấn', 'mét', 'm', 'md', 'cm', 'mm',
   'm²', 'm2', 'm³', 'm3', 'lít', 'l', 'ml', 'yard', 'inch'], // prettier-ignore
)
export const laDoLuong = (u: string) => DO_LUONG.has(key(u))

/**
 * Đoán loại hệ số từ cặp đơn vị: một bên ĐẾM một bên ĐO (Con ↔ Kg, Cây ↔ Kg) là ước
 * lượng; cùng phía (Thùng ↔ Hộp, Kg ↔ g) là cố định. Chỉ là gợi ý — người khai đổi được.
 */
export function doanLoai(unit: string, ve: string): LoaiHeSo {
  return laDoLuong(unit) !== laDoLuong(ve) ? 'uoc_luong' : 'co_dinh'
}

/** Loại thật của một đơn vị đã lưu (vắng = ước lượng). */
export const loaiCua = (d: Pick<DonViKhac, 'loai'>): LoaiHeSo => d.loai ?? 'uoc_luong'

/** Số kiểu VN ("1.200" = 1200, "0,5" = 0,5); trống / sai = NaN. */
export function docSo(v: string): number {
  const t = v.trim()
  if (!t) return NaN
  const n = Number(t.replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : NaN
}

/** Dòng chưa gõ gì — bỏ qua, không bắt lỗi. */
const trong = (d: DongDonVi) => !d.unit.trim() && !d.n.trim()

export type KetQuaGiai = {
  /** Danh sách để lưu (bỏ dòng trống). Chỉ dùng được khi `loi` rỗng. */
  ds: DonViKhac[]
  /** Lỗi theo chỉ số dòng — form tô đỏ đúng dòng và nói câu này. */
  loi: Record<number, string>
}

/**
 * Quy các dòng gõ về `{unit, factor}` theo ĐVT kho. Bắt: thiếu tên / số, trùng ĐVT
 * kho, trùng nhau, quy về chính nó, quy về đơn vị chưa khai hoặc quy vòng.
 */
export function giaiDong(dong: DongDonVi[], dvtKho: string): KetQuaGiai {
  const loi: Record<number, string> = {}
  const kho = key(dvtKho)
  const thay = new Map<string, number>() // key đơn vị → chỉ số dòng đầu tiên
  dong.forEach((d, i) => {
    if (trong(d)) return
    const k = key(d.unit)
    if (!k) loi[i] = 'gõ tên đơn vị'
    else if (k === kho) loi[i] = `“${d.unit.trim()}” đã là ĐVT kho`
    else if (thay.has(k)) loi[i] = `“${d.unit.trim()}” khai hai lần`
    else thay.set(k, i)
    if (loi[i] == null) {
      const n = docSo(d.n)
      if (!(n > 0)) loi[i] = 'số quy đổi phải lớn hơn 0'
      else if (key(d.ve) === k) loi[i] = 'không quy một đơn vị về chính nó'
    }
  })

  // Giải lặp: dòng quy về ĐVT kho giải ngay; dòng quy về đơn vị khác chờ đơn vị đó.
  const heSo = new Map<string, number>([[kho, 1]])
  const cho = new Set(
    dong.map((_, i) => i).filter((i) => !trong(dong[i]) && loi[i] == null),
  )
  let tien = true
  while (cho.size && tien) {
    tien = false
    for (const i of [...cho]) {
      const d = dong[i]
      const f = heSo.get(key(d.ve))
      if (f == null) continue
      const n = docSo(d.n)
      heSo.set(key(d.unit), d.dao ? f / n : f * n)
      cho.delete(i)
      tien = true
    }
  }
  for (const i of cho)
    loi[i] = thay.has(key(dong[i].ve))
      ? 'quy vòng — hãy quy về ĐVT kho'
      : `“${dong[i].ve.trim() || '?'}” chưa khai`

  const ds = dong
    .filter((d, i) => !trong(d) && loi[i] == null)
    .map((d) => ({
      unit: normalizeUnit(d.unit),
      factor: heSo.get(key(d.unit)) as number,
      loai: d.loai ?? doanLoai(d.unit, dvtKho),
    }))
  return { ds, loi }
}

/** Làm tròn bỏ đuôi nhị phân (1 / (1/1200) = 1199.9999999998). */
const gon = (n: number) => Number(n.toPrecision(10))

/** Số → chữ VN cho ô gõ ("1200" → "1.200"). */
const vietSo = (n: number) => gon(n).toLocaleString('vi-VN', { maximumFractionDigits: 6 })

/**
 * Dựng dòng form từ bản lưu: đều quy về ĐVT kho; factor < 1 thì bày chiều đảo
 * ("1 Kg = 1.200 Con") cho khỏi số lẻ 0,000833.
 */
export function dongTuLuu(ds: DonViKhac[], dvtKho: string): DongDonVi[] {
  return ds.map((d) =>
    d.factor < 1
      ? { unit: d.unit, n: vietSo(1 / d.factor), ve: dvtKho, dao: true, loai: loaiCua(d) }
      : { unit: d.unit, n: vietSo(d.factor), ve: dvtKho, dao: false, loai: loaiCua(d) },
  )
}

/**
 * Câu đọc một đơn vị theo ĐVT kho: "1 Thùng = 36 Cuộn"; hệ số ước lượng dùng "≈":
 * "1 Kg ≈ 1.200 Con".
 */
export function cauDonVi(d: DonViKhac, dvtKho: string): string {
  const bang = loaiCua(d) === 'uoc_luong' ? '≈' : '='
  return d.factor < 1
    ? `1 ${dvtKho} ${bang} ${vietSo(1 / d.factor)} ${d.unit}`
    : `1 ${d.unit} ${bang} ${vietSo(d.factor)} ${dvtKho}`
}

/** Hệ số của một đơn vị theo ĐVT kho; null = mã không có đơn vị đó. */
export function heSoCua(unit: string, dvtKho: string, ds: DonViKhac[]): number | null {
  const k = key(unit)
  if (k === key(dvtKho)) return 1
  return ds.find((d) => key(d.unit) === k)?.factor ?? null
}

/** So hai danh sách đã lưu — để form biết có cần ghi lại không. */
export function giongNhau(a: DonViKhac[], b: DonViKhac[]): boolean {
  if (a.length !== b.length) return false
  const m = new Map(a.map((d) => [key(d.unit), `${gon(d.factor)}|${loaiCua(d)}`]))
  return b.every((d) => m.get(key(d.unit)) === `${gon(d.factor)}|${loaiCua(d)}`)
}

/**
 * Số gõ theo một đơn vị → số ghi sổ theo ĐVT kho. Làm tròn 6 số lẻ (đúng cỡ cột sổ,
 * 0315) để 1.200 con × 1/1200 ra đúng 1 chứ không 1,0000000000000002 — số đuôi nhị phân
 * đó vượt tồn 1 kg và bị chặn "thiếu tồn".
 */
export function veSoKho(so: number, factor: number): number {
  return Number((so * factor).toFixed(6))
}

/** Chữ ghi kèm dòng phiếu khi gõ theo đơn vị khác: "300 Con". */
export function chuSoDv(so: number, unit: string): string {
  return `${so.toLocaleString('vi-VN', { maximumFractionDigits: 6 })} ${unit}`
}

/**
 * LẤY HẾT THÌ VỀ ĐÚNG 0 (luật 5). Gõ theo đơn vị khác mà số quy về sát tồn — lệch
 * không quá NỬA đơn vị đã gõ — thì ghi đúng số tồn: 1.300 con lẻ từng con còn dư
 * 0,0006 kg ma trên sổ. Chỉ kéo về tồn, không bao giờ vượt nửa đơn vị.
 */
export function layHet(soKho: number, tonOk: number | null, factor: number): number {
  if (tonOk == null || !(tonOk > 0) || factor === 1) return soKho
  return Math.abs(soKho - tonOk) <= factor / 2 ? tonOk : soKho
}

/**
 * Máy chủ KHÔNG tin phép đổi của trình duyệt: số ghi sổ phải khớp số gõ × hệ số đang
 * lưu, trong nửa đơn vị đã gõ (đủ chỗ cho `layHet`). Lệch hơn = hệ số vừa bị sửa ở
 * máy khác, hoặc dữ liệu gửi sai — chặn, không ghi.
 */
export function khopSoGo(qty: number, soGo: number, factor: number): boolean {
  return Math.abs(qty - veSoKho(soGo, factor)) <= Math.max(factor / 2, 1e-6)
}

/**
 * Gợi ý từ hệ số Cung ứng đã có (luật 3 — một nguồn): vật tư có "đơn vị tính giá" khác
 * ĐVT kho kèm `unit2_factor` ("1 Cây ≈ 6,5 Kg") thì khi Kho khai đúng đơn vị đó, form
 * điền sẵn số này. null = Cung ứng chưa có gì cho mã.
 */
export function goiYCungUng(
  m: { price_unit?: string | null; unit2_factor?: number | null },
  dvtKho: string,
): DongDonVi | null {
  const u = m.price_unit?.trim()
  if (!u || !(Number(m.unit2_factor) > 0) || key(u) === key(dvtKho)) return null
  return {
    unit: normalizeUnit(u),
    n: vietSo(Number(m.unit2_factor)),
    ve: dvtKho,
    dao: true,
    loai: doanLoai(u, dvtKho),
  }
}

/**
 * DÒNG ĐƠN ĐẶT KHÁC ĐVT KHO (09/12/2026 — đo trên DB: 11 dòng đơn từng nhận như thế,
 * NHO0107 đặt 142 Cây → sổ ghi 142 Kg trong khi hàng ≈ 300 Kg). Phiếu nhập chép số của
 * đơn thẳng vào sổ, nên đơn đặt theo Cây cho mã tính Kg là sổ sai ngay lúc ghi.
 *
 * Trả câu chặn (null = nhận được): cùng đơn vị, hoặc Kho đã khai `1 <đv đơn> = 1 <ĐVT
 * kho>` loại CỐ ĐỊNH (Tem = Cái, Nhãn = Thẻ — cùng một thứ, khác chữ). Hệ số khác 1 thì
 * vẫn chặn: "Đã về / Còn chờ" của đơn đếm theo số trên sổ, đổi sang Kg là đơn tính sai.
 */
export function chanDonViDongDon(
  lineUnit: string | null | undefined,
  dvtKho: string,
  ds: DonViKhac[],
  ma: string,
): string | null {
  const u = lineUnit?.trim()
  if (!u || key(u) === key(dvtKho)) return null
  const d = ds.find((x) => key(x.unit) === key(u))
  if (d && d.factor === 1 && loaiCua(d) === 'co_dinh') return null
  const he = d ? ` (đã khai ${cauDonVi(d, dvtKho)})` : ''
  return (
    `${ma}: đơn đặt theo ${u}, kho tính ${dvtKho}${he} — ghi vào sổ là ${u} thành ${dvtKho}. ` +
    `Báo Cung ứng sửa dòng đơn về ${dvtKho}; nếu ${u} và ${dvtKho} là một thứ, khai ` +
    `"1 ${u} = 1 ${dvtKho}" (cố định) ở Danh mục vật tư.`
  )
}

/** Lệch quá mức này giữa hệ số của LÔ và hệ số danh mục thì báo (13/156 mã thép lệch > 2%). */
export const NGUONG_LECH_HE_SO = 0.02

/**
 * HỆ SỐ CỦA LÔ so với danh mục (luật 6, phần lúc nhận). Dòng đơn có cả số theo ĐVT kho
 * lẫn số theo đơn vị thứ hai (`qty2`/`unit2`: 300 Kg = 142 Cây) là có hệ số thật của
 * lô này. Mã đã khai đơn vị đó mà hệ số lệch quá ngưỡng → trả cặp số để màn hỏi cập
 * nhật. null = không đủ số để so, hoặc không lệch.
 */
export function lechHeSoLo(
  qtyKho: number,
  qty2: number | null | undefined,
  unit2: string | null | undefined,
  dvtKho: string,
  ds: DonViKhac[],
): { unit: string; lo: number; danhMuc: number; lech: number } | null {
  const u = unit2?.trim()
  if (!u || !(qtyKho > 0) || !(Number(qty2) > 0) || key(u) === key(dvtKho)) return null
  const d = ds.find((x) => key(x.unit) === key(u))
  if (!d) return null
  const lo = qtyKho / Number(qty2)
  const lech = (lo - d.factor) / d.factor
  return Math.abs(lech) > NGUONG_LECH_HE_SO
    ? { unit: d.unit, lo, danhMuc: d.factor, lech }
    : null
}

/** Câu cho từng dòng đơn trên màn Nhận: `chan` = không ghi sổ được, `lo` = nhắc hệ số lô lệch. */
export type DonViDongNhan = { chan?: string; lo?: string }

/** Gom hai kiểm trên cho cả phiếu — loader màn Nhận gọi, máy chủ ghi sổ gọi lại `chanDonViDongDon`. */
export function donViTheoDong(
  dong: {
    id: string
    line_unit: string | null
    qty_ordered: number
    qty2: number | null
    unit2: string | null
    material_id: string
    code: string
    dvt: string
  }[],
  tatCa: Record<string, DonViKhac[]>,
): Record<string, DonViDongNhan> {
  const out: Record<string, DonViDongNhan> = {}
  for (const d of dong) {
    const ds = tatCa[d.material_id] ?? []
    const chan = chanDonViDongDon(d.line_unit, d.dvt, ds, d.code)
    const l = chan ? null : lechHeSoLo(d.qty_ordered, d.qty2, d.unit2, d.dvt, ds)
    const lo = l
      ? `Lô theo đơn: 1 ${l.unit} ≈ ${vietSo(l.lo)} ${d.dvt}, danh mục đang ${vietSo(l.danhMuc)} ` +
        `(lệch ${l.lech > 0 ? '+' : ''}${Math.round(l.lech * 100)}%) — cân thử rồi sửa hệ số ở Danh mục vật tư`
      : undefined
    if (chan || lo) out[d.id] = { ...(chan ? { chan } : {}), ...(lo ? { lo } : {}) }
  }
  return out
}
