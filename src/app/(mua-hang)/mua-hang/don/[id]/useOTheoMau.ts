import { useMemo } from 'react'
import { oNhapTheoMau, type MauGan } from '@/lib/po-form'
import { laCotTuTao } from '@/lib/po-fields'
import type { PoTemplate } from '@/lib/po-template'
import { GRID_MAX, splitLineFields } from './soan-don'

/**
 * Ô NHẬP CỦA DÒNG theo mẫu đang gắn (0333): ô thuộc bộ cột lên lưới theo thứ tự trên
 * phiếu, ô đã bỏ khỏi phiếu nằm ở Chi tiết dòng. Mỗi cột chung / cột tự tạo thêm vào nới trần lưới
 * một ô (tối đa hai) — thêm cột mà phải mở khay mới gõ được thì coi như chưa thêm.
 */
export function useOTheoMau(t: PoTemplate, mau: MauGan | null | undefined) {
  const cols = mau?.cols
  return useMemo(() => {
    const { hien, an } = oNhapTheoMau(t, cols)
    const them = hien.filter((f) => f.key.startsWith('x_') || laCotTuTao(f.key)).length
    const { grid, detail } = splitLineFields(hien, GRID_MAX + Math.min(them, 2))
    return { gridFields: grid, detailFields: [...detail, ...an] }
  }, [t, cols])
}
