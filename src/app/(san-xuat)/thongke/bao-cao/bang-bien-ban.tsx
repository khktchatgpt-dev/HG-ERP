'use client'

import { useState } from 'react'
import {
  khopTim,
  MUC_DO,
  NCR_CHIPS,
  NCR_TRANG_THAI_LABEL,
  pct,
  type NcrBaoCaoRow,
} from '@/lib/bien-ban-loi'
import { phieuHref } from '@/lib/phieu-da-ghi'
import { cx, dm, fmt } from './bao-cao.shared'
import type { BaoCaoCtx } from './useBaoCao'

/**
 * TAB "BIÊN BẢN LỖI" (bản vẽ https://claude.ai/artifact/3vDLL5jpJLzDiGJL9RaZpQ,
 * duyệt Q1–Q8 28/11/2026) — "kỳ này có những biên bản lỗi nào, cái nào sổ đã đổi,
 * phiếu lỗi nào chưa lập?". Theo ngày phát hiện, kỳ + tổ của màn Báo cáo; mỗi
 * biên bản một dòng, phiếu lỗi chưa lập đứng cuối (Q5). Số = số chụp lúc lập.
 */
export function BangBienBan({ d }: { d: BaoCaoCtx }) {
  const rows = d.p.bien_ban
  const [chip, setChip] = useState<(typeof NCR_CHIPS)[number]['id']>('all')
  const [tim, setTim] = useState('')
  const quaTim = rows.filter((r) => khopTim(r, tim))
  const test = NCR_CHIPS.find((c) => c.id === chip)!.test
  const shown = quaTim.filter(test)
  const nBb = rows.filter((r) => r.kind === 'ncr').length
  const nHieuLuc = rows.filter(
    (r) => r.trang_thai === 'hieu_luc' || r.trang_thai === 'doi',
  ).length
  const nHuy = rows.filter((r) => r.trang_thai === 'huy').length
  const nChua = rows.length - nBb

  return (
    <div className="sx-grid">
      <div className="sx-hc" role="group" aria-label="Lọc biên bản lỗi">
        {NCR_CHIPS.map((c) => {
          const n = quaTim.filter(c.test).length
          return (
            <button
              key={c.id}
              type="button"
              className={cx(
                'c',
                chip === c.id && 'on',
                n === 0 && 'z',
                c.id === 'chua' && n > 0 && 'warn',
              )}
              aria-pressed={chip === c.id}
              onClick={() => setChip(c.id)}
            >
              {c.label} <b className="num">{fmt(n)}</b>
            </button>
          )
        })}
        <input
          className="sx-in"
          value={tim}
          onChange={(e) => setTim(e.target.value)}
          placeholder="Tìm mã NCR, phiếu, lệnh, mã hàng"
          aria-label="Tìm mã NCR, phiếu, lệnh, mã hàng"
          style={{ width: 240 }}
        />
      </div>
      <table className="sx-tb sx-bb" style={{ minWidth: 1066 }}>
        <colgroup>
          <col style={{ width: 112 }} />
          <col style={{ width: 58 }} />
          <col style={{ width: 106 }} />
          <col style={{ width: 100 }} />
          <col style={{ width: 82 }} />
          <col style={{ width: 86 }} />
          <col style={{ width: 50 }} />
          <col style={{ width: 66 }} />
          <col style={{ width: 56 }} />
          <col style={{ width: 70 }} />
          <col style={{ width: 84 }} />
          <col />
          <col style={{ width: 80 }} />
        </colgroup>
        <thead>
          <tr>
            <th>Mã NCR</th>
            <th>Ngày</th>
            <th>Lệnh</th>
            <th>Mã hàng</th>
            <th title="Công đoạn">C.đoạn</th>
            <th>Tổ</th>
            <th className="r">Phế</th>
            <th className="r">Sửa lại</th>
            <th className="r">Tỷ lệ</th>
            <th>Mức độ</th>
            <th title="Người phát hiện">Phát hiện</th>
            <th>Trạng thái</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {shown.length === 0 && (
            <tr>
              <td
                colSpan={13}
                className="mut"
                style={{ height: 60, textAlign: 'center' }}
              >
                {rows.length === 0
                  ? 'Kỳ này chưa có biên bản lỗi nào và không phiếu nào có Lỗi / Sửa lại — lập ở trang của phiếu có lỗi (Phiếu đã ghi › tab "Có lỗi / sửa lại").'
                  : 'Không dòng nào khớp chip / ô tìm đang chọn — bấm "Tất cả" hoặc xoá ô tìm.'}
              </td>
            </tr>
          )}
          {shown.map((r) => (
            <Dong key={r.key} r={r} />
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={6}>
              {fmt(nBb)} biên bản · {fmt(nHieuLuc)} còn hiệu lực · {fmt(nHuy)} đã huỷ ·{' '}
              {fmt(nChua)} phiếu lỗi chưa lập
            </td>
            <td colSpan={7} className="mut" style={{ fontWeight: 400 }}>
              không cộng dọc Phế / Sửa: chi tiết, cụm, bộ là ba đơn vị · số chụp lúc lập
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

const mucDo = (s: NcrBaoCaoRow['severity']) =>
  s ? (MUC_DO.find((m) => m.key === s)?.label ?? s) : null

function Dong({ r }: { r: NcrBaoCaoRow }) {
  const phieu = phieuHref(r.doc_no)
  const chua = r.kind === 'chua'
  return (
    <tr className={cx('d', chua && 'chua')}>
      <td>
        {chua ? (
          <span className="warn">chưa lập</span>
        ) : (
          <span
            className="sx-ncr"
            style={{
              marginLeft: 0,
              textDecoration: r.trang_thai === 'huy' ? 'line-through' : undefined,
            }}
          >
            {r.code}
          </span>
        )}
      </td>
      <td className="num">{dm(r.entry_date)}</td>
      <td className="ma" title={r.lsx_code}>
        {r.lsx_code}
      </td>
      <td className="ma" title={r.product_codes}>
        {r.product_codes || <span className="empty">—</span>}
      </td>
      <td>{r.stage_label}</td>
      <td title={r.team_name}>{r.team_name}</td>
      <td className={cx('r num', !r.defect && 'empty')}>
        {r.defect ? fmt(r.defect) : '—'}
      </td>
      <td className={cx('r num', !r.rework && 'empty')}>
        {r.rework ? fmt(r.rework) : '—'}
      </td>
      <td className="r num">{pct(r.ty_le)}</td>
      <td className={cx(!r.severity && 'empty')}>{mucDo(r.severity) ?? '—'}</td>
      <td className={cx(!r.detector && 'empty')} title={r.detector ?? undefined}>
        {r.detector ?? '—'}
      </td>
      <td
        className={cx(
          r.trang_thai === 'hieu_luc' && 'ok',
          r.trang_thai === 'doi' && 'warn',
          (r.trang_thai === 'huy' || chua) && 'mut',
        )}
        title={
          r.trang_thai === 'doi' && r.doi
            ? `sổ đã đổi sau khi lập: lỗi ${r.doi.truoc} → ${r.doi.sau}`
            : (r.cancel_reason ??
              (chua ? `phiếu ${r.doc_no} có lỗi, chưa lập biên bản` : undefined))
        }
      >
        {r.trang_thai === 'doi' && r.doi
          ? `sổ đã đổi (${fmt(r.doi.truoc)} → ${fmt(r.doi.sau)})`
          : r.trang_thai === 'huy'
            ? `đã huỷ${r.cancel_reason ? `: ${r.cancel_reason}` : ''}`
            : chua
              ? r.doc_no
              : NCR_TRANG_THAI_LABEL[r.trang_thai]}
      </td>
      <td>
        {chua ? (
          <a className="lnk" href={`${phieu}&lap=1`}>
            Lập ›
          </a>
        ) : (
          <>
            <a
              className="lnk"
              href={`/print/ncr/${r.ncr_id}`}
              target="_blank"
              rel="noreferrer"
            >
              In
            </a>{' '}
            ·{' '}
            <a className="lnk" href={phieu}>
              Phiếu ›
            </a>
          </>
        )}
      </td>
    </tr>
  )
}
