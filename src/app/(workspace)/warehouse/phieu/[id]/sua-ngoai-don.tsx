'use client'

import { useState } from 'react'
import { useRouterBao } from '@/lib/tai-trang'
import { api, apiErrorText } from '@/lib/api'
import { HopThoai } from '../../_erp/o-nhap'
import { DieuChinhBang, dongDoi, type DongDc } from './dieu-chinh-bang'

/**
 * SỬA SỐ LƯỢNG PHIẾU NHẬP NGOÀI ĐƠN (04/12/2026) — Mua lẻ tiền mặt, Mua phục vụ
 * sản xuất… Phiếu loại này không có dòng đơn mua nên hộp Sửa phiếu theo đơn không
 * mở được, và Đảo phiếu bị chặn khi hàng đã xuất. Ở đây chỉ ghi PHẦN LỆCH từng
 * vật tư (nhập bổ sung / xuất điều chỉnh), phiếu gốc giữ nguyên làm vết.
 *
 * `DongDc.po_line_id` ở đây mang `material_id` — cùng bảng nhập số đúng, khác khoá.
 */
export function SuaNgoaiDonSheet({
  docId,
  code,
  dong,
  daChinh,
  onClose,
}: {
  docId: string
  code: string
  dong: DongDc[]
  /** Mã các phiếu điều chỉnh đang hiệu lực — "Đang ghi" đã tính cả các lần đó. */
  daChinh: string[]
  onClose: () => void
}) {
  const router = useRouterBao()
  const [go, setGo] = useState<Record<string, string>>({})
  const [lyDo, setLyDo] = useState('')
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)
  const doi = dongDoi(dong, go)

  const why =
    doi.length === 0
      ? 'Chưa đổi số đúng dòng nào'
      : doi.some((d) => Number.isNaN(d.qty))
        ? 'Có ô số đúng đọc không được (số không âm, ví dụ 1.030)'
        : lyDo.trim().length < 3
          ? 'Ghi lý do sửa (sai gì)'
          : null

  async function luu() {
    if (why) return
    setBusy(true)
    setLoi(null)
    try {
      await api(
        `/api/dept/warehouse/docs/${encodeURIComponent(docId)}/dieu-chinh`,
        {
          method: 'POST',
          body: {
            lines: doi.map((d) => ({ material_id: d.po_line_id, qty: d.qty })),
            reason: lyDo.trim(),
          },
        },
      )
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
      subtitle="Phiếu nhập ngoài đơn — ghi đúng phần lệch từng vật tư"
      onClose={onClose}
      width={640}
      footer={
        <>
          {(loi || why) && (
            <span
              style={{ marginRight: 'auto', alignSelf: 'center', fontSize: 12 }}
              className={loi ? 'kh-stop' : 'kh-warn'}
            >
              {loi ?? why}
            </span>
          )}
          <button type="button" className="kh-btn" onClick={onClose}>
            Thôi
          </button>
          <button
            type="button"
            className="kh-btn p"
            disabled={!!why || busy}
            onClick={() => void luu()}
          >
            {busy ? 'Đang lưu…' : 'Ghi phiếu điều chỉnh'}
          </button>
        </>
      }
    >
      <DieuChinhBang
        dong={dong}
        go={go}
        onGo={(id, v) => setGo((g) => ({ ...g, [id]: v }))}
      />
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span className="kh-mut" style={{ fontSize: 11, fontWeight: 700 }}>
          SAI GÌ · BẮT BUỘC
        </span>
        <textarea
          className="kh-o"
          value={lyDo}
          onChange={(e) => setLyDo(e.target.value)}
          rows={2}
          placeholder="ví dụ: thực mua 30 cái, gõ nhầm 300"
          aria-label="Lý do sửa phiếu nhập"
        />
      </label>
      <div className="kh-hau">
        {`Phiếu ${code} giữ nguyên. Ghi thêm phiếu điều chỉnh đúng phần lệch: số đúng NHỎ hơn → phiếu xuất điều chỉnh (chỉ cần tồn còn đủ phần lệch, không cần cả phiếu); LỚN hơn → phiếu nhập bổ sung. Ngày chứng từ là hôm nay.${daChinh.length ? ` Đã điều chỉnh trước: ${daChinh.join(', ')} — cột "Đang ghi" đã tính cả lần đó.` : ''}`}
      </div>
    </HopThoai>
  )
}
