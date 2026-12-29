'use client'

import type { ReactNode } from 'react'
import { fmtMoney, roundMoney } from '@/lib/po-line'
import { HAI_GIA, lineAmount } from '../_lib/po-line'
import { fmtNum } from './don-chung-tu.shared'
import { HaiGiaXem } from './hai-gia'
import { ViewCell } from './o-dong'
import { dongDaBo } from './thay-doi'
import { laNgoaiTe } from './ty-gia-don'
import type { DonCtx } from './useDonChungTu'

/** Giá trị của bản đang chạy, gạch ngang nằm trên giá trị mới trong cùng ô. */
export function Cu({ children }: { children: ReactNode }) {
  return <s className="bdh-cu">{children}</s>
}

/** Dòng đã bỏ vẫn đứng ở chỗ cũ, gạch ngang; "Lấy lại" trả về đúng số đang chạy. */
export function DongDaBo({
  d,
  truoc,
  coSp,
  coNhan,
}: {
  d: DonCtx
  truoc: number
  coSp: boolean
  coNhan: boolean
}) {
  if (!d.adjusting) return null
  const { template, header } = d
  const haiCot = !!HAI_GIA[template]
  return dongDaBo(d.lines, d.goc)
    .filter((x) => x.truoc === truoc)
    .map(({ l }) => (
      <tr key={l.po_line_id} className="bdh-bo">
        <td className="k-c-k" />
        <td />
        {coSp && <td>{l.for_product}</td>}
        <td>
          <span className="bdh-bo-ten">
            <span title={l.name}>
              {l.code ? `${l.code} · ` : ''}
              {l.name}
            </span>
            <button
              type="button"
              aria-label={`Lấy lại ${l.name}`}
              onClick={() =>
                d.setLines((ls) => [...ls.slice(0, truoc), l, ...ls.slice(truoc)])
              }
            >
              Lấy lại
            </button>
          </span>
        </td>
        {d.gridFields.map((f) => (
          <td key={f.key} className={f.kind === 'text' ? undefined : 'k-r num'}>
            <ViewCell f={f} l={l} template={template} />
          </td>
        ))}
        <td>{l.unit}</td>
        {coNhan && <td />}
        <td className="k-r num">{fmtNum(Number(l.qty) || 0)}</td>
        <td className="k-r num">
          {haiCot ? (
            <HaiGiaXem theo="dvt" l={l} template={template} currency={header.currency} />
          ) : (
            fmtNum(Number(l.price) || 0)
          )}
        </td>
        {haiCot && (
          <td className="k-r num">
            <HaiGiaXem theo="dv2" l={l} template={template} currency={header.currency} />
          </td>
        )}
        {laNgoaiTe(header) && <td />}
        <td className="k-r num">
          {fmtMoney(
            roundMoney(lineAmount(template, l), header.currency),
            header.currency,
          )}
        </td>
        {d.nhieuLenh && <td />}
        <td>{l.note}</td>
      </tr>
    ))
}
