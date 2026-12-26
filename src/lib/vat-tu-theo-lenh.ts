import { chiaHangVe, type NplLenh, type NplPhan } from './npl-theo-lenh'

/**
 * VẬT TƯ THEO LỆNH × SẢN PHẨM (B2, 22/12/2026 — bản vẽ bản 2
 * https://claude.ai/artifact/C2Y45DeGwmSi9Q1qhqaSgr, duyệt cùng C2 · C3 · C6).
 *
 * Câu màn trả lời: sản phẩm này còn thiếu gì phải đặt thêm, và hàng đã đặt về
 * tới đâu — khi CHƯA có định mức của Kỹ thuật. Số cần lấy từ "bảng kê mua" do
 * Cung ứng giữ theo sản phẩm (0329: `supply_product_needs` + bảng nối mã); số đặt,
 * số về, tồn kho tính SỐNG từ đơn mua, phiếu nhập và kho — không lưu.
 *
 * Logic thuần, màn và test dùng chung:
 *  · C3 vật tư dùng chung nhiều sản phẩm so ở mức CẢ LỆNH. Các dòng bảng kê là
 *    MỘT vật tư khi chung một mã ĐÃ CHỌN (cùng quy cách khớp) hoặc cùng tên gom.
 *    Mã máy gợi ý không gom, không tính là đã đặt.
 *  · C2 đơn còn NHÁP không tính là đã đặt; có trạng thái riêng "Đơn còn nháp".
 *  · Dòng đơn chia nhiều lệnh / đơn gộp: cùng luật với NPL theo lệnh
 *    (`chiaHangVe`), có test so từng (đơn, mã) với `buildNpl`.
 *  · Dòng đơn đã ĐÓNG THIẾU chỉ tính phần đã về là đã đặt — phần còn lại NCC
 *    không giao nữa, tính vào là báo "Chờ hàng về" mãi.
 *  · Tồn kho chỉ để xem, không tự trừ; mã chọn theo quy cách (một mã nhiều cỡ)
 *    thì tồn không tách được theo cỡ nên không cộng.
 *
 * Bản vẽ 3 (duyệt 23/12/2026): mỗi sản phẩm một tờ, mỗi vật tư một dòng kể đủ —
 * thêm "Còn thiếu" (cần − đã về), số lần đặt / về và ngày gần nhất, bốn ô lọc.
 *
 * Bản rà 8 bước 1 (duyệt 25/12/2026, https://claude.ai/artifact/MX2ddoNwuoPuRqWy1Gnraj):
 * "còn phải đặt" tách theo VIỆC. Dòng CHƯA GẮN MÃ không dò được đơn nên trước đây luôn
 * hiện là chưa đặt — đo trên lệnh 02/26-27 ROSCO: 21 trên 45 dòng "còn phải đặt" là loại
 * này. Nay nó là tình trạng riêng `chua_ma`, đứng NGOÀI "còn phải đặt"; phần còn lại chia
 * ba việc (`viecCua`): đặt thêm · gửi đơn nháp · xem tồn kho.
 */

// ── trạng thái ───────────────────────────────────────────────────────────────

export const VTL_TT = [
  'chua_don',
  'chua_don_co_ton',
  'don_nhap',
  'dat_thieu',
  // Dòng chưa gắn mã kho: không dò được đơn nên chưa biết đã đặt hay chưa (bản rà 8).
  'chua_ma',
  'cho_ve',
  'du',
  'khong_so',
  // Cung ứng đánh dấu "không phải đặt" cho vật tư này trong lệnh này (0332).
  'khong_dat',
] as const
export type VtlTT = (typeof VTL_TT)[number]

export const VTL_TT_LABEL: Record<VtlTT, string> = {
  chua_don: 'Chưa đặt',
  chua_don_co_ton: 'Kho có tồn',
  don_nhap: 'Đơn nháp',
  dat_thieu: 'Đặt thiếu',
  chua_ma: 'Chưa gắn mã',
  cho_ve: 'Chờ về',
  du: 'Đủ',
  khong_so: 'Không so',
  // Nhãn của cột Tình trạng (cột 96px) — ô lọc và nút ghi đủ "Không phải đặt".
  khong_dat: 'Không đặt',
}

/**
 * Ba VIỆC của người mua trong ô "Còn phải đặt" (bản rà 8 bước 1) — mỗi tình trạng còn
 * phải đặt thuộc đúng MỘT việc, nên ba số cộng lại bằng số của ô:
 *  · `dat_them` — đã đặt nhưng thiếu, hoặc có mã mà chưa có đơn nào: lên đơn;
 *  · `gui_nhap` — mới có đơn nháp: gửi duyệt đơn đó;
 *  · `xem_ton`  — chưa đặt nhưng kho đang có hàng: quyết dùng tồn hay đặt.
 */
export const VTL_VIEC = ['dat_them', 'gui_nhap', 'xem_ton'] as const
export type VtlViec = (typeof VTL_VIEC)[number]

export const VTL_VIEC_LABEL: Record<VtlViec, string> = {
  dat_them: 'Đặt thêm',
  gui_nhap: 'Gửi đơn nháp',
  xem_ton: 'Xem tồn kho',
}

/** Việc của một tình trạng; null = không nằm trong "Còn phải đặt". */
export const viecCua = (tt: VtlTT): VtlViec | null =>
  tt === 'dat_thieu' || tt === 'chua_don'
    ? 'dat_them'
    : tt === 'don_nhap'
      ? 'gui_nhap'
      : tt === 'chua_don_co_ton'
        ? 'xem_ton'
        : null

/**
 * "Còn phải đặt" — vật tư ĐÃ CÓ MÃ mà số đặt trên đơn đã gửi chưa đủ số cần. Dòng chưa
 * gắn mã (`chua_ma`) đứng ngoài: chưa so được với đơn thì chưa nói được là phải đặt.
 */
export const conPhaiDat = (tt: VtlTT): boolean => viecCua(tt) != null

/** Người mua còn việc với vật tư này: còn phải đặt, hoặc còn phải gắn mã. */
export const conViec = (tt: VtlTT): boolean => conPhaiDat(tt) || tt === 'chua_ma'

/**
 * Các ô lọc của màn Vật tư — mỗi vật tư nằm đúng MỘT ô. Ô "Chưa gắn mã" và ô "Không phải
 * đặt" (0332) chỉ hiện khi lệnh có vật tư thuộc ô đó.
 */
export const VTL_LOC = [
  'con',
  'chua_ma',
  'cho_ve',
  'du',
  'khong_so',
  'khong_dat',
] as const
export type VtlLoc = (typeof VTL_LOC)[number]

/** Ô lọc chỉ hiện khi có vật tư (hoặc đang được chọn) — đỡ một ô "0" đứng thường trực. */
export const VTL_LOC_AN_KHI_0: readonly VtlLoc[] = ['chua_ma', 'khong_dat']

export const VTL_LOC_LABEL: Record<VtlLoc, string> = {
  con: 'Còn phải đặt',
  chua_ma: 'Chưa gắn mã',
  cho_ve: 'Chờ hàng về',
  du: 'Đủ',
  khong_so: 'Không so',
  khong_dat: 'Không phải đặt',
}

/**
 * Tình trạng sau khi tính dấu "không phải đặt" của lệnh: dấu chỉ thắng khi người mua còn
 * việc với vật tư (còn phải đặt, hoặc chưa gắn mã) — đã đặt đủ thì vẫn nói thật là chờ
 * về / đủ.
 */
export const ttTheoDau = (tt: VtlTT, coDau: boolean): VtlTT =>
  coDau && conViec(tt) ? 'khong_dat' : tt

export const locCua = (tt: VtlTT): VtlLoc =>
  conPhaiDat(tt)
    ? 'con'
    : tt === 'chua_ma' || tt === 'cho_ve' || tt === 'du' || tt === 'khong_dat'
      ? tt
      : 'khong_so'

const EPS = 1e-9
export const tron6 = (x: number) => Math.round(x * 1e6) / 1e6

/**
 * Trạng thái của một vật tư. `can` null = không so. `coMa` = dòng đã có mã kho ĐÃ CHỌN
 * (mã máy gợi ý không tính): chưa có thì đơn không dò được, nên "chưa có đơn" ở đây là
 * "chưa biết" — trả `chua_ma`, không trả chưa đặt / kho có tồn.
 */
export function trangThaiVtl(
  can: number | null,
  dat: number,
  nhap: number,
  ve: number,
  ton: number,
  coMa = true,
): VtlTT {
  if (can == null) return 'khong_so'
  // Bảng kê ghi 0: không có gì phải đặt, không có gì phải chờ.
  if (can <= EPS) return 'du'
  if (dat <= EPS) {
    if (nhap > EPS) return 'don_nhap'
    if (!coMa) return 'chua_ma'
    return ton > EPS ? 'chua_don_co_ton' : 'chua_don'
  }
  if (dat < can - EPS) return 'dat_thieu'
  return ve < can - EPS ? 'cho_ve' : 'du'
}

/**
 * Quy cách về dạng so được: lấy các số, xếp tăng dần ("660*165*190" và
 * "165 x 190 x 660" là một). Dùng để chọn đúng dòng đơn khi một mã có nhiều cỡ.
 */
export function soQc(s: string | null | undefined): string {
  return (String(s ?? '').match(/\d+(?:[.,]\d+)?/g) ?? [])
    .map((x) => Number(x.replace(',', '.')))
    .sort((a, b) => a - b)
    .join('x')
}

// ── dòng đơn của lệnh ────────────────────────────────────────────────────────

export type VtlDonRaw = {
  id: string
  code: string
  status: string
  /** Ngày đặt (yyyy-mm-dd): ngày gửi NCC, không có thì ngày duyệt, ngày lập. */
  ngay: string
  /** Lệnh chính của đơn; null = đơn ngoài lệnh (chỉ phần chia mới vào lệnh). */
  production_order_id: string | null
  /** Tên nhà cung cấp của đơn. */
  ncc: string | null
  /** Ngày hẹn giao của đơn (yyyy-mm-dd); trống = đơn chưa ghi ngày hẹn. */
  hen?: string | null
  /** Người phụ trách đơn (người được giao, đơn cũ thì người lập) — "người mua" của đơn. */
  nguoi_id?: string | null
  /** Tên người phụ trách — service điền. */
  nguoi?: string | null
}

export type VtlDongRaw = {
  id: string
  po_id: string
  material_id: string | null
  /** Tên trên đơn: tên trong danh mục, dòng tự gõ thì tên người mua gõ. */
  ten: string
  dvt: string
  nhom: string | null
  spec: string | null
  qty: number
  received: number
  closed: boolean
  /** Đơn giá ghi trên dòng đơn. */
  gia?: number | null
}

/** Phần của MỘT dòng đơn tính cho lệnh đang xem. */
export type VtlDongDon = {
  line_id: string
  po_id: string
  po_code: string
  status: string
  ngay: string
  ncc: string | null
  material_id: string | null
  ten: string
  dvt: string
  nhom: string | null
  spec: string | null
  /** Số đặt tính cho lệnh này (dòng chia nhiều lệnh: phần của lệnh). */
  qty: number
  /** Số đã về tính cho lệnh này. */
  ve: number
  closed: boolean
  hen?: string | null
  gia?: number | null
  nguoi_id?: string | null
  nguoi?: string | null
}

/**
 * Dòng đơn mua của MỘT lệnh, giữ tới từng dòng (màn NPL gộp theo mã trong một
 * đơn; ở đây cần dòng để chọn theo quy cách). Cùng luật với `buildNpl`: dòng có
 * phần chia thì lấy phần của lệnh, hàng về giao lệnh xuất trước; dòng không chia
 * thuộc lệnh chính của đơn. Đơn đã huỷ bỏ qua.
 */
export function dongCuaLenh(input: {
  lsx: NplLenh
  lenhById: Map<string, NplLenh>
  dons: VtlDonRaw[]
  dongs: VtlDongRaw[]
  phans: NplPhan[]
}): VtlDongDon[] {
  const donById = new Map(input.dons.map((d) => [d.id, d]))
  const phanByLine = new Map<string, NplPhan[]>()
  for (const p of input.phans) {
    const list = phanByLine.get(p.line_id) ?? []
    list.push(p)
    phanByLine.set(p.line_id, list)
  }
  const out: VtlDongDon[] = []
  const them = (don: VtlDonRaw, dong: VtlDongRaw, qty: number, ve: number) =>
    out.push({
      line_id: dong.id,
      po_id: don.id,
      po_code: don.code,
      status: don.status,
      ngay: don.ngay,
      ncc: don.ncc,
      material_id: dong.material_id,
      ten: dong.ten,
      dvt: dong.dvt,
      nhom: dong.nhom,
      spec: dong.spec,
      qty,
      ve,
      closed: dong.closed,
      hen: don.hen ?? null,
      gia: dong.gia ?? null,
      nguoi_id: don.nguoi_id ?? null,
      nguoi: don.nguoi ?? null,
    })
  for (const dong of input.dongs) {
    const don = donById.get(dong.po_id)
    if (!don || don.status === 'cancelled') continue
    const main = don.production_order_id
      ? (input.lenhById.get(don.production_order_id) ?? null)
      : null
    const phans = phanByLine.get(dong.id)
    if (phans && phans.length > 0) {
      const parts = phans
        .map((p) => ({ lsx: input.lenhById.get(p.production_order_id), qty: p.qty }))
        .filter((p): p is { lsx: NplLenh; qty: number } => !!p.lsx)
      for (const c of chiaHangVe(dong.qty, dong.received, parts, main)) {
        if (c.lsx.id === input.lsx.id) them(don, dong, c.qty, c.nhan)
      }
      continue
    }
    if (main?.id === input.lsx.id) them(don, dong, dong.qty, dong.received)
  }
  return out
}

// ── bảng kê ──────────────────────────────────────────────────────────────────

/** Sản phẩm của lệnh (một SP nằm ở nhiều dòng lệnh thì cộng số lượng). */
export type VtlSp = {
  id: string
  code: string
  ten: string
  sl: number
  /** Mã hàng của khách trên dòng lệnh. */
  maKhach: string | null
  /** Đơn vị của sản phẩm trên dòng lệnh (cái, bộ…). */
  dvt: string | null
  /**
   * Định mức ở HỒ SƠ sản phẩm — chỉ có khi trang hỏi số cần từ hồ sơ
   * (`lib/vat-tu-lenh-ho-so`): `tong` mọi dòng định mức; `mua` số dòng thuộc loại vật
   * tư mua (không phải khung, gỗ); `thay` trong `mua`, số dòng không dùng vì bảng kê
   * mua của sản phẩm đang lo loại đó; `xacNhan` Kỹ thuật đã xác nhận định mức.
   */
  hs?: { tong: number; mua: number; thay: number; xacNhan: boolean } | null
  /**
   * Loại vật tư mua mà định mức hồ sơ của sản phẩm có dòng (mã loại chuẩn của
   * `lib/vat-tu-lenh-ho-so`, không gồm khung, gỗ). Trang Bảng kê mua dùng để khoá việc
   * lập bảng kê cho loại hồ sơ đang lo.
   */
  hsLoai?: string[]
}

/**
 * `source` của dòng DỰNG từ định mức hồ sơ sản phẩm (không nằm trong bảng kê mua):
 * chỉ để xem trên trang Theo dõi — không rà, không sửa, không có trong DB.
 */
export const NGUON_HO_SO = 'ho_so'

/** Một dòng bảng kê mua (`supply_product_needs`). */
export type VtlNeed = {
  id: string
  product_id: string
  sort_order: number
  group_name: string | null
  name: string
  spec: string | null
  unit: string | null
  qty_per_product: number | null
  buy_unit: string | null
  per_buy_unit: number | null
  shared_name: string | null
  no_compare: boolean
  no_compare_reason: string | null
  uncertain: boolean
  source: string | null
  source_note: string | null
  note: string | null
  question: string | null
  question_to: string | null
  reviewed_at: string | null
  /** Tên người đã rà (service tra từ `reviewed_by`). */
  reviewed_by_name: string | null
  /** Mốc tạo dòng — dòng đầu của lịch sử sửa. */
  created_at: string
  /** Mốc sửa gần nhất: PHIÊN BẢN gửi kèm lúc lưu, người lưu sau bị chặn. */
  updated_at: string
}

/** Mã gắn với một dòng bảng kê (`supply_product_need_materials`). */
export type VtlLink = {
  need_id: string
  material_id: string
  spec_match: string | null
  is_suggestion: boolean
}

export type VtlMat = {
  id: string
  code: string
  name: string
  unit: string | null
  nhom: string | null
}

/** Một lần hàng về của một dòng đơn (đã cộng ròng theo ngày phiếu). */
export type VtlLanVe = {
  line_id: string
  ngay: string
  qty: number
  /** Số phiếu nhập của lần về này (kho ghi sổ theo phiếu). */
  phieu?: string | null
}

/**
 * Gom các dòng bảng kê thành vật tư ở mức lệnh: chung một mã ĐÃ CHỌN (cùng quy
 * cách khớp) hoặc cùng tên gom là một vật tư. Trả các nhóm id dòng, giữ thứ tự
 * dòng đầu tiên của mỗi nhóm.
 */
export function gomVatTu(
  needs: { id: string; shared_name: string | null }[],
  links: VtlLink[],
): string[][] {
  const noi = new Map<string, VtlLink[]>()
  for (const l of links) {
    const list = noi.get(l.need_id) ?? []
    list.push(l)
    noi.set(l.need_id, list)
  }
  const cha = needs.map((_, i) => i)
  const goc = (i: number): number => (cha[i] === i ? i : (cha[i] = goc(cha[i])))
  const thay = new Map<string, number>()
  needs.forEach((n, i) => {
    const ks = (noi.get(n.id) ?? [])
      .filter((x) => !x.is_suggestion)
      .map((x) => `ma:${x.material_id}@${soQc(x.spec_match)}`)
    if (n.shared_name) ks.push(`ten:${n.shared_name}`)
    for (const k of ks) {
      const cu = thay.get(k)
      if (cu == null) thay.set(k, i)
      else {
        // Luôn treo gốc lớn vào gốc nhỏ: gốc của nhóm là dòng đứng trước nhất.
        const a = goc(i)
        const b = goc(cu)
        if (a !== b) cha[Math.max(a, b)] = Math.min(a, b)
      }
    }
  })
  const nhom = new Map<number, string[]>()
  needs.forEach((n, i) => {
    const g = goc(i)
    const list = nhom.get(g) ?? []
    list.push(n.id)
    nhom.set(g, list)
  })
  return [...nhom.entries()].sort((a, b) => a[0] - b[0]).map(([, ids]) => ids)
}

// ── phép tính "cần" ──────────────────────────────────────────────────────────

/** Một dòng bảng kê trong phép tính CẦN của vật tư. */
export type VtlDongCan = {
  /** Số sản phẩm của lệnh. */
  sl: number
  dm: number | null
  quyDoi: number | null
  dvtMua: string | null
  /** Dòng đánh dấu không so; `lyDo` là lý do ghi kèm. */
  khongSo: boolean
  lyDo: string | null
}

export const LY_DO_TRONG_SO = 'Bảng kê không ghi số lượng'
export const LY_DO_KHONG_SO_CHUNG = 'Không so cần – đặt'

/**
 * Phép tính CẦN của một vật tư từ các dòng bảng kê của nó (mỗi sản phẩm một dòng) —
 * MỘT hàm cho số trên màn và cho bản xem trước lúc đang sửa (`xemTruocVtl`):
 *   · một dòng đánh dấu không so, hoặc trống định mức → cả vật tư không so;
 *   · quy đổi lấy của dòng ĐẦU có quy đổi; cần mua = tổng ÷ quy đổi, tròn lên.
 */
export function tinhCanVtl(ds: VtlDongCan[]): {
  /** Cần của từng dòng, theo đơn vị bảng kê. */
  can: (number | null)[]
  khongSo: string | null
  quyDoi: number | null
  dvtMua: string | null
  /** Tổng cần theo đơn vị bảng kê (trước quy đổi); null = không so. */
  tongGoc: number | null
  /** Cần cả lệnh theo đơn vị mua; null = không so. */
  tong: number | null
} {
  const can = ds.map((d) => (d.dm == null ? null : tron6(d.sl * d.dm)))
  const ks = ds.find((d) => d.khongSo || d.dm == null)
  const khongSo = ks
    ? ks.lyDo || (ks.dm == null ? LY_DO_TRONG_SO : LY_DO_KHONG_SO_CHUNG)
    : null
  const qd = ds.find((d) => d.quyDoi != null)
  const quyDoi = qd?.quyDoi ?? null
  const tongGoc = khongSo ? null : tron6(can.reduce<number>((s, c) => s + (c ?? 0), 0))
  const tong =
    tongGoc == null ? null : quyDoi != null ? Math.ceil(tongGoc / quyDoi - EPS) : tongGoc
  return { can, khongSo, quyDoi, dvtMua: qd?.dvtMua ?? null, tongGoc, tong }
}

// ── kết quả ──────────────────────────────────────────────────────────────────

export type VtlMaChon = { id: string; code: string; spec: string | null }

/**
 * GHI CHÚ / dấu "KHÔNG PHẢI ĐẶT" của Cung ứng cho MỘT vật tư trong MỘT lệnh (bảng
 * `supply_lsx_material_notes`, 0332). Bảng kê mua là của sản phẩm, dùng chung mọi lệnh —
 * lời hẹn lại của nhà cung cấp hay quyết định "lệnh này dùng tồn kho" thì chỉ của một lệnh.
 */
export type VtlGhiLenh = {
  id: string
  /** Khoá vật tư lúc ghi — `khoaGhiVtl`. */
  khoa: string
  /** `note` = ghi chú; `skip` = dấu không phải đặt (`noiDung` là lý do). */
  loai: 'note' | 'skip'
  noiDung: string
  /** Tên vật tư lúc ghi. */
  tenVt: string
  aiId: string | null
  ai: string | null
  /** Lúc ghi (ISO). */
  luc: string
}

/** Khoá của một mã đã chọn: mã dùng cho nhiều cỡ thì kèm quy cách đã chuẩn hoá. */
export function khoaMaVtl(m: Pick<VtlMaChon, 'id' | 'spec'>): string {
  const qc = m.spec ? soQc(m.spec) : ''
  return qc ? `ma:${m.id}:${qc}` : `ma:${m.id}`
}

/**
 * Khoá để GHI một ghi chú cho vật tư: theo MÃ KHO đã chọn khi có (bền qua việc xoá, thêm
 * lại dòng bảng kê và qua thứ tự dòng định mức hồ sơ), chưa gắn mã thì theo dòng bảng kê
 * đứng đầu. Lúc đọc, vật tư nhận mọi ghi chú có khoá trùng MỘT trong các mã hoặc dòng của
 * nó — gắn mã sau khi ghi thì ghi chú không lạc.
 */
export const khoaGhiVtl = (v: Pick<VtlVatTu, 'ma' | 'key'>): string =>
  v.ma.length > 0 ? khoaMaVtl(v.ma[0]) : `dong:${v.key}`

/** Một dòng của phép tính "Cần cả lệnh": sản phẩm × định mức. */
export type VtlPhepTinh = {
  sp_id: string
  sp_ten: string
  need_id: string
  sl: number
  dm: number | null
  can: number | null
}

export type VtlDonCuaVt = {
  po_id: string
  po_code: string
  status: string
  ngay: string
  qty: number
  /** Số đã về của đơn này cho vật tư (đơn nháp: 0). */
  ve: number
  nhap: boolean
  ncc: string | null
  /** Ngày hẹn giao của đơn (yyyy-mm-dd); null = đơn chưa ghi ngày hẹn. */
  hen: string | null
  /** Đơn giá của vật tư trên đơn; null khi các dòng của đơn ghi nhiều giá hoặc chưa có giá. */
  gia: number | null
  /** Người phụ trách đơn (id + tên) — "người mua" (bản rà 8 bước 4); trống = đơn không ghi. */
  nguoiId?: string | null
  nguoi?: string | null
}

/** Một phiếu nhập của vật tư: số về của MỘT phiếu theo MỘT đơn (đã cộng ròng). */
export type VtlPhieuVe = {
  /** Số phiếu nhập; null = dòng sổ không gắn phiếu. */
  code: string | null
  ngay: string
  po_id: string
  po_code: string
  qty: number
}

export type VtlVatTu = {
  key: string
  ten: string
  nhom: string
  ma: VtlMaChon[]
  goiY: { id: string; code: string }[]
  /** Đơn vị của bảng kê (dòng đầu). */
  dvt: string
  /** Đơn vị của bốn số cả lệnh — đơn vị mua khi bảng kê có quy đổi. */
  dvtCan: string
  /** Quy đổi: bao nhiêu đơn vị bảng kê trong MỘT đơn vị mua. */
  quyDoi: number | null
  phepTinh: VtlPhepTinh[]
  /** Số sản phẩm khác nhau dùng vật tư này. */
  soSp: number
  /** Tổng cần theo đơn vị bảng kê (trước quy đổi); null = không so. */
  tongGoc: number | null
  /** Cần cả lệnh; null = không so. */
  can: number | null
  dat: number
  nhap: number
  ve: number
  /** Cần − Đã đặt, không âm; null = không so. */
  con: number | null
  /** Còn thiếu = Cần − Đã về, không âm; null = không so. */
  thieu: number | null
  /** Số đơn đã đặt (không tính đơn nháp). */
  lanDat: number
  /** Ngày đặt gần nhất (yyyy-mm-dd) trong các đơn đã đặt. */
  ngayDat: string | null
  /** Ngày hàng về gần nhất (yyyy-mm-dd). */
  ngayVe: string | null
  /** Tồn kho hiện tại của các mã; null = không có mã nào để tra. */
  ton: number | null
  tt: VtlTT
  khongSo: string | null
  don: VtlDonCuaVt[]
  tenDon: string[]
  lanVe: { ngay: string; qty: number; luyKe: number }[]
  /** Phiếu nhập của các đơn đã đặt, cũ trước. */
  phieu: VtlPhieuVe[]
  hoi: { cau: string; ai: string | null }[]
  ghiChu: string[]
  nguon: string[]
  /** Còn dòng máy không tự quyết được mà chưa ai rà. */
  canRa: boolean
  daRa: number
  soDong: number
  /** Trong `soDong`, bao nhiêu dòng dựng từ định mức hồ sơ (không phải bảng kê mua). */
  hoSo: number
  /** Ghi chú của Cung ứng cho vật tư này TRONG LỆNH NÀY (0332), mới trước. */
  ghiLenh: VtlGhiLenh[]
  /**
   * Dấu "không phải đặt" của lệnh này; null = không đánh dấu. Còn dấu mà vật tư đã đặt đủ
   * thì `tt` vẫn là tình trạng thật — dấu chỉ đổi tình trạng khi còn phải đặt.
   */
  khongDat: VtlGhiLenh | null
}

/** Một mã gắn với MỘT dòng bảng kê — hàng của danh sách mã trong ngăn sửa. */
export type VtlMaDong = {
  id: string
  code: string
  ten: string
  dvt: string | null
  /** Chỉ tính dòng đơn có quy cách này (một mã dùng cho nhiều cỡ). */
  spec: string | null
  /** Mã máy gợi ý, chưa ai chọn. */
  goiY: boolean
  ton: number
  /** Đã đặt cho lệnh bằng mã này (đơn nháp không tính). */
  dat: number
}

/** Một dòng bảng kê của một sản phẩm — hàng của lưới Màn 2. */
export type VtlDong = {
  id: string
  sp_id: string
  sort_order: number
  nhom: string
  ten: string
  quyCach: string | null
  dvt: string
  dm: number | null
  /** Số sản phẩm của lệnh × định mức; null khi bảng kê không ghi số. */
  canSp: number | null
  /** Khoá của vật tư mức lệnh (`VtlVatTu.key`) mà dòng này thuộc về. */
  vt: string
  daRa: boolean
  /** Lúc rà (ISO) và tên người rà — trống khi chưa rà. */
  raLuc: string | null
  raBoi: string | null
  /** Dòng này lấy từ đâu (tên file BOM, đơn mua…). */
  nguon: string | null
  /** 'file_bom' | 'po' | 'manual' — cách dòng được tạo; 'ho_so' = dựng từ định mức hồ sơ. */
  nguonLoai: string | null
  taoLuc: string
  /** Phiên bản của dòng (mốc sửa gần nhất) — gửi kèm lúc lưu. */
  phienBan: string
  /** Mã của RIÊNG dòng này, kể cả mã máy gợi ý. */
  ma: VtlMaDong[]
  /** Dòng còn mang câu hỏi cho người rà. */
  coHoi: boolean
  /** Lý do không so cần – đặt; null = có so. */
  khongSo: string | null
  ghiChu: string | null
  /** Quy đổi của dòng: bao nhiêu đơn vị bảng kê trong MỘT đơn vị mua. */
  quyDoi: number | null
  dvtMua: string | null
}

export type VtlNgoai = {
  key: string
  ma: string | null
  ten: string
  dvt: string
  nhom: string
  dat: number
  nhap: number
  ve: number
  ton: number | null
  don: string[]
}

export type VtlCanRa = {
  key: string
  vt: string
  sp: string[]
  vatTu: string
  cau: string
  ai: string | null
}

export type VtlSpTom = VtlSp & {
  /** Số dòng của tờ sản phẩm; 0 = chưa có bảng kê mua lẫn định mức hồ sơ dùng được. */
  soDong: number
  /**
   * Các dòng lấy từ đâu: bảng kê mua, định mức hồ sơ sản phẩm, cả hai (mỗi LOẠI vật tư
   * một nguồn — `lib/vat-tu-lenh-ho-so`), hay chưa có gì.
   */
  nguon: 'bang_ke' | 'ho_so' | 'ca_hai' | null
  /** Trong `soDong`, số dòng của bảng kê mua (phần còn lại dựng từ định mức hồ sơ). */
  soBk: number
  /** Số dòng theo bốn ô lọc — cộng lại bằng `soDong`. */
  loc: Record<VtlLoc, number>
  /** Số dòng mà vật tư chưa về đủ (còn thiếu > 0) — con số trên tab của tờ. */
  thieu: number
  daRa: number
  /**
   * Chỉ có khi kết quả đã thu về phần của một người mua (`kqTheoNguoiMua`): số dòng của
   * sản phẩm TRƯỚC khi lọc — `soDong` lúc đó là số dòng của riêng người ấy.
   */
  soDongGoc?: number
}

export type VtlKetQua = {
  vatTu: VtlVatTu[]
  dong: VtlDong[]
  ngoai: VtlNgoai[]
  canRa: VtlCanRa[]
  sp: VtlSpTom[]
  /** Đã đặt cho lệnh theo mã vật tư (đơn nháp không tính) — cho ô tra mã. */
  datTheoMa: Record<string, number>
}

/** Phần của một dòng bảng kê quyết định phía "cần" của vật tư — đầu vào của bản xem trước. */
export type VtlDongXem = Omit<VtlDongCan, 'sl'> & { dvt: string }

export const dongXemVtl = (
  d: Pick<VtlDong, 'dm' | 'quyDoi' | 'dvtMua' | 'khongSo' | 'dvt'>,
): VtlDongXem => ({
  dm: d.dm,
  quyDoi: d.quyDoi,
  dvtMua: d.dvtMua,
  khongSo: d.khongSo != null,
  lyDo: d.khongSo,
  dvt: d.dvt,
})

/**
 * BẢN XEM TRƯỚC của một vật tư khi các dòng bảng kê của nó đổi định mức / đơn vị / quy
 * đổi / không so (ngăn sửa, chưa lưu): đặt, về, tồn giữ nguyên, chỉ tính lại phía
 * "cần" bằng CHÍNH `tinhCanVtl`. `ds` theo đúng thứ tự `v.phepTinh`.
 */
export function xemTruocVtl(v: VtlVatTu, ds: VtlDongXem[]): VtlVatTu {
  if (ds.length !== v.phepTinh.length || ds.length === 0) return v
  const tc = tinhCanVtl(ds.map((d, i) => ({ ...d, sl: v.phepTinh[i].sl })))
  const can = tc.tong
  const dvt = ds[0].dvt
  return {
    ...v,
    dvt,
    dvtCan: tc.quyDoi != null && tc.dvtMua ? tc.dvtMua : dvt,
    quyDoi: tc.quyDoi,
    phepTinh: v.phepTinh.map((p, i) => ({ ...p, dm: ds[i].dm, can: tc.can[i] })),
    tongGoc: tc.tongGoc,
    can,
    con: can == null ? null : Math.max(tron6(can - v.dat), 0),
    thieu: can == null ? null : Math.max(tron6(can - v.ve), 0),
    tt: ttTheoDau(
      trangThaiVtl(can, v.dat, v.nhap, v.ve, v.ton ?? 0, v.ma.length > 0),
      !!v.khongDat,
    ),
    khongSo: tc.khongSo,
  }
}

const THU_TU_TT = new Map<VtlTT, number>(VTL_TT.map((t, i) => [t, i]))

/** Xếp vật tư cho tab Cả lệnh: việc phải làm trước, dùng ở nhiều SP trước. */
export function xepVatTu(a: VtlVatTu, b: VtlVatTu): number {
  const t = (THU_TU_TT.get(a.tt) ?? 9) - (THU_TU_TT.get(b.tt) ?? 9)
  if (t !== 0) return t
  if (a.soSp !== b.soSp) return b.soSp - a.soSp
  return a.ten.localeCompare(b.ten, 'vi')
}

export const locTrong = (): Record<VtlLoc, number> => ({
  con: 0,
  chua_ma: 0,
  cho_ve: 0,
  du: 0,
  khong_so: 0,
  khong_dat: 0,
})

/** Đếm vật tư theo ô lọc + số chưa về đủ — MỘT hàm cho tab, ô lọc và chân lưới. */
export function demVtl(ds: VtlVatTu[]): {
  loc: Record<VtlLoc, number>
  thieu: number
  phaiDat: number
} {
  const loc = locTrong()
  let thieu = 0
  let phaiDat = 0
  for (const v of ds) {
    loc[locCua(v.tt)] += 1
    if ((v.thieu ?? 0) > EPS) thieu += 1
    // Cùng vị từ với ô lọc: vật tư đã đánh dấu "không phải đặt" hay chưa gắn mã còn số
    // chưa đặt trên giấy nhưng không nằm trong "còn phải đặt".
    if (conPhaiDat(v.tt)) phaiDat += 1
  }
  return { loc, thieu, phaiDat }
}

export const viecTrong = (): Record<VtlViec, number> => ({
  dat_them: 0,
  gui_nhap: 0,
  xem_ton: 0,
})

/**
 * Đếm theo VIỆC trong ô "Còn phải đặt" — MỘT hàm cho dải việc của màn Tổng quan và hàng
 * việc của màn Vật tư. Ba số cộng lại bằng `demVtl(ds).loc.con`.
 */
export function demViecVtl(ds: readonly Pick<VtlVatTu, 'tt'>[]): Record<VtlViec, number> {
  const out = viecTrong()
  for (const v of ds) {
    const k = viecCua(v.tt)
    if (k) out[k] += 1
  }
  return out
}

/**
 * Gom dòng đơn của lệnh theo MÃ (dòng tự gõ không mã: theo tên) — đã đặt, đơn nháp, đã
 * về, tồn kho. Dùng cho "Đơn ngoài bảng kê". Xếp theo nhóm rồi tên.
 */
function gomDonTheoMa(input: {
  dongDon: readonly VtlDongDon[]
  matById: ReadonlyMap<string, VtlMat>
  ton: ReadonlyMap<string, number>
}): VtlNgoai[] {
  const map = new Map<string, VtlNgoai & { _don: Set<string> }>()
  for (const d of input.dongDon) {
    const m = d.material_id ? input.matById.get(d.material_id) : null
    const key = d.material_id ?? `ten:${gon(d.ten)}`
    const laNhap = d.status === 'draft'
    const hieuLuc = hieuLucDon(d)
    const cu = map.get(key) ?? {
      key,
      ma: null,
      ten: gon(d.ten),
      dvt: d.dvt,
      nhom: d.nhom || 'Chưa phân nhóm',
      dat: 0,
      nhap: 0,
      ve: 0,
      ton: d.material_id ? (input.ton.get(d.material_id) ?? 0) : null,
      don: [],
      _don: new Set<string>(),
    }
    if (m) cu.ma = m.code
    if (laNhap) cu.nhap = tron6(cu.nhap + hieuLuc)
    else {
      cu.dat = tron6(cu.dat + hieuLuc)
      cu.ve = tron6(cu.ve + d.ve)
    }
    cu._don.add(d.po_code + (laNhap ? ' (nháp)' : ''))
    map.set(key, cu)
  }
  return [...map.values()]
    .map(({ _don, ...r }) => ({ ...r, don: [..._don].sort() }))
    .sort(
      (a, b) => a.nhom.localeCompare(b.nhom, 'vi') || a.ten.localeCompare(b.ten, 'vi'),
    )
}

/** Số tính là ĐÃ ĐẶT của một dòng đơn: dòng đã đóng thiếu chỉ tính phần đã về. */
const hieuLucDon = (d: VtlDongDon): number =>
  d.status !== 'draft' && d.closed ? Math.min(d.qty, d.ve) : d.qty

const gon = (s: string | null | undefined) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim()

/**
 * Ghép bảng kê với đơn mua, hàng về, tồn kho của một lệnh. `needs` phải đã xếp
 * theo thứ tự muốn bày (sản phẩm, rồi thứ tự dòng).
 */
export function tinhVatTuLenh(input: {
  sps: VtlSp[]
  needs: VtlNeed[]
  links: VtlLink[]
  mats: VtlMat[]
  dongDon: VtlDongDon[]
  lanVe: VtlLanVe[]
  ton: Map<string, number>
  /** Ghi chú + dấu không phải đặt của lệnh (0332), mới trước. Bỏ trống = không có. */
  ghiLenh?: VtlGhiLenh[]
}): VtlKetQua {
  const spById = new Map(input.sps.map((s) => [s.id, s]))
  const matById = new Map(input.mats.map((m) => [m.id, m]))
  const needById = new Map(input.needs.map((n) => [n.id, n]))
  const noi = new Map<string, VtlLink[]>()
  for (const l of input.links) {
    const list = noi.get(l.need_id) ?? []
    list.push(l)
    noi.set(l.need_id, list)
  }
  const donTheoMa = new Map<string, VtlDongDon[]>()
  for (const d of input.dongDon) {
    if (!d.material_id) continue
    const list = donTheoMa.get(d.material_id) ?? []
    list.push(d)
    donTheoMa.set(d.material_id, list)
  }
  const veTheoDong = new Map<string, VtlLanVe[]>()
  for (const v of input.lanVe) {
    const list = veTheoDong.get(v.line_id) ?? []
    list.push(v)
    veTheoDong.set(v.line_id, list)
  }

  const vatTu: VtlVatTu[] = []
  const vtCuaDong = new Map<string, VtlVatTu>()
  const maDaChon = new Set<string>()

  for (const ids of gomVatTu(input.needs, input.links)) {
    const ds = ids.map((id) => needById.get(id)!)
    const dau = ds[0]

    // Mã đã chọn (không lặp theo mã + quy cách) và mã gợi ý.
    const ma: VtlMaChon[] = []
    const goiY: { id: string; code: string }[] = []
    for (const n of ds) {
      for (const l of noi.get(n.id) ?? []) {
        const m = matById.get(l.material_id)
        const code = m?.code ?? '?'
        if (l.is_suggestion) {
          if (!goiY.some((x) => x.id === l.material_id))
            goiY.push({ id: l.material_id, code })
          continue
        }
        maDaChon.add(l.material_id)
        const qc = l.spec_match ? gon(l.spec_match) : null
        if (!ma.some((x) => x.id === l.material_id && soQc(x.spec) === soQc(qc)))
          ma.push({ id: l.material_id, code, spec: qc })
      }
    }

    // Phép tính: sản phẩm × định mức.
    const tc = tinhCanVtl(
      ds.map((n) => ({
        sl: spById.get(n.product_id)?.sl ?? 0,
        dm: n.qty_per_product,
        quyDoi: n.per_buy_unit,
        dvtMua: n.buy_unit,
        khongSo: n.no_compare,
        lyDo: n.no_compare_reason,
      })),
    )
    const phepTinh: VtlPhepTinh[] = ds.map((n, i) => {
      const sp = spById.get(n.product_id)
      return {
        sp_id: n.product_id,
        sp_ten: sp?.ten ?? '?',
        need_id: n.id,
        sl: sp?.sl ?? 0,
        dm: n.qty_per_product,
        can: tc.can[i],
      }
    })
    const { khongSo, quyDoi, dvtMua, tongGoc } = tc
    const can = tc.tong

    // Dòng đơn của các mã đã chọn (một dòng đơn chỉ tính một lần).
    const dongs = new Map<string, VtlDongDon>()
    for (const m of ma) {
      for (const d of donTheoMa.get(m.id) ?? []) {
        if (m.spec && soQc(d.spec) !== soQc(m.spec)) continue
        dongs.set(d.line_id, d)
      }
    }
    let dat = 0
    let nhap = 0
    let ve = 0
    const theoDon = new Map<string, VtlDonCuaVt>()
    const veNgay = new Map<string, number>()
    const vePhieu = new Map<string, VtlPhieuVe>()
    const giaDon = new Map<string, Set<number>>()
    const tenDon: string[] = []
    for (const d of dongs.values()) {
      const laNhap = d.status === 'draft'
      const hieuLuc = hieuLucDon(d)
      if (laNhap) nhap += hieuLuc
      else {
        dat += hieuLuc
        ve += d.ve
        for (const v of veTheoDong.get(d.line_id) ?? []) {
          veNgay.set(v.ngay, (veNgay.get(v.ngay) ?? 0) + v.qty)
          const k = `${v.phieu ?? v.ngay}|${d.po_id}`
          const cu = vePhieu.get(k)
          if (cu) cu.qty += v.qty
          else
            vePhieu.set(k, {
              code: v.phieu ?? null,
              ngay: v.ngay,
              po_id: d.po_id,
              po_code: d.po_code,
              qty: v.qty,
            })
        }
      }
      if (d.gia != null && d.gia > 0) {
        const gs = giaDon.get(d.po_id) ?? new Set<number>()
        gs.add(d.gia)
        giaDon.set(d.po_id, gs)
      }
      const veDon = laNhap ? 0 : d.ve
      const cu = theoDon.get(d.po_id)
      if (cu) {
        cu.qty = tron6(cu.qty + hieuLuc)
        cu.ve = tron6(cu.ve + veDon)
      } else
        theoDon.set(d.po_id, {
          po_id: d.po_id,
          po_code: d.po_code,
          status: d.status,
          ngay: d.ngay,
          qty: tron6(hieuLuc),
          ve: tron6(veDon),
          nhap: laNhap,
          ncc: d.ncc,
          hen: d.hen ?? null,
          gia: null,
          nguoiId: d.nguoi_id ?? null,
          nguoi: d.nguoi ?? null,
        })
      const ten = gon(d.ten)
      if (ten && !tenDon.includes(ten)) tenDon.push(ten)
    }
    dat = tron6(dat)
    nhap = tron6(nhap)
    ve = tron6(ve)
    for (const [po, gs] of giaDon) {
      const don = theoDon.get(po)
      if (don && gs.size === 1) don.gia = [...gs][0]
    }
    const phieu = [...vePhieu.values()]
      .filter((p) => Math.abs(p.qty) > EPS)
      .map((p) => ({ ...p, qty: tron6(p.qty) }))
      .sort(
        (a, b) =>
          a.ngay.localeCompare(b.ngay) ||
          (a.code ?? '').localeCompare(b.code ?? '') ||
          a.po_code.localeCompare(b.po_code),
      )

    let luyKe = 0
    const lanVe = [...veNgay.entries()]
      .filter(([, q]) => Math.abs(q) > EPS)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([ngay, qty]) => {
        luyKe = tron6(luyKe + qty)
        return { ngay, qty: tron6(qty), luyKe }
      })

    // Tồn: mã đã chọn (không theo quy cách). Mã gợi ý chỉ tính khi dòng CHƯA chọn mã nào —
    // đã có người chọn mã khác thì tồn của mã máy đoán không còn là tồn của vật tư này.
    const maTon = [
      ...new Set(
        ma.length > 0
          ? ma.filter((m) => !m.spec).map((m) => m.id)
          : goiY.map((m) => m.id),
      ),
    ]
    const ton = maTon.length
      ? tron6(maTon.reduce((s, id) => s + (input.ton.get(id) ?? 0), 0))
      : null

    const hoi: { cau: string; ai: string | null }[] = []
    const ghiChu: string[] = []
    const nguon: string[] = []
    for (const n of ds) {
      if (n.question && !hoi.some((h) => h.cau === n.question))
        hoi.push({ cau: n.question, ai: n.question_to })
      if (n.note && !ghiChu.includes(n.note)) ghiChu.push(n.note)
      const ng = gon(n.source_note)
      if (ng && !nguon.includes(ng)) nguon.push(ng)
    }

    const donDat = [...theoDon.values()].filter((d) => !d.nhap)
    const ten = dau.shared_name || dau.name
    // Ghi chú của lệnh thuộc vật tư này: khoá trùng một mã đã chọn hoặc một dòng của nó.
    // Dòng dựng từ định mức hồ sơ mang id theo THỨ TỰ (hs-<sp>-<i>) — hồ sơ thêm bớt dòng
    // là id trượt sang vật tư khác, nên khoá loại đó phải khớp cả tên lúc ghi.
    const ungVien = new Set([...ma.map(khoaMaVtl), ...ds.map((n) => `dong:${n.id}`)])
    const ghiCuaVt = (input.ghiLenh ?? []).filter(
      (g) =>
        ungVien.has(g.khoa) &&
        (!g.khoa.startsWith('dong:hs-') || gon(g.tenVt) === gon(ten)),
    )
    const khongDat = ghiCuaVt.find((g) => g.loai === 'skip') ?? null
    const v: VtlVatTu = {
      key: dau.id,
      ten,
      nhom: dau.group_name || 'Khác',
      ma,
      goiY,
      dvt: dau.unit || '',
      dvtCan: quyDoi != null && dvtMua ? dvtMua : dau.unit || '',
      quyDoi,
      phepTinh,
      soSp: new Set(ds.map((n) => n.product_id)).size,
      tongGoc,
      can,
      dat,
      nhap,
      ve,
      con: can == null ? null : Math.max(tron6(can - dat), 0),
      thieu: can == null ? null : Math.max(tron6(can - ve), 0),
      lanDat: donDat.length,
      ngayDat: donDat.reduce<string | null>(
        (m, d) => (d.ngay && (m == null || d.ngay > m) ? d.ngay : m),
        null,
      ),
      ngayVe: lanVe.length ? lanVe[lanVe.length - 1].ngay : null,
      ton,
      tt: ttTheoDau(
        trangThaiVtl(can, dat, nhap, ve, ton ?? 0, ma.length > 0),
        !!khongDat,
      ),
      khongSo,
      don: [...theoDon.values()].sort(
        (a, b) => a.ngay.localeCompare(b.ngay) || a.po_code.localeCompare(b.po_code),
      ),
      tenDon,
      lanVe,
      phieu,
      hoi,
      ghiChu,
      nguon,
      canRa: ds.some((n) => n.uncertain && !n.reviewed_at),
      daRa: ds.filter((n) => n.reviewed_at).length,
      soDong: ds.length,
      hoSo: ds.filter((n) => n.source === NGUON_HO_SO).length,
      ghiLenh: ghiCuaVt.filter((g) => g.loai === 'note'),
      khongDat,
    }
    vatTu.push(v)
    for (const n of ds) vtCuaDong.set(n.id, v)
  }

  /** Đã đặt cho lệnh bằng một mã (chỉ dòng đơn khớp quy cách khi có), bỏ đơn nháp. */
  const datCuaMa = (id: string, spec: string | null): number =>
    tron6(
      (donTheoMa.get(id) ?? [])
        .filter((d) => d.status !== 'draft' && (!spec || soQc(d.spec) === soQc(spec)))
        .reduce((s, d) => s + hieuLucDon(d), 0),
    )

  const dong: VtlDong[] = input.needs.map((n) => {
    const sp = spById.get(n.product_id)
    const ma: VtlMaDong[] = (noi.get(n.id) ?? []).map((l) => {
      const m = matById.get(l.material_id)
      const spec = l.spec_match ? gon(l.spec_match) : null
      return {
        id: l.material_id,
        code: m?.code ?? '?',
        ten: m?.name ?? '',
        dvt: m?.unit ?? null,
        spec,
        goiY: l.is_suggestion,
        ton: tron6(input.ton.get(l.material_id) ?? 0),
        dat: datCuaMa(l.material_id, spec),
      }
    })
    return {
      id: n.id,
      sp_id: n.product_id,
      sort_order: n.sort_order,
      nhom: n.group_name || 'Khác',
      ten: n.name,
      quyCach: n.spec,
      dvt: n.unit || '',
      dm: n.qty_per_product,
      canSp: n.qty_per_product == null ? null : tron6((sp?.sl ?? 0) * n.qty_per_product),
      vt: vtCuaDong.get(n.id)!.key,
      daRa: !!n.reviewed_at,
      raLuc: n.reviewed_at,
      raBoi: n.reviewed_at ? n.reviewed_by_name : null,
      nguon: gon(n.source_note) || null,
      nguonLoai: n.source,
      taoLuc: n.created_at,
      phienBan: n.updated_at,
      // Mã đã chọn đứng trước mã gợi ý.
      ma: [...ma.filter((m) => !m.goiY), ...ma.filter((m) => m.goiY)],
      coHoi: !!n.question,
      khongSo: n.no_compare ? n.no_compare_reason || LY_DO_KHONG_SO_CHUNG : null,
      ghiChu: n.note,
      quyDoi: n.per_buy_unit,
      dvtMua: n.buy_unit,
    }
  })

  const datTheoMa: Record<string, number> = {}
  for (const id of donTheoMa.keys()) {
    const x = datCuaMa(id, null)
    if (x > 0) datTheoMa[id] = x
  }

  // Tóm tắt từng sản phẩm — đếm DÒNG bảng kê theo trạng thái của vật tư.
  const sp: VtlSpTom[] = input.sps.map((s) => {
    const cua = input.needs.filter((n) => n.product_id === s.id)
    const dem = demVtl(cua.map((n) => vtCuaDong.get(n.id)!))
    const soBk = cua.filter((n) => n.source !== NGUON_HO_SO).length
    return {
      ...s,
      soDong: cua.length,
      soBk,
      nguon:
        cua.length === 0
          ? null
          : soBk === 0
            ? 'ho_so'
            : soBk === cua.length
              ? 'bang_ke'
              : 'ca_hai',
      loc: dem.loc,
      thieu: dem.thieu,
      daRa: cua.filter((n) => n.reviewed_at).length,
    }
  })

  // Đơn ngoài bảng kê: mã có đơn trong lệnh mà không dòng bảng kê nào chọn.
  const ngoai = gomDonTheoMa({
    dongDon: input.dongDon.filter((d) => !(d.material_id && maDaChon.has(d.material_id))),
    matById,
    ton: input.ton,
  })

  // Cần rà: mỗi câu hỏi của một vật tư một dòng; dòng máy đánh dấu mà không có câu
  // hỏi thì lấy ghi chú của chính dòng đó.
  const canRa: VtlCanRa[] = []
  for (const v of vatTu) {
    const ds = v.phepTinh
      .map((p) => needById.get(p.need_id)!)
      .filter((n) => !n.reviewed_at)
    const theoCau = new Map<string, { sp: string[]; ai: string | null }>()
    for (const n of ds) {
      if (!n.uncertain && !n.question) continue
      const cau = n.question || n.note || 'Máy khớp, chưa ai rà.'
      const cu = theoCau.get(cau) ?? { sp: [], ai: n.question ? n.question_to : null }
      const ten = spById.get(n.product_id)?.ten ?? '?'
      if (!cu.sp.includes(ten)) cu.sp.push(ten)
      theoCau.set(cau, cu)
    }
    let i = 0
    for (const [cau, x] of theoCau) {
      canRa.push({
        key: `${v.key}#${i++}`,
        vt: v.key,
        sp: x.sp,
        vatTu: v.ten,
        cau,
        ai: x.ai,
      })
    }
  }

  return { vatTu, dong, ngoai, canRa, sp, datTheoMa }
}

// ── bày số ───────────────────────────────────────────────────────────────────

/** Số kiểu Việt Nam: chấm ngăn nghìn, phẩy thập phân, tối đa `le` chữ số lẻ. */
export function soVtl(x: number | null | undefined, le = 2): string {
  if (x == null || !Number.isFinite(x)) return '—'
  const tron = Math.round(x * 10 ** le) / 10 ** le
  const [nguyen, thap] = Math.abs(tron).toFixed(le).split('.')
  const lePhan = (thap ?? '').replace(/0+$/, '')
  const n = nguyen.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return (tron < 0 ? '−' : '') + n + (lePhan ? ',' + lePhan : '')
}

/** Định mức: giữ tới 4 số lẻ (0,1146 kg sơn một sản phẩm). */
export const dmVtl = (x: number | null) => soVtl(x, 4)

/** yyyy-mm-dd → dd/mm. */
export const ngayVtl = (iso: string) =>
  iso.length >= 10 ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : iso

/**
 * Phần đầu chung (theo TỪ) của tên các sản phẩm trong một lệnh — "IBIZA Ghế
 * xoay", "IBIZA Sofa" → "IBIZA". Tab của tờ bỏ phần này cho gọn. Trả '' khi
 * chỉ có một tên, khi không có từ chung, hoặc khi bỏ đi thì có tên thành rỗng.
 */
export function tienToChung(ten: string[]): string {
  const ds = ten.map((t) => t.trim().split(/\s+/)).filter((t) => t[0])
  if (ds.length < 2) return ''
  let n = 0
  while (ds.every((t) => t.length > n + 1 && t[n] === ds[0][n])) n += 1
  return ds[0].slice(0, n).join(' ')
}

/** Tên sản phẩm bỏ phần đầu chung của lệnh. */
export const tenGonVtl = (ten: string, tienTo: string): string =>
  tienTo && ten.trim().startsWith(tienTo + ' ')
    ? ten.trim().slice(tienTo.length).trim()
    : ten.trim()

/**
 * Tên trên TAB của các sản phẩm cùng một lệnh. Bỏ phần đầu chung (`tienToChung`); tên
 * nào còn dài hơn `toiDa` ký tự thì bỏ nốt những TỪ mà sản phẩm nào của lệnh cũng có
 * ("khung nhôm"). Tab cắt đuôi tên dài, nên lệnh 01 GIGA từng có hai tab cùng chữ
 * "Ghế bank I khung nhôm (20x…" — phần phân biệt "· Sơn đen" / "· Dán giấy" nằm ở đuôi.
 * Tên đầy đủ vẫn ở `title` của tab và ở dải thông tin sản phẩm.
 */
export function tenTabVtl(ten: string[], toiDa = 26): string[] {
  const tienTo = tienToChung(ten)
  const gon = ten.map((t) => tenGonVtl(t, tienTo))
  if (gon.length < 2 || gon.every((t) => t.length <= toiDa)) return gon
  const tu = gon.map((t) => t.split(/\s+/))
  const chung = new Set(
    tu[0].filter((w) => w !== '·' && tu.every((ds) => ds.includes(w))),
  )
  if (chung.size === 0) return gon
  return gon.map((t, i) => {
    if (t.length <= toiDa) return t
    const con = tu[i].filter((w) => !chung.has(w))
    // Dấu "·" không đứng đầu, đứng cuối hay đứng đôi sau khi bỏ từ.
    const sach = con.filter(
      (w, k) => w !== '·' || (k > 0 && k < con.length - 1 && con[k - 1] !== '·'),
    )
    return sach.length > 0 ? sach.join(' ') : t
  })
}

/** Bỏ dấu, chữ thường — cho ô tìm. */
export function khongDauVtl(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
}

/** Chuỗi để tìm một vật tư: tên, mã, mã gợi ý, số đơn, nhà cung cấp, tên trên đơn. */
export function khoaTimVtl(v: VtlVatTu): string {
  return khongDauVtl(
    [
      v.ten,
      ...v.ma.map((m) => m.code),
      ...v.goiY.map((m) => m.code),
      ...v.don.map((d) => d.po_code),
      ...v.don.map((d) => d.ncc ?? ''),
      ...v.tenDon,
    ].join(' '),
  )
}
