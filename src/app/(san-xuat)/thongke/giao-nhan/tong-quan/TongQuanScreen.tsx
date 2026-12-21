'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import {
  ApNhom,
  ApNut,
  DauTrang,
  Rong,
  SxKhung,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import { useRouterBao } from '@/lib/tai-trang'
import { trongTab, type DsTab } from '@/lib/pgt-list'
import type { LuanChuyenPayload } from '@/modules/dept/production/transfer-docs.service'
import { cx, dmy, fmt, theoDv } from '../giao-nhan.shared'

/** Số dòng bảng "Hàng xong chưa giao" — phần còn lại xem ở Giao hàng. */
const TOI_DA = 8

/**
 * VIỆC GIAO NHẬN — trang đầu nhóm "2 · Giao nhận" (B1, bản vẽ
 * https://claude.ai/artifact/CDbbzH7ks1jVBwL5srNABj khung 2, duyệt A3 12/12/2026:
 * thay hẳn Tổng quan cũ, giữ URL). Khuôn A: "hôm nay Thống kê phải giao / nhận
 * gì?". KHÔNG kit — khung `_erp` của Sản xuất.
 *
 * Số không tự đếm: ô Chờ giao = CHÍNH hàng tab Chờ giao (`cho_giao`), ba ô phiếu
 * = `trongTab` của danh sách phiếu — bấm ô mở đúng tab, ra đúng số dòng. Bảng tồn
 * theo công đoạn của Tổng quan cũ bỏ: Tồn BTP tầng 1 đã có.
 */
export function TongQuanScreen({ p }: { p: LuanChuyenPayload }) {
  const router = useRouterBao()
  const lsxChon = p.ky.lsx
  const q = lsxChon ? `&lsx=${lsxChon}` : ''
  const dem = (t: DsTab) =>
    p.rows.filter((r) => trongTab(r, t, null, 'ca', p.today)).length
  const stageLabel = (c: string | null) =>
    c ? (p.stages.find((s) => s.code === c)?.label ?? c) : '—'
  const thuTu = (c: string) => p.stages.findIndex((s) => s.code === c)

  /** Cụm và bộ trước (công đoạn sau trước), rồi số lớn trước. */
  const viec = useMemo(
    () =>
      [...p.cho_giao].sort(
        (a, b) =>
          thuTu(b.stage) - thuTu(a.stage) ||
          b.ton.reduce((s, [, n]) => s + n, 0) - a.ton.reduce((s, [, n]) => s + n, 0),
      ),
    // thuTu chỉ đọc p.stages
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p.cho_giao, p.stages],
  )
  const soLenhCho = new Set(p.cho_giao.map((r) => r.lsx_id)).size
  const lapPhieu = (r: (typeof p.cho_giao)[number]) => {
    const ts = p.teams.filter((t) => t.stage_code === r.stage)
    const qs = new URLSearchParams({ lsx: r.lsx_id, cd: r.stage })
    if (ts.length === 1) qs.set('tu', ts[0].id)
    return `/thongke/giao-nhan/moi?${qs}`
  }
  const choNhan = dem('cho_nhan')
  const tre = dem('nhan_tre')
  const lech = dem('co_chenh')

  const o = [
    {
      d: 'Chờ giao',
      v: p.cho_giao.length,
      s: `chặng có hàng xong chưa giao · ${soLenhCho} lệnh`,
      href: `/thongke/giao-nhan?muc=giao&tab=cho_giao${q}`,
      tone: 'w',
    },
    {
      d: 'Chờ nhận',
      v: choNhan,
      s: choNhan ? 'phiếu đã giao, tổ nhận chưa xác nhận' : 'không phiếu nào chờ tổ nhận',
      href: `/thongke/giao-nhan?muc=nhan&tab=cho_nhan${q}`,
      tone: 'w',
    },
    {
      d: 'Nhận trễ > 1 ngày',
      v: tre,
      s: 'phiếu nằm chờ từ hôm kia trở về trước',
      href: `/thongke/giao-nhan?muc=nhan&tab=nhan_tre${q}`,
      tone: 's',
    },
    {
      d: 'Nhận lệch',
      v: lech,
      s: 'nhận khác số giao · 30 ngày',
      href: `/thongke/giao-nhan?muc=chenh&tab=co_chenh${q}`,
      tone: 's',
    },
  ]

  return (
    <SxKhung bare label="Việc giao nhận">
      <div className="sx-body">
        <DauTrang
          crumb="2 · Giao nhận"
          title="Việc giao nhận"
          ctx={<>hôm nay {dmy(p.today)}</>}
          actions={
            <>
              <ApNhom>
                <ApNut href="/thongke/giao-nhan/theo-lenh">Theo lệnh</ApNut>
                <ApNut href="/thongke/giao-nhan/ton">Tồn BTP</ApNut>
              </ApNhom>
              <ApNhom>
                <ApNut
                  primary
                  href={
                    lsxChon
                      ? `/thongke/giao-nhan/moi?lsx=${lsxChon}`
                      : '/thongke/giao-nhan/moi'
                  }
                >
                  ＋ Lập phiếu giao
                </ApNut>
              </ApNhom>
            </>
          }
        />

        <div className="sx-hc">
          <label className="c">
            Lệnh
            <select
              value={lsxChon ?? ''}
              onChange={(e) =>
                router.replace(
                  e.target.value
                    ? `/thongke/giao-nhan/tong-quan?lsx=${e.target.value}`
                    : '/thongke/giao-nhan/tong-quan',
                )
              }
              aria-label="Lọc lệnh"
            >
              <option value="">tất cả lệnh đang chạy</option>
              {p.lsx
                .filter((l) => !l.closed)
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.code}
                  </option>
                ))}
            </select>
          </label>
        </div>

        <div className="sx-tiles">
          {o.map((x) => (
            <Link
              key={x.d}
              href={x.href}
              className={cx('sx-tile', x.v === 0 ? 'zero' : x.tone)}
            >
              <span className="d">{x.d}</span>
              <span className="v">{fmt(x.v)}</span>
              <span className="s">{x.s}</span>
            </Link>
          ))}
        </div>

        <div className="sx-sec">
          <b>Hàng xong chưa giao</b>
          <span className="mut">
            {' '}
            · cụm và bộ trước, số lớn trước · {Math.min(TOI_DA, viec.length)} /{' '}
            {viec.length} chặng
          </span>
          {viec.length > TOI_DA && (
            <Link
              className="lnk"
              style={{ marginLeft: 'auto' }}
              href={`/thongke/giao-nhan?muc=giao&tab=cho_giao${q}`}
            >
              Xem cả {viec.length} ở Giao hàng ›
            </Link>
          )}
        </div>

        <div className="sx-grid">
          {viec.length === 0 ? (
            <Rong
              tieuDe="Không còn hàng xong chưa giao"
              lyDo="Mọi hàng đã ghi sổ đều đã có phiếu giao sang công đoạn sau."
              tiep={
                <Link className="lnk" href="/thongke/giao-nhan/theo-lenh?tab=tat_ca">
                  Xem lệnh nào còn thiếu ở Theo lệnh ›
                </Link>
              }
            />
          ) : (
            <table className="sx-tb sx-ds" style={{ minWidth: 900 }}>
              <colgroup>
                <col style={{ width: 200 }} />
                <col style={{ width: 190 }} />
                <col style={{ width: 200 }} />
                <col />
                <col style={{ width: 110 }} />
              </colgroup>
              <thead>
                <tr>
                  <th>Lệnh</th>
                  <th>Chặng</th>
                  <th className="r">Chờ giao</th>
                  <th>Ghi sổ · giao gần nhất</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {viec.slice(0, TOI_DA).map((r) => (
                  <tr
                    key={`${r.lsx_id}|${r.stage}`}
                    className="d"
                    tabIndex={0}
                    onClick={() => router.push(lapPhieu(r))}
                    onKeyDown={(e) => e.key === 'Enter' && router.push(lapPhieu(r))}
                  >
                    <td className="ma" title={r.customer_name}>
                      {r.lsx_code}
                    </td>
                    <td>
                      {stageLabel(r.stage)} → {stageLabel(r.next_stage)}
                    </td>
                    <td className="r num">{theoDv(r.ton)}</td>
                    <td className="mut">
                      {r.ghi_cuoi ? `ghi sổ ${dmy(r.ghi_cuoi)}` : 'chưa ghi sổ'} ·{' '}
                      {r.giao_cuoi ? `giao ${dmy(r.giao_cuoi)}` : 'chưa có phiếu giao'}
                    </td>
                    <td>
                      <Link
                        className="lnk"
                        href={lapPhieu(r)}
                        onClick={(e) => e.stopPropagation()}
                      >
                        Lập phiếu ›
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {p.chua_bang.length > 0 && (
            <p className="mut" style={{ padding: '8px 14px', margin: 0 }}>
              {p.chua_bang.length} lệnh chưa có bảng chi tiết (
              {p.chua_bang.map((l) => l.code).join(', ')}) — chưa tính được giao nhận.{' '}
              <Link className="lnk" href="/thiet-lap/lo-trinh">
                Mở Lộ trình công đoạn ›
              </Link>
            </p>
          )}
        </div>

        <ThanhTT
          left="Số ở bốn ô = đúng số dòng trang đích khi bấm vào"
          right="Bấm dòng mở Lập phiếu đúng lệnh · công đoạn"
        />
      </div>
    </SxKhung>
  )
}
