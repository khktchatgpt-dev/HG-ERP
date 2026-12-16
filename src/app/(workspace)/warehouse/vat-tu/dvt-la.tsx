'use client'

import { HopThoai } from '../_erp/o-nhap'

/**
 * Hộp hỏi lại khi gõ ĐVT chưa có trong danh sách (K4). Tách khỏi
 * `VatTuKhoScreen.tsx` 15/12/2026 để màn giữ dưới trần 800 dòng.
 */
export function DvtLaHop({
  unit,
  r,
  soDvt,
  onGiu,
  onDung,
}: {
  unit: string
  r: { code: string; name: string; unit: string }
  /** Số mục trong danh sách đơn vị đang có. */
  soDvt: number
  onGiu: () => void
  onDung: () => void
}) {
  return (
    <HopThoai
      title={`Đơn vị tính “${unit}” chưa có trong danh sách`}
      subtitle={`${r.code} · ${r.name} — đang là “${r.unit}”`}
      onClose={onGiu}
      footer={
        <>
          <button type="button" className="kh-btn" onClick={onGiu}>
            Giữ “{r.unit}”
          </button>
          <button type="button" className="kh-btn p" onClick={onDung}>
            Vẫn dùng “{unit}”
          </button>
        </>
      }
    >
      <p>
        Danh sách đơn vị đang có {soDvt} mục. Gõ sai chính tả thì một mã sẽ mang đơn vị
        khác hẳn các mã cùng loại — phiếu nhập, xuất, tồn đều đếm theo đơn vị này.
      </p>
    </HopThoai>
  )
}
