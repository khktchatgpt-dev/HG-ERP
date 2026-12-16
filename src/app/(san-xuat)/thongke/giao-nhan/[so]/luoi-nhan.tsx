'use client'

import { LY_DO_LOI, nhanLyDo } from '@/lib/pgt-nhan'
import { cx, fmt, num } from '../giao-nhan.shared'
import { oGiao, oNhan, type PhieuCtx } from './usePhieu'

/**
 * LƯỚI DÒNG PHIẾU — nhận tách Đạt / Lỗi / Thiếu / Thừa (B2, bản vẽ YGuhv8bp…
 * khung 1–2, duyệt C1–C6 12/12/2026). Đạt mặc định = Giao, người nhận chỉ sửa
 * dòng lệch; Thiếu và Thừa TỰ TÍNH (lib/pgt-nhan), không ai gõ. Ô đang chặn
 * chốt viền đỏ — cùng ô thanh chốt đáy nhảy tới.
 */
const z = (n: number) => (n ? fmt(n) : '')

export function LuoiNhan({ d }: { d: PhieuCtx }) {
  const { p } = d
  const choNhan = p.status === 'da_giao'
  const dangSua = d.suaGiao != null
  const goNhan = choNhan && p.can.nhan && !dangSua
  const an = choNhan && !goNhan // chờ nhận, người xem không nhận → số nhận chưa có
  const bad = (o: string) => d.oVuongSet.has(o)

  const hang = (l: (typeof d.muc)[number], trong = false) => {
    const i = d.muc.indexOf(l)
    const o = d.oCua(l.id, l.qty)
    const t = d.tach(l)
    const loi = d.loiSo(l)
    const lech = loi > 0 || t.thieu > 0 || t.thua > 0
    const ten = [l.cluster && l.cluster !== l.name ? `${l.cluster} · ` : '', l.name].join(
      '',
    )
    const ghiChu = [l.diff_reason, l.note, l.sua_vet].filter(Boolean).join(' · ')
    return (
      <tr key={l.id} className={cx('d', trong && 'pg-con', lech && !an && 'pg-lech')}>
        <td className="r num mut">{i + 1}</td>
        <td title={[ten, l.spec].filter(Boolean).join(' · ')}>
          {l.cluster && l.cluster !== l.name && (
            <span className="mut">{l.cluster} · </span>
          )}
          {l.name}
          {!d.motDv && <span className="mut"> · {l.unit}</span>}
        </td>
        <td className="ma">{l.product_code}</td>
        {dangSua ? (
          <td
            className={cx(
              'r ed',
              Math.abs(num(d.suaGiao!.so[l.id]) - l.qty) > 0.0005 && 'warn',
            )}
          >
            <input
              id={oGiao(l.id)}
              className="sx-cell num"
              inputMode="decimal"
              value={d.suaGiao!.so[l.id] ?? ''}
              onChange={(e) => d.doiSo(l.id, e.target.value)}
              aria-label={`Giao ${l.name}`}
              title={`Đang giao ${fmt(l.qty)} — gõ 0 để bỏ dòng`}
            />
          </td>
        ) : (
          <td className="r num">{fmt(l.qty)}</td>
        )}
        {goNhan ? (
          <>
            <td
              className={cx(
                'r ed',
                bad(oNhan(l.id)) ? 'err' : num(o.received) !== l.qty && 'warn',
              )}
            >
              <input
                id={oNhan(l.id)}
                className="sx-cell num"
                inputMode="decimal"
                value={o.received}
                onChange={(e) => d.sua(l.id, l.qty, { received: e.target.value })}
                aria-label={`Đạt ${l.name}`}
              />
            </td>
            <td
              className={cx(
                'r ed',
                bad(`${oNhan(l.id)}-loi`) ? 'err' : num(o.loi) > 0 && 'warn',
              )}
            >
              <input
                id={`${oNhan(l.id)}-loi`}
                className="sx-cell num"
                inputMode="decimal"
                value={o.loi}
                onChange={(e) => d.sua(l.id, l.qty, { loi: e.target.value })}
                aria-label={`Lỗi ${l.name}`}
              />
            </td>
            <td className={cx('ed', bad(`${oNhan(l.id)}-ly_do`) && 'err')}>
              {num(o.loi) > 0 ? (
                <select
                  id={`${oNhan(l.id)}-ly_do`}
                  className="sx-cell"
                  value={o.ly_do}
                  onChange={(e) => d.sua(l.id, l.qty, { ly_do: e.target.value })}
                  aria-label={`Lý do lỗi ${l.name}`}
                >
                  <option value="">chọn lý do</option>
                  {LY_DO_LOI.map((x) => (
                    <option key={x.ma} value={x.ma}>
                      {x.nhan}
                    </option>
                  ))}
                </select>
              ) : null}
            </td>
          </>
        ) : (
          <>
            <td className="r num">{an ? '—' : fmt(d.nhanSo(l))}</td>
            <td className={cx('r num', loi > 0 && 'pg-chenh')}>{an ? '' : z(loi)}</td>
            <td>
              {an ? '' : nhanLyDo(l.parts.find((x) => x.defect_reason)?.defect_reason)}
            </td>
          </>
        )}
        <td className={cx('r num mut', t.thieu > 0 && !an && 'pg-chenh')}>
          {an ? '' : z(t.thieu)}
        </td>
        <td className={cx('r num mut', t.thua > 0 && !an && 'pg-chenh')}>
          {an ? '' : z(t.thua)}
        </td>
        {goNhan ? (
          <td className={cx('ed', bad(`${oNhan(l.id)}-ld`) && 'err')}>
            <input
              id={`${oNhan(l.id)}-ld`}
              className="sx-cell"
              value={o.reason}
              onChange={(e) => d.sua(l.id, l.qty, { reason: e.target.value })}
              placeholder={
                t.thua > 0
                  ? 'thừa — vì sao'
                  : o.ly_do === 'khac'
                    ? 'lỗi gì'
                    : (l.note ?? l.sua_vet ?? '')
              }
              maxLength={200}
              aria-label={`Ghi chú ${l.name}`}
            />
          </td>
        ) : (
          <td className="mut" title={ghiChu || undefined}>
            {ghiChu}
          </td>
        )}
      </tr>
    )
  }

  return (
    <div className="sx-grid">
      <table className="sx-tb sx-pg pg-nh">
        <colgroup>
          <col style={{ width: 30 }} />
          <col />
          <col style={{ width: 96 }} />
          <col style={{ width: 70 }} />
          <col style={{ width: 76 }} />
          <col style={{ width: 60 }} />
          <col style={{ width: 118 }} />
          <col style={{ width: 60 }} />
          <col style={{ width: 56 }} />
          <col style={{ width: 170 }} />
        </colgroup>
        <thead>
          <tr>
            <th className="r">#</th>
            <th>Cụm · chi tiết</th>
            <th>Mã SP</th>
            <th
              className={cx('r', dangSua && 'g')}
              title={d.motDv ? `Đơn vị: ${d.muc[0]?.unit}` : undefined}
            >
              Giao
            </th>
            <th className={cx('r', goNhan && 'g')}>Đạt</th>
            <th className={cx('r', goNhan && 'g')}>Lỗi</th>
            <th className={cx(goNhan && 'g')}>Lý do lỗi</th>
            <th className="r" title="Giao − Đạt − Lỗi (tự tính)">
              Thiếu
            </th>
            <th className="r" title="Đạt + Lỗi − Giao (tự tính)">
              Thừa
            </th>
            <th className={cx(goNhan && 'g')}>Ghi chú</th>
          </tr>
        </thead>
        <tbody>
          {d.nhom.flatMap((g) => {
            if (g.kind === 'muc') return [hang(g.muc)]
            const mo = d.moCum(g.key, g.muc)
            const lech = d.chenhCum(g.muc)
            const motDv = new Set(g.muc.map((m) => m.unit)).size === 1
            const cong = (f: (m: (typeof d.muc)[number]) => number) =>
              motDv ? g.muc.reduce((x, m) => x + f(m), 0) : null
            const so = (n: number | null, rong = false) =>
              an ? '' : n == null ? '—' : rong ? z(n) : fmt(n)
            return [
              <tr key={g.key} className={cx('d pg-cum', lech > 0 && !an && 'pg-lech')}>
                <td className="r">
                  <button
                    type="button"
                    className="lnk"
                    onClick={() => d.batCum(g.key, g.muc)}
                    aria-expanded={mo}
                    aria-label={`${mo ? 'Thu' : 'Mở'} ${g.cluster}`}
                  >
                    {mo ? '▾' : '▸'}
                  </button>
                </td>
                <td>
                  <b>{g.cluster}</b>
                  <span className="mut"> · {g.muc.length} chi tiết</span>
                </td>
                <td className="ma">{g.product_code}</td>
                <td className="r num">{motDv ? fmt(cong((m) => m.qty)!) : '—'}</td>
                <td className="r num">{so(cong(d.nhanSo))}</td>
                <td className="r num">{so(cong(d.loiSo), true)}</td>
                <td />
                <td className="r num mut">
                  {so(
                    cong((m) => d.tach(m).thieu),
                    true,
                  )}
                </td>
                <td className="r num mut">
                  {so(
                    cong((m) => d.tach(m).thua),
                    true,
                  )}
                </td>
                <td>
                  {goNhan && lech > 0 ? (
                    <>
                      <span className="warn">lệch {lech} chi tiết</span>
                      {' · '}
                      <button
                        type="button"
                        className="lnk"
                        onClick={() => d.nhanDuCum(g.muc)}
                      >
                        Nhận đủ cụm
                      </button>
                    </>
                  ) : goNhan && !mo ? (
                    <button
                      type="button"
                      className="lnk"
                      onClick={() => d.batCum(g.key, g.muc)}
                    >
                      lệch? mở sửa ›
                    </button>
                  ) : !choNhan && lech > 0 ? (
                    <span className="pg-chenh">lệch {lech} chi tiết</span>
                  ) : null}
                </td>
              </tr>,
              ...(mo ? g.muc.map((m) => hang(m, true)) : []),
            ]
          })}
        </tbody>
        <tfoot>
          <tr>
            <td />
            <td>
              {fmt(d.muc.length)} mục
              {d.motDv ? (
                <span className="mut"> · {d.muc[0]?.unit}</span>
              ) : (
                <span className="mut"> · trộn chi tiết và cụm — không cộng dọc</span>
              )}
            </td>
            <td />
            <td className="r num">{d.motDv ? fmt(d.tongGiao) : '—'}</td>
            <td className="r num">
              {d.motDv && !an && p.status !== 'da_huy' ? fmt(d.tongNhan) : '—'}
            </td>
            <td className="r num">{d.motDv && !an ? fmt(d.tongLoi) : ''}</td>
            <td />
            <td className="r num">{d.motDv && !an ? fmt(d.tongThieu) : ''}</td>
            <td className="r num">{d.motDv && !an ? fmt(d.tongThua) : ''}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
