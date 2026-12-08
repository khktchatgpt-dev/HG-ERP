'use client'

import { coLoi, MUC_DO } from '@/lib/bien-ban-loi'
import { fmt } from '../../dinh-dang'
import type { PhieuCtx } from './usePhieu'

/**
 * BIÊN BẢN LỖI (NCR, 0307) trên trang phiếu — dời từ Sổ theo ngày (gỡ 08/12/2026), luật
 * giữ nguyên bản vẽ 61sckCd7… Q1–Q7: một biên bản một phiếu, gồm mọi dòng có Lỗi / Sửa
 * lại, số CHỤP lúc lập; huỷ có lý do, không xoá; sổ đổi sau khi lập thì nói ra.
 *
 * Nút "Lập biên bản lỗi" nằm ở Action Pane; ở đây là dải tình trạng + dòng lập / huỷ mở
 * ngay dưới đầu phiếu (không hộp thoại).
 */
export function BienBan({ d }: { d: PhieuCtx }) {
  const n = d.ncr
  const hl = d.ncrHieuLuc
  const phe = d.lines.reduce((a, l) => a + l.defect, 0)
  const sua = d.lines.reduce((a, l) => a + l.rework, 0)
  if (phe + sua === 0 && !n && !d.lap) return null

  return (
    <>
      {(hl || n?.cancelled_at || phe + sua > 0) && (
        <div className="sx-note tp-ncr">
          {phe + sua > 0 && (
            <span
              className="sx-ncr-loi"
              title="Lỗi = phế bỏ; sửa = hỏng sửa lại được — biên bản đếm cả hai"
            >
              {[phe ? `${fmt(phe)} lỗi` : null, sua ? `${fmt(sua)} sửa` : null]
                .filter(Boolean)
                .join(' · ')}
            </span>
          )}
          {hl ? (
            <>
              <span className="sx-ncr">{hl.code}</span>
              <a
                className="lnk"
                href={`/print/ncr/${hl.id}`}
                target="_blank"
                rel="noreferrer"
              >
                In biên bản
              </a>
              <button
                type="button"
                className="lnk mut"
                onClick={() => d.moHuy(hl.id)}
                aria-expanded={d.huy?.id === hl.id}
              >
                Huỷ…
              </button>
              {hl.doi && (
                <span className="warn">
                  sổ đã đổi sau khi lập (lỗi {fmt(hl.doi.truoc)} → {fmt(hl.doi.sau)})
                </span>
              )}
            </>
          ) : (
            <>
              {n?.cancelled_at && (
                <span className="mut" title={n.cancel_reason ?? undefined}>
                  <s>{n.code}</s> đã huỷ
                </span>
              )}
              {phe + sua > 0 && !d.lap && (
                <span className="mut">chưa lập biên bản lỗi</span>
              )}
            </>
          )}
        </div>
      )}

      {d.lap && (
        <div
          className="sx-cf tp-cf"
          role="group"
          aria-label={`Lập biên bản lỗi cho ${d.doc.doc_no}`}
        >
          <label className="sx-cf-f">
            Người phát hiện
            <input
              className="sx-cf-in"
              style={{ minWidth: 200 }}
              value={d.lap.detector}
              maxLength={120}
              onChange={(e) => d.setLap({ ...d.lap!, detector: e.target.value })}
              placeholder="tổ trưởng, QC…"
            />
          </label>
          <label className="sx-cf-f">
            Mô tả
            <input
              className="sx-cf-in"
              style={{ minWidth: 340 }}
              value={d.lap.description}
              maxLength={1000}
              onChange={(e) => d.setLap({ ...d.lap!, description: e.target.value })}
              placeholder="lỗi thế nào, do đâu"
            />
          </label>
          <span className="sx-cf-f" role="group" aria-label="Mức độ">
            Mức độ
            {MUC_DO.map((m) => (
              <label key={m.key} className="sx-cf-r">
                <input
                  type="checkbox"
                  checked={d.lap!.severity === m.key}
                  onChange={() =>
                    d.setLap({
                      ...d.lap!,
                      severity: d.lap!.severity === m.key ? null : m.key,
                    })
                  }
                />
                {m.label}
              </label>
            ))}
          </span>
          <span className="mut">
            Để trống được — mục 4–10 ghi tay trên giấy. Biên bản gồm{' '}
            {fmt(d.lines.filter(coLoi).length)} dòng có lỗi của {d.doc.doc_no}, số chụp
            lúc lập.
          </span>
          <span className="sp">
            <button
              type="button"
              className="sx-btn p"
              onClick={() => void d.lapNcr()}
              disabled={d.khoa}
              aria-busy={d.busy || undefined}
            >
              {d.busy ? 'Đang lập…' : 'Lập & in'}
            </button>
            <button type="button" className="sx-btn" onClick={() => d.setLap(null)}>
              Thôi
            </button>
          </span>
        </div>
      )}

      {hl && d.huy?.id === hl.id && (
        <div className="sx-cf tp-cf" role="group" aria-label={`Huỷ biên bản ${hl.code}`}>
          <span>
            Huỷ biên bản <b>{hl.code}</b> — không xoá, giữ vết. Lý do
          </span>
          <input
            className="sx-cf-in"
            value={d.huy.reason}
            maxLength={300}
            onChange={(e) => d.setHuy({ ...d.huy!, reason: e.target.value })}
            placeholder="vd: lập nhầm phiếu"
            aria-label="Lý do huỷ biên bản"
          />
          <span className="sp">
            <button
              type="button"
              className="sx-btn p"
              onClick={() => void d.huyNcr()}
              disabled={d.khoa || d.huy.reason.trim().length < 3}
            >
              Huỷ biên bản
            </button>
            <button type="button" className="sx-btn" onClick={() => d.setHuy(null)}>
              Thôi
            </button>
          </span>
          {d.huy.reason.trim().length < 3 && (
            <span className="w">Ghi lý do (ít nhất 3 ký tự) để huỷ</span>
          )}
        </div>
      )}
    </>
  )
}
