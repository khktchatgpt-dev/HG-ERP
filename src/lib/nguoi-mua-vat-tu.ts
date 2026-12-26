import type { DongVe } from './che-do-vat-tu'
import { givenNames } from './po-list-labels'
import type { HangVt } from './vat-tu-san-pham'
import {
  demVtl,
  NGUON_HO_SO,
  type VtlDonCuaVt,
  type VtlKetQua,
  type VtlVatTu,
} from './vat-tu-theo-lenh'

/**
 * NGƯỜI MUA của vật tư trong một lệnh (bản rà 8 bước 4, duyệt 25/12/2026:
 * https://claude.ai/artifact/MX2ddoNwuoPuRqWy1Gnraj) — thuần, có test.
 *
 * KHÔNG có bảng phân công: "của ai" đọc từ đơn mua.
 *   · Một ĐƠN là của người phụ trách đơn (người được giao; đơn cũ thì người lập) — đúng
 *     luật "đơn của ai" của trang đơn mua, nên người thấy đơn ở đây cũng là người dời hẹn,
 *     sửa đơn được ở đó.
 *   · Một VẬT TƯ là của người phụ trách ĐƠN GẦN NHẤT đã đặt nó cho lệnh (đơn đã gửi trước,
 *     chưa có đơn gửi nào thì đơn nháp) — cùng cách chọn với cột "Nhà cung cấp gần nhất".
 *     Chưa có đơn nào thì chưa ai nhận: nằm ở "Chưa ai".
 * Mỗi hàng thuộc đúng MỘT người (hoặc "Chưa ai"), nên số của từng người cộng với "Chưa
 * ai" luôn bằng tổng.
 *
 * Ở chế độ Hàng về mỗi dòng là một vật tư trên một đơn: dòng là của người phụ trách ĐƠN
 * ĐÓ — đơn của ai người đó đôn, dù vật tư sau này có người khác đặt thêm.
 */

/** Giá trị của ô chọn / tham số `?mua=` cho hàng chưa có người mua. */
export const CHUA_AI = 'chua_ai'
export const CHUA_AI_LABEL = 'Chưa ai'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Tham số `?mua=` hợp lệ: id một người, hoặc `chua_ai`; còn lại coi như không lọc. */
export const muaHopLe = (s: string | null | undefined): string | null =>
  s && (s === CHUA_AI || UUID.test(s)) ? s : null

export type NguoiMua = { id: string; ten: string }

const moiTruoc = (a: VtlDonCuaVt, b: VtlDonCuaVt) =>
  b.ngay.localeCompare(a.ngay) || b.po_code.localeCompare(a.po_code)

/** Người mua của vật tư: người phụ trách đơn gần nhất; null = chưa có đơn nào ghi người. */
export function nguoiMuaCua(v: Pick<VtlVatTu, 'don'>): NguoiMua | null {
  const co = v.don.filter((d) => !!d.nguoiId)
  const d =
    co.filter((x) => !x.nhap).sort(moiTruoc)[0] ??
    co.filter((x) => x.nhap).sort(moiTruoc)[0]
  return d?.nguoiId ? { id: d.nguoiId, ten: d.nguoi || 'Không rõ tên' } : null
}

/** Khoá người mua của một vật tư / một đơn: id, hoặc `chua_ai`. */
export const khoaMuaVt = (v: Pick<VtlVatTu, 'don'>): string =>
  nguoiMuaCua(v)?.id ?? CHUA_AI
export const khoaMuaDon = (d: Pick<VtlDonCuaVt, 'nguoiId'>): string =>
  d.nguoiId || CHUA_AI

/** Lọc hàng vật tư theo người mua; `mua` null = không lọc. */
export const locNguoiMua = (ds: HangVt[], mua: string | null): HangVt[] =>
  mua ? ds.filter((h) => khoaMuaVt(h.v) === mua) : ds

/** Lọc dòng Hàng về theo người phụ trách đơn; `mua` null = không lọc. */
export const locNguoiMuaVe = (ds: DongVe[], mua: string | null): DongVe[] =>
  mua ? ds.filter((r) => khoaMuaDon(r.don) === mua) : ds

/** Một lựa chọn của ô "Người mua": `khoa` là id hoặc `chua_ai`; `n` là số hàng của người đó. */
export type NguoiDem = { khoa: string; ten: string; n: number }

/**
 * Gom theo người: nhiều hàng nhất đứng trước, "Chưa ai" luôn cuối (chỉ có khi còn hàng
 * chưa ai nhận). Tổng `n` bằng đúng số phần tử đưa vào.
 */
function gomNguoi(ds: { id: string | null; ten: string | null }[]): NguoiDem[] {
  const theo = new Map<string, NguoiDem>()
  let chuaAi = 0
  for (const x of ds) {
    if (!x.id) {
      chuaAi += 1
      continue
    }
    const cu = theo.get(x.id)
    if (cu) cu.n += 1
    else theo.set(x.id, { khoa: x.id, ten: x.ten || 'Không rõ tên', n: 1 })
  }
  const out = [...theo.values()].sort(
    (a, b) => b.n - a.n || a.ten.localeCompare(b.ten, 'vi'),
  )
  if (chuaAi > 0) out.push({ khoa: CHUA_AI, ten: CHUA_AI_LABEL, n: chuaAi })
  return out
}

/** Số hàng vật tư của từng người mua trên một tờ. */
export const demNguoiMua = (ds: HangVt[]): NguoiDem[] =>
  gomNguoi(
    ds.map((h) => {
      const n = nguoiMuaCua(h.v)
      return { id: n?.id ?? null, ten: n?.ten ?? null }
    }),
  )

/** Số dòng Hàng về của từng người phụ trách đơn. */
export const demNguoiMuaVe = (ds: DongVe[]): NguoiDem[] =>
  gomNguoi(ds.map((r) => ({ id: r.don.nguoiId ?? null, ten: r.don.nguoi ?? null })))

/**
 * Tên GỌI để bày trong cột hẹp ("Nga", "Huy"); hai người trùng tên gọi thì cả hai bày họ
 * tên đầy đủ (`givenNames`). `nguoi` là mọi người có mặt trên các đơn của lệnh.
 */
export function tenGoiNguoiMua(
  nguoi: { id: string; ten: string }[],
): ReadonlyMap<string, string> {
  const mot = new Map<string, string>()
  for (const n of nguoi) if (!mot.has(n.id)) mot.set(n.id, n.ten)
  return givenNames([...mot].map(([id, name]) => ({ id, name })))
}

/** Mọi người phụ trách có mặt trên đơn của các vật tư — đầu vào của `tenGoiNguoiMua`. */
export function nguoiTrenDon(vatTu: Pick<VtlVatTu, 'don'>[]): NguoiMua[] {
  const out = new Map<string, NguoiMua>()
  for (const v of vatTu)
    for (const d of v.don)
      if (d.nguoiId && !out.has(d.nguoiId))
        out.set(d.nguoiId, { id: d.nguoiId, ten: d.nguoi || 'Không rõ tên' })
  return [...out.values()]
}

/**
 * Kết quả của lệnh THU VỀ PHẦN CỦA MỘT NGƯỜI MUA — cho màn Tổng quan: chỉ vật tư của
 * người đó, chỉ dòng bảng kê của các vật tư ấy, và số của từng sản phẩm đếm lại bằng đúng
 * `demVtl` mà bản không lọc dùng. `soDongGoc` giữ số dòng trước khi lọc, để màn phân biệt
 * "sản phẩm chưa có số cần" với "người này không có vật tư nào ở sản phẩm này".
 */
export function kqTheoNguoiMua<K extends Pick<VtlKetQua, 'sp' | 'dong' | 'vatTu'>>(
  kq: K,
  mua: string | null,
): K {
  if (!mua) return kq
  const vatTu = kq.vatTu.filter((v) => khoaMuaVt(v) === mua)
  const vtBy = new Map(vatTu.map((v) => [v.key, v]))
  const dong = kq.dong.filter((d) => vtBy.has(d.vt))
  const sp = kq.sp.map((s) => {
    const cua = dong.filter((d) => d.sp_id === s.id)
    const dem = demVtl(cua.map((d) => vtBy.get(d.vt)!))
    return {
      ...s,
      soDongGoc: s.soDong,
      soDong: cua.length,
      soBk: cua.filter((d) => d.nguonLoai !== NGUON_HO_SO).length,
      loc: dem.loc,
      thieu: dem.thieu,
    }
  })
  return { ...kq, vatTu, dong, sp }
}
