import { thuocRa } from './bang-ke-mua-sua'
import {
  conPhaiDat,
  demViecVtl,
  NGUON_HO_SO,
  type VtlDong,
  type VtlKetQua,
  type VtlTT,
  type VtlVatTu,
  type VtlViec,
} from './vat-tu-theo-lenh'

/**
 * TỔNG QUAN VẬT TƯ CỦA LỆNH — số của màn ① (bản vẽ 7, duyệt 25/12/2026:
 * https://claude.ai/artifact/SG827M6sMpvVXvLqBXEBpB). Màn trả lời "sản phẩm nào còn
 * vướng vật tư, vướng ở nhóm nào" bằng một bảng sản phẩm × nhóm vật tư; không bày từng
 * vật tư — đó là việc của tờ sản phẩm.
 *
 * MỖI SỐ Ở ĐÂY CÓ MỘT TRANG ĐÍCH ĐẾM BẰNG ĐÚNG HÀM NÀY HOẶC ĐÚNG VỊ TỪ NÀY:
 *   · ô (sản phẩm × nhóm)  → hàng nhóm của tờ sản phẩm (`demNhomSp`, dùng chung);
 *   · cột Còn phải đặt / Chờ về của một sản phẩm → ô lọc của tờ sản phẩm (`VtlSpTom.loc`,
 *     lấy nguyên, không đếm lại);
 *   · hàng Cả lệnh → ô lọc của tờ Cả lệnh (cùng `conPhaiDat` với `demVtl`);
 *   · ba ô việc Đặt thêm / Gửi đơn nháp / Xem tồn kho → hàng việc của tờ Cả lệnh
 *     (`demViecVtl`, dùng chung); ba số cộng lại bằng ô Còn phải đặt;
 *   · ô Gắn mã, cột Chưa mã → ô lọc "Chưa gắn mã" của tờ (tình trạng `chua_ma`);
 *   · dòng bảng kê chưa có mã → ô lọc "Chưa có mã" của trang Bảng kê mua (`thuocRa`).
 * Đếm lại bằng một cách khác ở màn là hai nguồn số — đừng.
 */

/**
 * Số đếm của một nhóm vật tư (đếm trên MỌI dòng của nhóm). `hs`: số dòng dựng từ định
 * mức hồ sơ — 0 là nhóm của bảng kê mua, bằng `n` là nhóm của hồ sơ.
 */
export type DemNhom = {
  n: number
  phaiDat: number
  /** Trong `phaiDat`: số dòng chưa đặt hoặc đặt thiếu — không có tồn kho hay đơn nháp đỡ. */
  chuaLo: number
  /** Số dòng chưa gắn mã kho — chưa dò được đơn; đứng NGOÀI `phaiDat` (bản rà 8). */
  chuaMa: number
  choVe: number
  /** Số dòng không so được (chưa tính được số cần). */
  khongSo: number
  /** Số dòng Cung ứng đã đánh dấu "không phải đặt" cho lệnh này (0332). */
  khongDat: number
  hs: number
}

const demTrong = (): DemNhom => ({
  n: 0,
  phaiDat: 0,
  chuaLo: 0,
  chuaMa: 0,
  choVe: 0,
  khongSo: 0,
  khongDat: 0,
  hs: 0,
})

function cong(c: DemNhom, tt: VtlTT) {
  c.n += 1
  if (conPhaiDat(tt)) {
    c.phaiDat += 1
    if (tt === 'chua_don' || tt === 'dat_thieu') c.chuaLo += 1
  } else if (tt === 'chua_ma') c.chuaMa += 1
  else if (tt === 'cho_ve') c.choVe += 1
  else if (tt === 'khong_so') c.khongSo += 1
  else if (tt === 'khong_dat') c.khongDat += 1
}

/**
 * Đếm theo nhóm các dòng của MỘT sản phẩm. Trạng thái của dòng là trạng thái của vật tư
 * mức lệnh mà dòng thuộc về (đơn mua không tách cho từng sản phẩm).
 */
export function demNhomSp(
  dong: VtlDong[],
  vtBy: ReadonlyMap<string, VtlVatTu>,
): Map<string, DemNhom> {
  const m = new Map<string, DemNhom>()
  for (const d of dong) {
    const v = vtBy.get(d.vt)
    if (!v) continue
    const c = m.get(d.nhom) ?? demTrong()
    cong(c, v.tt)
    if (d.nguonLoai === NGUON_HO_SO) c.hs += 1
    m.set(d.nhom, c)
  }
  return m
}

/**
 * Mức nặng nhất trong một ô — quyết định chấm màu, CÙNG NGHĨA với chấm của cột Tình trạng
 * trên các tờ: `stop` có vật tư chưa đặt / đặt thiếu · `wait` còn phải đặt nhưng kho có
 * tồn hoặc đã có đơn nháp · '' (chấm rỗng) còn dòng CHƯA GẮN MÃ — chưa biết đã đặt hay
 * chưa, nên không đỏ mà cũng không được xanh · `run` đã đặt đủ, chờ hàng về · `done` đủ ·
 * '' cũng là ô không dòng nào so được hay phải đặt (không so / đã đánh dấu không phải
 * đặt), hoặc nhóm không có dòng.
 */
export type MucO = 'stop' | 'wait' | 'run' | 'done' | ''
export const mucCuaO = (c: DemNhom | undefined): MucO =>
  !c || c.n === 0
    ? ''
    : c.chuaLo > 0
      ? 'stop'
      : c.phaiDat > 0
        ? 'wait'
        : c.chuaMa > 0
          ? ''
          : c.choVe > 0
            ? 'run'
            : c.khongSo + c.khongDat === c.n
              ? ''
              : 'done'

export type TqHang = {
  id: string
  code: string
  ten: string
  sl: number
  dvt: string | null
  /** Số dòng của tờ sản phẩm; 0 = sản phẩm chưa có số cần. */
  soDong: number
  /**
   * Đang lọc theo người mua và người đó không có vật tư nào ở sản phẩm này — sản phẩm
   * VẪN có số cần, chỉ là không có phần của người đang xem (`kqTheoNguoiMua`).
   */
  locRong: boolean
  con: number
  /** Số dòng chưa gắn mã kho của sản phẩm — ô lọc "Chưa gắn mã" của tờ sản phẩm. */
  chuaMa: number
  choVe: number
  khongSo: number
  /** Nhóm → số đếm; nhóm sản phẩm không dùng thì không có khoá. */
  o: Record<string, DemNhom>
}

export type TongQuanVtl = {
  /** Cột của bảng: nhóm vật tư theo thứ tự gặp trên các tờ sản phẩm. */
  nhom: string[]
  hang: TqHang[]
  /** Hàng Cả lệnh: mỗi vật tư đếm MỘT lần dù dùng ở nhiều sản phẩm. */
  lenh: {
    tong: number
    con: number
    /** `con` chia theo việc: đặt thêm · gửi đơn nháp · xem tồn kho (cộng lại = `con`). */
    viec: Record<VtlViec, number>
    /** Vật tư chưa gắn mã kho — chưa dò được đơn. */
    chuaMa: number
    choVe: number
    khongSo: number
    o: TqHang['o']
  }
  /**
   * DÒNG bảng kê mua chưa có mã kho (mã máy gợi ý chưa ai chọn không tính), theo sản
   * phẩm — đơn vị là dòng, khác `lenh.chuaMa` đếm vật tư (một vật tư dùng ở ba sản phẩm
   * là ba dòng). Dòng dựng từ định mức hồ sơ đứng ngoài: mã của nó gắn ở hồ sơ sản phẩm.
   */
  dongChuaMa: { tong: number; sp: { id: string; n: number }[] }
}

export function tongQuanVtl(kq: Pick<VtlKetQua, 'sp' | 'dong' | 'vatTu'>): TongQuanVtl {
  const vtBy = new Map(kq.vatTu.map((v) => [v.key, v]))
  const theoSp = new Map<string, VtlDong[]>()
  const nhom: string[] = []
  const daCo = new Set<string>()
  const themNhom = (n: string) => {
    if (daCo.has(n)) return
    daCo.add(n)
    nhom.push(n)
  }
  for (const d of kq.dong) {
    const ds = theoSp.get(d.sp_id)
    if (ds) ds.push(d)
    else theoSp.set(d.sp_id, [d])
    themNhom(d.nhom)
  }

  const dongChuaMa: TongQuanVtl['dongChuaMa'] = { tong: 0, sp: [] }
  const hang = kq.sp.map((s): TqHang => {
    const ds = theoSp.get(s.id) ?? []
    const n = ds.filter(
      (d) => d.nguonLoai !== NGUON_HO_SO && thuocRa(d, 'chua_ma'),
    ).length
    if (n > 0) {
      dongChuaMa.tong += n
      dongChuaMa.sp.push({ id: s.id, n })
    }
    return {
      id: s.id,
      code: s.code,
      ten: s.ten,
      sl: s.sl,
      dvt: s.dvt,
      soDong: s.soDong,
      locRong: s.soDong === 0 && (s.soDongGoc ?? 0) > 0,
      con: s.loc.con,
      chuaMa: s.loc.chua_ma,
      choVe: s.loc.cho_ve,
      khongSo: s.loc.khong_so,
      o: Object.fromEntries(demNhomSp(ds, vtBy)),
    }
  })

  const oLenh = new Map<string, DemNhom>()
  const tong = demTrong()
  for (const v of kq.vatTu) {
    themNhom(v.nhom)
    const c = oLenh.get(v.nhom) ?? demTrong()
    cong(c, v.tt)
    cong(tong, v.tt)
    oLenh.set(v.nhom, c)
  }

  return {
    nhom,
    hang,
    lenh: {
      tong: tong.n,
      con: tong.phaiDat,
      viec: demViecVtl(kq.vatTu),
      chuaMa: tong.chuaMa,
      choVe: tong.choVe,
      khongSo: tong.khongSo,
      o: Object.fromEntries(oLenh),
    },
    dongChuaMa,
  }
}

/** Tổng số lượng phải làm, cộng RIÊNG từng đơn vị ("22.854 cái", "350 bộ · 20 cái"). */
export function tongPhaiLam(sp: { sl: number; dvt: string | null }[]): string {
  const theo = new Map<string, number>()
  for (const s of sp) {
    const dv = (s.dvt ?? '').trim().toLowerCase()
    theo.set(dv, (theo.get(dv) ?? 0) + s.sl)
  }
  return [...theo]
    .map(([dv, x]) => `${x.toLocaleString('vi-VN')}${dv ? ` ${dv}` : ''}`)
    .join(' · ')
}

/** Số ngày từ `today` tới `iso` (âm = đã qua); null khi chưa có ngày. */
export function conNgayToi(iso: string | null, today: string): number | null {
  if (!iso) return null
  const t = (s: string) => Date.parse(`${s.slice(0, 10)}T00:00:00Z`)
  return Math.round((t(iso) - t(today)) / 86_400_000)
}
