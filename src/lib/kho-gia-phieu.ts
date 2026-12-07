import { dungNxt, giaVnd, kyThang, type DongSo } from './kho-nxt'

/**
 * GIÁ CỦA MỘT PHIẾU KHO — đơn giá / thành tiền từng dòng phiếu nhập, xuất (Kho
 * B1, 07/12/2026; phân tích QBdWFEtUtc83iUiPPNSd2q Q1–Q7, bản vẽ
 * 2YpH4Phja3jtFLcH88VR87 A1–A6). Thuần, có test. Phiếu in, trang phiếu, hai
 * sổ phiếu đều lấy giá qua hàm này — một nguồn số.
 *
 *  · PHIẾU NHẬP: giá trên dòng (lấy từ đơn mua lúc nhận), quy VND, CHƯA VAT (Q4).
 *  · PHIẾU XUẤT: BÌNH QUÂN CẢ THÁNG của tháng chứa ngày phiếu (Q1) — đúng hàm
 *    `dungNxt` của Báo cáo tháng. Tháng đã chốt → đơn giá trong bản chốt
 *    (`warehouse_period_costs`); chưa chốt → TẠM TÍNH, còn đổi khi có phiếu nhập
 *    mới trong tháng. Không ghi vào sổ: tính lúc xem / in.
 *  · PHIẾU ĐẢO: giá của phiếu gốc. Dòng đảo có chép `unit_cost` (đảo phiếu nhập)
 *    thì dùng nó; không có (đảo phiếu xuất) thì bình quân tháng của phiếu GỐC.
 *
 * CHƯA BIẾT GIÁ KHÁC GIÁ 0 (A4): dòng không ra giá để `null`, thành tiền `null`,
 * tổng KHÔNG gồm dòng đó và đếm vào `thieu`.
 */

export type NguonGiaPhieu =
  /** Phiếu nhập: giá trên dòng. */
  | { kieu: 'phieu' }
  /** Bình quân tháng chưa chốt, tính đến ngày `den`. */
  | { kieu: 'tam_tinh'; thang: string; den: string }
  /** Bình quân trong bản chốt tháng. */
  | { kieu: 'chot'; thang: string }
  /** Phiếu đảo — giá của phiếu gốc. */
  | { kieu: 'goc' }

export type GiaDongPhieu = { don_gia: number | null; thanh_tien: number | null }

export type GiaPhieu = {
  /** Theo id dòng sổ (= id dòng phiếu). */
  dong: Map<string, GiaDongPhieu>
  nguon: NguonGiaPhieu
  /** Cộng thành tiền các dòng CÓ giá (đã làm tròn từng dòng — cộng tay khớp phiếu in). */
  tong: number
  /** Số dòng chưa có giá. */
  thieu: number
}

/** Đơn giá bình quân theo mã của một tháng `YYYY-MM`. */
export type GiaThang = {
  thang: string
  chot: boolean
  den: string
  gia: Map<string, number | null>
}

/**
 * Bình quân cả tháng cho mọi mã — bản chốt nếu có, không thì tính từ sổ.
 * `dong` phải gồm mọi dòng sổ tới hết tháng (cần lịch sử cho tồn đầu).
 */
export function giaThang(
  dong: readonly DongSo[],
  thang: string,
  homNay: string,
  chot: ReadonlyMap<string, number | null> | null,
): GiaThang {
  const ky = kyThang(`${thang}-01`)
  // Tháng đang chạy: "tạm tính đến hôm nay"; tháng đã qua chưa chốt: đến cuối tháng.
  const den = homNay < ky.den ? homNay : ky.den
  if (chot) return { thang, chot: true, den: ky.den, gia: new Map(chot) }
  const gia = new Map<string, number | null>()
  for (const r of dungNxt(dong, ky.tu, ky.den)) gia.set(r.material_id, r.don_gia)
  return { thang, chot: false, den, gia }
}

/** Thành tiền một dòng, làm tròn đồng. */
export const thanhTien = (qty: number, donGia: number | null): number | null =>
  donGia == null ? null : Math.round(qty * donGia)

/**
 * Giá từng dòng của phiếu `docId`.
 *
 * `bq(thang)` trả bình quân của tháng đó (service nạp: bản chốt hoặc tính từ sổ);
 * `thangGoc` = tháng của phiếu GỐC khi phiếu này là phiếu đảo.
 */
export function giaPhieu(input: {
  dong: readonly DongSo[]
  docId: string
  bq: (thang: string) => GiaThang
  thangGoc?: string | null
}): GiaPhieu {
  const cua = input.dong.filter((d) => d.doc_id === input.docId)
  const out = new Map<string, GiaDongPhieu>()
  let tong = 0
  let thieu = 0
  const ghi = (d: DongSo, g: number | null) => {
    const tt = thanhTien(d.qty, g)
    out.set(d.id, { don_gia: g, thanh_tien: tt })
    if (tt == null) thieu++
    else tong += tt
  }
  if (cua.length === 0) return { dong: out, nguon: { kieu: 'phieu' }, tong, thieu }

  const dao = cua.some((d) => d.la_dao)
  const thang = cua[0].ngay.slice(0, 7)

  if (dao) {
    const thangGia = input.thangGoc ?? thang
    let bqGoc: GiaThang | null = null
    for (const d of cua) {
      const chep = giaVnd(d)
      if (chep != null) ghi(d, chep)
      else {
        bqGoc ??= input.bq(thangGia)
        ghi(d, bqGoc.gia.get(d.material_id) ?? null)
      }
    }
    return { dong: out, nguon: { kieu: 'goc' }, tong, thieu }
  }

  // Phiếu nhập: mọi dòng đi vào kho.
  if (cua.every((d) => d.direction === 'in')) {
    for (const d of cua) ghi(d, giaVnd(d))
    return { dong: out, nguon: { kieu: 'phieu' }, tong, thieu }
  }

  const b = input.bq(thang)
  for (const d of cua) ghi(d, b.gia.get(d.material_id) ?? null)
  return {
    dong: out,
    nguon: b.chot ? { kieu: 'chot', thang } : { kieu: 'tam_tinh', thang, den: b.den },
    tong,
    thieu,
  }
}

const thangVn = (thang: string) => `T${Number(thang.slice(5, 7))}/${thang.slice(0, 4)}`
const ngayVn = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

/** Câu nguồn giá: "Bình quân T12/2026 · tạm tính đến 07/12". */
export function nhanNguonGia(n: NguonGiaPhieu): string {
  switch (n.kieu) {
    case 'phieu':
      return 'Giá trên phiếu nhập (theo đơn mua), chưa VAT'
    case 'chot':
      return `Giá chốt ${thangVn(n.thang)}`
    case 'tam_tinh':
      return `Bình quân ${thangVn(n.thang)} · tạm tính đến ${ngayVn(n.den)}`
    case 'goc':
      return 'Giá của phiếu gốc'
  }
}

/**
 * Bản GỬI XUỐNG client / bản in (Map không qua được ranh giới server → client):
 * giá theo id dòng, tổng, số dòng thiếu giá, câu nguồn giá, cờ "tạm tính".
 */
export type GiaPhieuHien = {
  dong: Record<string, GiaDongPhieu>
  tong: number
  thieu: number
  nguon: string
  tam_tinh: boolean
}

export function hienGiaPhieu(g: GiaPhieu): GiaPhieuHien {
  return {
    dong: Object.fromEntries(g.dong),
    tong: g.tong,
    thieu: g.thieu,
    nguon: nhanNguonGia(g.nguon),
    tam_tinh: g.nguon.kieu === 'tam_tinh',
  }
}
