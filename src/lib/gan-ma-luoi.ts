import { cauQuyDoi, type LuuDongBody, type TraMaKq } from './bang-ke-mua-sua'
import {
  NGUON_HO_SO,
  VTL_TT_LABEL,
  type VtlDong,
  type VtlMaDong,
  type VtlVatTu,
} from './vat-tu-theo-lenh'

/**
 * GẮN MÃ NGAY TRÊN LƯỚI của khu Vật tư theo lệnh (bản rà 8 bước 2, duyệt 25/12/2026).
 * Phần thuần: từ một vật tư CHƯA có mã ra các dòng bảng kê phải ghi, thân lời gọi
 * `PATCH /api/dept/supply/bang-ke-mua/[id]` (đúng đường lưu của trang Bảng kê mua — không
 * mở đường ghi mới), và các câu màn phải nói.
 *
 * Một lượt gắn ghi cho MỌI dòng bảng kê của vật tư (dòng của từng sản phẩm dùng chung):
 * số đặt, số về ở khu này tính theo vật tư mức lệnh, gắn riêng một dòng thì vật tư tách
 * đôi. Gắn riêng từng dòng, khai quy đổi vẫn là việc của trang Bảng kê mua.
 */

/** Trần `ap_cho` của máy chủ (`luuDongSchema`). */
export const GAN_MA_AP_TOI_DA = 60

export type DichGanMa =
  | {
      duoc: true
      /** Dòng nhận lời gọi PATCH: dòng của sản phẩm đang xem, không thì dòng đầu. */
      chinh: VtlDong
      /** Các dòng bảng kê còn lại của vật tư — đi vào `ap_cho`. */
      khac: VtlDong[]
      /** Số sản phẩm khác nhau trong các dòng được gắn. */
      soSp: number
      /** Mã máy gợi ý của các dòng (chưa ai chọn) — bày thành lối chọn nhanh. */
      goiY: VtlMaDong[]
    }
  | { duoc: false; lyDo: string }

export const LY_DO_DA_CO_MA = 'Vật tư đã có mã — đổi mã ở Bảng kê mua'
export const LY_DO_HO_SO =
  'Số cần lấy từ định mức hồ sơ sản phẩm — mã khai ở hồ sơ sản phẩm'

/**
 * Vật tư này gắn mã ngay trên lưới được không, và ghi vào những dòng nào.
 * `dong` = dòng bảng kê của lệnh (lọc theo `vt` ở đây); `spDang` = sản phẩm đang xem.
 */
export function dichGanMa(
  v: Pick<VtlVatTu, 'key' | 'ma'>,
  dong: readonly VtlDong[],
  spDang: string | null,
): DichGanMa {
  if (v.ma.length > 0) return { duoc: false, lyDo: LY_DO_DA_CO_MA }
  // Dòng dựng từ định mức hồ sơ không phải dòng bảng kê: ghi vào đó là ghi hồ sơ sản phẩm.
  const bk = dong.filter((d) => d.vt === v.key && d.nguonLoai !== NGUON_HO_SO)
  if (bk.length === 0) return { duoc: false, lyDo: LY_DO_HO_SO }
  if (bk.length - 1 > GAN_MA_AP_TOI_DA)
    return {
      duoc: false,
      lyDo: `Vật tư có ${bk.length} dòng bảng kê, quá một lượt gắn — gắn ở Bảng kê mua`,
    }
  const chinh = bk.find((d) => d.sp_id === spDang) ?? bk[0]
  const goiY: VtlMaDong[] = []
  for (const d of bk)
    for (const m of d.ma) if (m.goiY && !goiY.some((x) => x.id === m.id)) goiY.push(m)
  return {
    duoc: true,
    chinh,
    khac: bk.filter((d) => d.id !== chinh.id),
    soSp: new Set(bk.map((d) => d.sp_id)).size,
    goiY,
  }
}

/** Thân lời gọi gắn MỘT mã cho mọi dòng của vật tư. Dấu "đã rà" giữ nguyên. */
export const bodyGanMa = (
  dich: Extract<DichGanMa, { duoc: true }>,
  maId: string,
): LuuDongBody => ({
  phien_ban: dich.chinh.phienBan,
  them: [maId],
  bo: [],
  ap_cho: dich.khac.map((d) => d.id),
  da_ra: null,
})

/** Lượt vừa gắn — đủ để gỡ lại đúng những dòng đó. */
export type LuotGan = {
  /** Dòng nhận lời gọi lúc gắn. */
  dongId: string
  /** Mọi dòng đã nhận mã (gồm `dongId`). */
  dongIds: string[]
  ma: { id: string; code: string }
  /** Tên vật tư lúc gắn. */
  ten: string
}

/**
 * Thân lời gọi GỠ LẠI lượt vừa gắn. `phienBan` phải là mốc của dòng SAU lượt gắn (đọc từ
 * dữ liệu vừa tải lại), không phải mốc lúc gắn — mốc cũ thì máy chủ từ chối.
 */
export const bodyGoLai = (luot: LuotGan, phienBan: string): LuuDongBody => ({
  phien_ban: phienBan,
  them: [],
  bo: [luot.ma.id],
  ap_cho: luot.dongIds.filter((id) => id !== luot.dongId),
  da_ra: null,
})

/** "6 dòng của 6 sản phẩm" / "2 dòng" / "1 dòng" — phạm vi của lượt gắn. */
export function phamViGanMa(dich: Extract<DichGanMa, { duoc: true }>): string {
  const n = dich.khac.length + 1
  return dich.soSp > 1 ? `${n} dòng của ${dich.soSp} sản phẩm` : `${n} dòng`
}

/**
 * Mã tính theo đơn vị KHÁC đơn vị dòng mà dòng chưa có quy đổi: máy so một đổi một —
 * đúng như trang Bảng kê mua khi ô quy đổi để nguyên số 1. Trả các câu "1 Con = 1 cái"
 * (rỗng = không lệch), để màn nói rõ TRƯỚC khi gắn.
 */
export function lechDvtGanMa(
  ma: Pick<TraMaKq, 'dvt'>,
  dong: readonly Pick<VtlDong, 'dvt' | 'quyDoi' | 'dvtMua'>[],
): string[] {
  const cau = new Set<string>()
  for (const d of dong) {
    if (d.quyDoi != null) continue
    for (const c of cauQuyDoi({ ...d, ma: [] }, [{ dvt: ma.dvt, goiY: false }]))
      cau.add(c)
  }
  return [...cau]
}

/** Sau khi tải lại: vật tư đang chứa dòng vừa gắn (khoá vật tư có thể đã đổi vì gom mã). */
export function vatTuCuaDong(
  vatTu: readonly VtlVatTu[],
  dong: readonly Pick<VtlDong, 'id' | 'vt'>[],
  dongId: string,
): VtlVatTu | null {
  const key = dong.find((d) => d.id === dongId)?.vt
  return (key != null && vatTu.find((v) => v.key === key)) || null
}

/** "Đã gắn NK-0004 cho Tán rút M6x15 · nay: Chưa có đơn". */
export function cauDaGan(luot: LuotGan, nay: Pick<VtlVatTu, 'tt'> | null): string {
  const dau = `Đã gắn ${luot.ma.code} cho ${luot.ten}`
  return nay ? `${dau} · nay: ${VTL_TT_LABEL[nay.tt]}` : dau
}
