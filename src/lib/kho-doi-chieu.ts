/**
 * ĐỐI CHIẾU VỚI ĐƠN LÚC GHI SỔ PHIẾU NHẬP (11/12/2026 — bản vẽ
 * https://claude.ai/artifact/Vooh3uMGPUkzUAfX7mGJTV, chủ dự án duyệt Q1–Q6).
 *
 * Trước: dòng nhận dư bị chặn, Kho phải bấm chữ cam nhỏ dưới ô để mở hộp lý do,
 * MỘT lý do + MỘT lựa chọn tính tiền cho cả phiếu. Đo 11/12: 0 mã có dung sai
 * > 0, nên dư 1 con cũng chặn. Nay (chép Odoo "Create backorder?" + SAP MIGO
 * quyết theo dòng):
 *
 *  - Q1 Bấm Ghi sổ mà có dòng DƯ ngoài dung sai → hộp "Đối chiếu với đơn". Chỉ
 *    thiếu thì ghi thẳng.
 *  - Q2 Mỗi dòng dư chọn tính tiền / không — KHÔNG điền sẵn (giữ quyết 07/12).
 *  - Q3 Mỗi dòng dư một lý do, chọn trong `LY_DO_DU`, "Khác" thì gõ.
 *  - Q6 Dòng thiếu chỉ để biết; giao bù / chốt thiếu là việc Cung ứng.
 *
 * Thuần, client + server dùng chung: màn dựng hộp và câu chặn, máy chủ dựng ghi
 * chú phiếu + dấu lý do trên dòng sổ bằng CÙNG hàm.
 */

export const LY_DO_DU = [
  { key: 'ncc_chay_du', label: 'NCC chạy dư' },
  { key: 'can_theo_cuon', label: 'Cân theo cuộn' },
  { key: 'giao_bu', label: 'NCC giao bù đợt trước' },
  { key: 'dat_sai_so', label: 'Đơn đặt sai số' },
  { key: 'khac', label: 'Khác…' },
] as const

export type LyDoDuKey = (typeof LY_DO_DU)[number]['key']

/** Lựa chọn của Kho cho một dòng dư. `free` null = chưa chọn (không điền sẵn). */
export type ChonDu = { free: boolean | null; ly_do: LyDoDuKey | ''; khac: string }

export const CHON_DU_TRONG: ChonDu = { free: null, ly_do: '', khac: '' }

/** Gửi lên máy chủ — một mục cho mỗi dòng đơn nhận dư ngoài dung sai. */
export type DuGui = { po_line_id: string; free: boolean; reason: string }

/** Chữ lý do của một lựa chọn — "Khác" lấy chữ gõ; chưa đủ thì rỗng. */
export function lyDoChu(c: ChonDu): string {
  if (c.ly_do === '') return ''
  if (c.ly_do === 'khac') return c.khac.trim()
  return LY_DO_DU.find((x) => x.key === c.ly_do)?.label ?? ''
}

type DongDu = { po_line_id: string; code: string | null; name: string }

/**
 * Dòng dư đầu tiên còn thiếu lựa chọn — câu chặn ở chân hộp nói đúng dòng đó
 * và thiếu gì. null = đủ, ghi sổ được.
 */
export function kiemChonDu(
  du: readonly DongDu[],
  chon: Readonly<Record<string, ChonDu>>,
): { po_line_id: string; message: string } | null {
  for (const d of du) {
    const c = chon[d.po_line_id] ?? CHON_DU_TRONG
    const thieu = [
      c.free == null ? 'phần dư' : null,
      c.ly_do === '' ? 'lý do' : c.ly_do === 'khac' && c.khac.trim() === '' ? 'chữ lý do' : null, // prettier-ignore
    ].filter(Boolean)
    if (thieu.length)
      return {
        po_line_id: d.po_line_id,
        message: `${d.code ?? d.name} chưa chọn ${thieu.join(' và ')}`,
      }
  }
  return null
}

/** Payload gửi máy chủ — chỉ gọi khi `kiemChonDu` đã null. */
export function duGui(
  du: readonly DongDu[],
  chon: Readonly<Record<string, ChonDu>>,
): DuGui[] {
  return du.map((d) => {
    const c = chon[d.po_line_id] ?? CHON_DU_TRONG
    return { po_line_id: d.po_line_id, free: c.free === true, reason: lyDoChu(c) }
  })
}

/** Dấu lý do dư trên dòng sổ — phiếu in (bước 2) đọc lại bằng `docLyDoDu`. */
export const DAU_LY_DO_DU = '[Lý do dư]'

export const ghiChuLyDoDu = (note: string | null | undefined, reason: string): string =>
  [note?.trim(), `${DAU_LY_DO_DU} ${reason.trim()}`].filter(Boolean).join(' · ')

export function docLyDoDu(note: string | null | undefined): string | null {
  if (!note) return null
  const i = note.indexOf(DAU_LY_DO_DU)
  if (i < 0) return null
  return (
    note
      .slice(i + DAU_LY_DO_DU.length)
      .split(' · ')[0]
      .trim() || null
  )
}

/**
 * KHỐI "CHÊNH LỆCH SO VỚI ĐƠN" trên phiếu in nhập (B2, Q5): một hàng cho mỗi
 * dòng đơn có dư hoặc thiếu trên phiếu. Không dư không thiếu thì không có hàng —
 * và phiếu nào không có hàng nào thì không in khối.
 */
export type ChenhLech = {
  ma: string
  dvt: string
  /** Còn phải nhận lúc lập phiếu. */
  con: number
  /** Thực nhập lần này (gồm QC loại). */
  nhan: number
  du: number
  /** Còn chờ NCC giao — Kho không chốt thiếu (Q6). */
  thieu: number
  /** Chỉ khi dư: true = phần dư tính tiền. null = không dư. */
  tinh_tien: boolean | null
  /** Tiền phần dư (dư × đơn giá) khi tính tiền và biết giá; null = không in số. */
  tien: number | null
  ly_do: string | null
}

const EPS_CL = 1e-9

export function dongChenhLech(x: {
  ma: string
  dvt: string
  con: number
  nhan: number
  khong_tien: boolean
  don_gia: number | null
  ly_do: string | null
}): ChenhLech | null {
  const du = x.nhan - x.con > EPS_CL ? x.nhan - x.con : 0
  const thieu = x.con - x.nhan > EPS_CL ? x.con - x.nhan : 0
  if (du === 0 && thieu === 0) return null
  const tinh = du > 0 ? !x.khong_tien : null
  return {
    ma: x.ma,
    dvt: x.dvt,
    con: x.con,
    nhan: x.nhan,
    du,
    thieu,
    tinh_tien: tinh,
    tien: tinh && x.don_gia != null ? du * x.don_gia : null,
    ly_do: du > 0 ? x.ly_do : null,
  }
}

/**
 * Lý do dư của phiếu CŨ (trước 11/12/2026: một lý do cho cả phiếu, nằm ở ghi chú
 * phiếu dạng "[Nhận vượt] lý do · phần dư NCC không tính tiền").
 */
export function lyDoDuPhieuCu(docNote: string | null | undefined): string | null {
  if (!docNote) return null
  const i = docNote.indexOf('[Nhận vượt] ')
  if (i < 0) return null
  return (
    docNote
      .slice(i + '[Nhận vượt] '.length)
      .replace(' · phần dư NCC không tính tiền', '')
      .trim() || null
  )
}

/**
 * Khối chênh lệch từ dòng sổ của phiếu đã ghi. `con` lấy từ `duCuaPhieu` (chỉ
 * dòng ĐẦU của mỗi dòng đơn có số); thực nhập cộng mọi dòng cùng dòng đơn.
 */
export function chenhLechPhieu(
  lines: readonly {
    id: string
    po_line_id: string | null
    material_code: string
    material_unit: string
    qty: number
    qty_rejected?: number
    note?: string | null
  }[],
  con: (lineId: string) => { con: number | null; khong_tien: boolean; la_du_khong_tien: boolean } | undefined, // prettier-ignore
  donGia: (lineId: string) => number | null,
  docNote?: string | null,
): ChenhLech[] {
  const nhan = new Map<string, number>()
  const lyDo = new Map<string, string>()
  const giaCua = new Map<string, number>()
  for (const l of lines) {
    if (!l.po_line_id) continue
    nhan.set(l.po_line_id, (nhan.get(l.po_line_id) ?? 0) + l.qty + (l.qty_rejected ?? 0))
    const r = docLyDoDu(l.note)
    if (r && !lyDo.has(l.po_line_id)) lyDo.set(l.po_line_id, r)
    const d = con(l.id)
    const g = donGia(l.id)
    // Giá phần dư = giá dòng tính tiền (dòng dư không tiền mang giá 0).
    if (g != null && !d?.la_du_khong_tien && !giaCua.has(l.po_line_id)) giaCua.set(l.po_line_id, g) // prettier-ignore
  }
  const cu = lyDoDuPhieuCu(docNote)
  const out: ChenhLech[] = []
  for (const l of lines) {
    const d = l.po_line_id ? con(l.id) : undefined
    if (!l.po_line_id || d?.con == null) continue
    const row = dongChenhLech({
      ma: l.material_code,
      dvt: l.material_unit,
      con: d.con,
      nhan: nhan.get(l.po_line_id) ?? 0,
      khong_tien: d.khong_tien,
      don_gia: giaCua.get(l.po_line_id) ?? null,
      ly_do: lyDo.get(l.po_line_id) ?? cu,
    })
    if (row) out.push(row)
  }
  return out
}
