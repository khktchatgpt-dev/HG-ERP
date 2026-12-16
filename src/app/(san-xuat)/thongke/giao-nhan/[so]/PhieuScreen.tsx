'use client'

import Link from 'next/link'
import {
  ApNhom,
  ApNut,
  DauTrang,
  SxKhung,
  TabNgang,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import type { PgtDetail } from '@/modules/dept/production/transfer-docs.service'
import { sinhChenh } from '@/lib/pgt-nhan'
import { cx, dmy, fmt } from '../giao-nhan.shared'
import { BangChenh } from './bang-chenh'
import { LuoiNhan } from './luoi-nhan'
import { usePhieu } from './usePhieu'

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
  const dangSua = d.suaGiao != null
  /** Ô nhận gõ được: phiếu chờ nhận, có quyền nhận, KHÔNG đang sửa số giao. */
  const goNhan = choNhan && p.can.nhan && !dangSua
  /** Số dòng chênh sẽ mở nếu bấm xác nhận bây giờ — cùng hàm máy chủ dùng. */
  const sapMo = goNhan
    ? sinhChenh(
        d.muc.map((l) => ({ id: l.id, qty: l.qty, dat: d.nhanSo(l), loi: d.loiSo(l) })),
      ).length
    : 0
  const moChenh = p.chenh.filter((x) => x.status === 'mo').length
  /** Phiếu trả hàng lỗi PTL (B4, khung 4): còn bao nhiêu đang sửa ở tổ giao. */
  const ptl = p.kind === 'tra_loi' ? p.tra_loi : null
  const daGiaoLai = ptl ? ptl.giao_lai.reduce((a, x) => a + x.qty, 0) : 0
  const conSua = ptl ? Math.max(0, d.tongGiao - daGiaoLai) : 0

  return (
    <SxKhung bare label={`${ptl ? 'Phiếu trả lỗi' : 'Phiếu giao'} ${p.doc_no}`}>
      <div className="sx-body">
        <DauTrang
          crumb={
            ptl ? (
              <Link href="/thongke/giao-nhan/chenh?tab=dang_sua">
                Xử lý chênh · Lỗi đang sửa
              </Link>
            ) : (
              <Link href={`/thongke/giao-nhan?lsx=${p.lsx.id}`}>Giao nhận</Link>
            )
          }
          title={<span className="ma">{p.doc_no}</span>}
          ctx={
            ptl && p.status !== 'da_huy' ? (
              <span className={cx('pg-st', conSua > 0 ? 'w' : 'd')}>
                {conSua > 0
                  ? `Đang sửa · ${fmt(conSua)} còn ở ${p.to.team}`
                  : 'Đã giao lại đủ hàng sửa'}
              </span>
            ) : (
              <span className={cx('pg-st', tone)}>
                {choNhan ? `Chờ ${p.to.team} nhận` : TRANG_THAI[p.status]}
                {!choNhan && p.status === 'da_nhan' && coChenh && ' · có chênh'}
                {p.reverses && ' · phiếu đảo'}
              </span>
            )
          }
          actions={
            <>
              {ptl && conSua > 0 && p.status !== 'da_huy' && (
                <ApNhom>
                  <ApNut primary href={`/thongke/giao-nhan/moi?sua=${p.id}`}>
                    Giao lại hàng đã sửa ›
                  </ApNut>
                </ApNhom>
              )}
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

        {d.vuaNhan && p.status === 'da_nhan' && (
          <div className="pg-res" role="status">
            <span>
              Đã nhận
              {d.motDv && (
                <>
                  : <b>Đạt {fmt(d.tongNhan)}</b>
                  {d.tongLoi > 0 && ` · Lỗi ${fmt(d.tongLoi)}`}
                  {d.tongThieu > 0 && ` · Thiếu ${fmt(d.tongThieu)}`}
                  {d.tongThua > 0 && ` · Thừa ${fmt(d.tongThua)}`} {d.muc[0]?.unit}
                </>
              )}
            </span>
            {moChenh > 0 && (
              <Link className="lnk" href="/thongke/giao-nhan/chenh">
                {moChenh} dòng chênh · Xử lý ngay ›
              </Link>
            )}
            {p.ke_tiep && (
              <Link className="lnk" href={`/thongke/giao-nhan/${p.ke_tiep}`}>
                Phiếu chờ nhận kế tiếp <span className="ma">{p.ke_tiep}</span> ›
              </Link>
            )}
            <button
              type="button"
              className="lnk mut sp"
              onClick={() => d.setVuaNhan(false)}
            >
              Đóng
            </button>
          </div>
        )}

        <div className="sx-hc" role="group" aria-label="Thông tin phiếu">
          <span className="c">
            Lệnh{' '}
            <Link className="lnk" href={`/thongke/lsx/${p.lsx.id}`}>
              <b>{p.lsx.code}</b>
            </Link>
            {p.lsx.customer_name && <span>{p.lsx.customer_name}</span>}
          </span>
          <span className="c">
            Chặng{' '}
            <b>
              {p.from.stage_label} → {p.to.stage_label}
            </b>
          </span>
          <span className="c">
            Tổ{' '}
            <b>
              {p.from.team} → {p.to.team}
            </b>
          </span>
          <span className="c">
            Ngày giao <b className="ma">{dmy(p.entry_date)}</b>
          </span>
          <span className="c">
            Người giao <b>{p.giver_name ?? '—'}</b>
          </span>
          {goNhan ? (
            <label className="c on">
              Người nhận
              <input
                id="pn-nguoi"
                value={d.nguoiNhan}
                onChange={(e) => d.setNguoiNhan(e.target.value)}
                placeholder={`người của ${p.to.team}`}
                maxLength={100}
                style={{ width: 150 }}
              />
            </label>
          ) : (
            <span className="c">
              Người nhận <b>{p.receiver_name ?? '—'}</b>
            </span>
          )}
          <span className="c">
            Lập <b>{p.created_by_name ?? '—'}</b>
            {p.received_at && (
              <>
                · {p.nhan_ho ? 'nhận hộ' : 'xác nhận'} <b>{p.received_by_name ?? '—'}</b>
              </>
            )}
          </span>
          {ptl && (
            <span className="c">
              Từ phiếu{' '}
              {ptl.tu_phieu ? (
                <Link className="lnk ma" href={`/thongke/giao-nhan/${ptl.tu_phieu}`}>
                  {ptl.tu_phieu}
                </Link>
              ) : (
                '—'
              )}
              <span>
                · đã giao lại <b>{fmt(daGiaoLai)}</b>
                {ptl.giao_lai.map((x) => (
                  <span key={x.doc_no}>
                    {' '}
                    <Link className="lnk ma" href={`/thongke/giao-nhan/${x.doc_no}`}>
                      {x.doc_no}
                    </Link>
                  </span>
                ))}
              </span>
            </span>
          )}
          {p.noi && (
            <span className="c">
              {p.noi.loai === 'bu' ? 'Giao bù dòng Thiếu của' : 'Giao lại hàng sửa của'}{' '}
              {p.noi.doc_no ? (
                <Link className="lnk ma" href={`/thongke/giao-nhan/${p.noi.doc_no}`}>
                  {p.noi.doc_no}
                </Link>
              ) : (
                '—'
              )}
            </span>
          )}
          {p.reverses && (
            <span className="c">
              Đảo của{' '}
              <Link className="lnk ma" href={`/thongke/giao-nhan/${p.reverses.doc_no}`}>
                {p.reverses.doc_no}
              </Link>
            </span>
          )}
          {p.note && (
            <span className="c" title={p.note}>
              Ghi chú <b>{p.note.length > 60 ? `${p.note.slice(0, 60)}…` : p.note}</b>
            </span>
          )}
        </div>

        <TabNgang
          label="Nội dung phiếu"
          tabs={[
            {
              key: 'hang',
              label: 'Chi tiết',
              n: d.muc.length,
              on: d.tab === 'hang',
              onClick: () => d.setTab('hang'),
            },
            {
              key: 'chenh',
              label: 'Chênh',
              n: p.chenh.length,
              on: d.tab === 'chenh',
              onClick: () => d.setTab('chenh'),
              off: p.chenh.length ? undefined : 'Phiếu chưa có dòng chênh',
            },
          ]}
        />

        {d.tab === 'chenh' && p.chenh.length ? <BangChenh d={d} /> : <LuoiNhan d={d} />}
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
              <button type="button" className="sx-btn" onClick={() => d.setSuaGiao(null)}>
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
            {d.chan ? (
              <span className="blk">
                <button type="button" className="lnk" onClick={() => d.diToi(d.chan!.o)}>
                  {d.chan.msg} · Tới ô ›
                </button>
              </span>
            ) : p.se_nhan_ho ? (
              <span className="mut">
                Bạn không thuộc {p.to.team} — bấm là <b>nhận hộ</b>
              </span>
            ) : null}
            <span className="sp">
              {d.motDv && (
                <span className="mut">
                  Đạt {fmt(d.tongNhan)} · Lỗi {fmt(d.tongLoi)} · Thiếu {fmt(d.tongThieu)}
                  {d.tongThua > 0 && ` · Thừa ${fmt(d.tongThua)}`}
                </span>
              )}
              {sapMo > 0 && <span className="mut"> → sẽ mở {sapMo} dòng chênh</span>}{' '}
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

        <ThanhTT
          left={
            <>
              {p.from.team} → <b>{p.to.team}</b> · {fmt(d.muc.length)} mục
            </>
          }
          right={
            ptl
              ? 'Phiếu trả lỗi nhận một nhịp · sai thì mở lại dòng chênh ở Xử lý chênh'
              : p.status === 'da_giao'
                ? 'Chưa nhận: Thống kê còn sửa số giao / huỷ được'
                : p.status === 'da_nhan'
                  ? 'Đã nhận: không sửa · sai thì đảo bằng phiếu ngược'
                  : 'Phiếu đã huỷ · chỉ xem'
          }
        />
      </div>
    </SxKhung>
  )
}
