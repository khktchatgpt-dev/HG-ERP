'use client'

import { khopGiu, type CheDoGiu, type NguoiKho } from '@/lib/kho-phu-trach'

/**
 * Người Kho giữ phiếu — bản Ô CHỌN của `LocGiu` cho thanh lọc một dòng của sổ
 * phiếu (07/12/2026, chủ dự án chọn "gập thanh lọc"). Dải nút `LocGiu` ăn
 * 300–400px; ô chọn giữ nguyên số đếm và bật màu khi đang lọc theo người, nên
 * chế độ "Của tôi" mặc định vẫn nhìn thấy được.
 */
export function ChonGiu({
  giuCuaDon,
  nguoi,
  meId,
  cheDo,
  onDoi,
}: {
  /** Người giữ của từng phiếu trong tập đã lọc các trục khác. */
  giuCuaDon: readonly (readonly string[])[]
  nguoi: readonly NguoiKho[]
  meId: string
  cheDo: CheDoGiu
  onDoi: (c: CheDoGiu) => void
}) {
  if (nguoi.length === 0) return null
  const laNguoiKho = nguoi.some((n) => n.id === meId)
  const dem = (c: CheDoGiu) => giuCuaDon.filter((g) => khopGiu(g, c, meId)).length
  const cacMuc: { k: CheDoGiu; t: string }[] = [
    ...(laNguoiKho ? [{ k: 'toi', t: 'Của tôi' }] : []),
    ...nguoi.filter((n) => n.id !== meId).map((n) => ({ k: n.id, t: n.name })),
    { k: 'tat_ca', t: 'Mọi người giữ' },
  ]
  return (
    <select
      value={cheDo}
      className={cheDo !== 'tat_ca' ? 'on' : undefined}
      aria-label="Người Kho giữ phiếu"
      title="Phiếu thuộc nhóm vật tư người này phụ trách"
      style={{ maxWidth: 200 }}
      onChange={(e) => onDoi(e.target.value as CheDoGiu)}
    >
      {cacMuc.map((o) => (
        <option key={o.k} value={o.k}>
          {o.t} ({dem(o.k).toLocaleString('vi-VN')})
        </option>
      ))}
    </select>
  )
}
