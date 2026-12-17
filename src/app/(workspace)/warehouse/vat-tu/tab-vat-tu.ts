import type { TabMuc } from '../_erp/khung'
import { RO_VT_NHAN, type RoVatTu } from './ro-vat-tu'

/** Thứ tự tab theo VIỆC: chưa kệ → chưa ngưỡng → tất cả (rổ "Chờ Kho rà" bỏ 14/10). */
const THU_TU: RoVatTu[] = ['no_shelf', 'no_min', 'all', 'off']

/** Đường dẫn của tab "Có thể trùng" (17/12/2026) — trang riêng, chung dải tab. */
export const TRUNG_HREF = '/warehouse/vat-tu/trung'

/**
 * DẢI TAB của Danh mục vật tư — dùng chung cho màn danh mục và trang "Có thể
 * trùng". Tab rổ: `chon` có thì bấm là đổi trong màn (màn danh mục), không có
 * thì là link về màn danh mục (trang Có thể trùng).
 *
 * Tab "Có thể trùng" chỉ cho người ngừng dùng / xoá được mã (Q5). Số của nó chỉ
 * bày khi đang đứng ở trang đó (`soTrung`): đếm phải đọc cả danh mục, không tính
 * ở mỗi lượt mở màn danh mục.
 */
export function tabsVatTu({
  ro,
  counts,
  canRetire,
  chon,
  roMacDinh = 'no_shelf',
  soTrung,
}: {
  /** Rổ đang mở; `trung` = đang ở trang Có thể trùng. */
  ro: RoVatTu | 'trung'
  counts: Record<RoVatTu, number>
  canRetire: boolean
  chon?: (id: RoVatTu) => void
  roMacDinh?: RoVatTu
  soTrung?: number
}): TabMuc[] {
  // Q4 (14/10): tab "Ngừng dùng" chỉ hiện khi có mã ngừng (hoặc đang đứng ở đó).
  const ro4: TabMuc[] = THU_TU.filter(
    (id) => id !== 'off' || counts.off > 0 || ro === 'off',
  ).map((id) => ({
    key: id,
    label: RO_VT_NHAN[id],
    on: ro === id,
    ...(chon
      ? { onClick: () => chon(id) }
      : { href: id === roMacDinh ? '/warehouse/vat-tu' : `/warehouse/vat-tu?ro=${id}` }),
    n: counts[id],
    tone: counts[id] > 0 ? 'mut' : undefined,
    mau: 'c-mut',
  }))
  if (!canRetire) return ro4
  return [
    ...ro4,
    {
      key: 'trung',
      label: 'Có thể trùng',
      on: ro === 'trung',
      href: TRUNG_HREF,
      n: soTrung,
      tone: soTrung ? 'warn' : undefined,
      mau: 'c-mut',
    },
  ]
}
