'use client'

import { useState } from 'react'
import { api, apiErrorText } from '@/lib/api'
import {
  docDanExcel,
  themDongNhan,
  type DongNhanNgoai,
  type VatTuNhan,
} from '@/lib/kho-nhap-ngoai-don'
import { HopThoai } from '../../_erp/o-nhap'

type TraGia = {
  materials: VatTuNhan[]
  rows: { material_id: string; on_hand: number; gia_truoc: number | null }[]
}

/**
 * DÁN TỪ EXCEL (bản vẽ 30/11/2026, việc 1): thủ kho chép ba cột Mã · SL · Đơn giá
 * từ sổ tay Excel. Mã đã có trên lưới thì ghi đè SL (một mã một dòng); thiếu đơn
 * giá thì lấy giá lần trước như lúc thêm tay. Mã không có trong danh mục thì nói
 * TẠI CHỖ, phần đọc được vẫn vào lưới — không bắt dán lại cả khối vì một dòng.
 */
export function DanExcel({
  rows,
  setRows,
  onClose,
}: {
  rows: DongNhanNgoai[]
  setRows: (rs: DongNhanNgoai[]) => void
  onClose: (ketQua: string | null) => void
}) {
  const [text, setText] = useState('')
  const [loi, setLoi] = useState<string[]>([])
  const [daDua, setDaDua] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function ap() {
    setDaDua(null)
    const doc = docDanExcel(text)
    if (doc.rows.length === 0) {
      setLoi(
        doc.loi.length
          ? doc.loi
          : ['Chưa đọc được dòng nào — mỗi dòng: Mã ⇥ SL ⇥ Đơn giá'],
      )
      return
    }
    setBusy(true)
    try {
      const codes = [...new Set(doc.rows.map((r) => r.code))]
      const res = await api<TraGia>(
        `/api/dept/warehouse/nhap/tra-gia?codes=${encodeURIComponent(codes.join(','))}`,
      )
      const theoMa = new Map(res.materials.map((m) => [m.code.toUpperCase(), m]))
      const tra = new Map(res.rows.map((r) => [r.material_id, r]))
      let rs = rows
      let them = 0
      const khongCo: string[] = []
      for (const d of doc.rows) {
        const vt = theoMa.get(d.code.toUpperCase())
        if (!vt) {
          khongCo.push(d.code)
          continue
        }
        const t = tra.get(vt.id)
        const r = themDongNhan(rs, vt, t?.on_hand ?? null, t?.gia_truoc ?? null)
        rs = r.rows.map((x, j) =>
          j === r.index
            ? {
                ...x,
                qty: d.qty,
                ...(d.gia != null ? { don_gia: d.gia, tien_go: null } : {}),
              }
            : x,
        )
        them++
      }
      setRows(rs)
      const loiMoi = [
        ...doc.loi,
        ...khongCo.map(
          (c) =>
            `${c}: không có trong danh mục vật tư — xin mã ở Danh mục vật tư rồi dán lại dòng này`,
        ),
      ]
      if (loiMoi.length === 0) onClose(`Đã dán ${them} dòng từ Excel.`)
      else {
        setDaDua(`Đã đưa ${them} dòng vào lưới. Còn ${loiMoi.length} dòng chưa vào:`)
        setLoi(loiMoi)
        setText('')
      }
    } catch (e) {
      setLoi([`Không tra được mã: ${apiErrorText(e)}`])
    } finally {
      setBusy(false)
    }
  }

  return (
    <HopThoai
      title="Dán từ Excel"
      subtitle="Chép ba cột Mã · SL · Đơn giá chưa VAT rồi dán vào ô dưới. Đơn giá để trống thì lấy giá lần trước."
      onClose={() => onClose(null)}
      width={620}
      footer={
        <>
          <button
            type="button"
            className="kh-btn"
            onClick={() => onClose(null)}
            disabled={busy}
          >
            Đóng
          </button>
          <button
            type="button"
            className="kh-btn p"
            onClick={() => void ap()}
            disabled={busy || !text.trim()}
          >
            {busy ? 'Đang tra mã…' : 'Đưa vào lưới'}
          </button>
        </>
      }
    >
      <textarea
        className="kh-o"
        rows={10}
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="Dán dữ liệu từ Excel"
        placeholder={'BAO0630\t200\t5.000\nDCC0018\t40\t850'}
        style={{ width: '100%', fontFamily: 'var(--kh-mono)', height: 'auto' }}
        disabled={busy}
      />
      {daDua && <p style={{ margin: '8px 0 0' }}>{daDua}</p>}
      {loi.length > 0 && (
        <ul
          className="kh-stop"
          role="alert"
          style={{ margin: daDua ? '2px 0 0' : '8px 0 0', paddingLeft: 18 }}
        >
          {loi.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      )}
    </HopThoai>
  )
}
