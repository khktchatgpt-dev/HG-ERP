'use client'

import Link from 'next/link'
import { Fragment, useMemo, useState } from 'react'
import {
  ApNhom,
  ApNut,
  DauTrang,
  SxKhung,
  TabNgang,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import { BangDuThieu } from './bang-du-thieu'
import { useRouterBao } from '@/lib/tai-trang'
import { soNgay, type TheoDv } from '@/lib/pgt-list'
import { congDv, dsChang, type Chang as ChangG } from '@/lib/pgt-lenh'
import type { TrangLenhPayload } from '@/modules/dept/production/transfer-docs.service'

type Chang = ChangG<TrangLenhPayload['rows'][number]>
import { cx, dmy, fmt, theoDv, trangThaiPhieu } from '../../giao-nhan.shared'

/**
 * TRANG GIAO NHẬN CỦA MỘT LỆNH (B2, bản vẽ 97Zyer67… màn 2, duyệt Q1–Q5
 * 04/12/2026). Khuôn D: lệnh đang ở chặng nào, ai giữ hàng, vướng gì.
 * - Dải đường đi: mỗi chặng (công đoạn GIAO) một ô — xong · giao · nhận · còn
 *   + một câu vướng bằng CHÍNH `vuongCua` của tab Theo lệnh. Bấm ô = lọc bảng.
 * - Bảng: MỌI phiếu của lệnh (không theo kỳ), gom theo chặng; bấm hàng mở phiếu.
 * - FactBox: lệnh · đang giữ hàng · cần làm.
 */
export function GiaoNhanLenhScreen({
  data: p,
  tabDau = 'du',
}: {
  data: TrangLenhPayload
  /** A4 (12/12/2026): tab đầu là Đủ / thiếu; dải chặng + bảng phiếu cũ thành tab Phiếu. */
  tabDau?: 'du' | 'phieu'
}) {
  const router = useRouterBao()
  const [tab, setTabS] = useState(tabDau)
  const setTab = (t: 'du' | 'phieu') => {
    setTabS(t)
    const u = new URL(window.location.href)
    if (t === 'du') u.searchParams.delete('tab')
    else u.searchParams.set('tab', t)
    window.history.replaceState(null, '', u)
  }
  const [loc, setLoc] = useState<string | null>(null)
  const nhan = (c: string | null) =>
    c ? (p.stages.find((s) => s.code === c)?.label ?? c) : '?'
  const teamName = (id: string | null) => p.teams.find((t) => t.id === id)?.name ?? '—'
  const toCua = (stage: string) => {
    const ts = p.teams.filter((t) => t.stage_code === stage)
    return ts.length ? ts.map((t) => t.name).join(' / ') : `Tổ ${nhan(stage)}`
  }

  const chang = useMemo(
    () =>
      dsChang(
        p.nguon,
        p.rows,
        p.stages.map((s) => s.code),
        p.today,
      ),
    [p.nguon, p.rows, p.stages, p.today],
  )
  const nhom = loc
    ? chang.filter((c) => c.stage === loc)
    : chang.filter((c) => c.phieu.length)
  const soPhieu = p.rows.length
  const choNhan = p.rows.filter((r) => r.status === 'da_giao' && !r.reverses_doc_id)
  const coChenh = p.rows.filter((r) => r.status === 'da_nhan' && r.chenh_dong > 0).length
  const vuongDau = chang.find((c) => c.vuong)
  const qua =
    p.lsx.ship_date != null && !p.lsx.closed && p.lsx.ship_date < p.today
      ? soNgay(p.lsx.ship_date, p.today)
      : 0
  const lap = (cd?: string) =>
    `/thongke/giao-nhan/moi?lsx=${p.lsx.id}${cd ? `&cd=${encodeURIComponent(cd)}` : ''}`

  /** Ai đang giữ hàng: tổ nhận đang giữ phiếu chờ, tổ giao đang giữ hàng chưa giao. */
  const giu: { ai: string; txt: string; tone?: string }[] = []
  for (const c of chang) {
    const cho = c.phieu.filter(
      (x) => x.status === 'da_giao' && !x.reverses_doc_id && !x.reversed_by_no,
    )
    const theoTo = new Map<string, typeof cho>()
    for (const x of cho)
      theoTo.set(teamName(x.to_team_id), [
        ...(theoTo.get(teamName(x.to_team_id)) ?? []),
        x,
      ])
    for (const [ai, xs] of theoTo)
      giu.push({
        ai,
        txt: `${theoDv(congDv(xs.map((x) => x.giao)))} chờ nhận (${xs.map((x) => x.doc_no).join(', ')})`,
        tone: 'warn',
      })
    if (c.con.length) giu.push({ ai: toCua(c.stage), txt: `${theoDv(c.con)} chưa giao` })
  }

  return (
    <SxKhung bare label="Giao nhận theo lệnh">
      <div className="sx-body">
        <DauTrang
          crumb={
            <Link className="lnk" href="/thongke/giao-nhan/theo-lenh">
              Theo lệnh
            </Link>
          }
          title={<span className="ma">{p.lsx.code}</span>}
          ctx={
            <>
              {p.lsx.customer_name}
              {p.lsx.ship_date && <> · xuất {dmy(p.lsx.ship_date)}</>}
              {qua > 0 && <span className="stop"> · quá hạn {qua} ngày</span>}
              {p.lsx.closed && <span className="mut"> · lệnh đã xong</span>}
            </>
          }
          actions={
            <>
              <ApNhom>
                <ApNut href={`/thongke/lsx/${p.lsx.id}`}>Hồ sơ lệnh</ApNut>
                <ApNut
                  onClick={() =>
                    window.open(`/print/giao-to/ngay?lsx=${p.lsx.id}`, '_blank')
                  }
                  why={soPhieu ? undefined : 'Lệnh chưa có phiếu nào để in'}
                >
                  In mọi phiếu của lệnh
                </ApNut>
              </ApNhom>
              {!p.lsx.closed && (
                <ApNhom>
                  <ApNut primary href={lap()}>
                    ＋ Lập phiếu cho lệnh này
                  </ApNut>
                </ApNhom>
              )}
            </>
          }
        />

        <TabNgang
          label="Trang lệnh"
          tabs={[
            {
              key: 'du',
              label: 'Đủ / thiếu',
              on: tab === 'du',
              onClick: () => setTab('du'),
            },
            {
              key: 'phieu',
              label: 'Phiếu',
              n: soPhieu,
              on: tab === 'phieu',
              onClick: () => setTab('phieu'),
            },
            {
              key: 'chenh',
              label: 'Chênh',
              n: coChenh,
              on: false,
              onClick: () =>
                router.push(`/thongke/giao-nhan?muc=chenh&tab=co_chenh&lsx=${p.lsx.id}`),
            },
          ]}
        />

        {tab === 'du' && <BangDuThieu p={p} lap={lap} />}

        {tab === 'phieu' && (
          <>
            <div
              className="gl-road"
              role="group"
              aria-label="Đường đi theo chặng — bấm để lọc"
            >
              {chang.length === 0 && (
                <div className="gl-o mut">
                  Lệnh chưa có bảng chi tiết / lộ trình — chưa có chặng nào để giao
                </div>
              )}
              {chang
                .filter((c) => c.trang !== 'chua_toi')
                .map((c) => (
                  <O
                    key={c.stage}
                    c={c}
                    nhan={nhan}
                    on={loc === c.stage}
                    onClick={() => setLoc(loc === c.stage ? null : c.stage)}
                  />
                ))}
              {/* Chặng chưa tới (chưa ghi xong gì, chưa phiếu): gộp MỘT ô, đừng chiếm dòng. */}
              {chang.some((c) => c.trang === 'chua_toi') && (
                <div className="gl-o z gl-toi">
                  <span className="h">Chưa tới</span>
                  <span className="l">
                    {chang
                      .filter((c) => c.trang === 'chua_toi')
                      .map((c) => nhan(c.stage))
                      .join(' · ')}
                  </span>
                </div>
              )}
            </div>

            <div className="sx-two pg-two gl-two">
              <div className="pg-trai">
                <div className="sx-grid">
                  <table className="sx-tb sx-ds gl-tb" style={{ minWidth: 860 }}>
                    <colgroup>
                      <col style={{ width: 112 }} />
                      <col style={{ width: 56 }} />
                      <col style={{ width: 190 }} />
                      <col />
                      <col style={{ width: 96 }} />
                      <col style={{ width: 96 }} />
                      <col style={{ width: 170 }} />
                      <col style={{ width: 90 }} />
                    </colgroup>
                    <thead>
                      <tr>
                        <th>Số phiếu</th>
                        <th>Ngày</th>
                        <th>Từ → đến</th>
                        <th>Nội dung</th>
                        <th className="r">Giao</th>
                        <th className="r">Nhận</th>
                        <th>Trạng thái</th>
                        <th>Người lập</th>
                      </tr>
                    </thead>
                    <tbody>
                      {nhom.length === 0 || nhom.every((c) => !c.phieu.length) ? (
                        <tr>
                          <td colSpan={8} className="mut gl-rong">
                            {loc ? (
                              <>
                                Chặng {nhan(loc)} chưa có phiếu giao nào.{' '}
                                {!p.lsx.closed && (
                                  <Link className="lnk" href={lap(loc)}>
                                    Lập phiếu giao {nhan(loc)} ›
                                  </Link>
                                )}
                              </>
                            ) : (
                              <>
                                Lệnh chưa có phiếu giao nào — dải trên vẫn nói xong / còn
                                chưa giao từ sổ.{' '}
                                {!p.lsx.closed && (
                                  <Link className="lnk" href={lap()}>
                                    Lập phiếu cho lệnh này ›
                                  </Link>
                                )}
                              </>
                            )}
                          </td>
                        </tr>
                      ) : (
                        nhom.map((c) => (
                          <Fragment key={c.stage}>
                            <tr className="gl-grp">
                              <td colSpan={8}>
                                {nhan(c.stage)}
                                {c.to_stage && <> → {nhan(c.to_stage)}</>} ·{' '}
                                {c.phieu.length} phiếu
                              </td>
                            </tr>
                            {c.phieu.map((r) => {
                              const st = trangThaiPhieu(r, p.today, teamName)
                              return (
                                <tr
                                  key={r.id}
                                  className="d"
                                  onClick={() =>
                                    router.push(
                                      `/thongke/giao-nhan/${encodeURIComponent(r.doc_no)}`,
                                    )
                                  }
                                >
                                  <td className="ma">
                                    <Link
                                      className="lnk"
                                      href={`/thongke/giao-nhan/${encodeURIComponent(r.doc_no)}`}
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      {r.doc_no}
                                    </Link>
                                  </td>
                                  <td className="num">{dmy(r.entry_date).slice(0, 5)}</td>
                                  <td
                                    title={`${nhan(r.from_stage)} → ${nhan(r.to_stage)}`}
                                  >
                                    {teamName(r.from_team_id)} → {teamName(r.to_team_id)}
                                  </td>
                                  <td title={r.noi_dung}>{r.noi_dung}</td>
                                  <td className="r num">{theoDv(r.giao)}</td>
                                  <td
                                    className={cx(
                                      'r num',
                                      r.nhan == null && 'mut',
                                      r.chenh_dong > 0 && 'stop',
                                    )}
                                  >
                                    {r.nhan ? theoDv(r.nhan) : '—'}
                                  </td>
                                  <td className={st.tone} title={st.txt}>
                                    {st.txt}
                                  </td>
                                  <td>{r.created_by_name ?? '—'}</td>
                                </tr>
                              )
                            })}
                          </Fragment>
                        ))
                      )}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={4}>
                          {loc ? (
                            <>
                              {nhom[0]?.phieu.length ?? 0} phiếu ở chặng {nhan(loc)} ·{' '}
                              <button
                                type="button"
                                className="lnk"
                                onClick={() => setLoc(null)}
                              >
                                xem mọi chặng
                              </button>
                            </>
                          ) : (
                            <>
                              {soPhieu} phiếu · {choNhan.length} chờ nhận · {coChenh} có
                              chênh
                            </>
                          )}
                        </td>
                        <td colSpan={4} className="mut" style={{ fontWeight: 400 }}>
                          không cộng dọc khác đơn vị (chi tiết / cụm / bộ)
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              <aside className="pg-ben" aria-label="Thông tin lệnh">
                <h4>Lệnh</h4>
                <dl>
                  <dt>Khách</dt>
                  <dd>{p.lsx.customer_name || '—'}</dd>
                  <dt>Hạn xuất</dt>
                  <dd className={cx('ma', qua > 0 && 'stop')}>
                    {p.lsx.ship_date ? dmy(p.lsx.ship_date) : '—'}
                  </dd>
                  <dt>SP</dt>
                  <dd>{fmt(p.lsx.sp)} mã</dd>
                  <dt>Chặng</dt>
                  <dd>
                    {chang.length} chặng ·{' '}
                    {chang.filter((c) => c.trang === 'vuong').length} vướng
                  </dd>
                </dl>
                <h4>Đang giữ hàng</h4>
                {giu.length === 0 ? (
                  <p className="mut">Không tổ nào giữ hàng chờ giao / chờ nhận</p>
                ) : (
                  <dl className="gl-giu">
                    {giu.map((g, i) => (
                      <Fragment key={i}>
                        <dt>{g.ai}</dt>
                        <dd className={g.tone}>{g.txt}</dd>
                      </Fragment>
                    ))}
                  </dl>
                )}
                <h4>Cần làm</h4>
                <CanLam
                  chang={chang}
                  nhan={nhan}
                  teamName={teamName}
                  lap={lap}
                  dong={p.lsx.closed}
                />
                <h4>Liên quan</h4>
                <p>
                  <Link className="lnk" href={`/thongke/so-cong-doan/${p.lsx.id}`}>
                    Sổ công đoạn · lệnh này ›
                  </Link>
                  <br />
                  <Link className="lnk" href={`/thongke/lsx/${p.lsx.id}`}>
                    Hồ sơ lệnh ›
                  </Link>
                </p>
              </aside>
            </div>
          </>
        )}

        <ThanhTT
          left={
            <>
              <span className="ma">{p.lsx.code}</span> · {soPhieu} phiếu ·{' '}
              {vuongDau ? (
                <b className="stop">
                  đang vướng ở {nhan(vuongDau.stage)} → {nhan(vuongDau.to_stage)}
                </b>
              ) : (
                'không chặng nào vướng'
              )}
            </>
          }
          right="Số xong / giao / còn cùng hàm với Chờ giao và lưới Lập phiếu"
        />
      </div>
    </SxKhung>
  )
}

/** Số của ô: một đơn vị thì chỉ số (đơn vị ở đầu ô), nhiều đơn vị thì kèm đơn vị. */
function so(xs: TheoDv, units: string[]) {
  if (units.length <= 1) return fmt(xs.reduce((s, [, q]) => s + q, 0))
  return xs.length ? theoDv(xs) : '0'
}

function O({
  c,
  nhan,
  on,
  onClick,
}: {
  c: Chang
  nhan: (c: string | null) => string
  on: boolean
  onClick: () => void
}) {
  const units = [...new Set([...c.xong, ...c.giao, ...c.con].map(([u]) => u))]
  const v = c.vuong
  const cau =
    v?.kind === 'chenh'
      ? `${v.phieu.doc_no} nhận ${v.phieu.chenh.map(([u, q]) => `${q < 0 ? 'thiếu' : 'dư'} ${fmt(Math.abs(q))} ${u}`).join(' · ') || 'lệch'}`
      : v?.kind === 'tre'
        ? `${v.phieu.doc_no} chờ nhận ${v.ngay} ngày`
        : v?.kind === 'ton'
          ? v.da_giao
            ? `giao lần cuối ${v.ngay} ngày trước`
            : `nằm ${v.ngay} ngày chưa giao`
          : c.trang === 'deu'
            ? c.cho_nhan
              ? `chạy đều · ${c.cho_nhan} phiếu chờ nhận`
              : 'chạy đều'
            : c.trang === 'chua_phieu'
              ? 'chưa giao phiếu nào'
              : 'chưa tới'
  return (
    <button
      type="button"
      className={cx(
        'gl-o',
        v?.kind === 'chenh' ? 's' : v ? 'w' : null,
        c.trang === 'chua_toi' && 'z',
        on && 'on',
      )}
      aria-pressed={on}
      onClick={onClick}
    >
      <span className="h">
        {nhan(c.stage)}
        {c.to_stage && <> → {nhan(c.to_stage)}</>}
        <small>{units.join(' · ')}</small>
      </span>
      {c.trang !== 'chua_toi' && (
        <>
          <span className="l">
            xong <b>{so(c.xong, units)}</b> · giao <b>{so(c.giao, units)}</b>
          </span>
          <span className="l">
            nhận <b>{so(c.nhan, units)}</b> · còn <b>{so(c.con, units)}</b>
          </span>
        </>
      )}
      <span className={cx('l', v?.kind === 'chenh' ? 'stop' : v ? 'warn' : 'mut')}>
        {cau}
      </span>
    </button>
  )
}

/** Việc cần làm, theo thứ tự chặng: xử lý chênh › tổ nhận phiếu chờ › lập phiếu giao phần còn. */
function CanLam({
  chang,
  nhan,
  teamName,
  lap,
  dong,
}: {
  chang: Chang[]
  nhan: (c: string | null) => string
  teamName: (id: string | null) => string
  lap: (cd?: string) => string
  dong: boolean
}) {
  const viec: { key: string; node: React.ReactNode }[] = []
  for (const c of chang) {
    const hl = c.phieu.filter(
      (x) => x.status !== 'da_huy' && !x.reverses_doc_id && !x.reversed_by_no,
    )
    for (const x of hl.filter((x) => x.status === 'da_nhan' && x.chenh_dong > 0))
      viec.push({
        key: `c${x.id}`,
        node: (
          <>
            Xử lý chênh{' '}
            <Link
              className="lnk ma"
              href={`/thongke/giao-nhan/${encodeURIComponent(x.doc_no)}`}
            >
              {x.doc_no}
            </Link>{' '}
            (đảo phiếu nếu nhập sai)
          </>
        ),
      })
    for (const x of hl.filter((x) => x.status === 'da_giao'))
      viec.push({
        key: `n${x.id}`,
        node: (
          <>
            {teamName(x.to_team_id)} nhận{' '}
            <Link
              className="lnk ma"
              href={`/thongke/giao-nhan/${encodeURIComponent(x.doc_no)}`}
            >
              {x.doc_no}
            </Link>
          </>
        ),
      })
    if (c.con.length && !dong)
      viec.push({
        key: `g${c.stage}`,
        node: (
          <Link className="lnk" href={lap(c.stage)}>
            {nhan(c.stage)} lập phiếu giao {theoDv(c.con)} ›
          </Link>
        ),
      })
  }
  if (!viec.length) return <p className="mut">Không còn việc giao nhận nào</p>
  return (
    <ul className="gl-viec">
      {viec.map((v) => (
        <li key={v.key}>{v.node}</li>
      ))}
    </ul>
  )
}
