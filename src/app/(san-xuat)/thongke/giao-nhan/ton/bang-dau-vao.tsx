'use client'

import { Fragment, type MouseEvent } from 'react'
import type { DauVaoCon, DauVaoNhom } from '@/lib/dau-vao-ghep'
import { tiLe } from '@/lib/ton-btp'
import { cx, fmt } from '../giao-nhan.shared'
import type { TonBtpCtx } from './useTonBtp'

/**
 * Chế độ "ĐẦU VÀO CHỜ LÀM" của Tồn BTP tầng 2–3 (bản vẽ FWUQk21p4iJwJeBP8oSP4v,
 * duyệt Q1–Q6 11/12/2026). Mọi số là PHÉP TÍNH từ phiếu nhận + sổ tổ ghép +
 * định mức (`gopDauVao`, lib/dau-vao-ghep) — không ô nhập nào. Âm tô đỏ khi đã
 * có nhận (thiếu thật), xám khi chưa nhận gì (Q4 "chưa thấy về").
 */

const nhanCha = (n: Pick<DauVaoNhom, 'key'>) => (n.key === 'bo' ? 'bộ' : 'cụm')

/** Ô "ráp thêm được" của một nhóm (dùng ở cả tầng 2 lẫn tầng 3). */
function RapThem({ n }: { n: Pick<DauVaoNhom, 'rap_them' | 'so_thieu' | 'so_chua_ve'> }) {
  if (n.rap_them != null) return <>{fmt(n.rap_them)}</>
  return <span className="mut">—</span>
}

/** Tầng 2: một hàng một (mã SP × công đoạn ghép). Bấm hàng → tầng 3 tô công đoạn. */
export function BangDauVaoSp({ d }: { d: TonBtpCtx }) {
  const di = (href: string) => (e: MouseEvent) => {
    e.preventDefault()
    d.di(href)
  }
  const tongThieu = d.dvSp.reduce((a, s) => a + s.so_thieu, 0)
  const tongChua = d.dvSp.reduce((a, s) => a + s.so_chua_ve, 0)
  return (
    <table className="sx-tb sx-ds tb3 dv" style={{ minWidth: 1000 }}>
      <colgroup>
        <col style={{ width: 124 }} />
        <col style={{ width: 240 }} />
        <col style={{ width: 84 }} />
        <col style={{ width: 96 }} />
        <col />
        <col style={{ width: 112 }} />
        <col style={{ width: 112 }} />
        <col style={{ width: 28 }} />
      </colgroup>
      <thead>
        <tr>
          <th>Mã SP</th>
          <th>Tên sản phẩm</th>
          <th className="r">SL đơn</th>
          <th>Công đoạn</th>
          <th title="Theo chi tiết chậm nhất của từng cụm / bộ — kẹp trần cần − đã ghi">
            Ráp thêm được
          </th>
          <th className="r" title="Âm sau khi trừ theo định mức, đã có nhận">
            Thiếu theo ĐM
          </th>
          <th
            className="r"
            title="Âm mà chưa nhận gì — thường chi tiết không qua tổ trước"
          >
            Chưa thấy về
          </th>
          <th aria-label="Mở" />
        </tr>
      </thead>
      <tbody>
        {d.dvSp.length === 0 && (
          <tr>
            <td colSpan={8} className="o-rong">
              {d.dvSpAll.length === 0 ? (
                <>
                  <b>Lệnh này không có cụm nào gắn chi tiết để trừ đầu vào.</b> Đầu vào
                  chỉ tính khi Bảng chi tiết có cụm và chi tiết cùng tên cụm.
                </>
              ) : d.tim.trim() ? (
                <>
                  <b>Không mã SP nào khớp ô tìm.</b> Xoá ô tìm để thấy đủ.
                </>
              ) : (
                <>
                  <b>Chưa có con nào chờ ráp ở lệnh này</b> — tổ ghép đã dùng đúng số
                  nhận. Số sẽ hiện khi lập phiếu giao sang tổ ghép.
                </>
              )}
            </td>
          </tr>
        )}
        {d.dvSp.map((s) => {
          const href = d.url({ lsx: d.lsxId, sp: s.product_code, cd: s.stage })
          const ten = d.spLenh.get(s.product_code)
          return (
            <tr key={`${s.product_code}|${s.stage}`} className="d" onClick={di(href)}>
              <td className="ma">
                <a href={href} onClick={di(href)}>
                  {s.product_code}
                </a>
              </td>
              <td title={ten?.name}>{ten?.name ?? <span className="mut">—</span>}</td>
              <td className="r num">{ten ? fmt(ten.qty) : '—'}</td>
              <td>{d.nhanCd(s.stage)}</td>
              <td className="wrap">
                {s.nhoms.map((n, i) => (
                  <Fragment key={n.ten}>
                    {i > 0 && <span className="mut"> · </span>}
                    {n.ten}{' '}
                    <b className="num">{n.rap_them != null ? fmt(n.rap_them) : '—'}</b>
                  </Fragment>
                ))}
              </td>
              <td className={cx('r num', s.so_thieu ? 'stop' : 'z')}>
                {s.so_thieu || '—'}
              </td>
              <td className={cx('r num', s.so_chua_ve ? 'mut' : 'z')}>
                {s.so_chua_ve || '—'}
              </td>
              <td className="chev">›</td>
            </tr>
          )
        })}
        {d.dvHet.length > 0 && !d.tim.trim() && (
          <tr className="gap">
            <td colSpan={8}>
              ▸ <b>{d.dvHet.length} hàng không còn gì chờ làm</b> — đã dùng đúng số nhận ·{' '}
              {d.dvHet.map((s) => `${s.product_code} ${d.nhanCd(s.stage)}`).join(' · ')}
            </td>
          </tr>
        )}
      </tbody>
      {d.dvSp.length > 0 && (
        <tfoot>
          <tr>
            <td colSpan={5}>
              {d.dvSp.length} hàng · SP có chi tiết thiếu lên đầu ·{' '}
              <span className="mut">số theo mã, không chia đợt</span>
            </td>
            <td className="r num">{tongThieu || '—'}</td>
            <td className="r num">{tongChua || '—'}</td>
            <td />
          </tr>
        </tfoot>
      )}
    </table>
  )
}

/** Tầng 3: cụm / bộ → từng con: ĐM · đã nhận · đã dùng · còn chờ làm · đủ cho. */
export function BangDauVaoCt({ d }: { d: TonBtpCtx }) {
  if (d.dvNhom.length === 0)
    return (
      <p className="o-rong-p">
        <b>Mã SP này không có cụm gắn chi tiết ở công đoạn ghép.</b>{' '}
        <a
          className="lnk"
          href={d.url({ lsx: d.lsxId })}
          onClick={(e) => {
            e.preventDefault()
            d.di(d.url({ lsx: d.lsxId }))
          }}
        >
          Quay lại các mã SP của lệnh
        </a>
      </p>
    )
  const nhieuCd = new Set(d.dvNhom.map((n) => n.stage)).size > 1
  return (
    <table className="sx-tb sx-ds tb3 dv" style={{ minWidth: 980 }}>
      <colgroup>
        <col />
        <col style={{ width: 76 }} />
        <col style={{ width: 110 }} />
        <col style={{ width: 180 }} />
        <col style={{ width: 150 }} />
        <col style={{ width: 120 }} />
        <col style={{ width: 210 }} />
      </colgroup>
      <thead>
        <tr>
          <th>Cụm · chi tiết</th>
          <th className="r" title="Số con cho một cụm / bộ">
            ĐM
          </th>
          <th className="r" title="Phiếu đã nhận + số dư đầu">
            Đã nhận
          </th>
          <th className="r" title="Cha đã ghi (đạt + phế) × ĐM">
            Đã dùng
          </th>
          <th className="r" title="Đã nhận − đã dùng">
            Còn chờ làm
          </th>
          <th className="r">Đủ cho</th>
          <th className="r" title="Con chậm nhất quyết định">
            Ráp thêm được
          </th>
        </tr>
      </thead>
      <tbody>
        {d.dvNhom.map((n, i) => {
          const cons = n.cons.filter((c) => d.khopDv(n, c))
          const dinh = Math.max(0, ...n.cons.map((c) => c.con))
          const band =
            nhieuCd && (i === 0 || d.dvNhom[i - 1].stage !== n.stage) ? (
              <tr className="cd">
                <td colSpan={7}>{d.nhanCd(n.stage)}</td>
              </tr>
            ) : null
          const mo = !d.gap.has(n.id) || d.tim.trim() !== ''
          return (
            <Fragment key={n.id}>
              {band}
              <tr className="grp">
                <td>
                  <button
                    type="button"
                    className="tb3-gap"
                    onClick={() => d.latGap(n.id)}
                    aria-expanded={mo}
                  >
                    {mo ? '▾' : '▸'} {n.ten}
                  </button>
                  <span className="mut"> · {n.cons.length} con</span>
                </td>
                <td />
                <td />
                <td className="r num">
                  {fmt(n.ghi)}
                  <small>
                    {nhanCha(n)} đã ghi · cần {fmt(n.can)}
                  </small>
                </td>
                <td />
                <td className="r">
                  {n.so_thieu > 0 && <span className="tag stop">{n.so_thieu} thiếu</span>}
                  {n.so_chua_ve > 0 && (
                    <span className="tag mut">{n.so_chua_ve} chưa thấy về</span>
                  )}
                </td>
                <td className="r num">
                  <RapThem n={n} />
                  <small>
                    {n.rap_them != null
                      ? n.cham && `chậm nhất: ${n.cham}`
                      : n.so_thieu
                        ? 'thiếu con'
                        : 'có con chưa thấy về'}
                  </small>
                </td>
              </tr>
              {mo &&
                cons.map((c) => <DongCon key={c.key} d={d} n={n} c={c} dinh={dinh} />)}
            </Fragment>
          )
        })}
      </tbody>
    </table>
  )
}

function DongCon({
  d,
  n,
  c,
  dinh,
}: {
  d: TonBtpCtx
  n: DauVaoNhom
  c: DauVaoCon
  dinh: number
}) {
  const k = `${n.id}|${c.key}`
  const cham = n.rap_them != null && n.cham === c.name
  return (
    <tr className={cx('d', d.oVi === k && 'on')}>
      <td className="ct" title={c.spec ? `${c.name} · ${c.spec}` : c.name}>
        {c.name}
      </td>
      <td className="r num">{fmt(c.dm)}</td>
      <td className="r num">{fmt(c.nhan)}</td>
      <td className="r num">{fmt(c.dung)}</td>
      {c.trang_thai === 'con' ? (
        <td className={cx('o', cham && 'cham')}>
          <span>{fmt(c.con)}</span>
          <i aria-hidden>
            <b style={{ width: `${tiLe(c.con, dinh)}%` }} />
          </i>
        </td>
      ) : (
        <td className={cx('r num', c.trang_thai === 'thieu' ? 'am' : 'xam')}>
          <button
            type="button"
            className="dv-am"
            onClick={() => d.setOVi(k)}
            aria-label={`Vì sao ${c.name} âm`}
          >
            −{fmt(-c.con)}
          </button>
        </td>
      )}
      <td
        className={cx(
          'r num',
          c.trang_thai === 'con' ? 'mut' : c.trang_thai === 'thieu' ? 'stop' : 'mut',
        )}
      >
        {c.trang_thai === 'con'
          ? `${fmt(c.du_cho ?? 0)} ${nhanCha(n)}`
          : c.trang_thai === 'thieu'
            ? 'thiếu theo ĐM'
            : 'chưa thấy về'}
      </td>
      <td />
    </tr>
  )
}

/** Hộp "vì sao" dưới lưới — phép tính nguyên văn + ba chỗ gỡ (như WhyBox). */
export function HopVi({ d }: { d: TonBtpCtx }) {
  const v = d.vi
  if (!v) return null
  const { n, c } = v
  const cha = nhanCha(n)
  return (
    <div className="dv-why">
      <div>
        <h5>
          Vì sao −{fmt(-c.con)} · {c.name}
        </h5>
        <div className="eq">
          Đã nhận <b>{fmt(c.nhan)}</b>{' '}
          <span className="mut">(phiếu đã nhận + số dư đầu)</span>
          <br />− Đã dùng <b>{fmt(c.dung)}</b>{' '}
          <span className="mut">
            = {fmt(n.ghi)} {cha} {n.ten} × {fmt(c.dm)}
          </span>
          <br />={' '}
          <span className={c.trang_thai === 'thieu' ? 'stop' : 'mut'}>
            −{fmt(-c.con)}
          </span>{' '}
          <span className="mut">
            {c.trang_thai === 'thieu'
              ? `${d.nhanCd(n.stage)} ghi nhiều ${cha} hơn số con đã có`
              : 'chưa nhận con nào — chưa thấy về'}
          </span>
        </div>
      </div>
      <div>
        <h5>Thường do · gỡ ở đâu</h5>
        <ol>
          <li>
            Tổ trước làm mà chưa ghi sổ —{' '}
            <a className="lnk" href={`/thongke/ghi?lsx=${n.lsx_id}`}>
              Ghi sản lượng ›
            </a>
          </li>
          <li>
            Hàng đã sang mà chưa lập phiếu —{' '}
            <a className="lnk" href={`/thongke/giao-nhan/moi?lsx=${n.lsx_id}`}>
              Lập phiếu giao ›
            </a>
          </li>
          <li>
            Định mức sai / trùng dòng, hoặc chi tiết mua sẵn —{' '}
            <a className="lnk" href={`/thongke/lsx/${n.lsx_id}/dinh-hinh`}>
              Bảng chi tiết của lệnh ›
            </a>{' '}
            <small className="mut">(Kỹ thuật)</small>
          </li>
        </ol>
      </div>
    </div>
  )
}
