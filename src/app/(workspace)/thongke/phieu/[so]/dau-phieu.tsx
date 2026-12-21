'use client'

import { ONgay } from '@/app/(workspace)/production/_erp/o-ngay'
import { cx, dmy, fmtIn } from '../../dinh-dang'
import { oDau, type PhieuCtx } from './usePhieu'

/**
 * ĐẦU PHIẾU — dải chip sửa tại chỗ (cùng dáng đầu phiếu của Ghi sản lượng): Ngày ghi
 * sổ · Tổ | Ca · CN · Giờ = giờ công | Ghi chú. Ô đã đổi viền xanh; ô đang chặn lưu
 * nền đỏ nhạt. Lệnh và công đoạn không có ở đây — không đổi được (đầu trang đã nói).
 * Phiếu chỉ xem (lệnh đóng / không có quyền) thì cùng dải đó, chữ thay ô.
 */
export function DauPhieu({ d }: { d: PhieuCtx }) {
  const { p, doc, dau } = d
  const lop = (f: Parameters<typeof oDau>[0], them?: string) =>
    cx('c', them, d.daDoi(oDau(f)) && 'chg', d.chan?.id === oDau(f) && 'bad')
  const gc = d.gioCong

  if (!d.suaDuoc)
    return (
      <div className="sx-hc tp-dau" role="group" aria-label="Đầu phiếu">
        <span className="c">
          Ngày ghi sổ <b className="num">{dmy(doc.entry_date)}</b>
        </span>
        <span className="c">
          Tổ <b>{doc.team_name ?? '—'}</b>
        </span>
        <span className="sep" aria-hidden="true" />
        <span className="c">
          Ca <b className="num">{doc.shift ?? '—'}</b>
        </span>
        <span className="c">
          CN <b className="num">{doc.worker_count ?? '—'}</b>
        </span>
        <span className="c">
          Giờ{' '}
          <b className="num">
            {doc.hours_per_worker == null ? '—' : fmtIn(doc.hours_per_worker)}
          </b>
        </span>
        <span className="gc">
          {doc.labor_hours != null ? (
            <>
              = <b className="num">{fmtIn(doc.labor_hours)}</b> giờ công
            </>
          ) : doc.nhap_bu ? (
            'nhập bù từ sổ Excel — không khai giờ công'
          ) : (
            'chưa có giờ công'
          )}
        </span>
        {doc.note && (
          <>
            <span className="sep" aria-hidden="true" />
            <span className="c note" title={doc.note}>
              Ghi chú <b className="txt">{doc.note}</b>
            </span>
          </>
        )}
      </div>
    )

  return (
    <div className="sx-hc tp-dau" role="group" aria-label="Đầu phiếu">
      <label className={lop('date')} htmlFor={oDau('date')}>
        Ngày ghi sổ
        <ONgay
          id={oDau('date')}
          value={dau.date}
          max={p.today}
          onChange={(v) => d.setDau('date', v)}
          disabled={d.khoa}
          label="Ngày ghi sổ"
        />
      </label>
      <label className={lop('team')} htmlFor={oDau('team')}>
        Tổ
        <select
          id={oDau('team')}
          value={dau.team}
          onChange={(e) => d.setDau('team', e.target.value)}
          disabled={d.khoa}
          className={!dau.team ? 'warn' : undefined}
        >
          {!p.teams.some((t) => t.id === dau.team) && (
            <option value="">— chọn tổ —</option>
          )}
          {p.teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      <span className="sep" aria-hidden="true" />
      <label className={lop('shift')} htmlFor={oDau('shift')}>
        Ca
        <select
          id={oDau('shift')}
          value={dau.shift}
          onChange={(e) => d.setDau('shift', e.target.value)}
          disabled={d.khoa}
        >
          <option value="">—</option>
          <option value="1">1</option>
          <option value="2">2</option>
          <option value="3">3</option>
        </select>
      </label>
      <label
        className={lop('workers')}
        htmlFor={oDau('workers')}
        title="Số công nhân làm phiếu này"
      >
        CN
        <input
          id={oDau('workers')}
          className="so"
          inputMode="numeric"
          value={dau.workers}
          onChange={(e) => d.setDau('workers', e.target.value)}
          disabled={d.khoa}
          aria-label="Số công nhân"
        />
      </label>
      <label
        className={lop('hours')}
        htmlFor={oDau('hours')}
        title="Giờ mỗi người làm cho phiếu này"
      >
        Giờ
        <input
          id={oDau('hours')}
          className="so"
          inputMode="decimal"
          value={dau.hours}
          onChange={(e) => d.setDau('hours', e.target.value)}
          disabled={d.khoa}
          aria-label="Giờ mỗi người"
        />
      </label>
      <span className="gc">
        {gc != null ? (
          <>
            = <b className="num">{fmtIn(gc)}</b> giờ công
          </>
        ) : (
          'chưa có giờ công · không bắt buộc'
        )}
      </span>
      <span className="sep" aria-hidden="true" />
      <label className={lop('note', 'note')} htmlFor={oDau('note')}>
        Ghi chú
        <input
          id={oDau('note')}
          type="text"
          value={dau.note}
          maxLength={500}
          onChange={(e) => d.setDau('note', e.target.value)}
          disabled={d.khoa}
        />
      </label>
    </div>
  )
}
