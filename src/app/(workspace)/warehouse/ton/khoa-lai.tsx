'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { api, apiErrorText } from '@/lib/api'
import { docSoVn } from '../_erp/o-nhap'

const fmt = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 })

/**
 * KHOÁ LẠI một lượng đang dùng được (06/12/2026) — mở khoá nhầm ở Hàng chờ, hoặc
 * phát hiện lỗi sau khi hàng đã vào tồn. Trước đây không có đường nào trên màn:
 * phải chạy script. Hàng về kệ hàng khoá và hiện ở Hàng chờ xử lý.
 */
export function KhoaLai({
  materialId,
  binId,
  binCode,
  coToi,
  onXong,
}: {
  materialId: string
  binId: string | null
  binCode: string | null
  /** Lượng dùng được ở kệ này — trần của ô số lượng. */
  coToi: number
  onXong: (cau: string) => void
}) {
  /* Khoá đổi "dùng được" + giá trị của dòng tồn (server tính) — phải nạp lại trang,
     không thì chỉ danh sách kệ ở khung phải đổi, dòng vẫn số cũ (06/12/2026). */
  const router = useRouter()
  const [mo, setMo] = useState(false)
  const [qty, setQty] = useState(String(coToi))
  const [lyDo, setLyDo] = useState('')
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)
  const sl = docSoVn(qty)
  const chan = !(sl > 0)
    ? 'Ghi số lượng'
    : sl > coToi + 1e-6
      ? `Kệ này chỉ có ${fmt(coToi)}`
      : lyDo.trim().length < 3
        ? 'Ghi lý do khoá (ít nhất 3 ký tự)'
        : null

  if (!mo)
    return (
      <button
        type="button"
        className="kh-lnk"
        onClick={() => setMo(true)}
        title="Đưa lượng này về khu chờ — chưa xuất được tới khi mở khoá"
      >
        Khoá
      </button>
    )

  const ghi = async () => {
    if (chan || busy) return
    setBusy(true)
    setLoi(null)
    try {
      const r = await api<{ code: string }>('/api/dept/warehouse/hang-cho/khoa', {
        method: 'POST',
        body: { material_id: materialId, bin_id: binId, qty: sl, reason: lyDo.trim() },
      })
      setMo(false)
      router.refresh()
      onXong(`${r.code}: khoá ${fmt(sl)} ở ${binCode ?? 'kệ này'} — về kệ hàng khoá, xem ở Hàng chờ xử lý`) // prettier-ignore
    } catch (e) {
      setLoi(apiErrorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="tm-khoa"
      onSubmit={(e) => {
        e.preventDefault()
        void ghi()
      }}
    >
      <input
        className="kh-o num"
        inputMode="decimal"
        value={qty}
        onChange={(e) => setQty(e.target.value)}
        aria-label="Số lượng khoá"
        style={{ width: 80 }}
      />
      <input
        className="kh-o"
        value={lyDo}
        onChange={(e) => setLyDo(e.target.value)}
        placeholder="Lý do — đi theo lô"
        aria-label="Lý do khoá"
        maxLength={500}
        style={{ flex: 1, minWidth: 0 }}
      />
      <button type="button" className="kh-btn" onClick={() => setMo(false)}>
        Thôi
      </button>
      <button
        type="submit"
        className="kh-btn p"
        aria-disabled={!!chan || busy || undefined}
      >
        {busy ? 'Đang ghi…' : 'Khoá'}
      </button>
      {(loi || chan) && (
        <span className={loi ? 'kh-stop' : 'kh-mut'} role={loi ? 'alert' : undefined}>
          {loi ?? `Chưa khoá được: ${chan}`}
        </span>
      )}
    </form>
  )
}
