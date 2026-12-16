'use client'

import Link from 'next/link'
import { useState } from 'react'
import {
  ApNhom,
  ApNut,
  DauTrang,
  Rong,
  SxKhung,
  TabNgang,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import { api, apiErrorText } from '@/lib/api'
import { CACH, NHAN_LOAI, vuongCach, type CachXuLy } from '@/lib/pgt-nhan'
import { useRouterBao } from '@/lib/tai-trang'
import type {
  ChenhPayload,
  ChenhRow,
} from '@/modules/dept/production/transfer-diffs.service'
import { cx, dmy, fmt } from '../giao-nhan.shared'
import { CACH_NHAN } from './chenh.shared'

export type ChenhTab = 'mo' | 'dang_sua' | 'xong'

/**
 * XỬ LÝ CHÊNH — "phần lệch nào lúc nhận chưa ai lo?" (B3, bản vẽ YGuhv8bp… khung
 * 3 + 5). Khuôn B: lưới trái + khung phải bày bốn cách; cách không hợp loại chênh
 * thì mờ và nói vì sao (lib/pgt-nhan `vuongCach` — máy chủ chặn bằng cùng hàm).
 * Giao bù mở Lập phiếu điền sẵn, ba cách còn lại xử lý tại khung.
 */
export function ChenhScreen({
  p,
  tabDau,
  chonDau,
}: {
  p: ChenhPayload
  tabDau: ChenhTab
  chonDau: string | null
}) {
  const router = useRouterBao()
  const [tab, setTabS] = useState<ChenhTab>(tabDau)
  const [chon, setChon] = useState<string | null>(chonDau ?? p.mo[0]?.id ?? null)
  const [cach, setCach] = useState<CachXuLy | null>(null)
  const [lyDo, setLyDo] = useState('')
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)
  const [thongBao, setThongBao] = useState<string | null>(null)

  const setTab = (t: ChenhTab) => {
    setTabS(t)
    const u = new URL(window.location.href)
    u.searchParams.delete('id')
    if (t === 'mo') u.searchParams.delete('tab')
    else u.searchParams.set('tab', t)
    window.history.replaceState(null, '', u)
  }
  const ds = tab === 'xong' ? p.xong : p.mo
  // Dòng vừa xử lý rời tab Đang mở sau refresh → khung phải sang dòng đầu còn lại,
  // không bám dòng đã khuất khỏi danh sách (thử thật 12/12/2026).
  const dong = ds.find((x) => x.id === chon) ?? ds[0] ?? null
  const chonDong = (x: ChenhRow) => {
    setChon(x.id)
    setCach(null)
    setLyDo('')
    setLoi(null)
  }

  const goi = async (
    body: Record<string, unknown>,
    xong: (r: { ptl_no: string | null }) => string,
  ) => {
    if (!dong || busy) return
    setBusy(true)
    setLoi(null)
    try {
      const r = await api<{ ptl_no: string | null }>(
        `/api/dept/production/giao-nhan/chenh/${dong.id}`,
        { method: 'POST', body },
      )
      setThongBao(xong(r))
      setCach(null)
      setLyDo('')
      router.refresh()
    } catch (e) {
      setLoi(apiErrorText(e, 'Không xử lý được'))
    } finally {
      setBusy(false)
    }
  }
  const chanXuLy = !dong
    ? 'Chọn một dòng chênh'
    : !cach
      ? 'Chọn cách xử lý'
      : cach !== 'giao_bu' && lyDo.trim().length < 3
        ? 'Ghi lý do (ít nhất 3 ký tự)'
        : null
  const xuLy = () => {
    if (!dong || !cach || chanXuLy) return
    if (cach === 'giao_bu') {
      router.push(`/thongke/giao-nhan/moi?chenh=${dong.id}`)
      return
    }
    void goi({ action: 'xu_ly', cach, reason: lyDo.trim() }, (r) =>
      r.ptl_no
        ? `Đã lập ${r.ptl_no} — hàng lỗi về tổ giao sửa`
        : `Đã ${CACH_NHAN[cach].toLowerCase()} dòng ${dong.name}`,
    )
  }
  const moLai = () =>
    void goi(
      { action: 'mo_lai', reason: lyDo.trim() },
      () => `Đã mở lại dòng ${dong?.name}`,
    )

  const tong = (k: ChenhRow['kind']) =>
    p.mo.filter((x) => x.kind === k).reduce((a, x) => a + x.qty, 0)

  return (
    <SxKhung bare label="Xử lý chênh giao nhận">
      <div className="sx-body">
        <DauTrang
          crumb={<Link href="/thongke/giao-nhan">Giao nhận</Link>}
          title="Xử lý chênh"
          ctx={<span className="mut">phần lệch lúc nhận — Lỗi · Thiếu · Thừa</span>}
          actions={
            <ApNhom>
              <ApNut href="/thongke/giao-nhan?tab=cho_nhan">Phiếu chờ nhận</ApNut>
            </ApNhom>
          }
        />
        <TabNgang
          label="Dòng chênh"
          tabs={[
            {
              key: 'mo',
              label: 'Đang mở',
              n: p.mo.length,
              on: tab === 'mo',
              onClick: () => setTab('mo'),
            },
            {
              key: 'dang_sua',
              label: 'Lỗi đang sửa',
              n: p.dang_sua.length,
              on: tab === 'dang_sua',
              onClick: () => setTab('dang_sua'),
            },
            {
              key: 'xong',
              label: 'Đã xử lý',
              n: p.xong.length,
              on: tab === 'xong',
              onClick: () => setTab('xong'),
            },
          ]}
        />
        {loi && <div className="sx-err">{loi}</div>}
        {thongBao && !loi && (
          <div className="sx-note ok">
            <span>{thongBao}</span>
            <button type="button" className="lnk mut" onClick={() => setThongBao(null)}>
              Đóng
            </button>
          </div>
        )}

        {tab === 'dang_sua' ? (
          p.dang_sua.length ? (
            <div className="sx-grid">
              <table className="sx-tb sx-pg">
                <colgroup>
                  <col style={{ width: 120 }} />
                  <col style={{ width: 130 }} />
                  <col />
                  <col style={{ width: 120 }} />
                  <col style={{ width: 70 }} />
                  <col style={{ width: 90 }} />
                  <col style={{ width: 100 }} />
                  <col style={{ width: 150 }} />
                </colgroup>
                <thead>
                  <tr>
                    <th>Phiếu trả</th>
                    <th>Lệnh</th>
                    <th>Chi tiết</th>
                    <th>Tổ sửa</th>
                    <th className="r">Trả</th>
                    <th className="r">Đã giao lại</th>
                    <th className="r">Còn đang sửa</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {p.dang_sua.map((x) => (
                    <tr key={x.ptl_id} className="d">
                      <td className="ma">
                        <Link className="lnk" href={`/thongke/giao-nhan/${x.ptl_no}`}>
                          {x.ptl_no}
                        </Link>
                      </td>
                      <td className="ma">{x.lsx_code}</td>
                      <td title={x.product_code}>{x.name}</td>
                      <td>
                        {x.team} · {x.stage}
                      </td>
                      <td className="r num">{fmt(x.tra)}</td>
                      <td className="r num">{fmt(x.giao_lai)}</td>
                      <td className="r num pg-chenh">{fmt(x.con)}</td>
                      <td>
                        <Link
                          className="lnk"
                          href={`/thongke/giao-nhan/moi?sua=${x.ptl_id}`}
                        >
                          Giao lại hàng đã sửa ›
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Rong
              tieuDe="Không có hàng lỗi nào đang sửa."
              lyDo="Hàng trả về tổ giao sửa đã được giao lại đủ, hoặc chưa dòng lỗi nào chọn cách “Trả về sửa”."
            />
          )
        ) : ds.length === 0 ? (
          <Rong
            tieuDe={
              tab === 'mo'
                ? 'Không còn dòng chênh nào mở.'
                : 'Chưa xử lý dòng chênh nào trong 60 ngày.'
            }
            lyDo={
              tab === 'mo'
                ? 'Mọi phiếu đã nhận đủ, hoặc phần lệch đã được giao bù / trả sửa / phế / chấp nhận.'
                : 'Dòng chênh sinh lúc tổ nhận ghi Lỗi, hoặc nhận thiếu / thừa so với giao.'
            }
            tiep={
              <Link className="lnk" href="/thongke/giao-nhan?tab=cho_nhan">
                Việc tiếp: nhận hàng — phiếu chờ nhận ›
              </Link>
            }
          />
        ) : (
          <div className="sx-two">
            <div className="sx-grid">
              <table className="sx-tb sx-pg">
                <colgroup>
                  <col style={{ width: 118 }} />
                  <col style={{ width: 120 }} />
                  <col />
                  <col style={{ width: 56 }} />
                  <col style={{ width: 64 }} />
                  <col style={{ width: 96 }} />
                  <col style={{ width: tab === 'xong' ? 110 : 52 }} />
                </colgroup>
                <thead>
                  <tr>
                    <th>Phiếu</th>
                    <th>Lệnh</th>
                    <th>Chi tiết</th>
                    <th>Loại</th>
                    <th className="r">SL</th>
                    <th>Tổ giao</th>
                    <th className={cx(tab !== 'xong' && 'r')}>
                      {tab === 'xong' ? 'Cách' : 'Tuổi'}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ds.map((x) => (
                    <tr
                      key={x.id}
                      className={cx('d', x.id === dong?.id && 'on')}
                      onClick={() => chonDong(x)}
                      style={{ cursor: 'pointer' }}
                      aria-selected={x.id === dong?.id}
                    >
                      <td className="ma">{x.doc_no}</td>
                      <td className="ma" title={x.lsx_code}>
                        {x.lsx_code}
                      </td>
                      <td title={x.product_code}>{x.name}</td>
                      <td className={cx(x.kind === 'thua' ? 'warn' : 'pg-chenh')}>
                        {NHAN_LOAI[x.kind]}
                      </td>
                      <td className="r num">{fmt(x.qty)}</td>
                      <td>{x.from_team}</td>
                      {tab === 'xong' ? (
                        <td>{x.cach ? CACH_NHAN[x.cach] : '—'}</td>
                      ) : (
                        <td className="r num">{x.tuoi} ng</td>
                      )}
                    </tr>
                  ))}
                </tbody>
                {tab === 'mo' && (
                  <tfoot>
                    <tr>
                      <td colSpan={7}>
                        {p.mo.length} dòng mở · Lỗi {fmt(tong('loi'))} · Thiếu{' '}
                        {fmt(tong('thieu'))} · Thừa {fmt(tong('thua'))}{' '}
                        <span className="mut">
                          — cộng theo số, mỗi dòng một đơn vị của chi tiết đó
                        </span>
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
            <aside className="pg-ben" aria-label="Xử lý dòng chênh">
              {!dong ? (
                <p className="mut">Chọn một dòng bên trái để xử lý.</p>
              ) : (
                <>
                  <h4>
                    Dòng chênh ·{' '}
                    <Link className="lnk ma" href={`/thongke/giao-nhan/${dong.doc_no}`}>
                      {dong.doc_no}
                    </Link>
                  </h4>
                  <dl>
                    <dt>Chi tiết</dt>
                    <dd>
                      <b>{dong.name}</b>{' '}
                      <span className="mut ma">{dong.product_code}</span>
                    </dd>
                    <dt>Loại</dt>
                    <dd className={cx(dong.kind !== 'thua' && 'pg-chenh')}>
                      <b>
                        {NHAN_LOAI[dong.kind]} {fmt(dong.qty)}
                      </b>
                      {dong.kind === 'loi' && dong.ly_do_loi && ` · ${dong.ly_do_loi}`}
                    </dd>
                    <dt>Giao / Đạt</dt>
                    <dd className="num">
                      {fmt(dong.giao)} / {fmt(dong.dat)}
                    </dd>
                    <dt>Chặng</dt>
                    <dd>
                      {dong.from_team} · {dong.from_stage} → {dong.to_team} ·{' '}
                      {dong.to_stage}
                    </dd>
                    {dong.ghi_chu && (
                      <>
                        <dt>Ghi chú nhận</dt>
                        <dd>{dong.ghi_chu}</dd>
                      </>
                    )}
                    <dt>Lệnh</dt>
                    <dd>
                      <Link
                        className="lnk ma"
                        href={`/thongke/giao-nhan/lenh/${dong.lsx_id}`}
                      >
                        {dong.lsx_code}
                      </Link>
                    </dd>
                  </dl>

                  {dong.status === 'xong' ? (
                    <>
                      <h4>Đã xử lý</h4>
                      <p>
                        <b>{dong.cach ? CACH_NHAN[dong.cach] : '—'}</b>
                        {dong.ref_doc_no && (
                          <>
                            {' · '}
                            <Link
                              className="lnk ma"
                              href={`/thongke/giao-nhan/${dong.ref_doc_no}`}
                            >
                              {dong.ref_doc_no}
                            </Link>
                          </>
                        )}
                        <br />
                        {dong.reason}
                        <br />
                        <span className="mut">
                          {dong.resolved_by_name ?? '—'}
                          {dong.resolved_at && ` · ${dmy(dong.resolved_at.slice(0, 10))}`}
                        </span>
                      </p>
                      {dong.cach !== 'dao' && dong.cach !== 'giao_bu' && (
                        <>
                          <h4>Mở lại</h4>
                          <input
                            className="sx-in"
                            style={{ width: '100%' }}
                            value={lyDo}
                            onChange={(e) => setLyDo(e.target.value)}
                            placeholder="lý do mở lại (bắt buộc)"
                            maxLength={300}
                          />
                          <p style={{ marginTop: 6, textAlign: 'right' }}>
                            <button
                              type="button"
                              className="sx-btn"
                              onClick={moLai}
                              disabled={lyDo.trim().length < 3 || busy}
                            >
                              {dong.cach === 'tra_sua'
                                ? 'Mở lại · huỷ phiếu trả'
                                : 'Mở lại'}
                            </button>
                          </p>
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      <h4>Xử lý bằng</h4>
                      {dong.ref_doc_no ? (
                        <p className="warn">
                          Đang có phiếu bù{' '}
                          <Link
                            className="lnk ma"
                            href={`/thongke/giao-nhan/${dong.ref_doc_no}`}
                          >
                            {dong.ref_doc_no}
                          </Link>{' '}
                          chờ nhận — nhận xong thì dòng này tự đóng; huỷ phiếu đó thì xử
                          lý lại được.
                        </p>
                      ) : (
                        <div
                          className="pg-cach"
                          role="radiogroup"
                          aria-label="Cách xử lý"
                        >
                          {CACH.map((c) => {
                            const vi = vuongCach(dong.kind, c.ma)
                            return (
                              <label
                                key={c.ma}
                                className={cx(vi && 'off', cach === c.ma && 'on')}
                                title={vi ?? undefined}
                              >
                                <input
                                  type="radio"
                                  name="cach"
                                  value={c.ma}
                                  checked={cach === c.ma}
                                  disabled={!!vi}
                                  onChange={() => setCach(c.ma)}
                                />
                                <b>{c.nhan}</b>
                                <small>{vi ?? c.mo_ta}</small>
                              </label>
                            )
                          })}
                        </div>
                      )}
                      {!dong.ref_doc_no && cach !== 'giao_bu' && (
                        <input
                          className="sx-in"
                          style={{ width: '100%', marginTop: 8 }}
                          value={lyDo}
                          onChange={(e) => setLyDo(e.target.value)}
                          placeholder="lý do (bắt buộc) — vd: đo lại 12 thanh ngắn 3 mm"
                          maxLength={300}
                          aria-label="Lý do xử lý"
                        />
                      )}
                      {!dong.ref_doc_no && (
                        <p
                          style={{
                            marginTop: 8,
                            display: 'flex',
                            gap: 8,
                            alignItems: 'center',
                          }}
                        >
                          {chanXuLy && <span className="mut">{chanXuLy}</span>}
                          <span style={{ marginLeft: 'auto' }}>
                            <button
                              type="button"
                              className="sx-btn p"
                              onClick={xuLy}
                              disabled={!!chanXuLy || busy}
                              aria-busy={busy || undefined}
                            >
                              {busy
                                ? 'Đang lưu…'
                                : cach === 'tra_sua'
                                  ? 'Trả về sửa · lập PTL'
                                  : cach === 'giao_bu'
                                    ? 'Lập phiếu giao bù ›'
                                    : cach
                                      ? CACH.find((c) => c.ma === cach)!.nhan
                                      : 'Xử lý'}
                            </button>
                          </span>
                        </p>
                      )}
                    </>
                  )}
                </>
              )}
            </aside>
          </div>
        )}
        <ThanhTT
          left={
            <>
              {p.mo.length} dòng mở · {p.dang_sua.length} phiếu trả đang sửa
            </>
          }
          right="Xử lý không sửa phiếu gốc — sai thì mở lại hoặc đảo phiếu"
        />
      </div>
    </SxKhung>
  )
}
