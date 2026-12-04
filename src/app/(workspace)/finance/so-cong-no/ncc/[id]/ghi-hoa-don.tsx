'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { api, apiErrorText } from '@/lib/api'
import {
  chanChon,
  chanGhi,
  chuanKyHieu,
  chuanSoHd,
  nhacDang,
  nhanHd,
  phieuDoiHd,
  type PhieuChon,
} from '@/lib/hoa-don-ncc'
import { money } from '../../bang-tinh.shared'

/**
 * THANH GHI HOÁ ĐƠN — hiện khi Kế toán đã tích phiếu ở sổ một NCC (bản vẽ
 * XrJg473jDFvKXHZfKAX6vA bản 2, bảng 4). Một lượt = một hoá đơn cho mọi phiếu
 * đã chọn. Tổng tiền đã chọn (gồm VAT, trừ phiếu đảo của chính các phiếu đó) bày
 * để so với tổng trên tờ hoá đơn — không gõ tiền (Q7). Mọi câu chặn / nhắc nằm
 * NGAY trên thanh; luật ở `lib/hoa-don-ncc` — chung với máy chủ.
 */
export function GhiHoaDon({
  ds,
  tong,
  onBo,
  onXong,
}: {
  /** Phiếu nhập đã tích (đã gộp theo phiếu). */
  ds: PhieuChon[]
  /** Tổng gồm VAT theo tiền tệ + phần phiếu đảo đã trừ. */
  tong: { currency: string; amount: number; dao: number }[]
  onBo: (docIds: string[]) => void
  onXong: (msg: string) => void
}) {
  const router = useRouter()
  const [kyHieu, setKyHieu] = useState('')
  const [so, setSo] = useState('')
  const [ngay, setNgay] = useState('')
  const [doiHd, setDoiHd] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)

  const symbol = chuanKyHieu(kyHieu)
  const no = chuanSoHd(so)
  const chan = chanGhi({ ds, symbol, no, date: ngay || null })
  const chanLuaChon = chanChon(ds)
  // Câu chặn bày TẠI CHỖ khi đã có gì để nói: lượt chọn sai, hoặc đã gõ số mà thiếu ngày.
  // "Ghi số hoá đơn" lúc ô còn trống thì không tô đỏ — chỉ là nút chưa bấm được.
  const chanBay = chanLuaChon ?? (no ? chan : null)
  const nhac = no ? nhacDang(symbol, no) : null
  const doi = no ? phieuDoiHd(ds, { symbol, no }) : []
  const canDoi = doi.length > 0 && !doiHd
  const nccTen = ds[0]?.supplier_name
  const deuCoHd = ds.length > 0 && ds.every((d) => d.invoice)

  async function gui(xoa = false) {
    if (busy) return
    setBusy(true)
    setLoi(null)
    try {
      const r = await api<{ count: number; label: string | null }>(
        '/api/dept/accounting/hoa-don-phieu-nhap',
        {
          method: 'POST',
          body: {
            doc_ids: ds.map((d) => d.doc_id),
            symbol: xoa ? null : symbol,
            no: xoa ? null : no,
            date: xoa ? null : ngay || null,
            ghi_de: xoa || doiHd,
          },
        },
      )
      onXong(
        r.label
          ? `Đã ghi hoá đơn ${r.label} ngày ${ngay.split('-').reverse().join('/')} cho ${r.count} phiếu.`
          : `Đã gỡ hoá đơn khỏi ${r.count} phiếu.`,
      )
      setKyHieu('')
      setSo('')
      setNgay('')
      setDoiHd(false)
      router.refresh()
    } catch (e) {
      setLoi(apiErrorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="bt-ghi" role="group" aria-label="Ghi hoá đơn cho các phiếu đã chọn">
      <b>Đã chọn {ds.length} phiếu nhập</b>
      {tong.map((t) => (
        <span key={t.currency}>
          · cộng <b>{money(t.amount, t.currency)}</b>
          {t.currency !== 'VND' ? ` ${t.currency}` : ''}{' '}
          <span className="mut">
            (gồm VAT{t.dao ? `, đã trừ đảo ${money(t.dao, t.currency)}` : ''})
          </span>
        </span>
      ))}
      <span className="mut">— so với tổng trên tờ hoá đơn</span>
      <label className="bt-lbl" htmlFor="hd-ky">
        Ký hiệu
      </label>
      <input
        id="hd-ky"
        className="bt-input"
        style={{ width: 90 }}
        maxLength={20}
        placeholder="1C26TMT"
        value={kyHieu}
        disabled={busy}
        onChange={(e) => setKyHieu(e.target.value)}
        onBlur={() => setKyHieu(chuanKyHieu(kyHieu) ?? '')}
      />
      <label className="bt-lbl" htmlFor="hd-so">
        Số
      </label>
      <input
        id="hd-so"
        className="bt-input"
        style={{ width: 100 }}
        maxLength={30}
        placeholder="00001207"
        value={so}
        disabled={busy}
        onChange={(e) => setSo(e.target.value)}
        onBlur={() => setSo(chuanSoHd(so) ?? '')}
      />
      <label className="bt-lbl" htmlFor="hd-ngay">
        Ngày
      </label>
      <input
        id="hd-ngay"
        className="bt-input"
        type="date"
        style={{ width: 140 }}
        value={ngay}
        disabled={busy}
        onChange={(e) => setNgay(e.target.value)}
      />
      <button
        type="button"
        className="bt-btn p"
        disabled={busy || !!chan || canDoi}
        onClick={() => void gui()}
        title={chan ?? (canDoi ? 'Xác nhận đổi hoá đơn ở dòng dưới' : undefined)}
      >
        {busy ? 'Đang ghi…' : `Ghi hoá đơn cho ${ds.length} phiếu`}
      </button>
      {deuCoHd && (
        <button
          type="button"
          className="bt-btn"
          disabled={busy}
          onClick={() => void gui(true)}
        >
          Gỡ hoá đơn
        </button>
      )}
      <button
        type="button"
        className="bt-btn"
        disabled={busy}
        onClick={() => onBo(ds.map((d) => d.doc_id))}
      >
        Bỏ chọn
      </button>

      {chanBay && (
        <span className="loi">
          {chanBay}
          {chanLuaChon &&
            ds.some((d) => d.supplier_id !== ds[0].supplier_id) &&
            nccTen && (
              <button
                type="button"
                className="more"
                onClick={() =>
                  onBo(
                    ds
                      .filter((d) => d.supplier_id !== ds[0].supplier_id)
                      .map((d) => d.doc_id),
                  )
                }
              >
                Chỉ giữ phiếu {nccTen}
              </button>
            )}
          {!chanLuaChon && !ngay && no && (
            <button
              type="button"
              className="more"
              onClick={() => document.getElementById('hd-ngay')?.focus()}
            >
              Tới ô Ngày
            </button>
          )}
        </span>
      )}
      {!chan && doi.length > 0 && (
        <span className="nhac">
          {doi.map((d) => d.doc_code).join(', ')} đang mang hoá đơn{' '}
          {doi[0].invoice ? nhanHd(doi[0].invoice) : ''}. Ghi sẽ đổi sang{' '}
          {no ? nhanHd({ symbol, no }) : ''}.
          <button
            type="button"
            className="more"
            onClick={() => onBo(doi.map((d) => d.doc_id))}
          >
            Bỏ {doi.length} phiếu đó khỏi lựa chọn
          </button>
          <label style={{ marginLeft: 10 }}>
            <input
              type="checkbox"
              checked={doiHd}
              onChange={(e) => setDoiHd(e.target.checked)}
            />{' '}
            vẫn đổi (ghi vết)
          </label>
        </span>
      )}
      {!chan && nhac && <span className="nhac">{nhac}</span>}
      {loi && <span className="loi">{loi}</span>}
    </div>
  )
}
