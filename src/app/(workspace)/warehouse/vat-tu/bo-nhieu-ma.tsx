'use client'

import { useEffect, useState } from 'react'
import { api, apiErrorText } from '@/lib/api'
import { usageText, usageTotal, type MaterialUsage } from '@/lib/material-usage'
import { chanNgungDung, lyDoNgungLoi, type ChanNgung } from '@/lib/ngung-dung-ma'
import { HopThoai } from '../_erp/o-nhap'

type Ma = { id: string; code: string; name: string; is_active: boolean }

/** Kết quả đếm chỗ dùng của một mã: số đếm, hoặc câu lỗi khi đếm hỏng. */
type Dem = { usage: MaterialUsage; chan: string[] } | { loi: string }

/**
 * NGỪNG DÙNG / XOÁ NHIỀU MÃ MỘT LƯỢT (15/12/2026 — Kho: "xoá chỉ xoá được 1 vật tư").
 *
 * Cùng luật với hộp một mã (`bo-ma.tsx`), chạy trên từng mã đã tích:
 *   · Đếm chỗ dùng bằng `GET …/usage` từng mã (≤ 50 mã/trang, 5 lượt song song).
 *   · Chưa dùng ở đâu → XOÁ HẲN (`DELETE`).
 *   · Đã dùng → NGỪNG DÙNG với MỘT lý do chung (`lyDoNgungLoi`). Mã đã ngừng sẵn thì bỏ qua.
 *   · Còn trên đơn mua đang chạy / còn tồn (18/12/2026) → GIỮ, không ngừng dùng —
 *     cùng câu chặn `chanNgungDung` máy chủ dùng.
 * Làm lần lượt từng mã; mã nào hỏng thì ghi lại, các mã khác vẫn làm. Không có
 * API hàng loạt mới — service vẫn kiểm quyền + chặn xoá trên từng mã như cũ.
 */
export function BoNhieuMaHop({
  ds,
  onClose,
  onDone,
}: {
  ds: Ma[]
  onClose: () => void
  /** `xoa` = id đã xoá (bỏ khỏi lưới); `cau` = câu báo kết quả. */
  onDone: (xoa: string[], cau: string, loi: boolean) => void
}) {
  const [dem, setDem] = useState<Map<string, Dem>>(new Map())
  const [lyDo, setLyDo] = useState('')
  const [busy, setBusy] = useState(false)
  const [daThu, setDaThu] = useState(false)
  const [loi, setLoi] = useState<string[]>([])

  useEffect(() => {
    let live = true
    const hang = [...ds]
    const chay = async () => {
      for (let m = hang.shift(); m; m = hang.shift()) {
        const id = m.id
        const kq: Dem = await api<{ usage: MaterialUsage; chan: ChanNgung }>(
          `/api/dept/warehouse/materials/${id}/usage`,
        )
          .then((r) => ({ usage: r.usage, chan: chanNgungDung(r.chan) }))
          .catch((e) => ({ loi: apiErrorText(e) }))
        if (!live) return
        setDem((d) => new Map(d).set(id, kq))
      }
    }
    void Promise.all(Array.from({ length: Math.min(5, ds.length) }, chay))
    return () => {
      live = false
    }
  }, [ds])

  const xong = dem.size === ds.length
  const usageOf = (id: string) => {
    const d = dem.get(id)
    return d && 'usage' in d ? d.usage : null
  }
  const xoaDuoc = ds.filter((m) => {
    const u = usageOf(m.id)
    return u != null && usageTotal(u) === 0
  })
  const chanOf = (id: string) => {
    const d = dem.get(id)
    return d && 'chan' in d ? d.chan : []
  }
  const phaiNgung = ds.filter((m) => {
    const u = usageOf(m.id)
    return u != null && usageTotal(u) > 0 && m.is_active && chanOf(m.id).length === 0
  })
  const boQua = ds.filter((m) => {
    const d = dem.get(m.id)
    if (!d) return false
    if ('loi' in d) return true
    return usageTotal(d.usage) > 0 && (!m.is_active || d.chan.length > 0)
  })
  const giu = boQua.filter((m) => chanOf(m.id).length > 0)
  const loiLyDo = lyDoNgungLoi(lyDo)
  const thieuLyDo = phaiNgung.length > 0 && loiLyDo != null
  const soViec = xoaDuoc.length + phaiNgung.length

  async function lam() {
    if (!xong || busy || soViec === 0) return
    setDaThu(true)
    if (thieuLyDo) return
    setBusy(true)
    const daXoa: string[] = []
    let daNgung = 0
    const hong: string[] = []
    for (const m of xoaDuoc) {
      try {
        await api(`/api/dept/warehouse/materials/${m.id}`, { method: 'DELETE' })
        daXoa.push(m.id)
      } catch (e) {
        hong.push(`${m.code}: ${apiErrorText(e)}`)
      }
    }
    for (const m of phaiNgung) {
      try {
        await api(`/api/dept/warehouse/materials/${m.id}/active`, {
          method: 'POST',
          body: { active: false, reason: lyDo.trim() },
        })
        daNgung++
      } catch (e) {
        hong.push(`${m.code}: ${apiErrorText(e)}`)
      }
    }
    const cau = [
      daXoa.length > 0 && `Đã xoá ${daXoa.length} mã`,
      daNgung > 0 && `đã ngừng dùng ${daNgung} mã`,
      hong.length > 0 && `${hong.length} mã không làm được`,
    ]
      .filter(Boolean)
      .join(' · ')
    if (hong.length > 0 && daXoa.length + daNgung === 0) {
      setLoi(hong)
      setBusy(false)
      return
    }
    onDone(
      daXoa,
      hong.length > 0 ? `${cau} — ${hong.join('; ')}` : `${cau}.`,
      hong.length > 0,
    )
  }

  const nhan = (t: string) => (
    <span className="kh-mut" style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase' }}>{t}</span>
  ) // prettier-ignore

  return (
    <HopThoai
      title={`Ngừng dùng / xoá ${ds.length} mã`}
      subtitle={xong ? `${xoaDuoc.length} xoá hẳn · ${phaiNgung.length} ngừng dùng${boQua.length ? ` · ${boQua.length} bỏ qua` : ''}` : `Đang đếm chỗ dùng ${dem.size}/${ds.length} mã…`} // prettier-ignore
      onClose={busy ? () => {} : onClose}
      width={640}
      footer={
        <>
          <span style={{ marginRight: 'auto', fontSize: 12.5 }}>
            {loi.length > 0 ? (
              <span className="kh-stop" role="alert">Không làm được mã nào — {loi.join('; ')}</span>
            ) : thieuLyDo && daThu ? (
              <span className="kh-stop">{loiLyDo}</span>
            ) : xong && soViec === 0 ? (
              <span className="kh-mut">Không còn mã nào để xoá hay ngừng dùng</span>
            ) : null}
          </span>
          <button type="button" className="kh-btn" onClick={onClose} disabled={busy}>
            Thôi
          </button>
          <button
            type="button"
            className="kh-btn p"
            disabled={!xong || busy || soViec === 0}
            aria-disabled={thieuLyDo || undefined}
            onClick={() => void lam()}
          >
            {busy ? 'Đang ghi…' : !xong ? 'Đang đếm…' : `Làm ${soViec} mã`}
          </button>
        </>
      } // prettier-ignore
    >
      <div style={{ maxHeight: 300, overflow: 'auto', border: '1px solid var(--kh-line)' }}>
        <table className="kh-tb" aria-label="Mã đã chọn">
          <thead>
            <tr>
              <th style={{ width: 100 }}>Mã</th>
              <th>Tên vật tư</th>
              <th style={{ width: 210 }}>Sẽ làm</th>
            </tr>
          </thead>
          <tbody>
            {ds.map((m) => {
              const d = dem.get(m.id)
              const u = usageOf(m.id)
              const viec = !d
                ? <span className="kh-mut">đang đếm…</span>
                : 'loi' in d
                  ? <span className="kh-stop" title={d.loi}>bỏ qua — không đếm được</span>
                  : usageTotal(d.usage) === 0
                    ? <b>Xoá hẳn</b>
                    : !m.is_active
                      ? <span className="kh-mut">bỏ qua — đã ngừng dùng</span>
                      : d.chan.length > 0
                        ? <span className="kh-stop" title={d.chan.join(' ')}>giữ — {(d.chan[0][0].toLowerCase() + d.chan[0].slice(1)).split(/\. /)[0]}</span>
                      : <span title={usageText(d.usage)}>Ngừng dùng <span className="kh-mut">· {usageText(d.usage)}</span></span> // prettier-ignore
              return (
                <tr key={m.id} className="d">
                  <td className="kh-ma">{m.code}</td>
                  <td title={m.name}>{m.name}</td>
                  <td title={u ? usageText(u) : undefined}>{viec}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {xong && giu.length > 0 && (
        <div className="kh-hau" style={{ borderLeftColor: 'var(--kh-warn)', background: 'var(--kh-warn-wash)' }}>
          <b>{giu.length} mã giữ lại</b> — còn trên đơn mua chưa nhận xong hoặc còn tồn: ngừng
          dùng là Kho không nhận được hàng. Nhận xong / huỷ dòng / đổi sang mã giữ lại, xuất
          hoặc chuyển tồn trước. Rê chuột lên dòng để xem đơn nào.
        </div>
      )}
      {xong && xoaDuoc.length > 0 && (
        <div className="kh-hau" style={{ borderLeftColor: 'var(--kh-act)', background: 'var(--kh-act-wash)' }}>
          <b>{xoaDuoc.length} mã chưa dùng ở đâu</b> — xoá hẳn khỏi danh mục. <b>Không hoàn tác.</b>{' '}
          Sổ vết vẫn ghi “đã xoá” theo mã.
        </div>
      )}
      {xong && phaiNgung.length > 0 && (
        <>
          <div className="kh-hau" style={{ borderLeftColor: 'var(--kh-stop)', background: 'var(--kh-stop-wash)' }}>
            <b>{phaiNgung.length} mã đã dùng</b> → <b>không xoá được</b> (xoá là mất dấu vết),
            chỉ ngừng dùng: ẩn khỏi ô tìm khi nhập, xuất, soạn đơn mới; tồn và lịch sử giữ
            nguyên. Dùng lại được bất cứ lúc nào.
          </div>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {nhan(`Lý do ngừng dùng · bắt buộc · chung cho ${phaiNgung.length} mã`)}
            <textarea
              className={daThu && thieuLyDo ? 'kh-o need' : 'kh-o'}
              value={lyDo}
              onChange={(e) => setLyDo(e.target.value)}
              rows={2}
              maxLength={300}
              placeholder="vd: trùng mã khác, gộp về mã đó · NCC ngừng sản xuất · đổi quy cách"
            />
          </label>
        </>
      )}
    </HopThoai>
  ) // prettier-ignore
}
