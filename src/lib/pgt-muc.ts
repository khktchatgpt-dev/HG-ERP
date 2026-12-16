import type { DsTab } from './pgt-list'

/**
 * MỤC MENU "Luân chuyển BTP" ↔ TAB của danh sách phiếu (GĐ1·2, 10/12/2026). Bốn
 * mục menu (Phiếu giao · Phiếu nhận · Lịch sử · Chênh lệch) cùng trỏ một trang
 * `/thongke/giao-nhan?muc=…`; tab trên trang ghi lại `muc` để mục sáng luôn khớp
 * tab đang mở (`lib/nav-active`). Thuần, có test.
 */
export type PgtTab = DsTab | 'cho_giao'
// 'chenh' rời đi 12/12/2026: mục "Xử lý chênh" là trang riêng /thongke/giao-nhan/chenh.
export const PGT_MUC = ['giao', 'nhan', 'lich-su'] as const
export type PgtMuc = (typeof PGT_MUC)[number]

/** Tab mở đầu cho một mục menu. */
export const TAB_CUA_MUC: Record<PgtMuc, PgtTab> = {
  giao: 'cho_giao',
  nhan: 'cho_nhan',
  'lich-su': 'tat_ca',
}

/** Tab đang mở thuộc mục menu nào. */
export function mucCuaTab(t: PgtTab): PgtMuc {
  switch (t) {
    case 'cho_giao':
      return 'giao'
    case 'cho_nhan':
    case 'nhan_tre':
    case 'da_giao':
    case 'da_nhan':
      return 'nhan'
    // Tab "Có chênh" là lịch sử phiếu; mục menu "Xử lý chênh" nay là hộp thư
    // dòng chênh riêng (/thongke/giao-nhan/chenh, B3 12/12/2026).
    case 'co_chenh':
    case 'tat_ca':
    case 'dao_huy':
      return 'lich-su'
  }
}

export const laMuc = (s: string | undefined | null): s is PgtMuc =>
  !!s && (PGT_MUC as readonly string[]).includes(s)
