/**
 * LỘ TRÌNH GỘP MỌI LỆNH ĐANG CHẠY (B4 bản vẽ EQefhMcfPqMFK5B7L6AdUe, duyệt Q4
 * 22/12/2026): "mã nào đi qua công đoạn nào" trên MỘT lưới, nhóm theo lệnh, và chỗ
 * lệnh lệch hồ sơ SP. Thuần — lưới một lệnh và lưới gộp dùng CÙNG `trangThaiO`.
 *
 * ◐ = hồ sơ SP KHAI công đoạn (lib/sp-di-qua, cùng nguồn hồ sơ công đoạn) mà bảng
 * chi tiết của lệnh chưa có (ô "không" / "một phần"). Chiều ngược (lệnh có, hồ sơ
 * chưa khai) không tô: cụm chưa khai đi theo nhóm vật tư, không phải lệch.
 */
import {
  bamO,
  diQua,
  gomTheoMa,
  trangThaiO,
  type DongLt,
  type LoTrinhDong,
  type TrangThaiO,
} from './lo-trinh-sp'
import type { StageConfig } from './stage-config'

/** Ô lệch hồ sơ: hồ sơ có, lệnh chưa (đủ). */
export const lechHoSo = (t: TrangThaiO, hoSoCo: boolean) =>
  hoSoCo && (t === 'khong' || t === 'mot_phan')

export type HangTong = {
  ma: string
  ten: string
  sl: number
  product_id: string | null
  chuaBang: boolean
  /** Trạng thái từng cột theo thứ tự `cfg`. */
  o: TrangThaiO[]
  /** Hồ sơ SP khai đi qua công đoạn từng cột. */
  hs: boolean[]
}

export type DongLenh = {
  id: string
  product_id: string | null
  product_code: string
  product_name: string
  qty: number
  unit: string
}

/** Các hàng (một mã một hàng) của MỘT lệnh. `hoSo` = tập `product_id|công đoạn` khai ở hồ sơ. */
export function hangCuaLenh(
  lines: readonly DongLenh[],
  rows: readonly DongLt[],
  cfg: StageConfig[],
  hoSo: ReadonlySet<string>,
): HangTong[] {
  const pid = new Map<string, string | null>()
  for (const l of lines)
    if (!pid.get(l.product_code)) pid.set(l.product_code, l.product_id)
  return gomTheoMa(
    lines.map((l) => ({ ...l, has_profile: false })),
    rows,
  ).map((h) => {
    const ids = new Set(h.lineIds)
    const rs = rows.filter((r) => ids.has(r.production_order_line_id))
    const p = pid.get(h.ma) ?? null
    return {
      ma: h.ma,
      ten: h.ten,
      sl: h.sl,
      product_id: p,
      chuaBang: h.chuaBang,
      o: cfg.map((s) => trangThaiO(s, rs, cfg)),
      hs: cfg.map((s) => !!p && hoSo.has(`${p}|${s.code}`)),
    }
  })
}

/** Số ô lệch hồ sơ của một hàng. */
export const soLech = (h: Pick<HangTong, 'o' | 'hs'>) =>
  h.o.filter((t, i) => lechHoSo(t, h.hs[i])).length

/**
 * ÁP THEO HỒ SƠ SP trên bản nháp một lệnh: thêm mọi công đoạn hồ sơ khai mà lệnh
 * chưa có, cho các mã `hangs`. Bấm từng ô bằng CÙNG `bamO` lưới dùng, lần lượt trên
 * bản sao đang cập nhật (bấm hai ô một mã liền nhau không được đọc lộ trình cũ).
 * Trả các dòng đổi + số ô đã áp.
 */
export function apTheoHoSo<T extends DongLt>(
  hangs: readonly { lineIds: readonly string[]; hs: readonly boolean[] }[],
  rows: readonly T[],
  cfg: StageConfig[],
  opts: Parameters<typeof bamO<T>>[3] = {},
): { doi: Map<string, LoTrinhDong>; so: number } {
  const cur = rows.map((r) => ({ ...r }))
  const byKey = new Map(cur.map((r) => [r.key, r]))
  const doi = new Map<string, LoTrinhDong>()
  let so = 0
  for (const h of hangs) {
    const ids = new Set(h.lineIds)
    const rs = cur.filter((r) => ids.has(r.production_order_line_id))
    cfg.forEach((s, i) => {
      if (!lechHoSo(trangThaiO(s, rs, cfg), h.hs[i])) return
      const r = bamO(s, rs, cfg, opts)
      if (!r.doi.size) return
      so++
      for (const [k, v] of r.doi) {
        Object.assign(byKey.get(k)!, v)
        doi.set(k, v)
      }
    })
  }
  return { doi, so }
}

/**
 * Số dòng (mã × lệnh) ĐI QUA từng công đoạn — vòng 2 D1/Q1 22/12/2026. Cột "Mã trên
 * lệnh" ở danh sách Công đoạn, chân lưới gộp và lọc "Qua công đoạn" đọc CÙNG hàm này,
 * nên bấm số ra đúng số dòng. Không gồm ô ◐ (hồ sơ có, lệnh chưa).
 */
export function soMaQua(
  lenhs: { hangs: Pick<HangTong, 'o'>[] }[],
  codes: string[],
): { theo: Record<string, number>; tong: number } {
  const theo: Record<string, number> = Object.fromEntries(codes.map((c) => [c, 0]))
  let tong = 0
  for (const l of lenhs)
    for (const h of l.hangs) {
      tong++
      codes.forEach((c, i) => {
        if (diQua(h.o[i])) theo[c]++
      })
    }
  return { theo, tong }
}
