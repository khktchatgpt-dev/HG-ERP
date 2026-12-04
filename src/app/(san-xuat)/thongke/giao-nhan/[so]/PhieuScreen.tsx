'use client'

import Link from 'next/link'
import {
  ApNhom,
  ApNut,
  DauTrang,
  SxKhung,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import type { PgtDetail } from '@/modules/dept/production/transfer-docs.service'
import { cx, dmy, fmt, num } from '../giao-nhan.shared'
import { oGiao, oNhan, usePhieu } from './usePhieu'

/**
 * CHI TIẾT PHIẾU GIAO TỔ — trang riêng có URL theo số phiếu (B2, bản vẽ
 * https://claude.ai/artifact/C3CFrTWYecbksn1AP3WNSV mục C, duyệt Q1–Q7
 * 02/12/2026). Khuôn D (chứng từ): đang ở bước nào · ai giữ · có chênh gì.
 * Lối ERP không kit — khung `production/_erp`.
 */
const gio = (iso: string) =>
  new Date(iso).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })

const TRANG_THAI: Record<PgtDetail['status'], string> = {
  da_giao: 'Chờ nhận',
  da_nhan: 'Đã nhận',
  da_huy: 'Đã huỷ',
}

export function PhieuScreen({ data }: { data: PgtDetail }) {
  const d = usePhieu(data)
  const { p } = d
  const choNhan = p.status === 'da_giao'
  const coChenh = d.muc.some((l) => d.chenh(l) !== 0)
  const tone = p.status === 'da_huy' ? 's' : choNhan ? 'w' : coChenh ? 's' : 'd'
  const nhanCot = 'Nhận'
  const dangSua = d.suaGiao != null
  /** Ô nhận gõ được: phiếu chờ nhận, có quyền nhận, KHÔNG đang sửa số giao. */
  const goNhan = choNhan && p.can.nhan && !dangSua

  /** Một dòng mục (chi tiết / cụm / SP). `trong` = chi tiết nằm dưới dòng cụm. */
  const hang = (l: (typeof d.muc)[number], trong = false) => {
    const i = d.muc.indexOf(l)
    const o = d.oCua(l.id, l.qty)
    const c = d.chenh(l)
    return (
      <tr key={l.id} className={cx('d', trong && 'pg-con')}>
        <td className="r num mut">{i + 1}</td>
        <td className="ma">{l.product_code}</td>
        <td title={l.cluster ? `${l.cluster} · ${l.name}` : l.name}>
          {l.cluster && l.cluster !== l.name && (
            <span className="mut">{l.cluster} · </span>
          )}
          {l.name}
        </td>
        <td className="ma mut" title={l.spec ?? undefined}>
          {l.spec ?? '—'}
        </td>
        <td>{l.unit}</td>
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
            <td className={cx('r ed', c !== 0 && 'warn')}>
              <input
                id={oNhan(l.id)}
                className="sx-cell num"
                inputMode="decimal"
                value={o.received}
                onChange={(e) => d.sua(l.id, l.qty, { received: e.target.value })}
                aria-label={`Nhận ${l.name}`}
              />
            </td>
            <td className="ed">
              {c !== 0 ? (
                <input
                  id={`${oNhan(l.id)}-ld`}
                  className="sx-cell"
                  value={o.reason}
                  onChange={(e) => d.sua(l.id, l.qty, { reason: e.target.value })}
                  placeholder={`${c > 0 ? 'thừa' : 'thiếu'} ${fmt(Math.abs(c))} — lý do`}
                  maxLength={200}
                  aria-label={`Lý do chênh ${l.name}`}
                />
              ) : (
                <span className="mut pg-gc" title={l.sua_vet ?? undefined}>
                  {[l.note, l.sua_vet].filter(Boolean).join(' · ')}
                </span>
              )}
            </td>
          </>
        ) : (
          <>
            <td className={cx('r num', c !== 0 && 'pg-chenh')}>
              {choNhan ? '—' : fmt(l.received_qty ?? 0)}
            </td>
            <td
              className={cx(c !== 0 && !choNhan && 'pg-chenh')}
              title={l.sua_vet ?? undefined}
            >
              {!choNhan && c !== 0
                ? `${c > 0 ? 'thừa' : 'thiếu'} ${fmt(Math.abs(c))} — ${l.diff_reason ?? ''}`
                : (l.note ?? '')}
              {l.sua_vet && (
                <span className="mut">
                  {l.note || (!choNhan && c !== 0) ? ' · ' : ''}
                  {l.sua_vet}
                </span>
              )}
            </td>
          </>
        )}
      </tr>
    )
  }

  return (
    <SxKhung bare label={`Phiếu giao ${p.doc_no}`}>
      <div className="sx-body">
        <DauTrang
          crumb={<Link href={`/thongke/giao-nhan?lsx=${p.lsx.id}`}>Giao nhận</Link>}
          title={<span className="ma">{p.doc_no}</span>}
          ctx={
            <span className={cx('pg-st', tone)}>
              {choNhan ? `Chờ ${p.to.team} nhận` : TRANG_THAI[p.status]}
              {!choNhan && p.status === 'da_nhan' && coChenh && ' · có chênh'}
              {p.reverses && ' · phiếu đảo'}
            </span>
          }
          actions={
            <>
              <ApNhom>
                <ApNut href={`/print/giao-to/${p.id}`}>In phiếu</ApNut>
              </ApNhom>
              {(p.can.huy || p.can.dao || p.can.sua) && (
                <ApNhom>
                  {p.can.sua && !dangSua && <ApNut onClick={d.batSua}>Sửa số giao</ApNut>}
                  {p.can.huy && (
                    <ApNut onClick={() => d.setHoi({ kind: 'huy', reason: '' })}>
                      Huỷ phiếu
                    </ApNut>
                  )}
                  {p.can.dao && (
                    <ApNut onClick={() => d.setHoi({ kind: 'dao', reason: '' })}>
                      Đảo phiếu
                    </ApNut>
                  )}
                </ApNhom>
              )}
              {p.can.nhan && !dangSua && (
                <ApNhom>
                  <ApNut primary onClick={d.xacNhan} busy={d.busy}>
                    {p.se_nhan_ho ? 'Nhận hộ' : 'Xác nhận nhận'}
                  </ApNut>
                </ApNhom>
              )}
            </>
          }
        />

        {/* Dải bước — tờ phiếu tự kể đời nó */}
        <div className="pg-buoc" aria-label="Các bước của phiếu">
          <span className="ok">
            ✓ Lập · {p.created_by_name ?? '—'} {gio(p.created_at)}
          </span>
          {p.status === 'da_huy' ? (
            <span className="stop">✕ Đã huỷ — {p.cancel_reason}</span>
          ) : choNhan ? (
            <span className="on">● {p.to.team} nhận</span>
          ) : (
            <span className="ok">
              ✓ {p.nhan_ho ? 'Nhận hộ' : 'Nhận'} · {p.received_by_name ?? '—'}
              {p.received_at && ` ${gio(p.received_at)}`}
            </span>
          )}
          {p.reversed_by.length > 0 && (
            <span className="stop">
              ↺ Đã đảo bằng{' '}
              {p.reversed_by.map((r, i) => (
                <span key={r.id}>
                  {i > 0 && ', '}
                  <Link className="lnk ma" href={`/thongke/giao-nhan/${r.doc_no}`}>
                    {r.doc_no}
                  </Link>
                </span>
              ))}
            </span>
          )}
        </div>

        {d.loi && <div className="sx-err">{d.loi}</div>}
        {d.thongBao && !d.loi && (
          <div className="sx-note ok">
            <span>
              {d.thongBao}
              {d.taiLai && <span className="mut"> · đang cập nhật…</span>}
            </span>
            <button type="button" className="lnk mut" onClick={() => d.setThongBao(null)}>
              Đóng
            </button>
          </div>
        )}
        {d.hoi && (
          <div className={cx('sx-note', d.hoi.kind === 'huy' && 'stop')}>
            <b>
              {d.hoi.kind === 'huy' ? 'Huỷ' : 'Đảo'} {p.doc_no}
            </b>
            {d.hoi.kind === 'huy'
              ? ' — phiếu chưa được nhận; huỷ giữ lại dấu vết, không xoá.'
              : ' — lập phiếu ngược trả trọn số đã nhận về tổ giao; phiếu này giữ nguyên.'}
            <input
              className="sx-in"
              value={d.hoi.reason}
              onChange={(e) => d.setHoi({ ...d.hoi!, reason: e.target.value })}
              placeholder="lý do (bắt buộc)"
              aria-label="Lý do"
              style={{ width: 260, marginLeft: 8 }}
              autoFocus
            />
            <button
              type="button"
              className="lnk"
              onClick={d.hoi.kind === 'huy' ? d.huy : d.dao}
              disabled={!d.hoi.reason.trim() || d.busy}
            >
              {d.hoi.kind === 'huy' ? 'Huỷ phiếu' : 'Lập phiếu đảo'}
            </button>
            <button type="button" className="lnk mut" onClick={() => d.setHoi(null)}>
              Thôi
            </button>
          </div>
        )}

        <div className="sx-two pg-two">
          <div className="pg-trai">
            <div className="sx-grid">
              <table className="sx-tb sx-pg">
                <colgroup>
                  <col style={{ width: 30 }} />
                  <col style={{ width: 84 }} />
                  <col />
                  <col style={{ width: 104 }} />
                  <col style={{ width: 40 }} />
                  <col style={{ width: 64 }} />
                  <col style={{ width: 70 }} />
                  <col style={{ width: 130 }} />
                </colgroup>
                <thead>
                  <tr>
                    <th className="r">#</th>
                    <th>Mã SP</th>
                    <th>Cụm · chi tiết</th>
                    <th>Quy cách</th>
                    <th title="Đơn vị tính">ĐV</th>
                    <th className={cx('r', dangSua && 'g')}>Giao</th>
                    <th className={cx('r', goNhan && 'g')}>{nhanCot}</th>
                    <th className={cx(goNhan && 'g')}>Lý do chênh · ghi chú</th>
                  </tr>
                </thead>
                <tbody>
                  {d.nhom.flatMap((g) => {
                    if (g.kind === 'muc') return [hang(g.muc)]
                    const mo = d.moCum(g.key, g.muc)
                    const lech = d.chenhCum(g.muc)
                    const dv = new Set(g.muc.map((m) => m.unit))
                    const motDv = dv.size === 1
                    const giao = g.muc.reduce((x, m) => x + m.qty, 0)
                    const nhan = g.muc.reduce((x, m) => x + d.nhanSo(m), 0)
                    return [
                      <tr key={g.key} className="d pg-cum">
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
                        <td className="ma">{g.product_code}</td>
                        <td>
                          <b>{g.cluster}</b>
                          <span className="mut"> · {g.muc.length} chi tiết</span>
                        </td>
                        <td />
                        <td>{motDv ? g.muc[0].unit : ''}</td>
                        <td className="r num">{motDv ? fmt(giao) : '—'}</td>
                        <td
                          className={cx(
                            'r num',
                            lech > 0 && (goNhan ? 'warn' : 'pg-chenh'),
                          )}
                        >
                          {choNhan && !goNhan
                            ? '—'
                            : lech === 0
                              ? goNhan
                                ? 'đủ'
                                : motDv
                                  ? fmt(nhan)
                                  : 'đủ'
                              : motDv
                                ? fmt(nhan)
                                : '—'}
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
                              thiếu? mở sửa ›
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
                    <td colSpan={5}>
                      {fmt(d.muc.length)} mục
                      {d.motDv ? (
                        <span className="mut"> · {d.muc[0]?.unit}</span>
                      ) : (
                        <span className="mut">
                          {' '}
                          · trộn chi tiết và cụm — không cộng dọc
                        </span>
                      )}
                    </td>
                    <td className="r num">{d.motDv ? fmt(d.tongGiao) : '—'}</td>
                    <td className="r num">
                      {d.motDv && p.status !== 'da_huy' ? fmt(d.tongNhan) : '—'}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
            {dangSua && (
              <div className="sx-cb">
                <label className="pg-nguoi">
                  Lý do sửa
                  <input
                    id="pg-ly-do-sua"
                    className="sx-in"
                    style={{ width: 260 }}
                    value={d.suaGiao!.reason}
                    onChange={(e) =>
                      d.setSuaGiao((x) => (x ? { ...x, reason: e.target.value } : x))
                    }
                    placeholder="vd: tổ đếm lại, giao trước một nửa"
                    maxLength={200}
                  />
                </label>
                <span className="mut">
                  {d.doiGiao.length} dòng đổi · gõ 0 là bỏ dòng khỏi phiếu
                </span>
                {d.chanSua && (
                  <span className="blk">
                    <button
                      type="button"
                      className="lnk"
                      onClick={() => d.diToi(d.chanSua!.o)}
                    >
                      {d.chanSua.msg} ›
                    </button>
                  </span>
                )}
                <span className="sp">
                  <button
                    type="button"
                    className="sx-btn"
                    onClick={() => d.setSuaGiao(null)}
                  >
                    Thôi
                  </button>{' '}
                  <button
                    type="button"
                    className="sx-btn p"
                    onClick={d.luuSua}
                    disabled={!!d.chanSua || d.busy}
                    aria-busy={d.busy || undefined}
                  >
                    {d.busy ? 'Đang lưu…' : 'Lưu số giao'}
                  </button>
                </span>
              </div>
            )}
            {goNhan && (
              <div className="sx-cb">
                <label className="pg-nguoi">
                  Người nhận hàng
                  <input
                    id="pn-nguoi"
                    className="sx-in"
                    value={d.nguoiNhan}
                    onChange={(e) => d.setNguoiNhan(e.target.value)}
                    placeholder={`người của ${p.to.team}`}
                    maxLength={100}
                  />
                </label>
                {p.se_nhan_ho && (
                  <span className="mut">
                    Bạn không thuộc {p.to.team} — bấm là <b>nhận hộ</b>
                  </span>
                )}
                {d.chan && (
                  <span className="blk">
                    <button
                      type="button"
                      className="lnk"
                      onClick={() => d.diToi(d.chan!.o)}
                    >
                      {d.chan.msg} ›
                    </button>
                  </span>
                )}
                <span className="sp">
                  <button
                    type="button"
                    className="sx-btn p"
                    onClick={d.xacNhan}
                    disabled={!!d.chan || d.busy}
                    aria-busy={d.busy || undefined}
                  >
                    {d.busy ? 'Đang lưu…' : p.se_nhan_ho ? 'Nhận hộ' : 'Xác nhận nhận'}
                  </button>
                </span>
              </div>
            )}
          </div>

          <aside className="pg-ben" aria-label="Thông tin phiếu">
            <h4>Phiếu</h4>
            <dl>
              <dt>Lệnh</dt>
              <dd>
                <Link className="lnk" href={`/thongke/lsx/${p.lsx.id}`}>
                  {p.lsx.code}
                </Link>
              </dd>
              <dt>Khách</dt>
              <dd>
                {p.lsx.customer_name || '—'}
                {p.lsx.ship_date && ` · xuất ${dmy(p.lsx.ship_date)}`}
              </dd>
              <dt>Từ</dt>
              <dd>
                {p.from.team} · {p.from.stage_label}
              </dd>
              <dt>Đến</dt>
              <dd>
                <b>{p.to.team}</b> · {p.to.stage_label}
              </dd>
              <dt>Ngày giao</dt>
              <dd className="ma">{dmy(p.entry_date)}</dd>
              <dt>Người giao</dt>
              <dd>{p.giver_name ?? <span className="mut">chưa ghi</span>}</dd>
              <dt>Người nhận</dt>
              <dd>{p.receiver_name ?? <span className="mut">chưa ghi</span>}</dd>
              <dt>Người lập</dt>
              <dd>
                {p.created_by_name ?? '—'} · {gio(p.created_at)}
              </dd>
              {p.received_at && (
                <>
                  <dt>{p.nhan_ho ? 'Nhận hộ' : 'Xác nhận'}</dt>
                  <dd>
                    {p.received_by_name ?? '—'} · {gio(p.received_at)}
                  </dd>
                </>
              )}
              {p.reverses && (
                <>
                  <dt>Đảo của</dt>
                  <dd>
                    <Link
                      className="lnk ma"
                      href={`/thongke/giao-nhan/${p.reverses.doc_no}`}
                    >
                      {p.reverses.doc_no}
                    </Link>
                  </dd>
                </>
              )}
            </dl>
            {p.note && (
              <>
                <h4>Ghi chú</h4>
                <p>{p.note}</p>
              </>
            )}
            <h4>Sau khi nhận</h4>
            <p className="mut">
              Khả dụng ở {p.to.stage_label} tăng theo SL nhận. Sai sau khi nhận thì{' '}
              <b>đảo phiếu</b> (phiếu ngược, bắt lý do) — không sửa.
            </p>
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

        <ThanhTT
          left={
            <>
              {p.from.team} → <b>{p.to.team}</b> · {fmt(d.muc.length)} mục
            </>
          }
          right="Chưa nhận thì Thống kê sửa số giao / huỷ được · đã nhận thì chỉ đảo"
        />
      </div>
    </SxKhung>
  )
}
