'use client'

import { coLoi, MUC_DO } from '@/lib/bien-ban-loi'
import { isDraftStatus } from '@/lib/so-da-ghi'
import type { NhomPhieu, SoDaGhiCtx } from './useSoDaGhi'
import { cx, fmt } from './so-da-ghi.shared'

/**
 * BIÊN BẢN LỖI trên Sổ theo ngày (bản vẽ https://claude.ai/artifact/61sckCd7E3HewzPdATuCoH,
 * duyệt Q1–Q7 28/11/2026). Đầu phiếu nói phiếu có bao nhiêu lỗi và biên bản đang ở
 * đâu; dòng lập / huỷ mở NGAY dưới phiếu (cùng lối dòng xác nhận Chốt sổ), không
 * hộp thoại. Số lỗi đếm trên MỌI dòng của phiếu, không theo tab / chip đang lọc —
 * biên bản cũng chụp mọi dòng có lỗi của phiếu.
 */

const dongCuaPhieu = (d: SoDaGhiCtx, docId: string) =>
  d.p.lines.filter((l) => l.doc_id === docId)

/** Phần biên bản ở cột phải đầu phiếu: nhãn số lỗi + link / mã NCR. */
export function NcrDauPhieu({ d, ph }: { d: SoDaGhiCtx; ph: NhomPhieu }) {
  const x = ph.doc
  if (!x) return null
  const lines = dongCuaPhieu(d, x.id)
  const phe = lines.reduce((a, l) => a + l.defect, 0)
  const sua = lines.reduce((a, l) => a + l.rework, 0)
  const tong = phe + sua
  const n = d.ncrOf(x.id)
  const conHieuLuc = n && !n.cancelled_at
  if (tong === 0 && !conHieuLuc) return null
  const nhap = isDraftStatus(x.status)
  // Dòng RIÊNG dưới số phiếu: cột phải đã chật (trạng thái · Ghi thêm · In ·
  // Xoá phiếu) — để chung một dòng thì "Huỷ…" bị cắt mất (soi 28/11).
  return (
    <span className="sx-ncr-l3">
      {tong > 0 && (
        <span className="sx-ncr-loi" title="Lỗi = phế bỏ; sửa = hỏng sửa lại được — biên bản đếm cả hai">
          {[phe ? `${fmt(phe)} lỗi` : null, sua ? `${fmt(sua)} sửa` : null].filter(Boolean).join(" · ")}
        </span>
      )}
      {conHieuLuc ? (
        <>
          <span className="sx-ncr">{n.code}</span>
          <a className="lnk" href={`/print/ncr/${n.id}`} target="_blank" rel="noreferrer">
            In biên bản
          </a>
          <button type="button" className="lnk mut" onClick={() => d.moHuy(n.id)}>
            Huỷ…
          </button>
          {n.doi && (
            <span className="warn">
              {' '}
              · sổ đã đổi sau khi lập (lỗi {fmt(n.doi.truoc)} → {fmt(n.doi.sau)})
            </span>
          )}
        </>
      ) : (
        <>
          {n?.cancelled_at && (
            <span className="mut" title={n.cancel_reason ?? undefined}>
              {' '}
              · <s>{n.code}</s> đã huỷ
            </span>
          )}
          {nhap ? (
            <span className="mut" title="Nháp còn đổi số; biên bản đã ký phải khớp sổ">
              {' '}
              · ghi chính thức phiếu trước rồi mới lập biên bản
            </span>
          ) : (
            <button
              type="button"
              className={cx('lnk', d.lap?.docId === x.id && 'on')}
              onClick={() => d.moLap(x.id)}
              aria-expanded={d.lap?.docId === x.id}
            >
              Lập biên bản lỗi
            </button>
          )}
        </>
      )}
    </span>
  )
}

/** Dòng lập hoặc dòng huỷ biên bản, ngay dưới đầu phiếu. */
export function DongNcr({ d, ph, cols }: { d: SoDaGhiCtx; ph: NhomPhieu; cols: number }) {
  const x = ph.doc
  if (!x) return null
  if (d.lap?.docId === x.id) {
    const lap = d.lap
    const nLoi = dongCuaPhieu(d, x.id).filter(coLoi).length
    return (
      <tr className="cf">
        <td colSpan={cols}>
          <div
            className="sx-cf"
            role="group"
            aria-label={`Lập biên bản lỗi cho ${x.doc_no}`}
          >
            <label className="sx-cf-f">
              Người phát hiện
              <input
                className="sx-cf-in"
                style={{ minWidth: 200 }}
                value={lap.detector}
                maxLength={120}
                onChange={(e) => d.setLap({ ...lap, detector: e.target.value })}
                placeholder="tổ trưởng, QC…"
                autoFocus
              />
            </label>
            <label className="sx-cf-f">
              Mô tả
              <input
                className="sx-cf-in"
                style={{ minWidth: 340 }}
                value={lap.description}
                maxLength={1000}
                onChange={(e) => d.setLap({ ...lap, description: e.target.value })}
                placeholder="lỗi thế nào, do đâu"
              />
            </label>
            <span className="sx-cf-f" role="radiogroup" aria-label="Mức độ">
              Mức độ
              {MUC_DO.map((m) => (
                <label key={m.key} className="sx-cf-r">
                  <input
                    type="checkbox"
                    checked={lap.severity === m.key}
                    onChange={() =>
                      d.setLap({
                        ...lap,
                        severity: lap.severity === m.key ? null : m.key,
                      })
                    }
                  />
                  {m.label}
                </label>
              ))}
            </span>
            <span className="mut">
              Để trống được — mục 4–10 ghi tay trên giấy. Biên bản gồm {fmt(nLoi)} dòng có
              lỗi của {x.doc_no}, số chụp lúc lập.
            </span>
            <span className="sp">
              <button
                type="button"
                className="sx-btn p"
                onClick={() => void d.lapNcr()}
                disabled={d.busy}
                aria-busy={d.busy || undefined}
              >
                {d.busy ? 'Đang lập…' : 'Lập & in'}
              </button>
              <button type="button" className="sx-btn" onClick={() => d.setLap(null)}>
                Thôi
              </button>
            </span>
          </div>
        </td>
      </tr>
    )
  }
  const n = d.ncrOf(x.id)
  if (n && !n.cancelled_at && d.huy?.id === n.id) {
    const huy = d.huy
    return (
      <tr className="cf">
        <td colSpan={cols}>
          <div className="sx-cf" role="group" aria-label={`Huỷ biên bản ${n.code}`}>
            <span>
              Huỷ biên bản <b>{n.code}</b> — không xoá, giữ vết. Lý do
            </span>
            <input
              className="sx-cf-in"
              value={huy.reason}
              maxLength={300}
              onChange={(e) => d.setHuy({ ...huy, reason: e.target.value })}
              placeholder="vd: lập nhầm phiếu"
              aria-label="Lý do huỷ biên bản"
              autoFocus
            />
            <span className="sp">
              <button
                type="button"
                className="sx-btn p"
                onClick={() => void d.huyNcr()}
                disabled={d.busy || huy.reason.trim().length < 3}
              >
                Huỷ biên bản
              </button>
              <button type="button" className="sx-btn" onClick={() => d.setHuy(null)}>
                Thôi
              </button>
            </span>
            {huy.reason.trim().length < 3 && (
              <span className="w">Ghi lý do (ít nhất 3 ký tự) để huỷ</span>
            )}
          </div>
        </td>
      </tr>
    )
  }
  return null
}
