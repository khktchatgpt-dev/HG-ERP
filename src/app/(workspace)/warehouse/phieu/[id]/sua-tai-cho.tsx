'use client'

import { useState } from 'react'
import { useRouterBao } from '@/lib/tai-trang'
import { api, apiErrorText } from '@/lib/api'
import { docO, soSanhSua, type DongSua } from '@/lib/kho-sua-phieu'
import { HopThoai } from '../../_erp/o-nhap'

const soVn = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 6 })

/**
 * SỬA SỐ LƯỢNG TẠI CHỖ (09/12/2026, chủ dự án: "chỉ có thể đảo phiếu chứ không cho
 * sửa trực tiếp"). Gõ số đúng từng dòng, Lưu là số đổi NGAY trên phiếu này — tồn,
 * "đã về" của đơn mua, giá trị phiếu tự tính lại. Không sinh phiếu đảo / điều
 * chỉnh; số cũ lưu ở tab Lịch sử. Luật so + câu chặn ở `lib/kho-sua-phieu` (cùng
 * hàm máy chủ dùng). Phiếu xuất dùng chung hộp này từ 12/12/2026 (`xuat`).
 */
export function SuaTaiChoSheet({
  docId,
  code,
  xuat = false,
  dong,
  onClose,
}: {
  docId: string
  code: string
  /** Phiếu xuất: tăng số = lấy thêm khỏi kho (kiểm tồn), bớt số = hàng về lại tồn. */
  xuat?: boolean
  dong: DongSua[]
  onClose: () => void
}) {
  const router = useRouterBao()
  const [go, setGo] = useState<Record<string, string>>({})
  const [lyDo, setLyDo] = useState('')
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)
  const { doi, chan } = soSanhSua(dong, go)

  async function luu() {
    if (chan || busy) return
    setBusy(true)
    setLoi(null)
    try {
      await api(`/api/dept/warehouse/docs/${encodeURIComponent(docId)}/sua-so-luong`, {
        method: 'PUT',
        body: {
          lines: doi.map((d) => ({ id: d.id, qty: d.sau })),
          reason: lyDo.trim() || null,
        },
      })
      onClose()
      router.refresh()
    } catch (e) {
      setLoi(apiErrorText(e))
      setBusy(false)
    }
  }

  return (
    <HopThoai
      title={`Sửa số lượng · ${code}`}
      subtitle="Số đổi ngay trên phiếu này · gõ 0 là bỏ dòng · số cũ lưu ở tab Lịch sử"
      onClose={onClose}
      width={680}
      footer={
        <>
          {(loi || chan) && (
            <span
              role={loi ? 'alert' : undefined}
              style={{ marginRight: 'auto', alignSelf: 'center', fontSize: 12 }}
              className={loi ? 'kh-stop' : 'kh-warn'}
            >
              {loi ?? chan}
            </span>
          )}
          <button type="button" className="kh-btn" onClick={onClose}>
            Thôi
          </button>
          <button
            type="button"
            className="kh-btn p"
            aria-disabled={!!chan || busy || undefined}
            onClick={() => void luu()}
          >
            {busy ? 'Đang lưu…' : `Lưu${doi.length ? ` · ${doi.length} dòng đổi` : ''}`}
          </button>
        </>
      }
    >
      <div style={{ maxHeight: 360, overflow: 'auto' }}>
        <table className="kh-in dinh" aria-label="Số lượng từng dòng">
          <thead>
            <tr>
              <th>Mã</th>
              <th>Tên</th>
              <th>ĐVT</th>
              <th className="r">Đang ghi</th>
              <th className="r">Số đúng</th>
            </tr>
          </thead>
          <tbody>
            {dong.map((d) => {
              const n = docO(go[d.id])
              const doiDong = n != null && !Number.isNaN(n) && Math.abs(n - d.qty) > 1e-9
              return (
                <tr key={d.id}>
                  <td>
                    <span className="kh-ma">{d.code}</span>
                  </td>
                  <td>{d.name}</td>
                  <td>{d.unit}</td>
                  <td className="r kh-num">{soVn(d.qty)}</td>
                  <td className="r" style={{ width: 120 }}>
                    <input
                      className="kh-o num"
                      style={{ width: 110, ...(doiDong ? { borderColor: 'var(--kh-act)' } : {}) }} // prettier-ignore
                      inputMode="decimal"
                      placeholder={soVn(d.qty)}
                      value={go[d.id] ?? ''}
                      onChange={(e) => setGo((g) => ({ ...g, [d.id]: e.target.value }))}
                      aria-label={`Số đúng ${d.code}`}
                      disabled={(d.qty_rejected ?? 0) > 0}
                      title={(d.qty_rejected ?? 0) > 0 ? 'Dòng có hàng QC loại — xử bằng phiếu trả NCC' : undefined} // prettier-ignore
                    />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span className="kh-mut" style={{ fontSize: 11, fontWeight: 700 }}>
          LÝ DO · KHÔNG BẮT BUỘC
        </span>
        <input
          className="kh-o"
          value={lyDo}
          onChange={(e) => setLyDo(e.target.value)}
          placeholder={xuat ? 'ví dụ: gõ nhầm 200, thực xuất 20' : 'ví dụ: NCC mang về NK-0236'} // prettier-ignore
          aria-label="Lý do sửa số lượng"
        />
      </label>
      <div className="kh-hau">
        {xuat
          ? 'Tăng số xuất chỉ được khi kho còn đủ hàng; bớt số là hàng về lại tồn.'
          : 'Bớt số chỉ được khi hàng còn trong kho (đã xuất dùng thì thu hồi hoặc sửa phiếu xuất trước).'}{' '}
        Phiếu thuộc kỳ kho đã chốt thì không sửa tại chỗ được.
      </div>
    </HopThoai>
  )
}
