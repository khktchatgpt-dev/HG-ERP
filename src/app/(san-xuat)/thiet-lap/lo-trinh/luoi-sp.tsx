'use client'

import Link from 'next/link'
import { shortStageLabel } from '@/lib/stage-config'
import type { TrangThaiO } from '@/lib/lo-trinh-sp'
import { lechHoSo } from '@/lib/lo-trinh-tong'
import type { LoTrinhSpCtx } from './useLoTrinhSp'

const fmt = (n: number) => n.toLocaleString('vi-VN')

const DAU = (
  <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true">
    <path
      d="M2.5 6.2l2.3 2.3 4.7-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
)

const CHU: Record<TrangThaiO, string> = {
  co: 'có',
  mot_phan: 'một phần',
  khong: 'không',
  khoa: 'mọi mã đều qua',
  khong_ap: 'không áp được',
}

/**
 * LƯỚI MÃ × CÔNG ĐOẠN (bản vẽ 9H2dqyyo…, Q1 Q3): một hàng một mã (gộp mọi đợt),
 * một cột một công đoạn theo thứ tự danh mục; cột chặng thành phẩm khoá xám. Bấm ô
 * = thêm / bỏ công đoạn cho CẢ mã. Mã chưa có bảng chi tiết: ô trống + lối gỡ.
 */
export function LuoiSp({ v }: { v: LoTrinhSpCtx }) {
  const { cfg, hien, oCua, doi, d, p } = v
  const editable = d.editable && !d.busy
  return (
    <div className="sx-grid">
      <table
        className="sx-tb sx-lt"
        style={{ ['--lt-n' as string]: cfg.length }}
        aria-label="Sản phẩm đi qua công đoạn nào"
      >
        <colgroup>
          <col style={{ width: 124 }} />
          <col />
          <col style={{ width: 64 }} />
          {cfg.map((s) => (
            <col key={s.code} style={{ width: 46 }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th scope="col">Mã SP</th>
            <th scope="col">Tên sản phẩm</th>
            <th scope="col" className="r">
              SL
            </th>
            {cfg.map((s) => (
              <th
                key={s.code}
                scope="col"
                className={s.meta.count_level === 'unit' ? 's f' : 's'}
                title={s.label}
              >
                {shortStageLabel(s.label)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {hien.map((h) => {
            const tts = oCua.get(h.ma)!
            return (
              <tr key={h.ma}>
                <th scope="row">{h.ma}</th>
                <td title={h.ten}>
                  <div className="nm">
                    <span>{h.ten}</span>
                    {h.chuaBang &&
                      (h.coDinhMuc ? (
                        <Link href={`/thongke/lsx/${p.lsx.id}/dinh-hinh`}>
                          chưa nạp bảng ›
                        </Link>
                      ) : (
                        <Link href={`/thongke/lsx/${p.lsx.id}`}>chờ định mức ›</Link>
                      ))}
                  </div>
                </td>
                <td className="r num">{fmt(h.sl)}</td>
                {cfg.map((s, i) => {
                  const tt = tts[i]
                  const chg = doi.o.has(`${h.ma}|${s.code}`)
                  const lc = lechHoSo(tt, v.hsCua.get(h.ma)?.[i] ?? false)
                  const cls = [
                    's',
                    tt === 'khoa' && 'f',
                    tt === 'khong_ap' && 'na',
                    chg && 'chg',
                    lc && 'lc',
                  ]
                    .filter(Boolean)
                    .join(' ')
                  if (tt === 'khong_ap')
                    return (
                      <td
                        key={s.code}
                        className={cls}
                        title={
                          h.chuaBang
                            ? 'Mã chưa có bảng chi tiết'
                            : `${h.ma} không có phần nào làm ${s.label}`
                        }
                      >
                        <span
                          className="lt-na"
                          role="img"
                          aria-label={`${s.label} · ${h.ma}: không áp`}
                        >
                          –
                        </span>
                      </td>
                    )
                  const hop = [
                    'lt-ck',
                    tt === 'co' && 'co',
                    tt === 'mot_phan' && 'mp',
                    tt === 'khoa' && 'lk',
                  ]
                    .filter(Boolean)
                    .join(' ')
                  const nhan = `${s.label} · ${h.ma}: ${CHU[tt]}${lc ? ' — hồ sơ SP có' : ''}`
                  const o = lc ? (
                    <span className="lt-lc">◐</span>
                  ) : (
                    <span className="b">{DAU}</span>
                  )
                  if (tt === 'khoa' || !editable)
                    return (
                      <td key={s.code} className={cls}>
                        <span className={hop} title={nhan} aria-label={nhan} role="img">
                          {o}
                        </span>
                      </td>
                    )
                  return (
                    <td key={s.code} className={cls}>
                      <button
                        type="button"
                        className={hop}
                        aria-pressed={
                          tt === 'co' ? true : tt === 'mot_phan' ? 'mixed' : false
                        }
                        aria-label={nhan}
                        title={
                          tt === 'mot_phan'
                            ? `${nhan} — bấm để áp cho cả mã`
                            : `${nhan} — bấm để ${tt === 'co' ? 'bỏ' : 'thêm'}`
                        }
                        onClick={() => v.bam(h, s)}
                      >
                        {o}
                      </button>
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <td>{fmt(hien.length)} mã</td>
            <td className="mut" style={{ fontWeight: 400 }}>
              Số mã đi qua từng công đoạn
            </td>
            <td />
            {cfg.map((s, i) => (
              <td key={s.code} className="s">
                {v.chan[i]}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
