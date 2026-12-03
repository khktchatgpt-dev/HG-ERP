'use client'

import Link from 'next/link'
import { soNgayTreMoc } from '@/lib/lsx-don-tre'
import { viecCuaDon, type ViecKey } from '@/lib/lsx-viec-can-lam'
import { isPoStatus, PO_STATUS_LABEL } from '@/lib/po-status'
import { conLai, lopDon, ngay, tienTheoLoai } from './lenh.shared'
import type { LenhCtx } from './useLenh'

const NGAN: Record<ViecKey, string> = {
  qua_hen: 'quá hẹn',
  se_tre: 'sẽ trễ',
  chua_hen: 'chưa hẹn',
  chua_gui: 'chưa gửi',
  chua_giao: 'chưa giao ai',
}

const COT: { w?: number; label: string; r?: boolean }[] = [
  { w: 180, label: 'Đơn' },
  { label: 'Nhà cung cấp' },
  { w: 90, label: 'Trạng thái' },
  { w: 170, label: 'Hẹn về' },
  { w: 112, label: 'Về kho (dòng)', r: true },
  { w: 110, label: 'Phụ trách' },
  { w: 130, label: 'Giá trị', r: true },
  { w: 170, label: 'Cần làm' },
]

/**
 * LƯỚI ĐƠN MUA & LỊCH VỀ — mỗi đơn một hàng, cột "Cần làm" nói thẳng đơn này
 * đang vướng gì (cùng `viecCuaDon` với dải Việc cần làm). Chân lưới có tiền cộng
 * RIÊNG từng loại tiền và nói rõ không gồm gì.
 */
export function LuoiDon({ d, canEdit }: { d: LenhCtx; canEdit: boolean }) {
  const { lsx, today, moc } = d
  const thieuGia = lsx.pos.some((p) => p.unpriced_lines > 0)
  return (
    <div className="ln-gw">
      <table className="ln-g">
        <colgroup>
          {COT.map((c) => (
            <col key={c.label} style={c.w ? { width: c.w } : undefined} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {COT.map((c) => (
              <th key={c.label} className={c.r ? 'r' : undefined}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {d.dons.length === 0 ? (
            <tr className="empty">
              <td colSpan={COT.length}>
                {lsx.pos.length === 0 ? (
                  <>
                    Chưa có đơn mua nào gắn với lệnh này, nên chưa ai đang lo mua cho nó.
                    {canEdit && (
                      <>
                        {' · '}
                        <Link className="lnk" href={`/mua-hang/don/moi?lsx=${lsx.id}`}>
                          Soạn đơn cho lệnh này
                        </Link>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    Không có đơn nào khớp bộ lọc hiện tại (lệnh có {lsx.pos.length} đơn).
                    {' · '}
                    <button type="button" className="lnk" onClick={d.boLoc}>
                      Bỏ lọc
                    </button>
                  </>
                )}
              </td>
            </tr>
          ) : (
            d.dons.map((p) => {
              const con = conLai(p.expected_at, today)
              const lech = soNgayTreMoc(p.expected_at, moc)
              const viec = viecCuaDon(p, moc)
              const xong = p.line_count - p.lines_missing
              return (
                <tr key={p.id}>
                  <td>
                    <Link className="ma" href={`/mua-hang/don/${p.id}`}>
                      {p.code}
                    </Link>
                    {p.supplier_doc_no?.trim() && p.supplier_doc_no !== p.code && (
                      <span className="mono mut"> ĐH {p.supplier_doc_no}</span>
                    )}
                    {p.shared && (
                      <span
                        className="mut"
                        title={`Đơn mua chung, mua hộ cả ${p.shared_with.join(', ')} — tiền và tiến độ không thuộc riêng lệnh này`}
                      >
                        {' '}
                        mua chung
                      </span>
                    )}
                  </td>
                  <td title={p.supplier_name}>{p.supplier_name}</td>
                  <td className={lopDon(p)}>
                    {isPoStatus(p.status) ? PO_STATUS_LABEL[p.status] : p.status}
                  </td>
                  <td>
                    {p.expected_at ? (
                      <>
                        <span className="mono">{ngay(p.expected_at)}</span>
                        {con != null &&
                          con < 0 &&
                          p.status !== 'received' &&
                          p.status !== 'cancelled' && (
                            <span className="st-x"> quá {-con}n</span>
                          )}
                        {viec.includes('se_tre') && lech != null && (
                          <span className="st-w"> sau mốc VT {lech}n</span>
                        )}
                      </>
                    ) : p.status === 'received' || p.status === 'cancelled' ? (
                      <span className="em">—</span>
                    ) : (
                      <span className="st-w">chưa hẹn</span>
                    )}
                  </td>
                  <td className="r">
                    {p.line_count > 0 ? (
                      <>
                        {xong}/{p.line_count}
                        <span className="bar" aria-hidden="true">
                          <i
                            style={{
                              width: `${Math.round((xong / p.line_count) * 100)}%`,
                            }}
                          />
                        </span>
                      </>
                    ) : (
                      <span className="em">–</span>
                    )}
                  </td>
                  <td className="mut">
                    {p.assignee_name ?? <span className="st-w">chưa giao</span>}
                  </td>
                  <td className="r">
                    {p.amount.toLocaleString('vi-VN', {
                      maximumFractionDigits: p.currency === 'VND' ? 0 : 2,
                    })}
                    {p.currency !== 'VND' && ` ${p.currency}`}
                    {p.unpriced_lines > 0 && (
                      <span
                        className="st-w"
                        title={`${p.unpriced_lines} dòng chưa có giá — số này là tạm tính`}
                      >
                        {' '}
                        ·{p.unpriced_lines}!
                      </span>
                    )}
                  </td>
                  <td className={viec.length > 0 ? 'st-w' : 'em'}>
                    {viec.length > 0 ? viec.map((k) => NGAN[k]).join(' · ') : '—'}
                  </td>
                </tr>
              )
            })
          )}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={6}>
              Cộng {d.dons.length}
              {d.dons.length !== lsx.pos.length && `/${lsx.pos.length}`} đơn
              <span className="sub">
                {' '}
                · cộng riêng từng loại tiền, không quy đổi; chưa gồm đơn đã huỷ
                {thieuGia && ' và dòng chưa có giá (số TẠM TÍNH, đừng dùng duyệt chi)'}
              </span>
            </td>
            <td className="r" colSpan={2}>
              {tienTheoLoai(d.dons)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
