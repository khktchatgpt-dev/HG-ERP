'use client'

import { fmt } from './ghi.shared'
import type { GhiCtx } from './useGhi'

/** Số con nêu tên tối đa trên một câu — còn lại gộp "+n chi tiết". */
const TOI_DA = 6

/**
 * DÒNG BÁO TRƯỚC KHI GHI (bản vẽ FWUQk21p4iJwJeBP8oSP4v khung 4, duyệt Q2
 * 11/12/2026): gõ N cụm / bộ thì nói ngay dưới lưới sẽ trừ con nào bao nhiêu
 * theo định mức, con nào sẽ âm. CẢNH BÁO, không chặn — nút Ghi vẫn bấm được
 * (xưởng hàng đi trước sổ). Số từ `seTru` — cùng hàm Tồn BTP "Đầu vào chờ làm".
 */
export function BaoTru({ d }: { d: GhiCtx }) {
  if (!d.baoTru.length) return null
  return (
    <div className="sx-trbox" role="status">
      {d.baoTru.map(({ n, so, tru }) => {
        const am = tru.filter((t) => t.am)
        // Đã âm TRƯỚC lượt này → nêu từng con; mới âm vì lượt này → gộp khi nhiều.
        const amCu = am.filter((t) => t.con_sau + t.tru < -0.0005)
        const amMoi = am.filter((t) => t.con_sau + t.tru >= -0.0005)
        const cha = n.key === 'bo' ? 'bộ' : 'cụm'
        return (
          <p key={n.id}>
            Ghi <b>{fmt(so)}</b> {cha} {n.ten}
            {d.baoTru.length > 1 || d.nhieuMa ? (
              <span className="mut"> ({n.product_code})</span>
            ) : null}{' '}
            sẽ trừ:{' '}
            {tru.slice(0, TOI_DA).map((t, i) => (
              <span key={t.name}>
                {i > 0 && ' · '}
                {t.name} <b>{fmt(t.tru)}</b>
              </span>
            ))}
            {tru.length > TOI_DA && (
              <span className="mut"> · +{tru.length - TOI_DA} chi tiết</span>
            )}
            {am.length > 0 && (
              <>
                {' — '}
                <span className="am">
                  {[
                    ...amCu.map(
                      (t) =>
                        `${t.name} đang thiếu ${fmt(-(t.con_sau + t.tru))}, sau khi ghi thiếu ${fmt(-t.con_sau)}`,
                    ),
                    ...(amMoi.length <= 2
                      ? amMoi.map((t) => `${t.name} sẽ thiếu ${fmt(-t.con_sau)}`)
                      : [
                          `${amMoi.length} chi tiết${amCu.length ? ' khác' : ''} sẽ thiếu`,
                        ]),
                  ].join(' · ')}
                </span>{' '}
                <span className="mut">
                  {amMoi.length > 2 && '(tổ chưa nhận đủ theo phiếu) '}· vẫn ghi được
                </span>
              </>
            )}
          </p>
        )
      })}
    </div>
  )
}
