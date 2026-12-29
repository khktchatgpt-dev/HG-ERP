'use client'

import { signed } from './don-chung-tu.shared'
import { NguyenNhanField } from './nguyen-nhan'
import { canhBaoDoi, cauDoiDong, type DoiO } from './thay-doi'
import type { AdjChange } from '@/lib/po-adjust'
import type { DonCtx } from './useDonChungTu'

/**
 * KHUNG BÊN PHẢI khi sửa đơn đã duyệt (29/12/2026, bản vẽ được chọn): đã đổi gì và vì sao,
 * đứng cạnh bảng suốt lúc sửa. Thay hộp "Áp dụng điều chỉnh" từng hiện sau khi bấm Lưu.
 */
export function KhungThayDoi({
  d,
  dong,
  dau,
}: {
  d: DonCtx
  dong: AdjChange[]
  dau: DoiO[]
}) {
  const { header, dateEdit, notifyWho } = d
  const n = dong.length + dau.length
  const canNguyenNhan = dong.length > 0 || !!d.adjPlan?.headerChanges
  const coHang = (d.p.rangBuoc?.dongCoHang.length ?? 0) > 0
  const oDong = [...d.gridFields, ...d.detailFields]
  const cau = (c: AdjChange) => {
    if (c.kind === 'removed') return ['Bỏ khỏi đơn']
    const l = d.lines[c.no - 1]
    if (c.kind === 'added')
      return [
        `Thêm ${l.qty === '' ? '' : Number(l.qty).toLocaleString('vi-VN')} ${l.unit}`,
      ]
    const goc = d.goc.find((x) => x.po_line_id === c.line_id)
    return goc ? cauDoiDong(l, goc, oDong) : []
  }
  return (
    <aside className="sdm-kp" aria-label="Thay đổi">
      <section>
        <h2>{n > 0 ? `${n} thay đổi` : 'Thay đổi'}</h2>
        {n === 0 ? (
          'Chưa có thay đổi nào.'
        ) : (
          <ul>
            {dong.map((c) => {
              const chenh = c.amount_after - c.amount_before
              return (
                <li key={`${c.kind}-${c.line_id ?? c.no}`}>
                  <b title={c.name}>{c.name || c.code || 'Dòng mới'}</b>
                  {chenh !== 0 && <em>{signed(chenh, header.currency)}</em>}
                  {cau(c).map((x) => (
                    <span key={x}>{x}</span>
                  ))}
                </li>
              )
            })}
            {dau.map((x) => (
              <li key={x.o}>
                <b>{x.ten}</b>
                <span title={`${x.cu} → ${x.moi}`}>
                  {x.cu || 'trống'} → {x.moi || 'trống'}
                </span>
                {canhBaoDoi(x.o, coHang) && <small>{canhBaoDoi(x.o, coHang)}</small>}
                {x.o === 'expectedAt' && dateEdit.changed && (
                  <input
                    aria-label="Lý do dời hẹn"
                    placeholder="Lý do dời, không bắt buộc"
                    value={d.editReason}
                    onChange={(e) => d.setEditReason(e.target.value)}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      {canNguyenNhan && (
        <section id="vi-sao-sua">
          <h2>Vì sao sửa</h2>
          <NguyenNhanField d={d} bao={d.nnBao} />
          <p>
            Lưu là áp dụng ngay, không duyệt lại.
            {notifyWho && ` Báo cho ${notifyWho}.`}
          </p>
        </section>
      )}
    </aside>
  )
}
