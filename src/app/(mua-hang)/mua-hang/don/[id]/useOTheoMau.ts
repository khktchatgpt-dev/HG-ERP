import { useMemo } from 'react'
import { oNhapTheoMau, type MauGan } from '@/lib/po-form'
import { laCotTuTao } from '@/lib/po-fields'
import type { Line } from '../_lib/po-line'
import type { PoTemplate } from '@/lib/po-template'
import { GRID_MAX, splitLineFields } from './soan-don'
import { oTrong } from './thay-doi'

/**
 * Ô NHẬP CỦA DÒNG theo mẫu đang gắn (0333): ô thuộc bộ cột lên lưới theo thứ tự trên
 * phiếu, ô đã bỏ khỏi phiếu nằm ở Chi tiết dòng. Mỗi cột chung / cột tự tạo thêm vào nới trần lưới
 * một ô (tối đa hai) — thêm cột mà phải mở khay mới gõ được thì coi như chưa thêm.
 *
 * Sửa đơn đã duyệt (29/12/2026, chủ dự án: "không có cột Vật liệu"): cột Vật liệu, cùng
 * các cột mà cả đơn bỏ trống (`goc` = dòng lúc bấm Sửa), nhường chỗ cho khung thay đổi để cột
 * Thành tiền không trôi khỏi màn; vẫn sửa được ở Chi tiết dòng.
 */
export function useOTheoMau(
  t: PoTemplate,
  mau: MauGan | null | undefined,
  goc: Line[] | null = null,
) {
  const cols = mau?.cols
  return useMemo(() => {
    const { hien, an } = oNhapTheoMau(t, cols)
    const them = hien.filter((f) => f.key.startsWith('x_') || laCotTuTao(f.key)).length
    const { grid, detail } = splitLineFields(hien, GRID_MAX + Math.min(them, 2))
    const xuong = goc ? grid.filter((f) => f.label === 'Vật liệu' || oTrong(f, goc)) : []
    return {
      gridFields: xuong.length ? grid.filter((f) => !xuong.includes(f)) : grid,
      detailFields: [...xuong, ...detail, ...an],
    }
  }, [t, cols, goc])
}
