/**
 * TỒN — KHẢ DỤNG — ĐANG VỀ của một vật tư lúc người mua tìm mã (27/12/2026). Cùng định
 * nghĩa với màn Kho & tồn: khả dụng = tồn DÙNG ĐƯỢC − phần các lệnh khác còn cần.
 */
export type TonKhiMua = {
  /** material_id → số các lệnh KHÁC đang chạy còn cần. */
  giu: Record<string, number>
  /** material_id → hàng đã đặt, chưa về. */
  ve: Record<
    string,
    { qty: number; eta: string | null; don: string | null; soDon: number }
  >
}

export type SoTon = {
  /** null = vật tư chưa có sổ kho — khác "tồn 0". */
  ton: number | null
  giu: number
  khaDung: number | null
  ve: TonKhiMua['ve'][string] | null
}

export function soTon(
  m: { id: string; on_hand: number | null; qty_ok?: number | null },
  k: TonKhiMua,
): SoTon {
  const giu = k.giu[m.id] ?? 0
  const dungDuoc = m.on_hand == null ? null : (m.qty_ok ?? m.on_hand)
  return {
    ton: m.on_hand,
    giu,
    khaDung: dungDuoc == null ? null : Math.round((dungDuoc - giu) * 1e6) / 1e6,
    ve: k.ve[m.id] ?? null,
  }
}
