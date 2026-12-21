import {
  CORE_FIELDS,
  defaultStageMeta,
  type CountLevel,
  type StageMeta,
} from '@/lib/stage-config'
import { chenSau, lyDoThuTu, theoThuTu, type MucThuTu } from '@/lib/thu-tu-cong-doan'

/**
 * TRANG THÊM CÔNG ĐOẠN — B3 bản vẽ dựng lại Cấu hình công đoạn 21/12/2026 (Q6,
 * khung "Thêm" https://claude.ai/artifact/BYe1dvDsa2fqu72nBHnyNW). Hàm thuần: nút
 * "Thêm công đoạn", câu đỏ dưới ô, nút "Đặt Đứng sau = …" và dải "Sau khi thêm" cùng
 * đọc một chỗ; luật thứ tự là `lyDoThuTu` — chính hàm máy chủ chặn lần cuối.
 */

/** Mã không đặt được: trùng đoạn đường dẫn của trang này (`/cong-doan/moi`). */
export const MA_GIU: readonly string[] = ['moi']

/** Mã tạm cho công đoạn mới khi chưa có mã — chỉ để xếp thử thứ tự. */
const MA_TAM = '__moi'

export type BanThem = {
  label: string
  code: string
  count_level: CountLevel
  /** Đứng ngay sau công đoạn (đang dùng) này. */
  after: string | null
  /** Chỉ công đoạn đếm chi tiết; null = theo mặc định của mã. */
  ap_cho: string[] | null
}

/** Meta gửi lên khi thêm: mặc định của mã + đếm bằng + áp cho (chỉ khi đếm chi tiết). */
export function metaThem(t: BanThem): StageMeta {
  return {
    ...defaultStageMeta(t.code),
    count_level: t.count_level,
    ap_cho: t.count_level === 'part' ? t.ap_cho : null,
  }
}

/** Danh mục sau khi chèn công đoạn mới ngay sau `t.after` (giữ cả công đoạn ngừng dùng). */
export function sauKhiThem(ds: readonly MucThuTu[], t: BanThem): MucThuTu[] {
  const moi: MucThuTu = {
    code: maTrongDai(ds, t),
    label: t.label.trim() || 'Công đoạn mới',
    is_active: true,
    meta: metaThem(t),
  }
  return theoThuTu(
    [...ds, moi],
    chenSau(
      ds.map((s) => s.code),
      moi.code,
      t.after,
    ),
  )
}

/**
 * Mã công đoạn mới trong `sauKhiThem` — để tô ô của nó ở dải "Sau khi thêm". Mã trống
 * hoặc đang trùng một công đoạn có sẵn thì dùng mã tạm: hai mục cùng mã làm luật thứ
 * tự xét nhầm và dải có hai khoá trùng (soi 21/12: gõ "son" vào ô Mã).
 */
export const maTrongDai = (ds: readonly { code: string }[], t: BanThem) =>
  t.code && !ds.some((s) => s.code === t.code) ? t.code : MA_TAM

/** Vì sao chỗ đứng / đếm bằng này không dùng được (null = được) — cùng luật máy chủ. */
export function lyDoThuTuThem(ds: readonly MucThuTu[], t: BanThem): string | null {
  return lyDoThuTu(ds, sauKhiThem(ds, t))
}

/** Vì sao mã chưa dùng được (null = được) — câu đỏ ngay dưới ô Mã. */
export function lyDoMa(
  ds: readonly { code: string; label: string }[],
  code: string,
): string | null {
  if (!code) return 'Mã trống — gõ tên để máy đặt mã'
  if (!/^[a-z0-9_]+$/.test(code)) return 'Mã chỉ gồm chữ thường không dấu, số, gạch dưới'
  if (code.length > 50) return 'Mã dài quá 50 ký tự'
  if (MA_GIU.includes(code))
    return `Mã "${code}" trùng đường dẫn trang Thêm — đổi mã khác`
  const trung = ds.find((s) => s.code === code)
  if (trung) return `Mã "${code}" đã là mã của ${trung.label} — đổi mã khác`
  return null
}

/** Vì sao tên / mã chưa thêm được (null = được). Không xét thứ tự. */
export function lyDoChuaThem(
  ds: readonly { code: string; label: string }[],
  t: BanThem,
): string | null {
  if (!t.label.trim()) return 'Nhập tên công đoạn'
  return lyDoMa(ds, t.code)
}

/**
 * Chỗ đứng gần chỗ đang chọn nhất mà luật thứ tự nhận (nút "Đặt Đứng sau = …" dưới
 * câu đỏ). Xét lần lượt từng bậc xa dần, phía trên trước. null = không chỗ nào được
 * với "Đếm bằng" này — phải đổi Đếm bằng.
 */
export function goiYDungSau(ds: readonly MucThuTu[], t: BanThem): string | null {
  const a = ds.filter((s) => s.is_active)
  let i = a.findIndex((s) => s.code === t.after)
  if (i < 0) i = a.length - 1
  for (let k = 1; k < a.length; k++) {
    for (const j of [i - k, i + k]) {
      if (j < 0 || j >= a.length) continue
      if (!lyDoThuTuThem(ds, { ...t, after: a[j].code })) return a[j].code
    }
  }
  return null
}

const O_NGAN: Record<(typeof CORE_FIELDS)[number], string> = {
  defect: 'Lỗi',
  rework: 'Sửa lại',
  kg: 'Kg',
  worker: 'Người làm',
}

/** "Đạt, Lỗi, Kg, Người làm" — ô trên phiếu mặc định của công đoạn mới (phần gập). */
export function oMacDinh(code: string): string {
  const core = defaultStageMeta(code).core
  return [
    'Đạt',
    ...CORE_FIELDS.filter((f) => core[f] !== 'off').map((f) => O_NGAN[f]),
  ].join(', ')
}
