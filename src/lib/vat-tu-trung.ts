/**
 * NHẬN DIỆN MÃ VẬT TƯ CÓ THỂ TRÙNG — tab "Có thể trùng" của Danh mục vật tư Kho
 * (17/12/2026, bản vẽ https://claude.ai/artifact/GRHDLPDJdwrGHUiM9t7C3o, duyệt Q1–Q5).
 *
 * Thuần, không chạm DB — client và server dùng chung, có test.
 *
 * Hai tầng (Q1):
 *  · `ten`  — TÊN + QUY CÁCH giống hệt sau khi bỏ dấu, hoa thường, khoảng trắng,
 *    ký tự lạ; "*" / "×" coi như "x"; "Viít" coi như "Vít". Phải gồm quy cách: đo
 *    17/12 nếu chỉ so tên thì 15 nhóm bao bì cùng tên khác kích thước (Hộp chân 3L
 *    670x255x65 ≠ 680x125x65), đều có tồn, bị gọi nhầm là trùng.
 *  · `co`   — CÙNG LOẠI + CÙNG CỠ: chữ đầu của tên (vít, bulông…) + cỡ đầu tiên
 *    trong tên (6x30). Chỉ là gợi ý — "Bulon 6x50" có 8 mã khác tai, khác màu.
 */

import { nod, sureKey } from './material-key'

export type TangTrung = 'ten' | 'co'

export type MaTrungVao = {
  id: string
  code: string
  name: string
  spec: string | null
  unit: string
  group_name: string | null
  created_at: string
}

/** Chuẩn hoá có giữ khoảng trắng — "*" / "×" thành "x", gõ đúp chữ i ("viít") về một. */
const chuan = (s: string) =>
  nod(s)
    .replace(/\s*[*×]\s*/g, 'x')
    .replace(/(\d)\s*x\s*(\d)/g, '$1x$2')
    .replace(/\bvi+t\b/g, 'vit')
    .replace(/\bbu\s*lon(g)?\b/g, 'bulong')
    .replace(/\s+/g, ' ')
    .trim()

/**
 * Khoá tầng `ten`: `sureKey` (lib/material-key — CÙNG khoá chặn trùng lúc tạo mã:
 * bung 7M/XT, bỏ "màu", đuôi ly) của tên và của quy cách, sau khi đổi "*"/"×" ra
 * "x" và "viít" ra "vít" (sureKey để "10*34" khác "10x34"). KHÔNG gồm nhóm vật
 * tư như lúc tạo: đo 17/12 có 26/100 nhóm trùng nằm ở hai nhóm khác nhau — chính
 * vì chặn theo nhóm nên chúng lọt; màn bày cảnh báo "khác nhóm vật tư" để người quyết.
 */
export function khoaTen(name: string, spec: string | null): string {
  return `${sureKey(chuan(name))}|${sureKey(chuan(spec ?? ''))}`
}

/** Khoá tầng `co`: chữ đầu + cỡ đầu tiên trong tên. `null` khi tên không có cỡ. */
export function khoaCo(name: string): string | null {
  const n = chuan(name)
  const co = n.match(/\d+(?:[.,]\d+)?(?:x\d+(?:[.,]\d+)?)+/)
  if (!co) return null
  const dau = n.split(' ')[0].replace(/[^a-z0-9]/g, '')
  if (!dau || /^\d/.test(dau)) return null
  return `${dau}|${co[0].replace(',', '.')}`
}

export const khoaTheoTang = (tang: TangTrung, m: MaTrungVao) =>
  tang === 'ten' ? khoaTen(m.name, m.spec) : khoaCo(m.name)

export type NhomTrung<T extends MaTrungVao = MaTrungVao> = {
  key: string
  /** Tên bày ở đầu nhóm — tên của mã tạo sớm nhất. */
  ten: string
  rows: T[]
}

/**
 * Gom mã theo khoá của tầng, chỉ giữ nhóm ≥ 2 mã. Nhóm xếp theo tên (a → z),
 * mã trong nhóm theo ngày tạo rồi theo mã — thứ tự ổn định cho phân trang.
 */
export function gomNhom<T extends MaTrungVao>(tang: TangTrung, ds: T[]): NhomTrung<T>[] {
  const by = new Map<string, T[]>()
  for (const m of ds) {
    const k = khoaTheoTang(tang, m)
    if (!k) continue
    const arr = by.get(k)
    if (arr) arr.push(m)
    else by.set(k, [m])
  }
  const out: NhomTrung<T>[] = []
  for (const [key, rows] of by) {
    if (rows.length < 2) continue
    rows.sort(
      (a, b) => a.created_at.localeCompare(b.created_at) || a.code.localeCompare(b.code),
    )
    out.push({ key, ten: rows[0].name, rows })
  }
  return out.sort((a, b) => a.key.localeCompare(b.key))
}

/** Tìm trong nhóm: khớp mã hoặc tên (không dấu) của BẤT KỲ mã nào trong nhóm. */
export function locNhom<T extends MaTrungVao>(
  ds: NhomTrung<T>[],
  q: string,
): NhomTrung<T>[] {
  const t = chuan(q)
  if (!t) return ds
  return ds.filter((g) =>
    g.rows.some((m) => chuan(m.code).includes(t) || chuan(m.name).includes(t)),
  )
}

/** Số liệu một mã cần để gợi ý "nên giữ" và "nếu bỏ". */
export type SoMa = {
  /** Tồn cả kho (on_hand). null = đọc tồn hỏng. */
  ton: number | null
  /** Số dòng đơn mua. */
  po: number
  /** Tổng chỗ dùng (`usageTotal`) — 0 = xoá hẳn được. null = đếm hỏng. */
  dung: number | null
}

/**
 * Mã NÊN GIỮ (Q4: chỉ đánh dấu, không tự tích mã khác): tồn nhiều nhất → nhiều
 * dòng đơn mua nhất → tạo sớm nhất → mã nhỏ nhất.
 */
export function nenGiu<T extends MaTrungVao>(
  rows: T[],
  so: (m: T) => SoMa,
): string | null {
  if (rows.length === 0) return null
  const xep = [...rows].sort((a, b) => {
    const sa = so(a)
    const sb = so(b)
    return (
      (sb.ton ?? 0) - (sa.ton ?? 0) ||
      sb.po - sa.po ||
      a.created_at.localeCompare(b.created_at) ||
      a.code.localeCompare(b.code)
    )
  })
  return xep[0].id
}

/** Bỏ mã này thì ra sao — cùng luật hộp Ngừng dùng / xoá (`usageTotal`). */
export type NeuBo = 'xoa' | 'ngung' | 'ket' | 'chua_ro'

export function neuBo(s: SoMa): NeuBo {
  if (s.dung == null) return 'chua_ro'
  if (s.dung === 0) return 'xoa'
  return (s.ton ?? 0) > 0 ? 'ket' : 'ngung'
}

/** Câu cảnh báo ở đầu nhóm — máy chỉ báo, người dùng quyết. */
export function canhBaoNhom<T extends MaTrungVao>(
  rows: T[],
  so: (m: T) => SoMa,
): string[] {
  const out: string[] = []
  const dvt = [...new Set(rows.map((m) => m.unit.trim().toLowerCase()))]
  if (dvt.length > 1) {
    const hien = [...new Set(rows.map((m) => m.unit.trim()))]
    out.push(`ĐVT khác nhau: ${hien.join(' / ')}`)
  }
  if (new Set(rows.map((m) => m.group_name ?? '')).size > 1) out.push('khác nhóm vật tư')
  const coTon = rows.filter((m) => (so(m).ton ?? 0) > 0).length
  if (coTon >= 2) out.push(`${coTon} mã cùng còn tồn — bỏ mã nào thì tồn mã đó nằm lại`)
  return out
}
